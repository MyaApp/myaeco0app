import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { RecursoTarea } from '@mya/core';
import { BaseDatosService } from '../base-datos/base-datos.service.js';

type DatosRecurso = Pick<RecursoTarea, 'tareaId' | 'tipo' | 'titulo' | 'url'>;

@Injectable()
export class RecursosTareaRepositorio {
  private readonly memoria = new Map<string, RecursoTarea>();

  constructor(private readonly db: BaseDatosService) {}

  async listar(tareaIds: string[]): Promise<RecursoTarea[]> {
    if (!this.db.pool) {
      return [...this.memoria.values()]
        .filter((r) => tareaIds.includes(r.tareaId))
        .sort((a, b) => a.tareaId.localeCompare(b.tareaId) || a.creadoEn.localeCompare(b.creadoEn));
    }
    const { rows } = await this.db.pool.query(
      `SELECT id, tarea_id AS "tareaId", tipo, titulo, url, creado_por AS "creadoPor", creado_en AS "creadoEn"
         FROM recursos_tarea WHERE tarea_id = ANY($1::text[]) ORDER BY tarea_id, creado_en`,
      [tareaIds],
    );
    return rows.map((r) => ({ ...r, creadoEn: new Date(r.creadoEn).toISOString() }));
  }

  async crear(datos: DatosRecurso, creadoPor: RecursoTarea['creadoPor']): Promise<RecursoTarea> {
    const recurso: RecursoTarea = { id: randomUUID(), ...datos, creadoPor, creadoEn: new Date().toISOString() };
    if (!this.db.pool) {
      this.memoria.set(recurso.id, recurso);
      return recurso;
    }
    const { rows } = await this.db.pool.query(
      `INSERT INTO recursos_tarea (id, tarea_id, tipo, titulo, url, creado_por)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, tarea_id AS "tareaId", tipo, titulo, url, creado_por AS "creadoPor", creado_en AS "creadoEn"`,
      [recurso.id, recurso.tareaId, recurso.tipo, recurso.titulo, recurso.url, recurso.creadoPor],
    );
    return { ...rows[0], creadoEn: new Date(rows[0].creadoEn).toISOString() };
  }

  async actualizar(id: string, datos: DatosRecurso): Promise<RecursoTarea | null> {
    if (!this.db.pool) {
      const actual = this.memoria.get(id);
      if (!actual) return null;
      const actualizado = { ...actual, ...datos };
      this.memoria.set(id, actualizado);
      return actualizado;
    }
    const { rows } = await this.db.pool.query(
      `UPDATE recursos_tarea SET tarea_id=$2, tipo=$3, titulo=$4, url=$5
        WHERE id=$1
        RETURNING id, tarea_id AS "tareaId", tipo, titulo, url, creado_por AS "creadoPor", creado_en AS "creadoEn"`,
      [id, datos.tareaId, datos.tipo, datos.titulo, datos.url],
    );
    return rows[0] ? { ...rows[0], creadoEn: new Date(rows[0].creadoEn).toISOString() } : null;
  }

  async eliminar(id: string): Promise<boolean> {
    if (!this.db.pool) return this.memoria.delete(id);
    const { rowCount } = await this.db.pool.query('DELETE FROM recursos_tarea WHERE id=$1', [id]);
    return (rowCount ?? 0) > 0;
  }
}
