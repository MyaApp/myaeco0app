import { Injectable } from '@nestjs/common';
import { esActivable, REGLAS, type EstadoCodigo } from '@mya/core';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import { cifrarClave } from '../sesion/claves.js';
import { UsuariosRepositorio } from '../sesion/usuarios.repositorio.js';

export interface CodigoVista {
  sufijo: string;
  lote: string;
  estado: EstadoCodigo;
  matricula: string | null;
  cliente: string | null;
  creadoEn: string;
  vendidoEn: string | null;
  activadoEn: string | null;
}

export interface DatosCliente {
  email: string;
  nombre: string;
  telefono: string | null;
  clave: string;
}

/** Resultado del alta: «codigo» = no existe, ya se usó o está anulado; «email» = ya hay cuenta. */
export type ResultadoAlta = { ok: true } | { ok: false; motivo: 'codigo' | 'email' };

interface FilaMemoria {
  hash: string;
  sufijo: string;
  lote: string;
  estado: EstadoCodigo;
  usuarioId: string | null;
  matricula: string | null;
  creadoEn: string;
  vendidoEn: string | null;
  activadoEn: string | null;
}

const COLUMNAS = `c.sufijo, c.lote, c.estado, c.matricula, u.nombre AS cliente,
  c.creado_en AS "creadoEn", c.vendido_en AS "vendidoEn", c.activado_en AS "activadoEn"`;

@Injectable()
export class CodigosRepositorio {
  private readonly memoria = new Map<string, FilaMemoria>();

  constructor(
    private readonly db: BaseDatosService,
    private readonly usuarios: UsuariosRepositorio,
  ) {}

  /** Inserta el lote entero o nada. Devuelve false si alguna huella ya existía (no debería pasar nunca). */
  async insertarLote(lote: string, codigos: { hash: string; sufijo: string }[]): Promise<boolean> {
    if (!this.db.pool) {
      if (codigos.some((c) => this.memoria.has(c.hash))) return false;
      const ahora = new Date().toISOString();
      for (const c of codigos) {
        this.memoria.set(c.hash, { ...c, lote, estado: 'libre', usuarioId: null, matricula: null, creadoEn: ahora, vendidoEn: null, activadoEn: null });
      }
      return true;
    }
    const cliente = await this.db.pool.connect();
    try {
      await cliente.query('BEGIN');
      const { rowCount } = await cliente.query(
        `INSERT INTO codigos_obd (hash, sufijo, lote)
         SELECT * FROM unnest($1::text[], $2::text[], $3::text[]) ON CONFLICT DO NOTHING`,
        [codigos.map((c) => c.hash), codigos.map((c) => c.sufijo), codigos.map(() => lote)],
      );
      if (rowCount !== codigos.length) {
        await cliente.query('ROLLBACK');
        return false;
      }
      await cliente.query('COMMIT');
      return true;
    } catch (e) {
      await cliente.query('ROLLBACK');
      throw e;
    } finally {
      cliente.release();
    }
  }

  async listar(lote?: string): Promise<CodigoVista[]> {
    if (!this.db.pool) {
      const filas = [...this.memoria.values()].filter((f) => !lote || f.lote === lote);
      const vistas = await Promise.all(
        filas.map(async (f) => ({
          sufijo: f.sufijo, lote: f.lote, estado: f.estado, matricula: f.matricula,
          cliente: f.usuarioId ? ((await this.usuarios.porId(f.usuarioId))?.nombre ?? null) : null,
          creadoEn: f.creadoEn, vendidoEn: f.vendidoEn, activadoEn: f.activadoEn,
        })),
      );
      return vistas.reverse();
    }
    const { rows } = await this.db.pool.query(
      `SELECT ${COLUMNAS} FROM codigos_obd c LEFT JOIN usuarios u ON u.id = c.usuario_id
       WHERE ($1::text IS NULL OR c.lote = $1) ORDER BY c.creado_en DESC, c.sufijo LIMIT 2000`,
      [lote ?? null],
    );
    return rows;
  }

