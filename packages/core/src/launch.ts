/**
 * Lector de informes Launch X-431 exportados en PDF (texto ya extraído con `pdftotext -layout`).
 * Reglas de la skill launch-informes-mya: nunca reescribe códigos ni estados, conserva el literal
 * y marca la procedencia de cada campo. Una importación no es una diagnosis confirmada.
 */
import type { EstadoDtcExpediente } from './salud.js';
import { asignarSistema } from './sistemas.js';
import { vinValido } from './verificacion.js';

export type Procedencia = 'source_exact' | 'parsed' | 'missing' | 'ambiguous';
export type TipoInforme = 'AllSystemDTC' | 'Codigodeerror' | 'FlujodeDatos' | 'MultipleVIN' | 'desconocido';
export type FaseInforme = 'pre' | 'post' | 'diagnostico' | 'desconocida';

export interface DtcLaunch {
  codigo: string;
  /** Texto original tal como viene (sin el estado). */
  descripcion: string;
  /** Sistema o centralita del informe que guarda el código. */
  ecu: string | null;
  estado: EstadoDtcExpediente;
  /** Literal del estado en el informe (Corriente, MEMORIZADO…). */
  estadoLiteral: string | null;
  /** Sistema propuesto por la jerarquía v3.2 (lo confirma el técnico). */
  sistema: string;
  reglaSistema: string;
}

export interface InformeLaunch {
  tipo: TipoInforme;
  fase: FaseInforme;
  vin: string | null;
  vinValido: boolean;
  matricula: string | null;
  marca: string | null;
  modelo: string | null;
  anio: string | null;
  km: number | null;
  kmInforme: number | null;
  unidadKm: 'km' | 'millas' | null;
  fecha: string | null;
  tecnico: string | null;
  cliente: string | null;
  observaciones: string | null;
  dtcs: DtcLaunch[];
  sistemasOk: string[];
  procedencia: Record<'vin' | 'matricula' | 'km' | 'fecha', Procedencia>;
  avisos: string[];
}

/* ── Estados ──────────────────────────────────────────── */

const ESTADOS: { re: RegExp; estado: EstadoDtcExpediente }[] = [
  // «No presente» y «fugitivo» se comprueban ANTES que «presente».
  { re: /\bno presente\b/i, estado: 'historico' },
  { re: /\bfugitivo\b/i, estado: 'historico' },
  { re: /\bintermitente\b/i, estado: 'intermitente' },
  { re: /\b(corriente|presente|prsnt|permanente|actual|activo)\b/i, estado: 'activo' },
  { re: /\b(historia|memorizado|almacenado|pasad[oa]?|memoria)\b/i, estado: 'historico' },
];

export function clasificarEstado(texto: string): { estado: EstadoDtcExpediente; literal: string | null; resto: string } {
  for (const { re, estado } of ESTADOS) {
    const m = texto.match(re);
    if (m) {
      const resto = (texto.slice(0, m.index) + ' ' + texto.slice(m.index! + m[0].length)).replace(/\s+/g, ' ').trim();
      return { estado, literal: m[0], resto };
    }
  }
  return { estado: 'sin_estado', literal: null, resto: texto.replace(/\s+/g, ' ').trim() };
}

/* ── Utilidades ───────────────────────────────────────── */

const RUIDO = [/^INFORME DE DIAGNOSIS DEL VEH[IÍ]CULO$/i, /^Informe creado por$/i, /^Hist[oó]rico de diagnosis\b/i, /^P[aá]gina \d+/i];

function limpiar(texto: string): string[] {
  const corte = texto.search(/T[ée]rminos de uso/);
  const util = corte === -1 ? texto : texto.slice(0, corte);
  return util
    .replace(/\r/g, '')
    .replace(/\\>/g, '>')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .map((l) => (RUIDO.some((r) => r.test(l.trim())) ? l.replace(/(INFORME DE DIAGNOSIS DEL VEH[IÍ]CULO|Informe creado por|Hist[oó]rico de diagnosis)/gi, '') : l))
    .filter((l) => l.trim() !== '');
}

function decodificarCabecera(primera: string): Record<string, unknown> | null {
  const token = primera.trim().split(/\s+/)[0];
  if (!/^[A-Za-z0-9+/]{20,}={0,2}$/.test(token)) return null;
  try {
    const bin = atob(token);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const json = JSON.parse(new TextDecoder().decode(bytes));
    return typeof json === 'object' && json ? json : null;
  } catch {
    return null;
  }
}

