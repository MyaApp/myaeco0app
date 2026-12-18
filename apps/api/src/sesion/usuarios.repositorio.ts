import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { esPerfil, type PerfilId } from '@mya/core';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import { cifrarClave } from './claves.js';

export interface Usuario {
  id: string;
  email: string;
  nombre: string;
  perfil: PerfilId;
  claveHash: string;
  activo: boolean;
}

const COLUMNAS = 'id::text AS id, email, nombre, perfil, clave_hash AS "claveHash", activo';

@Injectable()
export class UsuariosRepositorio implements OnApplicationBootstrap {
  private readonly logger = new Logger('Usuarios');
  private readonly memoria = new Map<string, Usuario>();
  private ultimoId = 0;

  constructor(private readonly db: BaseDatosService) {}

  /**
   * Primer arranque: si no hay ningún usuario y existen ADMIN_EMAIL y ADMIN_CLAVE,
   * crea el usuario CEO. Así se entra la primera vez sin tocar la base de datos.
   */
  async onApplicationBootstrap() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const clave = process.env.ADMIN_CLAVE;
    if (!email || !clave) return;
    if ((await this.contar()) > 0) return;
    await this.crear({ email, nombre: process.env.ADMIN_NOMBRE?.trim() || 'Dirección', perfil: 'ceo', clave });
    this.logger.log('Creado el primer usuario (CEO) desde ADMIN_EMAIL.');
  }

  async contar(): Promise<number> {
    if (!this.db.pool) return this.memoria.size;
    const { rows } = await this.db.pool.query('SELECT count(*)::int AS n FROM usuarios');
    return rows[0].n;
  }

  async porEmail(email: string): Promise<Usuario | null> {
    const e = email.trim().toLowerCase();
    if (!this.db.pool) return [...this.memoria.values()].find((u) => u.email === e) ?? null;
    const { rows } = await this.db.pool.query(`SELECT ${COLUMNAS} FROM usuarios WHERE email = $1`, [e]);
    return rows[0] ?? null;
  }

  async porId(id: string): Promise<Usuario | null> {
    if (!this.db.pool) return this.memoria.get(id) ?? null;
    if (!/^\d+$/.test(id)) return null;
    const { rows } = await this.db.pool.query(`SELECT ${COLUMNAS} FROM usuarios WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }

  /** Solo modo sin base de datos: con Postgres el borrado va en la transacción de CuentaService. */
  olvidarEnMemoria(id: string): void {
    this.memoria.delete(id);
  }

  async crear(d: { email: string; nombre: string; perfil: PerfilId; clave: string }): Promise<Usuario> {
    if (!esPerfil(d.perfil)) throw new Error(`Perfil no válido: ${d.perfil}`);
    const email = d.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Correo no válido.');
    const claveHash = await cifrarClave(d.clave);
    if (!this.db.pool) {
      // Contador propio y no size + 1: tras borrar una cuenta, size baja y se repetiría un id.
      const u: Usuario = { id: String(++this.ultimoId), email, nombre: d.nombre, perfil: d.perfil, claveHash, activo: true };
      this.memoria.set(u.id, u);
      return u;
    }
    const { rows } = await this.db.pool.query(
      `INSERT INTO usuarios (email, nombre, perfil, clave_hash) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNAS}`,
      [email, d.nombre, d.perfil, claveHash],
    );
    return rows[0];
  }
}
