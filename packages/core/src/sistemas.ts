/**
 * Propuesta de sistema causante para un DTC (jerarquía v3.2): primero por la descripción,
 * después por la centralita que lo guarda y, al final, por el prefijo del código.
 * Siempre es una propuesta: el técnico la confirma o la corrige.
 */

export const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// Ordenadas según la jerarquía v3.2: ante dos coincidencias gana la primera.
const POR_DESCRIPCION: [string, RegExp][] = [
  ['Red CAN', /^(la )?comunicacion can|bus can off|^mensaje erroneo/],
  ['Inmovilizador', /inmoviliz|\bews\b|transponder|autorizacion de arranque/],
  ['Turbo', /turbo|presion de carga|sobrealimentacion|\bvtg\b/],
  ['Escape', /escape|\begr\b|\bdpf\b|filtro de particulas|lambda|catalizador|\bnox\b|adblue/],
  ['Combustible', /combustible|\bekps\b|presion del rail|\brail\b|\bfrp\b/],
  ['Inyección', /inyector|inyeccion|caudal de inyeccion/],
  ['Encendido', /incandescencia|precalentamiento|bujia|bobina de encendido|fallo de encendido|arbol de levas|ciguenal/],
  ['Admisión', /admision|mariposa|\bmaf\b|caudalimetro|\biat\b/],
  ['Refrigeración', /refrigera|bomba (adicional )?de agua|termostato|electroventilador/],
  ['Batería', /bateria|borne 30|tension de a bordo|subtension|sobretension|alternador|\bibs\b|tension de alimentacion|tension de la alimentacion/],
  ['Frenos', /freno|\babs\b|\besp\b|\bdsc\b|\basr\b/],
  ['Airbag', /airbag|\bsrs\b|pirotecnico|fulminante|pretensor|tensor de cinturon/],
  ['Dirección', /direccion asistida|angulo de giro|volante de direccion/],
  ['Transmisión', /caja de cambios|transmision|embrague|xdrive|transferencia/],
  [
    'Carrocería',
    /\bluz\b|luces|lampara|piloto|faro|iluminacion|cierre centralizado|elevalunas|puerta|retrovisor|limpia|climatiz|aire acondicionado|calefaccion|frigorif|difusor|trampilla|recirculacion|chapaleta|\bauc\b|temperatura exterior|radio|\bcd\b|cuadro de instrumentos/,
  ],
  ['Red CAN', /\bcan\b|\bbus\b|comunicacion|mensaje|gateway/],
];

const POR_ECU: [string, RegExp][] = [
  ['Inmovilizador', /\b(cas|ews|eis|ezs|inmovilizador)\b/],
  ['Airbag', /\b(srs|acsm|mrs|airbag)\b/],
  ['Frenos', /\b(abs|esp|dsc|frenos?)\b/],
  ['Dirección', /\b(eps|direccion)\b/],
  ['Transmisión', /\b(egs|tcm|caja|transmision)\b/],
  ['Red CAN', /\b(zgm|gateway|bus de datos)\b/],
  ['Carrocería', /\b(frm|jbe|sam|kombi|ihka|fzd|cuadro|puerta|confort|radio|climat|aire acondicionado|luces)\b/],
];

const POR_PREFIJO: [string, RegExp][] = [
  ['Combustible', /^P00/],
  ['Admisión', /^P01/],
  ['Inyección', /^P02/],
  ['Encendido', /^P03/],
  ['Escape', /^P04/],
  ['Transmisión', /^P0[789]/],
  ['Red CAN', /^U/],
  ['Carrocería', /^B/],
  ['Frenos', /^C/],
];

export function asignarSistema(codigo: string, descripcion: string, ecu: string | null): { sistema: string; regla: string } {
  const d = normalizar(descripcion);
  for (const [sistema, re] of POR_DESCRIPCION) if (re.test(d)) return { sistema, regla: 'descripción' };
  if (ecu) {
    const e = normalizar(ecu);
    for (const [sistema, re] of POR_ECU) if (re.test(e)) return { sistema, regla: 'centralita' };
  }
  for (const [sistema, re] of POR_PREFIJO) if (re.test(codigo.toUpperCase())) return { sistema, regla: 'prefijo' };
  return { sistema: 'Sin asignar', regla: 'ninguna' };
}
