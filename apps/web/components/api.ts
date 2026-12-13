'use client';

import { esPerfil, type InformeLaunch, type OrdenTrabajo, type PerfilId, type ProgresoOrden, type EstadoOrden } from '@mya/core';
import type { CasoPlantilla, DtcCaso, SistemaPlantilla } from './casos';
import { cerrarSesion, leerSesion } from './sesion';

export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';

/** Perfil del usuario con sesión (solo para pintar la pantalla; la API decide los permisos). */
export function perfilActual(): PerfilId {
  if (typeof window === 'undefined') return 'practicas';
  const p = leerSesion()?.usuario.perfil;
  return esPerfil(p) ? p : 'practicas';
}

/** Error de la API con su código HTTP y, si la regla lo dice, la lista de lo que falta. */
export class ErrorApi extends Error {
  constructor(
    message: string,
    readonly estado: number,
    readonly faltan: string[] = [],
  ) {
    super(message);
  }
}

/** Llama a la API con la sesión del usuario. El perfil lo decide la API a partir del usuario, no la web. */
export async function api<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const token = leerSesion()?.token;
  let r: Response;
  try {
    r = await fetch(`${API}${ruta}`, {
      ...init,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ErrorApi('Sin conexión con la API.', 0);
  }
  const j = (await r.json().catch(() => ({}))) as { message?: string | string[]; faltan?: string[] };
  if (r.status === 401 && !ruta.startsWith('/sesion/')) {
    await cerrarSesion(`/entrar?volver=${encodeURIComponent(location.pathname)}`);
  }
  if (!r.ok) {
    const m = Array.isArray(j.message) ? j.message.join(' ') : j.message;
    throw new ErrorApi(m ?? `Error ${r.status}`, r.status, j.faltan ?? []);
  }
  return j as T;
}

/** Orden tal como la devuelve la API, con progreso, bloqueos y lo que puede hacer el perfil. */
export type OrdenVista = OrdenTrabajo & {
  progreso: ProgresoOrden;
  bloqueos: Record<string, string | null>;
  puedePasarA: EstadoOrden[];
};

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