const CLAVES = [
  'Matrícula', 'Año', 'Marca', 'Modelo', 'VIN', 'Kilometraje', 'Versión del software del vehículo',
  'Versión de la aplicación de diagnóstico', 'DIAGPATH', 'Observaciones', 'Nombre del Taller', 'Dirección',
  'Código Postal', 'Teléfono', 'Email', 'Número de Serie', 'Hora prueba', 'Hora de la prueba', 'Técnicos',
  'Repair Order No', 'Nombre del Cliente', 'Operación del usuario',
];

function leerClaves(texto: string): Record<string, string> {
  // Títulos de sección sin «:» que no forman parte de ningún valor
  const cabecera = texto.replace(/Organizaci[oó]n de Inspecci[oó]n|Informaci[oó]n del veh[ií]culo|Pre-Reparaci[oó]n|Post-Reparaci[oó]n/g, '\n');
  const re = new RegExp(`(${CLAVES.map((c) => c.replace(/ /g, '\\s+')).join('|')})\\s*:`, 'g');
  const marcas: { clave: string; ini: number; fin: number }[] = [];
  for (const m of cabecera.matchAll(re)) marcas.push({ clave: m[1].replace(/\s+/g, ' '), ini: m.index!, fin: m.index! + m[0].length });
  const out: Record<string, string> = {};
  marcas.forEach((m, i) => {
    const valor = cabecera.slice(m.fin, marcas[i + 1]?.ini ?? cabecera.length).replace(/\s+/g, ' ').trim();
    if (!(m.clave in out)) out[m.clave] = valor;
  });
  return out;
}

function leerFecha(v: string | undefined, ms: unknown): { fecha: string | null; p: Procedencia } {
  const m = v?.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?/i);
  if (m) {
    let h = Number(m[4]);
    if (m[7]?.toUpperCase() === 'PM' && h < 12) h += 12;
    if (m[7]?.toUpperCase() === 'AM' && h === 12) h = 0;
    return { fecha: `${m[1]}-${m[2]}-${m[3]}T${String(h).padStart(2, '0')}:${m[5]}:${m[6]}`, p: 'parsed' };
  }
  if (typeof ms === 'number' && ms > 0) return { fecha: new Date(ms).toISOString(), p: 'parsed' };
  return { fecha: null, p: 'missing' };
}

function tipoDesde(nombre: string, texto: string): TipoInforme {
  const n = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (n.includes('allsystemdtc')) return 'AllSystemDTC';
  if (n.includes('codigodeerror')) return 'Codigodeerror';
  if (n.includes('flujodedatos')) return 'FlujodeDatos';
  if (n.includes('multiple vin') || n.includes('resetmulvin')) return 'MultipleVIN';
  if (/following systems? is abnormal|siguientes sistemas son OK/i.test(texto)) return 'AllSystemDTC';
  if (/C[oó]digo de\s+Descripci[oó]n\s+Estado|DTC\s+Descripci[oó]n\s+Estado|NO HAY CODIGOS DE ERROR/i.test(texto)) return 'Codigodeerror';
  return 'desconocido';
}

/* ── Secciones de DTC ─────────────────────────────────── */

const CODIGO = String.raw`(\d{2},\d{2},\d{2},\d{2}\(([A-Z0-9]{4,6})\)|[A-Z]?[0-9A-F]{4,5}(?:-[0-9A-F]{3})?)`;

function nombreSistema(linea: string): { sistema: string; resto: string } {
  const t = linea.trim();
  if (!/^\d+\.\S/.test(t)) return { sistema: t, resto: '' };
  // Texto mal ordenado: el nombre del siguiente sistema va pegado al final de la línea anterior.
  const m = t.match(/(?:\.\s+|\s)((?:[A-Z]{2,}[A-Z0-9-]*|IC)\s*-\s*[^.]+)$/);
  if (m) return { sistema: m[1].trim(), resto: t.slice(0, m.index! + (m[0].startsWith('.') ? 1 : 0)).trim() };
  return { sistema: 'Sistema sin nombre', resto: t };
}

