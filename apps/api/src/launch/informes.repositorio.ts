import { Injectable } from '@nestjs/common';
import type { Expediente, InformeLaunch } from '@mya/core';
import { BaseDatosService } from '../base-datos/base-datos.service.js';

export type Match = 'ok' | 'nuevo' | 'pendiente';

export interface InformeGuardado extends InformeLaunch {
  id: string;
  sha256: string;
  nombreArchivo: string;
  origen: 'drive' | 'manual';
  driveFileId: string | null;
  vehiculoMatch: Match;
  importadoEn: string;
}

export interface Resumen {
  id: string;
  vin: string | null;
  matricula: string | null;
  marca: string | null;
  modelo: string | null;
  fecha: string | null;
  fase: string;
  tipo: string;
  dtcs: number;
  activos: number;
  vehiculoMatch: Match;
  origen: string;
  importadoEn: string;
  avisos: string[];
}

const resumir = (i: InformeGuardado): Resumen => ({
  id: i.id,
  vin: i.vin,
  matricula: i.matricula,
  marca: i.marca,
  modelo: i.modelo,
  fecha: i.fecha,
  fase: i.fase,
  tipo: i.tipo,
  dtcs: i.dtcs.length,
  activos: i.dtcs.filter((d) => d.estado === 'activo').length,
  vehiculoMatch: i.vehiculoMatch,
  origen: i.origen,
  importadoEn: i.importadoEn,
  avisos: i.avisos,
});

/** Informes Launch importados. Con PostgreSQL se guardan en tablas; sin él, en memoria. */
@Injectable()
export class InformesRepositorio {
  private readonly memoria = new Map<string, InformeGuardado>();
  private ultimaRevisionDrive: string | null = null;

  constructor(private readonly db: BaseDatosService) {}

  async existe(sha256: string, driveFileId?: string): Promise<boolean> {
    if (!this.db.pool) return [...this.memoria.values()].some((i) => i.sha256 === sha256 || (driveFileId && i.driveFileId === driveFileId));
    const { rowCount } = await this.db.pool.query('SELECT 1 FROM informes_launch WHERE sha256 = $1 OR ($2::text IS NOT NULL AND drive_file_id = $2)', [
      sha256,
      driveFileId ?? null,
    ]);
    return (rowCount ?? 0) > 0;
  }

  async vehiculo(vin: string): Promise<{ vin: string; matricula: string | null } | null> {
    if (!this.db.pool) return null;
    const { rows } = await this.db.pool.query('SELECT vin, matricula FROM vehiculos WHERE vin = $1', [vin]);
    return rows[0] ?? null;
  }

