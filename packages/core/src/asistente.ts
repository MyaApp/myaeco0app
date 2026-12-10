/**
 * MYAasistente · órdenes de voz y texto de la guía del técnico.
 * Se interpretan aquí, sin IA, para que la app responda al momento y sin inventar nada.
 * Si una orden es ambigua no se ejecuta: se pide aclaración con las opciones.
 * Lo que no es una orden se trata como pregunta (la contesta el servidor).
 */
import type { FasePlan } from './plantilla.js';
import { normalizar } from './sistemas.js';

export interface ContextoAsistente {
  /** Matrículas o VIN disponibles en la cola. */
  vehiculos: { matricula: string | null; vin: string }[];
  sistemas: string[];
  /** Comprobaciones con número del sistema actual. */
  comprobaciones: { id: string; texto: string; tipo: 'medida' | 'check' }[];
}

export type Orden =
  | { tipo: 'abrir'; vin: string }
  | { tipo: 'ir_sistema'; sistema: string }
  | { tipo: 'leer_siguiente' }
  | { tipo: 'apuntar'; comprobacionId: string; valor: number }
  | { tipo: 'fase'; fase: FasePlan }
  | { tipo: 'buscar_informes' }
  | { tipo: 'por_donde_empiezo' }
  | { tipo: 'aclarar'; mensaje: string; opciones: string[] }
  | { tipo: 'pregunta'; texto: string };

const SINONIMOS: Record<string, string[]> = {
  Inmovilizador: ['inmovilizador', 'llave', 'cas'],
  Turbo: ['turbo'],
  Escape: ['escape', 'egr', 'filtro de particulas', 'dpf'],
  Combustible: ['combustible', 'gasoil', 'bomba de combustible', 'rail'],
  Inyección: ['inyeccion', 'inyectores'],
  Encendido: ['encendido', 'calentadores', 'bujias', 'precalentamiento'],
  Admisión: ['admision', 'aire de admision'],
  Refrigeración: ['refrigeracion', 'bomba de agua'],
  Batería: ['bateria', 'carga', 'alternador', 'tension'],
  Frenos: ['frenos', 'freno', 'abs'],
  Airbag: ['airbag', 'srs'],
  Dirección: ['direccion'],
  Transmisión: ['transmision', 'cambio', 'caja de cambios'],
  Carrocería: ['carroceria', 'luces', 'frm', 'cierre'],
  'Red CAN': ['red can', 'can', 'mazo', 'cableado', 'bus'],
};

const NUMEROS: Record<string, number> = { uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };

const palabras = (s: string) =>
  normalizar(s)
    .replace(/[^a-z0-9ñ,. ]/g, ' ')
    .split(/\s+/)
    .map((p) => (p in NUMEROS ? String(NUMEROS[p]) : p))
    .filter((p) => p.length > 1 || /\d/.test(p));

const VACIAS = new Set(['el', 'la', 'los', 'las', 'del', 'de', 'en', 'al', 'un', 'una', 'que', 'con', 'por', 'para', 'y', 'o', 'mi', 'este', 'esta']);

/** Comprobación a la que se refiere el técnico; si hay empate, es ambigua. */
function buscarComprobacion(objetivo: string, comps: ContextoAsistente['comprobaciones']) {
  const obj = palabras(objetivo).filter((p) => !VACIAS.has(p));
  const numsObj = obj.filter((p) => /^\d+$/.test(p));
  const puntuadas = comps
    .filter((c) => c.tipo === 'medida')
    .map((c) => {
      const cw = new Set(palabras(c.texto));
      const numsC = [...cw].filter((p) => /^\d+$/.test(p));
      // Si el técnico dice un número (cilindro 2), la comprobación tiene que llevarlo.
      if (numsObj.length && numsC.length && !numsObj.every((n) => numsC.includes(n))) return { c, p: 0 };
      const p = obj.filter((w) => cw.has(w) || [...cw].some((x) => x.length > 4 && (x.startsWith(w) || w.startsWith(x)))).length;
      return { c, p };
    })
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p);
  if (!puntuadas.length) return { tipo: 'ninguna' as const };
  const empatadas = puntuadas.filter((x) => x.p === puntuadas[0].p);
  return empatadas.length === 1 ? { tipo: 'una' as const, id: empatadas[0].c.id } : { tipo: 'varias' as const, opciones: empatadas.map((x) => x.c.texto) };
}

