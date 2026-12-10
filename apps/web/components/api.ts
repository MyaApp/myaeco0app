'use client';

import type { InformeLaunch } from '@mya/core';
import type { CasoPlantilla, DtcCaso, SistemaPlantilla } from './casos';

export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/**
 * ⚠️ Provisional: el perfil viaja en una cabecera hasta que haya inicio de sesión real.
 */
const PERFIL = 'practicas';

export async function api<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${ruta}`, { ...init, headers: { 'x-mya-perfil': PERFIL, ...(init.headers ?? {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { message?: string }).message ?? `Error ${r.status}`);
  return j as T;
}

export interface ResumenInforme {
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
  vehiculoMatch: 'ok' | 'nuevo' | 'pendiente';
  origen: string;
  importadoEn: string;
  avisos: string[];
}

export interface EstadoLaunch {
  driveConfigurado: boolean;
  ultimaRevision: string | null;
  siguienteRevision: string | null;
  ultimoError: string | null;
  cadaMinutos: number;
}

export type InformeImportado = InformeLaunch & {
  id: string;
  vehiculoMatch: 'ok' | 'nuevo' | 'pendiente';
  nombreArchivo: string;
};

/**
 * Plantilla para un informe recién importado: una comprobación por DTC, sin rangos
 * (no hay valores documentados todavía) — el técnico confirma cada código con una medida o prueba.
 */
export function casoDesdeInforme(i: InformeImportado): CasoPlantilla {
  const dtcs: DtcCaso[] = i.dtcs.map((d) => ({ ...d, sistemaConfirmado: false, fase: '' }));
  const sistemas = [...new Set(dtcs.map((d) => d.sistema))];
  const plantilla: SistemaPlantilla[] = sistemas.map((s) => {
    const suyos = dtcs.filter((d) => d.sistema === s);
    const ecus = [...new Set(suyos.map((d) => d.ecu).filter(Boolean))];
    return {
      sistema: s,
      fases: [],
      componente: ecus.length ? `Avisos de ${ecus.join(', ')}` : 'Por identificar',
      ubicacion: '[PENDIENTE] según documentación del fabricante',
      aviso:
        i.vehiculoMatch === 'pendiente'
          ? 'Informe sin unir al vehículo (VIN o matrícula sin confirmar). Comprueba el VIN en el coche antes de reparar.'
          : 'Un código es una pista, no una sentencia: confirma cada uno con una medida antes de cambiar nada.',
      comprobaciones: suyos.map((d, k) => ({
        id: `dtc-${k}-${d.codigo}`,
        texto: `Confirmar ${d.codigo}${d.ecu ? ` (${d.ecu})` : ''}: ${d.descripcion || 'sin descripción en el informe'}`,
        tipo: 'check' as const,
        fuente: `Launch ${i.tipo}${d.estadoLiteral ? ` · ${d.estadoLiteral}` : ''} · sistema por ${d.reglaSistema}`,
      })),
    };
  });
  return {
    vehiculo: {
      vin: i.vin ?? '',
      matricula: i.matricula ?? 'Sin matrícula',
      marca: i.marca ?? '',
      modelo: i.modelo ?? '',
      km: i.km,
    },
    dtcs,
    plantilla,
    fases: [],
    causaRaizSistemas: [],
  };
}
