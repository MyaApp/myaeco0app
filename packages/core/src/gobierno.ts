/**
 * Bloque de gobierno compartido MYA · Prompts maestros v2.1.
 * Sobre versionado entre agentes, estados comunes del expediente, etiquetas de certeza
 * y consentimientos separados por finalidad. Las listas viven en mya-rules (REGLAS.gobierno).
 */
import { REGLAS as reglas } from './mya-rules.js';

const G = reglas.gobierno;

export type EstadoExpediente = (typeof G.estados_expediente)[number];
export type EstadoExcepcion = (typeof G.estados_excepcion)[number];
export type EstadoCaso = EstadoExpediente | EstadoExcepcion;
export type Certeza = (typeof G.certeza)[number];
export type Finalidad = (typeof G.consentimientos)[number];
export type Agente = 'b2c' | 'tech' | 'manager' | 'office';
export type Traspaso = keyof typeof G.traspasos;

/* ── Consentimientos: una decisión por finalidad ─── */

export interface DecisionConsentimiento {
  otorgado: boolean;
  fecha: string;
  /** Versión del aviso de privacidad mostrado cuando se decidió. */
  avisoVersion: string;
}

export interface Consentimientos {
  ref: string;
  decisiones: Partial<Record<Finalidad, DecisionConsentimiento>>;
}

/** Cada finalidad se consulta sola: autorizar una no autoriza ninguna otra. */
export function consiente(c: Consentimientos | null | undefined, finalidad: Finalidad): boolean {
  const d = c?.decisiones[finalidad];
  return !!d && d.otorgado === true && !!d.fecha && !!d.avisoVersion;
}

/* ── Sobre entre agentes ─── */

export interface ApunteTrazabilidad {
  campo: string;
  certeza: Certeza;
  fuente: string;
  fecha: string;
}

export interface SobreAgente {
  schemaVersion: typeof G.version_sobre;
  caseId: string;
  vehicleId: string | null;
  originAgent: Agente;
  destinationRole: Agente;
  workflowStatus: 'pending' | 'pass' | 'blocked' | 'closed';
  consentRef: string | null;
  data: Record<string, unknown>;
  sourceTrace: ApunteTrazabilidad[];
  warnings: string[];
  approvals: { actor: string; fecha: string; motivo: string }[];
  generatedAt: string;
}

export type ResultadoSobre = { ok: true; sobre: SobreAgente; descartados: string[] } | { ok: false; motivo: string };

/**
 * Prepara el sobre para el siguiente agente con SOLO los campos permitidos para ese traspaso.
 * B2C → Técnico exige consentimiento para compartir con el taller. Oficina nunca recibe la diagnosis.
 */
export function crearSobre(e: {
  origen: Agente;
  destino: Agente;
  caseId: string;
  vehicleId?: string | null;
  datos: Record<string, unknown>;
  consentimientos?: Consentimientos | null;
  sourceTrace?: ApunteTrazabilidad[];
  warnings?: string[];
  ahora: string;
}): ResultadoSobre {
  const clave = `${e.origen}>${e.destino}`;
  if (!(clave in G.traspasos)) return { ok: false, motivo: `Traspaso no previsto: ${e.origen} → ${e.destino}.` };
  if (!e.caseId?.trim()) return { ok: false, motivo: 'Falta el caseId común del expediente.' };
  const regla = G.traspasos[clave as Traspaso] as { consentimiento: Finalidad | null; campos: readonly string[] };
  if (regla.consentimiento && !consiente(e.consentimientos, regla.consentimiento)) {
    return { ok: false, motivo: `Sin consentimiento «${regla.consentimiento}» registrado: no se comparte el expediente.` };
  }
  const permitidos = new Set(regla.campos);
  const data: Record<string, unknown> = {};
  const descartados: string[] = [];
  for (const [k, v] of Object.entries(e.datos)) {
    if (permitidos.has(k)) data[k] = v;
    else descartados.push(k);
  }
  return {
    ok: true,
    descartados,
    sobre: {
      schemaVersion: G.version_sobre,
      caseId: e.caseId,
      vehicleId: e.vehicleId ?? null,
      originAgent: e.origen,
      destinationRole: e.destino,
      workflowStatus: 'pending',
      consentRef: regla.consentimiento ? e.consentimientos!.ref : (e.consentimientos?.ref ?? null),
      data,
      sourceTrace: (e.sourceTrace ?? []).filter((t) => permitidos.has(t.campo)),
      warnings: e.warnings ?? [],
      approvals: [],
      generatedAt: e.ahora,
    },
  };
}

/* ── Estados comunes del expediente ─── */

export interface CambioEstadoCaso {
  de: EstadoCaso;
  a: EstadoCaso;
  actor: string;
  /** true si el cambio lo propone el modelo (IA), no una persona. */
  esModelo: boolean;
  fecha: string;
  motivo: string;
  evidencia: string[];
  /** El bloqueo vigente es de una puerta de seguridad. */
  bloqueoSeguridad?: boolean;
}

const FLUJO = G.estados_expediente as readonly EstadoCaso[];
const EXCEPCION = new Set<EstadoCaso>(G.estados_excepcion);

/**
 * Comprueba un cambio de estado: se avanza de uno en uno por el flujo, se puede pasar a una excepción
 * desde cualquier estado, y todo cambio lleva actor, fecha, motivo y evidencia.
 * Una puerta de seguridad bloqueada no la puede levantar el modelo.
 */
export function validarCambioEstado(c: CambioEstadoCaso): { ok: true } | { ok: false; motivo: string } {
  if (!c.actor?.trim() || !c.fecha || !c.motivo?.trim()) return { ok: false, motivo: 'Todo cambio registra actor, fecha y motivo.' };
  if (c.de === 'closed') return { ok: false, motivo: 'El expediente está cerrado.' };
  if (c.de === 'blocked' && c.bloqueoSeguridad && c.esModelo) {
    return { ok: false, motivo: 'Una puerta de seguridad bloqueada no la puede levantar el modelo: hace falta una persona autorizada.' };
  }
  if (EXCEPCION.has(c.a)) return { ok: true };
  if (!c.evidencia.length && c.a !== 'pending' && c.a !== 'draft') return { ok: false, motivo: 'Falta la evidencia del cambio.' };
  if (EXCEPCION.has(c.de)) return { ok: true }; // se retoma tras resolver la excepción
  const i = FLUJO.indexOf(c.de);
  const j = FLUJO.indexOf(c.a);
  if (j !== i + 1) return { ok: false, motivo: `No se salta de «${c.de}» a «${c.a}»: se avanza de uno en uno.` };
  if (c.a === 'verified' && c.esModelo) return { ok: false, motivo: 'La verificación técnica no la puede declarar el modelo.' };
  return { ok: true };
}

/** Estado de una puerta (v2.1): pending, pass o blocked, con criterio y evidencia. */
export interface Puerta {
  id: string;
  criterio: string;
  estado: 'pending' | 'pass' | 'blocked';
  evidencia: string[];
  fecha: string | null;
}

/** Una puerta solo es pass con evidencia; sin evidencia queda pending. */
export function evaluarPuerta(p: Omit<Puerta, 'estado'> & { cumple: boolean | null }): Puerta {
  const { cumple, ...resto } = p;
  const estado = cumple === false ? 'blocked' : cumple === true && p.evidencia.length > 0 ? 'pass' : 'pending';
  return { ...resto, estado };
}
