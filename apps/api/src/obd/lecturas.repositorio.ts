import { Injectable } from '@nestjs/common';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import { UsuariosRepositorio } from '../sesion/usuarios.repositorio.js';

export interface NuevaLectura {
  usuarioId: string;
  id: string;
  matricula: string | null;
  vin: string | null;
  nivel: string;
  capturada: string;
  paquete: unknown;
}

export interface LecturaVista {
  id: string;
  matricula: string | null;
  vin: string | null;
  nivel: string;
  capturada: string;
  recibida: string;
  usuario: string;
  paquete: unknown;
}

@Injectable()
export class LecturasRepositorio {
  private readonly memoria = new Map<string, NuevaLectura & { recibida: string }>();

  constructor(
    private readonly db: BaseDatosService,
    private readonly usuarios: UsuariosRepositorio,
  ) {}

  /** Solo modo sin base de datos: borra las lecturas del usuario. */
  olvidarUsuarioEnMemoria(usuarioId: string): void {
    for (const [clave, l] of this.memoria) if (l.usuarioId === usuarioId) this.memoria.delete(clave);
  }

  /** Devuelve true si es nueva; false si esa lectura de ese usuario ya estaba (reenvío). */
  async guardar(l: NuevaLectura): Promise<boolean> {
    if (!this.db.pool) {
      const clave = `${l.usuarioId}|${l.id}`;
      if (this.memoria.has(clave)) return false;
      this.memoria.set(clave, { ...l, recibida: new Date().toISOString() });
      return true;
    }
    const { rowCount } = await this.db.pool.query(
      `INSERT INTO lecturas_obd (usuario_id, id, matricula, vin, nivel, capturada, paquete)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb) ON CONFLICT (usuario_id, id) DO NOTHING`,
      [l.usuarioId, l.id, l.matricula, l.vin, l.nivel, l.capturada, JSON.stringify(l.paquete)],
    );
    return rowCount === 1;
  }

  /** Las 100 más recientes; `usuarioId` limita a las de un cliente. */
  async listar(f: { usuarioId?: string; matricula?: string }): Promise<LecturaVista[]> {
    if (!this.db.pool) {
      const filas = [...this.memoria.values()]
        .filter((l) => (!f.usuarioId || l.usuarioId === f.usuarioId) && (!f.matricula || l.matricula === f.matricula))
        .sort((a, b) => b.recibida.localeCompare(a.recibida))
        .slice(0, 100);
      return Promise.all(
        filas.map(async (l) => ({
          id: l.id, matricula: l.matricula, vin: l.vin, nivel: l.nivel, capturada: l.capturada, recibida: l.recibida,
          usuario: (await this.usuarios.porId(l.usuarioId))?.nombre ?? '', paquete: l.paquete,
        })),
      );
    }
    const { rows } = await this.db.pool.query(
      `SELECT l.id, l.matricula, l.vin, l.nivel, l.capturada, l.recibida, u.nombre AS usuario, l.paquete
       FROM lecturas_obd l JOIN usuarios u ON u.id = l.usuario_id
       WHERE ($1::bigint IS NULL OR l.usuario_id = $1) AND ($2::text IS NULL OR l.matricula = $2)
       ORDER BY l.recibida DESC LIMIT 100`,
      [f.usuarioId ?? null, f.matricula ?? null],
    );
    return rows;
  }
}
