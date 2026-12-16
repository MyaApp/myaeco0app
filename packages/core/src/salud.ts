import { REGLAS as reglas } from './mya-rules.js';

export type EstadoDtc = 'activo' | 'intermitente' | 'historico';
export type Categoria = 'seguridad' | 'motor' | 'otro';
export type Semaforo = 'verde' | 'ambar' | 'rojo';

export interface Dtc {
  /** Código exacto tal como sale en el informe Launch, p. ej. «5DF7». Nunca inventado. */
  codigo: string;
  /** Sistema causante según la jerarquía v3.2 (no la ECU que avisa). */
  sistema: string;
  estado: EstadoDtc;
  /** Si no se indica, se deduce del sistema con `categoria_por_sistema`. */
  categoria?: Categoria;
}

export interface EntradaSalud {
  dtcs: Dtc[];
  /** Penalización de mantenimiento ya calculada por el taller (puntos). */
  penalizacionMantenimiento?: number;
  /** Penalización por antigüedad (puntos). */
  penalizacionAntiguedad?: number;
  noArranca?: boolean;
}

export interface ResultadoSalud {
  puntuacion: number;
  semaforo: Semaforo;
  correctivo: number;
  mantenimiento: number;
  antiguedad: number;
  topeAplicado: 'no_arranca' | 'fallo_seguridad_activo' | null;
  /** Códigos descartados por superar el máximo de 3 por subsistema. */
  descartados: string[];
  modelo: string;
}

const S = reglas.salud;
const CATEGORIAS = reglas.categoria_por_sistema as Record<string, Categoria>;

export function categoriaDe(dtc: Dtc): Categoria {
  return dtc.categoria ?? CATEGORIAS[dtc.sistema] ?? 'otro';
}

export function semaforoDe(puntuacion: number): Semaforo {
  if (puntuacion >= S.semaforo.verde_desde) return 'verde';
  if (puntuacion >= S.semaforo.ambar_desde) return 'ambar';
  return 'rojo';
}

/**
 * SOLO PARA VALIDAR LA FÓRMULA. No se muestra al cliente ni al taller mientras
 * `REGLAS.salud.formula.estado` no sea «aprobada»: usa `evaluarSalud`.
 *
 * MYA-HS v1: 100 − correctivo − mantenimiento − antigüedad, mínimo 5.
 * Pesos: seguridad 15, motor 10, resto 5 · activo ×1, intermitente ×0,5, histórico ×0.
 * Máximo 3 códigos por subsistema (se cuentan los de mayor penalización).
 * Topes: no arranca → máx. 39; fallo de seguridad activo → máx. 69.
 */
export function calcularSalud(entrada: EntradaSalud): ResultadoSalud {
  const porSistema = new Map<string, Array<{ dtc: Dtc; puntos: number }>>();
  for (const dtc of entrada.dtcs) {
    const puntos = S.pesos[categoriaDe(dtc)] * S.factor_estado[dtc.estado];
    const lista = porSistema.get(dtc.sistema) ?? [];
    lista.push({ dtc, puntos });
    porSistema.set(dtc.sistema, lista);
  }

  let correctivo = 0;
  const descartados: string[] = [];
  for (const lista of porSistema.values()) {
    lista.sort((a, b) => b.puntos - a.puntos);
    lista.forEach((item, i) => {
      if (i < S.max_codigos_por_subsistema) correctivo += item.puntos;
      else descartados.push(item.dtc.codigo);
    });
  }

  const mantenimiento = Math.max(0, entrada.penalizacionMantenimiento ?? 0);
  const antiguedad = Math.max(0, entrada.penalizacionAntiguedad ?? 0);
  let puntuacion = Math.max(S.minimo, S.base - correctivo - mantenimiento - antiguedad);

  let topeAplicado: ResultadoSalud['topeAplicado'] = null;
  const falloSeguridadActivo = entrada.dtcs.some((d) => d.estado === 'activo' && categoriaDe(d) === 'seguridad');
  if (falloSeguridadActivo && puntuacion > S.tope_fallo_seguridad_activo) {
    puntuacion = S.tope_fallo_seguridad_activo;
    topeAplicado = 'fallo_seguridad_activo';
  }
  if (entrada.noArranca && puntuacion > S.tope_no_arranca) {
    puntuacion = S.tope_no_arranca;
    topeAplicado = 'no_arranca';
  }

  puntuacion = Math.round(puntuacion * 10) / 10;
  return {
    puntuacion,
    semaforo: semaforoDe(puntuacion),
    correctivo,
    mantenimiento,
    antiguedad,
    topeAplicado,
    descartados,
    modelo: S.modelo,
  };
}

