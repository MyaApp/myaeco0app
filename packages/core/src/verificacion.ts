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

/** Seguridad eléctrica (canon §6): sin estas dos medidas no se programa ni codifica. */
export function comprobarTension(reposoV?: number, marchaV?: number): {
  apto: boolean;
  reposo: EstadoTension;
  marcha: EstadoTension;
} {
  const s = reglas.seguridad_electrica;
  const reposo: EstadoTension =
    reposoV === undefined ? 'sin_medida' : reposoV < s.reposo_min_v ? 'bajo' : reposoV > s.reposo_max_v ? 'alto' : 'ok';
  const marcha: EstadoTension =
    marchaV === undefined
      ? 'sin_medida'
      : marchaV > s.sobretension_regulador_v
        ? 'sobretension'
        : marchaV >= s.marcha_max_v
          ? 'alto'
          : 'ok';
  return { apto: reposo === 'ok' && marcha === 'ok', reposo, marcha };
}

/** Validación básica de VIN (17 caracteres, sin I, O ni Q). */
export function vinValido(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin.trim().toUpperCase());
}