function leerAllSystem(lineas: string[], avisos: string[]): { dtcs: Omit<DtcLaunch, 'sistema' | 'reglaSistema'>[]; ok: string[] } {
  const iAbn = lineas.findIndex((l) => /following systems? is abnormal/i.test(l));
  const iOk = lineas.findIndex((l) => /siguientes sistemas son OK/i.test(l));
  const ok =
    iOk === -1 ? [] : lineas.slice(iOk + 1).map((l) => l.trim().replace(/^\d+\.\s*/, '')).filter(Boolean);
  if (iAbn === -1) return { dtcs: [], ok };
  const seccion = lineas.slice(iAbn + 1, iOk === -1 ? undefined : iOk);

  // Bloques: [nombre del sistema] + "DTC (n)" + entradas. El nombre es la última línea útil antes de "DTC (n)".
  const bloques: { sistema: string; n: number; texto: string[] }[] = [];
  let buf: string[] = [];
  for (const linea of seccion) {
    const m = linea.trim().match(/^DTC\s*\((\d+)\)$/);
    if (!m) {
      buf.push(linea);
      continue;
    }
    let j = buf.length - 1;
    while (j >= 0 && (RUIDO.some((r) => r.test(buf[j].trim())) || !buf[j].trim())) j--;
    const { sistema, resto } = nombreSistema(buf[j] ?? 'Sistema sin nombre');
    const anteriores = buf.slice(0, Math.max(j, 0));
    if (resto) anteriores.push(resto);
    if (bloques.length) bloques[bloques.length - 1].texto.push(...anteriores);
    bloques.push({ sistema, n: Number(m[1]), texto: [] });
    buf = [];
  }
  if (bloques.length) bloques[bloques.length - 1].texto.push(...buf);

  const dtcs: Omit<DtcLaunch, 'sistema' | 'reglaSistema'>[] = [];
  for (const bl of bloques) {
    const texto = ' ' + bl.texto.map((l) => l.trim()).join('\n') + ' ';
    const posiciones: { i: number; ini: number; fin: number; codigo: string }[] = [];
    let desde = 0;
    for (let n = 1; n <= bl.n; n++) {
      const re = new RegExp(String.raw`(?:^|[\s.])${n}\.${CODIGO}(?=[\s:]|$)`, 'g');
      re.lastIndex = desde;
      const m = re.exec(texto);
      if (!m) {
        avisos.push(`«${bl.sistema}»: el informe dice ${bl.n} DTC y solo se han leído ${n - 1}.`);
        break;
      }
      posiciones.push({ i: n, ini: m.index, fin: m.index + m[0].length, codigo: m[2] ?? m[1] });
      desde = m.index + m[0].length;
    }
    posiciones.forEach((p, k) => {
      const cuerpo = texto.slice(p.fin, posiciones[k + 1]?.ini ?? texto.length);
      const e = clasificarEstado(cuerpo);
      dtcs.push({ codigo: p.codigo, descripcion: e.resto, ecu: bl.sistema, estado: e.estado, estadoLiteral: e.literal });
    });
  }
  return { dtcs, ok };
}

function leerCodigoDeError(lineas: string[]): Omit<DtcLaunch, 'sistema' | 'reglaSistema'>[] {
  if (lineas.some((l) => /NO HAY CODIGOS DE ERROR/i.test(l))) return [];
  const ini = lineas.findIndex((l) => /(C[oó]digo de|DTC)\s+Descripci[oó]n\s+Estado/i.test(l));
  if (ini === -1) return [];
  const dtcs: Omit<DtcLaunch, 'sistema' | 'reglaSistema'>[] = [];
  for (const l of lineas.slice(ini + 1)) {
    const m = l.trim().match(/^([A-Z]?[0-9A-F]{4,6})\s+(.+)$/);
    if (!m) {
      // Línea de continuación de la descripción anterior
      if (dtcs.length && l.trim()) {
        const prev = dtcs[dtcs.length - 1];
        const e = clasificarEstado(`${prev.descripcion} ${prev.estadoLiteral ?? ''} ${l.trim()}`);
        Object.assign(prev, { descripcion: e.resto, estado: e.estado, estadoLiteral: e.literal });
      }
      continue;
    }
    const e = clasificarEstado(m[2]);
    const ecu = e.resto.match(/^([A-Z][A-Z0-9/]{1,10}):\s/)?.[1] ?? null;
    dtcs.push({ codigo: m[1], descripcion: e.resto, ecu, estado: e.estado, estadoLiteral: e.literal });
  }
  return dtcs;
}

/* ── Entrada principal ────────────────────────────────── */

