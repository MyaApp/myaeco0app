'use client';

import type { InformeLaunch } from '@mya/core';
import type { CasoPlantilla, DtcCaso, SistemaPlantilla } from './casos';
import { cerrarSesion, leerSesion } from './sesion';

export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/** Llama a la API con la sesión del usuario. El perfil lo decide la API a partir del usuario, no la web. */
export async function api<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const token = leerSesion()?.token;
  const r = await fetch(`${API}${ruta}`, {
    ...init,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !ruta.startsWith('/sesion/')) {
    await cerrarSesion(`/entrar?volver=${encodeURIComponent(location.pathname)}`);
  }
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
