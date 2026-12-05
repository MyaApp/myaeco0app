import { REGLAS as reglas } from './mya-rules.js';

export interface Expediente {
  informeLaunchPre?: { id: string; vin: string } | null;
  informeLaunchPost?: { id: string; vin: string } | null;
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
  for (const [nombre, inf] of [['previo', e.informeLaunchPre], ['posterior', e.informeLaunchPost]] as const) {
    if (inf && inf.vin.toUpperCase() !== e.vin.toUpperCase()) {
      faltan.push(`El VIN del informe ${nombre} (${inf.vin}) no coincide con el del vehículo`);
    }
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