/** Estado tal como se puede conocer en un expediente: puede faltar en el informe. */
export type EstadoDtcExpediente = EstadoDtc | 'sin_estado';

export interface DtcExpediente extends Omit<Dtc, 'estado'> {
  estado: EstadoDtcExpediente;
}

export type EvaluacionSalud =
  | { calculable: true; resultado: ResultadoSalud }
  | { calculable: false; sinEstado: string[]; motivo: string };

/**
 * Calcula MYA-HS v1 solo si todos los DTC tienen estado (activo, intermitente o histórico).
 * Si falta alguno, no se inventa: devuelve qué códigos hay que volver a leer.
 * Uso interno de validación: no comprueba si la fórmula está aprobada (eso lo hace `evaluarSalud`).
 */
export function evaluarSaludExpediente(entrada: Omit<EntradaSalud, 'dtcs'> & { dtcs: DtcExpediente[] }): EvaluacionSalud {
  const sinEstado = entrada.dtcs.filter((d) => d.estado === 'sin_estado').map((d) => d.codigo);
  if (sinEstado.length > 0) {
    return {
      calculable: false,
      sinEstado,
      motivo: `Faltan ${sinEstado.length} DTC sin estado presente/histórico en el informe: hay que volver a leerlos con Launch.`,
    };
  }
  return { calculable: true, resultado: calcularSalud({ ...entrada, dtcs: entrada.dtcs as Dtc[] }) };
}

/* ── Prompts maestros v2.1: seguridad, prioridad y puntuación por separado ─── */

export type EstadoScoreSalud = 'formula_not_validated' | 'faltan_estados' | 'calculado';

export interface SaludVehiculo {
  /** null mientras la fórmula no esté aprobada o falten estados de DTC. */
  healthScore: number | null;
  healthScoreStatus: EstadoScoreSalud;
  /** Solo con fórmula aprobada; si no, null (no se pintan bandas). */
  semaforo: Semaforo | null;
  modelo: string;
  /** DTC activos o intermitentes de frenos, dirección o airbag: se avisan primero, haya o no score. */
  safetyFlags: string[];
  /** Prioridad de revisión: alta si hay indicio de seguridad o el coche no arranca. No es un score. */
  prioridadRevision: 'alta' | 'normal';
  /** Códigos sin estado presente/histórico en el informe. */
  sinEstado: string[];
  motivo: string | null;
}

export function formulaSaludAprobada(): boolean {
  const f = S.formula;
  return f.estado === 'aprobada' && !!f.aprobada_por && !!f.fecha_aprobacion;
}

/**
 * Lo que se enseña de la salud de un vehículo. Separa riesgo de seguridad, prioridad de revisión
 * y puntuación. La puntuación solo existe si la fórmula está aprobada y versionada en mya-rules.
 */
export function evaluarSalud(
  entrada: Omit<EntradaSalud, 'dtcs'> & { dtcs: DtcExpediente[] },
  aprobada: boolean = formulaSaludAprobada(),
): SaludVehiculo {
  const safetyFlags = entrada.dtcs
    .filter((d) => (d.estado === 'activo' || d.estado === 'intermitente') && categoriaDe(d as Dtc) === 'seguridad')
    .map((d) => `${d.codigo} · ${d.sistema} (${d.estado})`);
  const sinEstado = entrada.dtcs.filter((d) => d.estado === 'sin_estado').map((d) => d.codigo);
  const base = {
    modelo: S.modelo,
    safetyFlags,
    prioridadRevision: (safetyFlags.length || entrada.noArranca ? 'alta' : 'normal') as SaludVehiculo['prioridadRevision'],
    sinEstado,
  };
  if (!aprobada) {
    return {
      ...base,
      healthScore: null,
      healthScoreStatus: 'formula_not_validated',
      semaforo: null,
      motivo: `${S.modelo} no está validada ni aprobada: el Score de Salud no se calcula (N/D).`,
    };
  }
  const ev = evaluarSaludExpediente(entrada);
  if (!ev.calculable) return { ...base, healthScore: null, healthScoreStatus: 'faltan_estados', semaforo: null, motivo: ev.motivo };
  return { ...base, healthScore: ev.resultado.puntuacion, healthScoreStatus: 'calculado', semaforo: ev.resultado.semaforo, motivo: null };
}