export function interpretarOrden(texto: string, ctx: ContextoAsistente): Orden {
  const t = normalizar(texto).replace(/[¿?¡!]/g, '').trim();

  if (/por donde (empiezo|empezamos|empiezo con)|que hago primero/.test(t)) return { tipo: 'por_donde_empiezo' };
  if (/(busca|buscar|mira|hay).*(informes?|launch)/.test(t)) return { tipo: 'buscar_informes' };
  if (/(lee|leeme|dime).*(siguiente|proxima) (comprobacion|paso|medida)/.test(t)) return { tipo: 'leer_siguiente' };

  const fase = t.match(/(pasa|pasar|cambia|ve|vamos) a (comprobar|reparar|verificar)/);
  if (fase) return { tipo: 'fase', fase: fase[2] as FasePlan };

  const abrir = t.match(/^(abre|abrir|carga|cargar|abreme)\s+(el\s+|la\s+)?(coche\s+|vehiculo\s+)?(.+)$/);
  if (abrir) {
    const buscado = abrir[4].replace(/[\s-]/g, '').toUpperCase();
    const hits = ctx.vehiculos.filter((v) => {
      const m = v.matricula?.replace(/[\s-]/g, '').toUpperCase();
      return (m && (m === buscado || m.startsWith(buscado) || buscado.startsWith(m))) || v.vin === buscado || v.vin.endsWith(buscado);
    });
    if (hits.length === 1) return { tipo: 'abrir', vin: hits[0].vin };
    if (hits.length > 1) return { tipo: 'aclarar', mensaje: '¿Cuál de estos coches?', opciones: hits.map((h) => h.matricula ?? h.vin) };
    return { tipo: 'aclarar', mensaje: `No encuentro «${abrir[4]}» en la cola. ¿Cuál quieres abrir?`, opciones: ctx.vehiculos.map((v) => v.matricula ?? v.vin) };
  }

  const ir = t.match(/^(ve|vete|ir|vamos|pasa|abre|llevame)\s+(a|al|a la)\s+(.+)$/);
  if (ir) {
    const destino = ir[3].replace(/^(sistema de |sistema |la |el )/, '');
    const hits = ctx.sistemas.filter((s) => {
      const syn = SINONIMOS[s] ?? [normalizar(s)];
      return syn.some((x) => destino.includes(x)) || destino.includes(normalizar(s));
    });
    if (hits.length === 1) return { tipo: 'ir_sistema', sistema: hits[0] };
    if (hits.length > 1) return { tipo: 'aclarar', mensaje: '¿A qué sistema?', opciones: hits };
    return { tipo: 'aclarar', mensaje: `No hay «${ir[3]}» en la ruta de este coche. ¿A cuál vamos?`, opciones: ctx.sistemas };
  }

  const ap = t.match(/^(apunta|anota|pon|mide|medido)\s+(-?\d+(?:[.,]\d+)?)\s*(?:ohmios|ohm|voltios|v|grados|bar|kpa)?\s*(?:en|para|a)?\s*(.*)$/);
  if (ap) {
    const valor = Number(ap[2].replace(',', '.'));
    const r = buscarComprobacion(ap[3], ctx.comprobaciones);
    if (r.tipo === 'una') return { tipo: 'apuntar', comprobacionId: r.id, valor };
    const opciones = r.tipo === 'varias' ? r.opciones : ctx.comprobaciones.filter((c) => c.tipo === 'medida').map((c) => c.texto);
    return { tipo: 'aclarar', mensaje: `¿Dónde apunto ${ap[2]}?`, opciones };
  }

  return { tipo: 'pregunta', texto: texto.trim() };
}

/* ── Respuestas sin IA, solo con los datos del coche ─── */

export interface DtcContexto {
  codigo: string;
  descripcion: string;
  ecu?: string | null;
  estadoLiteral?: string | null;
  sistema?: string;
}

/** Códigos DTC que aparecen en una pregunta (P0335, 4A27, B1000-002…). */
export function codigosEnTexto(texto: string): string[] {
  return [...new Set((texto.toUpperCase().match(/\b[PCBU]?[0-9A-F]{4,5}(?:-[0-9A-F]{3})?\b/g) ?? []).filter((c) => /\d/.test(c)))];
}

/**
 * Si la pregunta es por un código que está en el informe de este coche, contesta con el dato.
 * Devuelve null si no lo tiene: entonces decide el servidor (IA o enviar a la documentación).
 */
export function responderDesdeDatos(pregunta: string, dtcs: DtcContexto[]): string | null {
  const codigos = codigosEnTexto(pregunta);
  if (!codigos.length) return null;
  const partes = codigos.map((c) => {
    const hits = dtcs.filter((d) => d.codigo.toUpperCase() === c);
    if (!hits.length) return null;
    return hits
      .map(
        (d) =>
          `Dato del informe: ${d.codigo}${d.ecu ? ` (${d.ecu})` : ''} — ${d.descripcion}${d.estadoLiteral ? `. Estado: ${d.estadoLiteral}` : ''}.` +
          (d.sistema ? ` Sistema propuesto: ${d.sistema} (pendiente de que lo confirmes).` : ''),
      )
      .join(' ');
  });
  if (partes.every((p) => p === null)) return null;
  return partes.map((p, i) => p ?? `${codigos[i]}: no está en el informe de este coche.`).join(' ');
}
