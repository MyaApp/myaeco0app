import type { Comprobacion, DtcExpediente } from '@mya/core';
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
  /** Cómo se propuso el sistema (descripción, centralita, prefijo), si viene de un importador. */
  reglaSistema?: string;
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
  /** Sistemas de la causa raíz confirmada: van primero en la ruta. */
  causaRaizSistemas?: string[];
  reglaDeOro: string;
  cascada: { origen: NodoCascada; via: NodoCascada[]; afectados: NodoCascada[]; independientes: NodoCascada[] };
  dtcs: DtcCaso[];
  fases: Fase[];
  presupuesto: {
    fuente: string;
    lineas: { tarea: string; descripcion: string; horas: number; importeEur: number }[];
    otrosImportes: { origen: string; totalConIvaEur: number }[];
  };
  plantilla: SistemaPlantilla[];
  lecturasAdicionales: LecturaAdicional[];
  modificaciones: { equipo: string; detalle: string; estado: string }[];
  pendientes: string[];
  fuentes: string[];
}

export interface SistemaPlantilla {
  sistema: string;
  fases: string[];
  componente: string;
  ubicacion: string;
  /** Aviso amarillo: qué pieza es, dónde medir y qué no hacer. */
  aviso: string | null;
  comprobaciones: Comprobacion[];
}

export interface LecturaAdicional {
  fecha: string;
  herramienta: string;
  vinLeido: string;
  vinEcu: string;
  estado: string;
  nota: string;
  dtcs: { codigo: string; descripcion: string; estadoLiteral: string | null }[];
  parametros: { nombre: string; valor: string }[];
}

/** Expedientes cargados desde datos/casos. Más adelante vendrán de la API. */
export const CASOS: Caso[] = [bmwE90 as Caso];

export function casoPorVin(vin: string): Caso | undefined {
  return CASOS.find((c) => c.vehiculo.vin === vin.toUpperCase());
}

/** Lo mínimo que necesita la plantilla del técnico (vale para expedientes y para informes importados). */
export interface CasoPlantilla {
  vehiculo: { vin: string; matricula: string; marca: string; modelo: string; km?: number | null };
  dtcs: DtcCaso[];
  plantilla: SistemaPlantilla[];
  fases: Fase[];
  causaRaizSistemas?: string[];
}
