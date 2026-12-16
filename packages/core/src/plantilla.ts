import { REGLAS as reglas } from './mya-rules.js';
import type { EstadoDtcExpediente } from './salud.js';

/* ── Comprobaciones ───────────────────────────────────── */

export interface Comprobacion {
  id: string;
  texto: string;
  /** 'medida' pide un número; 'check' se marca OK o FALLA. */
  tipo: 'medida' | 'check';
  unidad?: string;
  /** Rango solo si viene de una fuente documentada. Sin rango no se juzga. */
  min?: number;
  max?: number;
  /**
   * v2.1: el rango es genérico (canon), no la especificación del fabricante para este vehículo.
   * Orienta al técnico, pero no abre puertas de seguridad.
   */
  orientativo?: boolean;
  /** De dónde sale el rango o el procedimiento (fabricante, informe, canon). */
  fuente?: string;
}

export type ResultadoMedida = 'en_rango' | 'fuera' | 'sin_rango' | 'sin_medida';

/** EN RANGO / FUERA al momento. Sin rango documentado no se inventa uno. */
export function evaluarMedida(c: Pick<Comprobacion, 'min' | 'max'>, valor: number | undefined | null): ResultadoMedida {
  if (valor === undefined || valor === null || Number.isNaN(valor)) return 'sin_medida';
  if (c.min === undefined && c.max === undefined) return 'sin_rango';
  if (c.min !== undefined && valor < c.min) return 'fuera';
  if (c.max !== undefined && valor > c.max) return 'fuera';
  return 'en_rango';
}

/* ── Ruta de sistemas ─────────────────────────────────── */

const PRIORIDAD_NO_ARRANCA = ['Inmovilizador', 'Encendido', 'Batería', 'Combustible'];

/**
 * Ordena los sistemas a revisar: primero los que tienen avisos, del más grave al menos grave
 * (activos > sin estado > intermitentes > históricos), y a igualdad por la jerarquía v3.2.
 * Si el coche no arranca, van delante inmovilizador, encendido, batería y combustible.
 * Si hay causa raíz confirmada, sus sistemas van antes que todo lo demás.
 */
export function ordenarRuta(
  sistemas: string[],
  dtcs: { sistema: string; estado: EstadoDtcExpediente }[],
  opciones: { noArranca?: boolean; causaRaiz?: string[] } = {},
): string[] {
  const peso = { activo: 1000, sin_estado: 100, intermitente: 10, historico: 1 } as const;
  const gravedad = (s: string) => dtcs.filter((d) => d.sistema === s).reduce((t, d) => t + peso[d.estado], 0);
  const jer = (s: string) => {
    const i = (reglas.jerarquia_sistemas as readonly string[]).indexOf(s);
    return i === -1 ? 999 : i;
  };
  // Los sistemas de la causa raíz confirmada van siempre delante (regla de oro: primero el origen).
  const causa = opciones.causaRaiz ?? [];
  const urgente = (s: string) => {
    const c = causa.indexOf(s);
    if (c !== -1) return c;
    const i = opciones.noArranca ? PRIORIDAD_NO_ARRANCA.indexOf(s) : -1;
    return i === -1 ? 99 : causa.length + i;
  };
  return [...new Set(sistemas)].sort((a, b) => urgente(a) - urgente(b) || gravedad(b) - gravedad(a) || jer(a) - jer(b));
}

/* ── Plan MYA: comprobar → reparar → verificar ────────── */

export type FasePlan = 'comprobar' | 'reparar' | 'verificar';

export interface RegistroSistema {
  /** Valores medidos por id de comprobación. */
  medidas: Record<string, number | undefined>;
  /** Checks por id: 'ok' o 'falla'. */
  checks: Record<string, 'ok' | 'falla' | undefined>;
  /** Se queda en true en cuanto una medida o check confirma la avería, aunque luego se vuelva a medir en rango. */
  confirmada?: boolean;
  piezaMontada?: boolean;
  launchSinActivos?: boolean;
}

export interface EstadoPlan {
  /** Fase más avanzada a la que se puede llegar ahora. */
  faseMaxima: FasePlan;
  averiaConfirmada: boolean;
  terminado: boolean;
  /** Qué falta para pasar la siguiente puerta. */
  puerta: string | null;
  fueraDeRango: string[];
}

/**
 * Puertas de la guía del técnico:
 * 1 → 2: hay una medida o comprobación que confirma la avería (FUERA o FALLA).
 * 2 → 3: la pieza está montada y, si hace falta, emparejada.
 * Fin: cero fallos activos en Launch y ninguna medida fuera de rango.
 */
export function estadoPlan(comprobaciones: Comprobacion[], r: RegistroSistema): EstadoPlan {
  const fueraDeRango = comprobaciones
    .filter((c) => c.tipo === 'medida' && evaluarMedida(c, r.medidas[c.id]) === 'fuera')
    .map((c) => c.id);
  const fallas = comprobaciones.filter((c) => c.tipo === 'check' && r.checks[c.id] === 'falla').map((c) => c.id);
  const averiaConfirmada = !!r.confirmada || fueraDeRango.length > 0 || fallas.length > 0;

  // Sin avería confirmada no se avanza, aunque alguien marque la pieza como montada.
  if (!averiaConfirmada) {
    return {
      faseMaxima: 'comprobar',
      averiaConfirmada,
      terminado: false,
      puerta: 'Falta una medida FUERA de rango o una comprobación con FALLA que confirme la avería.',
      fueraDeRango,
    };
  }
  if (!r.piezaMontada) {
    return { faseMaxima: 'reparar', averiaConfirmada, terminado: false, puerta: 'Falta marcar la pieza como montada (y emparejada si hace falta).', fueraDeRango };
  }
  const pendientes: string[] = [];
  if (!r.launchSinActivos) pendientes.push('pasar el Launch y confirmar cero fallos activos');
  if (fueraDeRango.length) pendientes.push(`volver a medir: ${fueraDeRango.length} valor(es) siguen FUERA`);
  if (fallas.length) pendientes.push(`repasar ${fallas.length} comprobación(es) con FALLA`);
  return {
    faseMaxima: 'verificar',
    averiaConfirmada,
    terminado: pendientes.length === 0,
    puerta: pendientes.length ? `Para cerrar falta ${pendientes.join(' y ')}.` : null,
    fueraDeRango,
  };
}
