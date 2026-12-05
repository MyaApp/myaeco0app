import { Injectable } from '@nestjs/common';
import { BaseDatosService } from '../base-datos/base-datos.service.js';

export interface Vehiculo {
  vin: string;
  matricula: string | null;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  /** Kilometraje en km. Si un informe trae millas, convertir antes y anotarlo. */
  km: number | null;
  organizacion: string | null;
  propietario: string | null;
  salud: number | null;
  verificado: boolean;
  creadoEn: string;
}

export type NuevoVehiculo = Omit<Vehiculo, 'salud' | 'verificado' | 'creadoEn'>;

const COLUMNAS =
  'vin, matricula, marca, modelo, anio, km, organizacion, propietario, salud, verificado, creado_en AS "creadoEn"';

@Injectable()
export class VehiculosRepositorio {
  private readonly memoria = new Map<string, Vehiculo>();

  constructor(private readonly db: BaseDatosService) {}

  async listar(filtro: { organizacion?: string; propietario?: string } = {}): Promise<Vehiculo[]> {
    if (!this.db.pool) {
      return [...this.memoria.values()].filter(
        (v) =>
          (!filtro.organizacion || v.organizacion === filtro.organizacion) &&
          (!filtro.propietario || v.propietario === filtro.propietario),
      );
    }
    const { rows } = await this.db.pool.query(
      `SELECT ${COLUMNAS} FROM vehiculos
       WHERE ($1::text IS NULL OR organizacion = $1) AND ($2::text IS NULL OR propietario = $2)
       ORDER BY creado_en DESC`,
      [filtro.organizacion ?? null, filtro.propietario ?? null],
    );
    return rows;
  }

  async buscar(vin: string): Promise<Vehiculo | null> {
    if (!this.db.pool) return this.memoria.get(vin) ?? null;
    const { rows } = await this.db.pool.query(`SELECT ${COLUMNAS} FROM vehiculos WHERE vin = $1`, [vin]);
    return rows[0] ?? null;
  }

  async crear(v: NuevoVehiculo): Promise<Vehiculo> {
    if (!this.db.pool) {
      const nuevo: Vehiculo = { ...v, salud: null, verificado: false, creadoEn: new Date().toISOString() };
      this.memoria.set(v.vin, nuevo);
      return nuevo;
    }
    const { rows } = await this.db.pool.query(
      `INSERT INTO vehiculos (vin, matricula, marca, modelo, anio, km, organizacion, propietario)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${COLUMNAS}`,
      [v.vin, v.matricula, v.marca, v.modelo, v.anio, v.km, v.organizacion, v.propietario],
    );
    return rows[0];
  }

  async marcarVerificado(vin: string): Promise<void> {
    if (!this.db.pool) {
      const v = this.memoria.get(vin);
      if (v) v.verificado = true;
      return;
    }
    await this.db.pool.query('UPDATE vehiculos SET verificado = true WHERE vin = $1', [vin]);
  }
}
