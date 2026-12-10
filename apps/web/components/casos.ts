import type { DtcExpediente } from '@mya/core';
import bmwE90 from '../../../datos/casos/bmw-e90-3833dxh.json';

export interface NodoCascada {
  nombre: string;
  detalle: string;
  ubicacion: string;
  dtcs: string[];
  fase: string;
}

export interface Fase {
  id: string;
  titulo: string;
  objetivo: string;
  componente: string;
  ubicacion: string;
  herramientas: string[];
  pasos: string[];
  criterio: string;
  dtcs: string[];
  requiere: string[];
  requiereTension: boolean;
  horas: number | null;
}

export interface DtcCaso extends DtcExpediente {
  ecu: string | null;
  descripcion: string;
  sistemaConfirmado: boolean;
  estadoLiteral: string | null;
  fase: string;
}

export interface Caso {
  id: string;
  vehiculo: {
    vin: string;
    matricula: string;
    marca: string;
    modelo: string;
    motor: string;
    kmInforme: number;
    unidadInforme: 'km' | 'millas';
    km: number;
    notaKm: string;
  };
  informePre: { id: string; vin: string; equipo: string; fecha: string } | null;
  informePost: { id: string; vin: string; equipo: string; fecha: string } | null;
  fotos: string[];
  saludDocumentada: { valor: number; objetivoInforme: number; nota: string };
  causaRaiz: string;
  reglaDeOro: string;
  cascada: { origen: NodoCascada; via: NodoCascada[]; afectados: NodoCascada[]; independientes: NodoCascada[] };
  dtcs: DtcCaso[];
  fases: Fase[];
  presupuesto: {
    fuente: string;
    lineas: { tarea: string; descripcion: string; horas: number; importeEur: number }[];
    otrosImportes: { origen: string; totalConIvaEur: number }[];
  };
  pendientes: string[];
  fuentes: string[];
}

/** Expedientes cargados desde datos/casos. Más adelante vendrán de la API. */
export const CASOS: Caso[] = [bmwE90 as Caso];

export function casoPorVin(vin: string): Caso | undefined {
  return CASOS.find((c) => c.vehiculo.vin === vin.toUpperCase());
}