  /** Pasa un código de uno de los estados `desde` a `a` (vendido o anulado). False si no estaba en ninguno. */
  async cambiarEstado(hash: string, desde: EstadoCodigo[], a: 'vendido' | 'anulado'): Promise<boolean> {
    if (!this.db.pool) {
      const f = this.memoria.get(hash);
      if (!f || !desde.includes(f.estado)) return false;
      f.estado = a;
      if (a === 'vendido') f.vendidoEn = new Date().toISOString();
      return true;
    }
    const { rowCount } = await this.db.pool.query(
      `UPDATE codigos_obd SET estado = $3, vendido_en = CASE WHEN $3 = 'vendido' THEN now() ELSE vendido_en END
       WHERE hash = $1 AND estado = ANY($2::text[])`,
      [hash, desde, a],
    );
    return rowCount === 1;
  }

  /**
   * Cliente nuevo: cuenta «cliente» + código activado con su matrícula, todo o nada.
   * El código se bloquea (FOR UPDATE) antes de mirar el correo, así dos altas con la misma caja
   * no pueden ganar las dos, y quien no tiene un código válido no averigua qué correos existen.
   */
  async alta(hash: string, matricula: string, d: DatosCliente): Promise<ResultadoAlta> {
    if (!this.db.pool) {
      const f = this.memoria.get(hash);
      if (!f || !esActivable(f.estado)) return { ok: false, motivo: 'codigo' };
      if (await this.usuarios.porEmail(d.email)) return { ok: false, motivo: 'email' };
      const u = await this.usuarios.crear({ email: d.email, nombre: d.nombre, perfil: 'cliente', clave: d.clave });
      Object.assign(f, { estado: 'activado', usuarioId: u.id, matricula, activadoEn: new Date().toISOString() });
      return { ok: true };
    }
    const claveHash = await cifrarClave(d.clave); // fuera de la transacción: scrypt tarda
    const cliente = await this.db.pool.connect();
    try {
      await cliente.query('BEGIN');
      const c = await cliente.query('SELECT estado FROM codigos_obd WHERE hash = $1 FOR UPDATE', [hash]);
      if (!c.rows[0] || !esActivable(c.rows[0].estado)) {
        await cliente.query('ROLLBACK');
        return { ok: false, motivo: 'codigo' };
      }
      const u = await cliente.query(
        `INSERT INTO usuarios (email, nombre, perfil, clave_hash, telefono, privacidad_aceptada_en)
         VALUES ($1, $2, 'cliente', $3, $4, now()) ON CONFLICT (email) DO NOTHING RETURNING id`,
        [d.email, d.nombre, claveHash, d.telefono],
      );
      if (!u.rows[0]) {
        await cliente.query('ROLLBACK');
        return { ok: false, motivo: 'email' };
      }
      await cliente.query(
        `UPDATE codigos_obd SET estado = 'activado', usuario_id = $2, matricula = $3, activado_en = now() WHERE hash = $1`,
        [hash, u.rows[0].id, matricula],
      );
      await cliente.query('COMMIT');
      return { ok: true };
    } catch (e) {
      await cliente.query('ROLLBACK');
      throw e;
    } finally {
      cliente.release();
    }
  }

  /** Solo modo sin base de datos: las cajas del usuario borrado quedan anuladas y sin sus datos. */
  olvidarUsuarioEnMemoria(usuarioId: string): void {
    for (const f of this.memoria.values()) {
      if (f.usuarioId === usuarioId) Object.assign(f, { estado: REGLAS.cuentas.estado_codigo_tras_borrar, usuarioId: null, matricula: null });
    }
  }

  /** Cliente con cuenta que activa otra caja (otro coche). Un solo UPDATE condicionado: no hace falta transacción. */
  async activar(hash: string, usuarioId: string, matricula: string): Promise<boolean> {
    if (!this.db.pool) {
      const f = this.memoria.get(hash);
      if (!f || !esActivable(f.estado)) return false;
      Object.assign(f, { estado: 'activado', usuarioId, matricula, activadoEn: new Date().toISOString() });
      return true;
    }
    const { rowCount } = await this.db.pool.query(
      `UPDATE codigos_obd SET estado = 'activado', usuario_id = $2, matricula = $3, activado_en = now()
       WHERE hash = $1 AND estado IN ('libre', 'vendido')`,
      [hash, usuarioId, matricula],
    );
    return rowCount === 1;
  }
}