  async guardar(i: Omit<InformeGuardado, 'id' | 'importadoEn'>): Promise<InformeGuardado> {
    if (!this.db.pool) {
      const g = { ...i, id: String(this.memoria.size + 1), importadoEn: new Date().toISOString() };
      this.memoria.set(g.id, g);
      return g;
    }
    const c = await this.db.pool.connect();
    try {
      await c.query('BEGIN');
      if (i.vehiculoMatch === 'nuevo' && i.vin) {
        await c.query('INSERT INTO vehiculos (vin, matricula, marca, modelo, km) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (vin) DO NOTHING', [
          i.vin,
          i.matricula,
          i.marca,
          i.modelo,
          i.km,
        ]);
      }
      const momento = i.fase === 'pre' || i.fase === 'post' ? i.fase : 'otro';
      const { rows } = await c.query(
        `INSERT INTO informes_launch (vin, vehiculo_vin, vehiculo_match, momento, tipo, matricula, tecnico, cliente, observaciones,
           sha256, drive_file_id, nombre_archivo, origen, km_informe, unidad_km, sistemas_ok, avisos, fecha)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id, creado_en`,
        [
          i.vin, i.vehiculoMatch === 'pendiente' ? null : i.vin, i.vehiculoMatch, momento, i.tipo, i.matricula, i.tecnico, i.cliente,
          i.observaciones, i.sha256, i.driveFileId, i.nombreArchivo, i.origen, i.kmInforme, i.unidadKm ?? 'km',
          JSON.stringify(i.sistemasOk), JSON.stringify(i.avisos), i.fecha,
        ],
      );
      for (const d of i.dtcs) {
        await c.query(
          `INSERT INTO dtcs (informe_id, codigo, descripcion, ecu, sistema, regla_sistema, estado, estado_literal) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [rows[0].id, d.codigo, d.descripcion, d.ecu, d.sistema, d.reglaSistema, d.estado, d.estadoLiteral],
        );
      }
      await c.query('COMMIT');
      return { ...i, id: String(rows[0].id), importadoEn: rows[0].creado_en.toISOString() };
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }

  /** Sin VIN: los últimos importados (sin semillas). Con VIN: los de ese vehículo, semillas incluidas. */
  async recientes(limite = 20, vin?: string): Promise<Resumen[]> {
    if (!this.db.pool) {
      return [...this.memoria.values()].reverse().filter((i) => !vin || i.vin === vin).slice(0, limite).map(resumir);
    }
    const { rows } = await this.db.pool.query(
      `SELECT i.id::text, i.vin, i.matricula, i.vehiculo_match AS "vehiculoMatch", i.momento AS fase, i.tipo, i.origen,
              i.fecha, i.creado_en AS "importadoEn", i.avisos, v.marca, v.modelo,
              count(d.id)::int AS dtcs, count(d.id) FILTER (WHERE d.estado = 'activo')::int AS activos
         FROM informes_launch i LEFT JOIN vehiculos v ON v.vin = i.vehiculo_vin LEFT JOIN dtcs d ON d.informe_id = i.id
        WHERE ($2::text IS NULL AND i.origen <> 'semilla') OR i.vin = $2
        GROUP BY i.id, v.marca, v.modelo ORDER BY i.creado_en DESC LIMIT $1`,
      [limite, vin ?? null],
    );
    return rows;
  }

  async porId(id: string): Promise<InformeGuardado | null> {
    if (!this.db.pool) return this.memoria.get(id) ?? null;
    if (!/^\d{1,18}$/.test(id)) return null; // el id es BIGSERIAL: otro texto haría fallar la consulta
    const { rows } = await this.db.pool.query(
      `SELECT i.*, v.marca, v.modelo FROM informes_launch i LEFT JOIN vehiculos v ON v.vin = i.vehiculo_vin WHERE i.id = $1`,
      [id],
    );
    if (!rows[0]) return null;
    const r = rows[0];
    const { rows: dtcs } = await this.db.pool.query(
      `SELECT codigo, descripcion, ecu, sistema, regla_sistema AS "reglaSistema", estado, estado_literal AS "estadoLiteral"
         FROM dtcs WHERE informe_id = $1 ORDER BY id`,
      [id],
    );
    return {
      id: String(r.id), tipo: r.tipo ?? 'desconocido', fase: r.momento === 'otro' ? 'diagnostico' : r.momento, vin: r.vin,
      vinValido: !!r.vin && /^[A-HJ-NPR-Z0-9]{17}$/.test(r.vin), matricula: r.matricula, marca: r.marca, modelo: r.modelo,
      anio: null, km: r.unidad_km === 'millas' && r.km_informe ? Math.round(r.km_informe * 1.609344) : r.km_informe,
      kmInforme: r.km_informe, unidadKm: r.unidad_km, fecha: r.fecha?.toISOString() ?? null, tecnico: r.tecnico, cliente: r.cliente,
      observaciones: r.observaciones, dtcs, sistemasOk: r.sistemas_ok, procedencia: { vin: 'source_exact', matricula: 'source_exact', km: 'parsed', fecha: 'parsed' },
      avisos: r.avisos, sha256: r.sha256, nombreArchivo: r.nombre_archivo, origen: r.origen, driveFileId: r.drive_file_id,
      vehiculoMatch: r.vehiculo_match, importadoEn: r.creado_en.toISOString(),
    };
  }

  /**
   * Expediente de verificación a partir de lo que manda la pantalla. Del cuerpo solo se toma el id de cada
   * informe Launch: el VIN y la fase salen del informe guardado, nunca del cliente.
   */
  async expediente(body: {
    informeLaunchPre?: { id?: string } | null;
    informeLaunchPost?: { id?: string } | null;
    fotos?: unknown;
  }): Promise<{ expediente: Omit<Expediente, 'vin'>; noRegistrados: string[] }> {
    const noRegistrados: string[] = [];
    const cargar = async (ref: { id?: string } | null | undefined, nombre: string) => {
      const id = typeof ref?.id === 'string' ? ref.id.trim() : '';
      if (!id) return null;
      const inf = await this.porId(id);
      if (!inf) {
        noRegistrados.push(`El informe Launch ${nombre} ${id} no está registrado en el sistema`);
        return null;
      }
      return { id: inf.id, vin: inf.vin ?? '', fase: inf.fase };
    };
    const fotos = Array.isArray(body?.fotos) ? body.fotos.filter((f): f is string => typeof f === 'string' && !!f.trim()) : [];
    return {
      expediente: {
        informeLaunchPre: await cargar(body?.informeLaunchPre, 'previo'),
        informeLaunchPost: await cargar(body?.informeLaunchPost, 'posterior'),
        fotos,
      },
      noRegistrados,
    };
  }

  get revisionDrive() {
    return this.ultimaRevisionDrive;
  }
  set revisionDrive(v: string | null) {
    this.ultimaRevisionDrive = v;
  }
}