export function parsearInformeLaunch(texto: string, nombreArchivo = ''): InformeLaunch {
  const avisos: string[] = [];
  const lineas = limpiar(texto);
  const meta = decodificarCabecera(lineas[0] ?? '') ?? {};
  const tipo = tipoDesde(nombreArchivo, texto);

  const finCabecera = lineas.findIndex((l) =>
    /System fault code|following systems? is abnormal|C[oó]digo de\s+Descripci[oó]n|DTC\s+Descripci[oó]n|NO HAY CODIGOS/i.test(l),
  );
  const cab = leerClaves(lineas.slice(1, finCabecera === -1 ? undefined : finCabecera).join('\n'));

  // VIN: el de la cabecera visible manda; si el bloque interno dice otro, queda como ambiguo.
  const vinTexto = cab['VIN']?.split(/\s/)[0]?.toUpperCase() || null;
  const vinMeta = typeof meta['Vin'] === 'string' ? (meta['Vin'] as string).toUpperCase() : null;
  const vin = vinTexto ?? vinMeta;
  let pVin: Procedencia = vin ? 'source_exact' : 'missing';
  if (vinTexto && vinMeta && vinTexto !== vinMeta) {
    pVin = 'ambiguous';
    avisos.push(`El VIN visible (${vinTexto}) no coincide con el del bloque interno (${vinMeta}).`);
  }
  if (vin && !vinValido(vin)) avisos.push(`El VIN ${vin} no tiene un formato válido de 17 caracteres.`);
  if (!vin) avisos.push('El informe no trae VIN: no se puede unir a ningún vehículo hasta confirmarlo.');

  const matricula = cab['Matrícula']?.split(/\s/)[0]?.replace(/\s+/g, '').toUpperCase() || null;
  const mKm = cab['Kilometraje']?.match(/([\d.,]+)\s*(km|miles|millas|mi)\b/i);
  const kmInforme = mKm ? Number(mKm[1].replace(/[.,]/g, '')) : null;
  const unidadKm = mKm ? (/^km$/i.test(mKm[2]) ? 'km' : 'millas') : null;
  const km = kmInforme === null ? null : unidadKm === 'millas' ? Math.round(kmInforme * 1.609344) : kmInforme;
  if (unidadKm === 'millas') avisos.push(`Kilometraje en millas (${kmInforme}): convertido a ${km} km. Confirmar en el cuadro.`);

  const f = leerFecha(cab['Hora prueba'] ?? cab['Hora de la prueba'], meta['time']);
  const faseTxt = texto.match(/(Pre-Reparaci[oó]n|Post-Reparaci[oó]n|Escaneo de Diagn[oó]stico)/i)?.[1] ?? '';
  const fase: FaseInforme = /^pre/i.test(faseTxt) ? 'pre' : /^post/i.test(faseTxt) ? 'post' : faseTxt ? 'diagnostico' : 'desconocida';

  let base: Omit<DtcLaunch, 'sistema' | 'reglaSistema'>[] = [];
  let sistemasOk: string[] = [];
  if (tipo === 'AllSystemDTC') ({ dtcs: base, ok: sistemasOk } = leerAllSystem(lineas, avisos));
  else if (tipo === 'Codigodeerror') base = leerCodigoDeError(lineas);
  else avisos.push(`Tipo de informe «${tipo}»: se guarda el original, pero aún no se leen sus datos.`);

  // Mismo código y misma centralita repetidos: se queda el estado más grave.
  const orden = { activo: 0, intermitente: 1, sin_estado: 2, historico: 3 } as const;
  const unicos = new Map<string, Omit<DtcLaunch, 'sistema' | 'reglaSistema'>>();
  for (const d of base) {
    const k = `${d.codigo}|${d.ecu ?? ''}`;
    const prev = unicos.get(k);
    if (!prev || orden[d.estado] < orden[prev.estado]) unicos.set(k, d);
  }
  const dtcs: DtcLaunch[] = [...unicos.values()].map((d) => {
    const s = asignarSistema(d.codigo, d.descripcion, d.ecu);
    return { ...d, sistema: s.sistema, reglaSistema: s.regla };
  });
  const sinEstado = dtcs.filter((d) => d.estado === 'sin_estado').length;
  if (sinEstado) avisos.push(`${sinEstado} DTC sin estado presente/histórico en el informe.`);

  return {
    tipo,
    fase,
    vin,
    vinValido: !!vin && vinValido(vin),
    matricula,
    marca: cab['Marca'] || (meta['Make'] as string) || null,
    modelo: cab['Modelo'] || (meta['Model'] as string) || null,
    anio: cab['Año'] || null,
    km,
    kmInforme,
    unidadKm,
    fecha: f.fecha,
    tecnico: cab['Técnicos'] || (typeof meta['tester'] === 'string' ? (meta['tester'] as string).trim() : null) || null,
    cliente: cab['Nombre del Cliente'] || null,
    observaciones: cab['Observaciones'] || null,
    dtcs,
    sistemasOk,
    procedencia: { vin: pVin, matricula: matricula ? 'source_exact' : 'missing', km: km === null ? 'missing' : 'parsed', fecha: f.p },
    avisos,
  };
}
