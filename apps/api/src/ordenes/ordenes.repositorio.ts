import { Injectable } from '@nestjs/common';
import { siguienteCodigo, type OrdenTrabajo } from '@mya/core';
import { BaseDatosService } from '../base-datos/base-datos.service.js';

/**
 * Órdenes de trabajo en PostgreSQL (ordenes_trabajo + presupuestos) o en memoria si no hay DATABASE_URL.
 */
@Injectable()
export class OrdenesRepositorio {
  private readonly memoria = new Map<string, OrdenTrabajo>();

  constructor(private readonly db: BaseDatosService) {}

  async listar(filtro: { vin?: string } = {}): Promise<OrdenTrabajo[]> {
    if (!this.db.pool) {
      return [...this.memoria.values()]
        .filter((o) => !filtro.vin || o.vin === filtro.vin)
        .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn));
    }
    const { rows } = await this.db.pool.query(
      `${SELECT} WHERE ($1::text IS NULL OR o.vin = $1) ORDER BY o.creada_en DESC`,
      [filtro.vin ?? null],
    );
    return rows.map(aOrden);
  }

  async buscar(codigo: string): Promise<OrdenTrabajo | null> {
    if (!this.db.pool) return this.memoria.get(codigo) ?? null;
    const { rows } = await this.db.pool.query(`${SELECT} WHERE o.codigo = $1`, [codigo]);
    return rows[0] ? aOrden(rows[0]) : null;
  }

  async siguienteCodigo(anio: number): Promise<string> {
    if (!this.db.pool) return siguienteCodigo(anio, [...this.memoria.keys()]);
    const { rows } = await this.db.pool.query('SELECT codigo FROM ordenes_trabajo WHERE codigo LIKE $1', [`%-${anio}-%`]);
    return siguienteCodigo(anio, rows.map((r: { codigo: string }) => r.codigo));
  }

  async crear(o: OrdenTrabajo): Promise<OrdenTrabajo> {
    if (!this.db.pool) {
      this.memoria.set(o.codigo, o);
      return o;
    }
    await this.db.pool.query(
      `INSERT INTO ordenes_trabajo (codigo, vin, estado, tecnico, senior, tareas, tension, historial, creada_en, comparacion_dtc)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        o.codigo, o.vin, o.estado, o.tecnico, o.senior, JSON.stringify(o.tareas), JSON.stringify(o.tension), JSON.stringify(o.historial), o.creadaEn,
        JSON.stringify(o.comparacionDtc ?? null),
      ],
    );
    return o;
  }

  /**
   * Guarda el estado completo. Si el presupuesto cambia, se añade una fila nueva en `presupuestos`.
   * Control de concurrencia: cada cambio añade un evento al historial, así que su longitud hace de versión.
   * Si otro cambio se ha guardado entre medias, no se pisa: devuelve null.
   */
  async guardar(o: OrdenTrabajo, antes: OrdenTrabajo): Promise<OrdenTrabajo | null> {
    if (!this.db.pool) {
      if ((this.memoria.get(o.codigo)?.historial.length ?? -1) !== antes.historial.length) return null;
      this.memoria.set(o.codigo, o);
      return o;
    }
    const cliente = await this.db.pool.connect();
    try {
      await cliente.query('BEGIN');
      const { rows } = await cliente.query(
        `UPDATE ordenes_trabajo SET estado=$2, tecnico=$3, senior=$4, tareas=$5, tension=$6, historial=$7, cerrada_en=$8, comparacion_dtc=$10
         WHERE codigo=$1 AND jsonb_array_length(historial) = $9 RETURNING id`,
        [
          o.codigo, o.estado, o.tecnico, o.senior, JSON.stringify(o.tareas), JSON.stringify(o.tension), JSON.stringify(o.historial),
          o.cerradaEn, antes.historial.length, JSON.stringify(o.comparacionDtc ?? null),
        ],
      );
      if (!rows[0]) {
        await cliente.query('ROLLBACK');
        return null;
      }
      const p = o.presupuesto;
      if (p && p !== antes.presupuesto) {
        await cliente.query(
          `INSERT INTO presupuestos (orden_id, base_cent, iva_cent, total_cent, provisional, detalle) VALUES ($1,$2,$3,$4,$5,$6)`,
          [rows[0].id, p.baseImponibleCent, p.ivaCent, p.totalCent, p.totalProvisional, JSON.stringify(p)],
        );
      }
      if (o.estado === 'aprobada' && antes.estado !== 'aprobada') {
        await cliente.query(
          `UPDATE presupuestos SET aprobado_cliente = true
           WHERE id = (SELECT id FROM presupuestos WHERE orden_id = $1 ORDER BY creado_en DESC, id DESC LIMIT 1)`,
          [rows[0].id],
        );
      }
      // El vehículo queda verificado en la misma transacción que el cierre.
      if (o.estado === 'cerrada' && antes.estado !== 'cerrada') {
        await cliente.query('UPDATE vehiculos SET verificado = true WHERE vin = $1', [o.vin]);
      }
      await cliente.query('COMMIT');
      return o;
    } catch (e) {
      await cliente.query('ROLLBACK');
      throw e;
    } finally {
      cliente.release();
    }
  }
}

const SELECT = `
  SELECT o.codigo, o.vin, o.estado, o.tecnico, o.senior, o.tareas, o.tension, o.historial, o.comparacion_dtc,
         o.creada_en, o.cerrada_en,
         (SELECT p.detalle FROM presupuestos p WHERE p.orden_id = o.id ORDER BY p.creado_en DESC, p.id DESC LIMIT 1) AS presupuesto
  FROM ordenes_trabajo o`;

function aOrden(r: Record<string, unknown>): OrdenTrabajo {
  const fecha = (v: unknown) => (v instanceof Date ? v.toISOString() : (v as string | null));
  return {
    codigo: r.codigo as string,
    vin: (r.vin as string).trim(),
    estado: r.estado as OrdenTrabajo['estado'],
    tecnico: (r.tecnico as string | null) ?? null,
    senior: (r.senior as string | null) ?? null,
    tareas: (r.tareas as OrdenTrabajo['tareas']) ?? [],
    presupuesto: (r.presupuesto as OrdenTrabajo['presupuesto']) ?? null,
    tension: (r.tension as OrdenTrabajo['tension']) ?? null,
    comparacionDtc: (r.comparacion_dtc as OrdenTrabajo['comparacionDtc']) ?? null,
    historial: (r.historial as OrdenTrabajo['historial']) ?? [],
    creadaEn: fecha(r.creada_en) as string,
    cerradaEn: fecha(r.cerrada_en),
  };
}
