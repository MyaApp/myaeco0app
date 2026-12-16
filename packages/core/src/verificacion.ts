import { REGLAS as reglas } from './mya-rules.js';

export interface Expediente {
  /** `fase` es la del informe guardado (pre/post/diagnostico); si viene, tiene que cuadrar. */
  informeLaunchPre?: { id: string; vin: string; fase?: string } | null;
  informeLaunchPost?: { id: string; vin: string; fase?: string } | null;
  fotos: string[];
  vin: string;
}

export interface ResultadoVerificacion {
  verificado: boolean;
  faltan: string[];
}

/**
 * Ningún vehículo se marca «Verificado» sin informe Launch antes y después
 * y las 6 fotos obligatorias, y con el VIN coincidente en ambos informes.
 */
export function comprobarVerificacion(e: Expediente): ResultadoVerificacion {
  const faltan: string[] = [];
  const v = reglas.verificacion;
  if (v.requiere_informe_launch_pre && !e.informeLaunchPre) faltan.push('Informe Launch previo a la reparación');
  if (v.requiere_informe_launch_post && !e.informeLaunchPost) faltan.push('Informe Launch posterior a la reparación');
  if (e.fotos.length < v.fotos_obligatorias) {
    faltan.push(`Fotos obligatorias: ${e.fotos.length}/${v.fotos_obligatorias}`);
  }
  for (const [nombre, inf, fase] of [['previo', e.informeLaunchPre, 'pre'], ['posterior', e.informeLaunchPost, 'post']] as const) {
    if (inf && (inf.vin ?? '').toUpperCase() !== e.vin.toUpperCase()) {
      faltan.push(`El VIN del informe ${nombre} (${inf.vin || 'sin VIN'}) no coincide con el del vehículo`);
    }
    if (inf?.fase !== undefined && inf.fase !== fase) {
      faltan.push(`El informe ${inf.id} no es un informe Launch ${nombre} a la reparación (es «${inf.fase}»)`);
    }
  }
  if (e.informeLaunchPre && e.informeLaunchPost && e.informeLaunchPre.id === e.informeLaunchPost.id) {
    faltan.push('El informe Launch previo y el posterior son el mismo: hace falta uno antes y otro después');
  }
  return { verificado: faltan.length === 0, faltan };
}

export type EstadoTension = 'ok' | 'bajo' | 'alto' | 'sobretension' | 'sin_medida';

/** Especificación del fabricante para ESTE vehículo: sin fuente no cuenta. */
export interface EspecTension {
  reposoMinV: number;
  reposoMaxV: number;
  marchaMaxV: number;
  /** Documento OEM, edición o sistema (ISTA, ElsaWin, Autodata…). Obligatoria. */
  fuente: string;
}

export function especTensionValida(e?: EspecTension | null): e is EspecTension {
  return (
    !!e &&
    !!e.fuente?.trim() &&
    [e.reposoMinV, e.reposoMaxV, e.marchaMaxV].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0) &&
    e.reposoMinV < e.reposoMaxV
  );
}

export interface ResultadoTension {
  /** Solo true con especificación OEM válida y las dos medidas conformes a ella. */
  apto: boolean;
  reposo: EstadoTension;
  marcha: EstadoTension;
  /** «oem» si se comparó con la especificación del vehículo; «orientativa» si con los valores genéricos. */
  referencia: 'oem' | 'orientativa';
  motivo: string | null;
}

/**
 * Puerta de seguridad eléctrica (v2.1): la medida real se compara con la especificación aplicable
 * a ese vehículo. Los valores genéricos de mya-rules solo orientan: sin especificación OEM no hay «apto».
 */
export function comprobarTension(reposoV?: number, marchaV?: number, espec?: EspecTension | null): ResultadoTension {
  const s = reglas.seguridad_electrica;
  const oem = especTensionValida(espec);
  const lim = oem
    ? { min: espec.reposoMinV, max: espec.reposoMaxV, marcha: espec.marchaMaxV }
    : { min: s.reposo_min_v, max: s.reposo_max_v, marcha: s.marcha_max_v };
  const reposo: EstadoTension =
    reposoV === undefined ? 'sin_medida' : reposoV < lim.min ? 'bajo' : reposoV > lim.max ? 'alto' : 'ok';
  const marcha: EstadoTension =
    marchaV === undefined
      ? 'sin_medida'
      : marchaV > s.sobretension_regulador_v
        ? 'sobretension'
        : marchaV >= lim.marcha
          ? 'alto'
          : 'ok';
  const conforme = reposo === 'ok' && marcha === 'ok';
  return {
    apto: oem && conforme,
    reposo,
    marcha,
    referencia: oem ? 'oem' : 'orientativa',
    motivo: oem ? null : 'Falta la especificación del fabricante para este vehículo (con fuente): los valores mostrados son orientativos.',
  };
}

/* ── Quality Gate v2.1: DTC objetivo antes / después ─── */

export type ResultadoDtcObjetivo = 'resuelto' | 'persistente' | 'historico' | 'no_verificable';

export interface DtcLeido {
  codigo: string;
  /** Estado del informe normalizado; «sin_estado» si el informe no lo da. */
  estado: 'activo' | 'intermitente' | 'historico' | 'sin_estado';
}

export interface ComparacionDtc {
  objetivo: { codigo: string; antes: DtcLeido['estado'] | null; despues: DtcLeido['estado'] | null; resultado: ResultadoDtcObjetivo }[];
  /** Códigos del informe posterior que no estaban en el previo: hay que explicarlos (un informe no tiene que estar vacío). */
  nuevos: string[];
  /** pass solo si todos los objetivo están resueltos (o en histórico) y no hay nuevos sin explicar. */
  estado: 'pass' | 'blocked' | 'pending';
}

/**
 * Compara los DTC que la reparación debía resolver entre el pre-scan y el post-scan.
 * `explicados` son códigos nuevos ajenos a la operación que el técnico ya ha justificado.
 */
export function compararDtcObjetivo(
  objetivo: string[],
  pre: DtcLeido[],
  post: DtcLeido[] | null,
  explicados: string[] = [],
): ComparacionDtc {
  const up = (c: string) => c.trim().toUpperCase();
  const buscar = (lista: DtcLeido[] | null, c: string) => lista?.find((d) => up(d.codigo) === up(c))?.estado ?? null;
  const filas = objetivo.map((codigo) => {
    const antes = buscar(pre, codigo);
    const despues = buscar(post, codigo);
    let resultado: ResultadoDtcObjetivo;
    if (post === null || despues === 'sin_estado') resultado = 'no_verificable';
    else if (despues === null) resultado = 'resuelto';
    else if (despues === 'historico') resultado = 'historico';
    else resultado = 'persistente';
    return { codigo, antes, despues, resultado };
  });
  const enPre = new Set(pre.map((d) => up(d.codigo)));
  const ok = new Set(explicados.map(up));
  const nuevos = (post ?? []).map((d) => up(d.codigo)).filter((c) => !enPre.has(c) && !ok.has(c));
  const estado: ComparacionDtc['estado'] = filas.some((f) => f.resultado === 'persistente')
    ? 'blocked'
    : filas.some((f) => f.resultado === 'no_verificable') || nuevos.length
      ? 'pending'
      : 'pass';
  return { objetivo: filas, nuevos: [...new Set(nuevos)], estado };
}

/** Validación básica de VIN (17 caracteres, sin I, O ni Q). */
export function vinValido(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin.trim().toUpperCase());
}
