import { REGLAS as reglas } from './mya-rules.js';
import { puede, type Modulo, type PerfilId } from './perfiles.js';
import type { Presupuesto } from './presupuesto.js';
import {
  compararDtcObjetivo,
  comprobarTension,
  comprobarVerificacion,
  especTensionValida,
  type ComparacionDtc,
  type DtcLeido,
  type EspecTension,
  type Expediente,
} from './verificacion.js';

/**
 * Órdenes de trabajo (OT) del taller.
 * Ciclo: abierta → presupuestada → aprobada → en curso → cerrada.
 * Las reglas (transiciones y quién puede hacerlas) están en mya-rules.ts.
 */

export type EstadoOrden = (typeof reglas.ordenes.estados)[number];
export type EstadoTarea = 'pendiente' | 'en_curso' | 'hecha';

export interface TareaOrden {
  /** Id de la fase del plan de taller (T001…) o uno propio. */
  id: string;
  titulo: string;
  /** Sistema de la plantilla del técnico al que pertenece, si se sabe. */
  sistema: string | null;
  /** Horas de la fase documentada. null = sin dato, no se inventa. */
  horas: number | null;
  /** Ids de tareas que tienen que estar hechas antes. */
  requiere: string[];
  /** Si true, no se empieza sin tensión en reposo y en marcha conforme a la especificación del fabricante. */
  requiereTension: boolean;
  estado: EstadoTarea;
  responsable: string | null;
  nota: string | null;
  hechaEn: string | null;
}

export interface EventoOrden {
  fecha: string;
  perfil: PerfilId | 'sistema';
  texto: string;
}

export interface OrdenTrabajo {
  codigo: string;
  vin: string;
  estado: EstadoOrden;
  tecnico: string | null;
  /** Quien cierra (jefe de taller o CEO). El técnico en prácticas no cierra. */
  senior: string | null;
  tareas: TareaOrden[];
  presupuesto: Presupuesto | null;
  /** Medidas reales y la especificación OEM con la que se comparan (v2.1: sin especificación no hay «apto»). */
  tension: { reposoV: number; marchaV: number; fecha: string; especificacion?: EspecTension | null } | null;
  /**
   * Comparación de los DTC objetivo entre el informe Launch previo y el posterior (Quality Gate v2.1).
   * Sin ella en «pass» la orden no se cierra. Las órdenes antiguas no la tienen (undefined = null).
   */
  comparacionDtc?: ComparacionDtcOrden | null;
  historial: EventoOrden[];
  creadaEn: string;
  cerradaEn: string | null;
}

export interface ComparacionDtcOrden extends ComparacionDtc {
  informePreId: string;
  informePostId: string | null;
  /** Códigos nuevos del posterior ya justificados por el técnico (ajenos a la operación). */
  explicados: string[];
  /** true si el objetivo no se indicó y se tomaron los activos e intermitentes del previo. */
  objetivoPorDefecto: boolean;
  fecha: string;
  perfil: PerfilId;
}

/** Informe Launch tal como lo guarda el sistema: VIN y fase salen del informe, no de la pantalla. */
export interface InformeParaComparar {
  id: string;
  vin: string | null;
  fase: string;
  dtcs: DtcLeido[];
}

export type Resultado = { ok: true; orden: OrdenTrabajo } | { ok: false; motivo: string; faltan?: string[] };

const NOMBRE_ESTADO: Record<EstadoOrden, string> = {
  abierta: 'Abierta',
  presupuestada: 'Presupuestada',
  aprobada: 'Aprobada por el cliente',
  en_curso: 'En curso',
  cerrada: 'Cerrada',
};
export function nombreEstadoOrden(e: EstadoOrden): string {
  return NOMBRE_ESTADO[e];
}

export function esEstadoOrden(v: unknown): v is EstadoOrden {
  return typeof v === 'string' && (reglas.ordenes.estados as readonly string[]).includes(v);
}

/** OT-2026-0001 */
export function codigoOrden(anio: number, secuencia: number): string {
  const o = reglas.ordenes;
  return `${o.prefijo_codigo}-${anio}-${String(secuencia).padStart(o.digitos_secuencia, '0')}`;
}

/** Siguiente código del año a partir de los que ya existen. */
export function siguienteCodigo(anio: number, existentes: string[]): string {
  const prefijo = `${reglas.ordenes.prefijo_codigo}-${anio}-`;
  const max = existentes
    .filter((c) => c.startsWith(prefijo))
    .map((c) => Number(c.slice(prefijo.length)))
    .filter(Number.isFinite)
    .reduce((m, n) => Math.max(m, n), 0);
  return codigoOrden(anio, max + 1);
}

/** Convierte las fases del plan de taller en tareas de la OT (sin inventar horas). */
export function tareasDesdeFases(
  fases: { id: string; titulo: string; horas: number | null; requiere: string[]; requiereTension: boolean }[],
  plantilla: { sistema: string; fases: string[] }[] = [],
): TareaOrden[] {
  return fases.map((f) => ({
    id: f.id,
    titulo: f.titulo,
    sistema: plantilla.find((p) => p.fases.includes(f.id))?.sistema ?? null,
    horas: typeof f.horas === 'number' ? f.horas : null,
    requiere: f.requiere.filter((r) => fases.some((x) => x.id === r)),
    requiereTension: !!f.requiereTension,
    estado: 'pendiente',
    responsable: null,
    nota: null,
    hechaEn: null,
  }));
}

export function crearOrden(e: {
  codigo: string;
  vin: string;
  tecnico?: string | null;
  tareas?: TareaOrden[];
  perfil: PerfilId;
  ahora: string;
}): OrdenTrabajo {
  return {
    codigo: e.codigo,
    vin: e.vin.toUpperCase(),
    estado: 'abierta',
    tecnico: e.tecnico ?? null,
    senior: null,
    tareas: e.tareas ?? [],
    presupuesto: null,
    tension: null,
    comparacionDtc: null,
    historial: [{ fecha: e.ahora, perfil: e.perfil, texto: 'Orden abierta' }],
    creadaEn: e.ahora,
    cerradaEn: null,
  };
}

/** Destinos a los que este perfil puede mover la orden ahora mismo (sin mirar requisitos). */
export function transicionesPosibles(o: OrdenTrabajo, perfil: PerfilId): EstadoOrden[] {
  const t = reglas.ordenes.transiciones[o.estado] as readonly { a: string; modulo: string }[];
  return t.filter((x) => puede(perfil, x.modulo as Modulo)).map((x) => x.a as EstadoOrden);
}

const conEvento = (o: OrdenTrabajo, perfil: PerfilId, texto: string, ahora: string, cambio: Partial<OrdenTrabajo>): OrdenTrabajo => ({
  ...o,
  ...cambio,
  historial: [...o.historial, { fecha: ahora, perfil, texto }],
});

/**
 * Cambia el estado de la orden si la regla lo permite:
 * - presupuestada: hace falta un presupuesto sin errores (tarifa no vigente, Eco en sistema crítico…).
 * - aprobada: presupuesto vinculante (tarifas aprobadas, sin precios «a consultar» ni errores).
 * - cerrada: todas las tareas hechas, verificación completa (Launch antes/después + 6 fotos, mismo VIN)
 *   y comparación de DTC objetivo en «pass» con esos mismos informes.
 */
export function cambiarEstado(
  o: OrdenTrabajo,
  destino: EstadoOrden,
  ctx: { perfil: PerfilId; ahora: string; presupuesto?: Presupuesto; expediente?: Omit<Expediente, 'vin'> },
): Resultado {
  const regla = (reglas.ordenes.transiciones[o.estado] as readonly { a: string; modulo: string }[]).find((x) => x.a === destino);
  if (!regla) return { ok: false, motivo: `No se puede pasar de «${NOMBRE_ESTADO[o.estado]}» a «${NOMBRE_ESTADO[destino]}».` };
  if (!puede(ctx.perfil, regla.modulo as Modulo)) {
    return { ok: false, motivo: `El perfil «${ctx.perfil}» no puede pasar la orden a «${NOMBRE_ESTADO[destino]}».` };
  }

  if (destino === 'presupuestada') {
    const p = ctx.presupuesto ?? o.presupuesto;
    if (!p) return { ok: false, motivo: 'Falta el presupuesto.' };
    const errores = p.avisos.filter((a) => a.nivel === 'error');
    if (errores.length) return { ok: false, motivo: 'El presupuesto tiene errores.', faltan: errores.map((a) => a.mensaje) };
    return { ok: true, orden: conEvento(o, ctx.perfil, 'Presupuesto enviado al cliente', ctx.ahora, { estado: destino, presupuesto: p }) };
  }

  if (destino === 'aprobada') {
    if (!o.presupuesto) return { ok: false, motivo: 'Falta el presupuesto.' };
    if (o.presupuesto.totalProvisional && !reglas.ordenes.aprobar_con_total_provisional) {
      return { ok: false, motivo: 'El presupuesto tiene piezas «a consultar»: cierra los precios antes de la aprobación del cliente.' };
    }
    // v2.1: una estimación orientativa nunca se presenta como presupuesto firme.
    if (o.presupuesto.vinculante !== true) {
      return {
        ok: false,
        motivo: 'El presupuesto es una estimación no vinculante: las tarifas no están aprobadas (pricingConfig). Dirección tiene que aprobarlas antes de que el cliente acepte.',
      };
    }
    return { ok: true, orden: conEvento(o, ctx.perfil, 'El cliente aprueba el presupuesto', ctx.ahora, { estado: destino }) };
  }

  if (destino === 'cerrada') {
    const faltan: string[] = o.tareas.filter((t) => t.estado !== 'hecha').map((t) => `Tarea ${t.id} · ${t.titulo} sin terminar`);
    const v = comprobarVerificacion({ fotos: [], ...ctx.expediente, vin: o.vin });
    faltan.push(...v.faltan);
    faltan.push(...faltanPorComparacion(o, ctx.expediente));
    if (faltan.length) return { ok: false, motivo: 'La orden no se puede cerrar todavía.', faltan };
    return {
      ok: true,
      orden: conEvento(o, ctx.perfil, 'Orden cerrada y vehículo verificado', ctx.ahora, {
        estado: destino,
        senior: ctx.perfil,
        cerradaEn: ctx.ahora,
      }),
    };
  }

  const texto = destino === 'abierta' ? 'Presupuesto rechazado: se rehace' : 'Trabajo en curso';
  return { ok: true, orden: conEvento(o, ctx.perfil, texto, ctx.ahora, { estado: destino }) };
}

/** Qué le falta a la comparación de DTC para poder cerrar (vacío = pass y con los mismos informes). */
function faltanPorComparacion(o: OrdenTrabajo, exp?: Omit<Expediente, 'vin'>): string[] {
  const c = o.comparacionDtc;
  if (!c) return ['Comparación de los DTC objetivo antes/después: no se ha hecho'];
  const faltan: string[] = [];
  const persisten = c.objetivo.filter((f) => f.resultado === 'persistente').map((f) => f.codigo);
  const noVerif = c.objetivo.filter((f) => f.resultado === 'no_verificable').map((f) => f.codigo);
  if (persisten.length) faltan.push(`DTC objetivo que siguen tras reparar: ${persisten.join(', ')}`);
  if (noVerif.length) faltan.push(`DTC objetivo sin verificar (falta el informe posterior o su estado): ${noVerif.join(', ')}`);
  if (c.nuevos.length) faltan.push(`Códigos nuevos en el informe posterior sin explicar: ${c.nuevos.join(', ')}`);
  if (exp?.informeLaunchPre && exp.informeLaunchPre.id !== c.informePreId) {
    faltan.push('La comparación de DTC se hizo con otro informe previo: repítela con los informes del cierre');
  }
  if (exp?.informeLaunchPost && exp.informeLaunchPost.id !== c.informePostId) {
    faltan.push('La comparación de DTC se hizo con otro informe posterior: repítela con los informes del cierre');
  }
  return faltan;
}

/**
 * Exporta a la OT la comparación de los DTC objetivo entre el pre-scan y el post-scan.
 * Si no se indican objetivos, se toman los activos e intermitentes del informe previo (y se dice).
 * Sin informe posterior se guarda igual, con los objetivos como «no verificable».
 */
export function registrarComparacionDtc(
  o: OrdenTrabajo,
  e: { pre: InformeParaComparar; post: InformeParaComparar | null; objetivo?: string[]; explicados?: string[] },
  ctx: { perfil: PerfilId; ahora: string },
): Resultado {
  if (o.estado === 'cerrada') return { ok: false, motivo: 'La orden está cerrada.' };
  const vin = o.vin.toUpperCase();
  for (const [nombre, inf, fase] of [['previo', e.pre, 'pre'], ['posterior', e.post, 'post']] as const) {
    if (!inf) continue;
    if ((inf.vin ?? '').toUpperCase() !== vin) {
      return { ok: false, motivo: `El VIN del informe ${nombre} (${inf.vin || 'sin VIN'}) no coincide con el de la orden.` };
    }
    if (inf.fase !== fase) return { ok: false, motivo: `El informe ${inf.id} no es un informe Launch ${nombre} a la reparación (es «${inf.fase}»).` };
  }
  if (e.post && e.post.id === e.pre.id) return { ok: false, motivo: 'El informe previo y el posterior son el mismo.' };

  const limpiar = (l?: string[]) => [...new Set((l ?? []).map((c) => c.trim().toUpperCase()).filter(Boolean))];
  const pedidos = limpiar(e.objetivo);
  const objetivoPorDefecto = pedidos.length === 0;
  const objetivo = objetivoPorDefecto
    ? limpiar(e.pre.dtcs.filter((d) => d.estado === 'activo' || d.estado === 'intermitente').map((d) => d.codigo))
    : pedidos;
  if (!objetivo.length) return { ok: false, motivo: 'No hay DTC objetivo: indícalos (el informe previo no tiene códigos activos).' };
  const explicados = limpiar(e.explicados);

  const r = compararDtcObjetivo(objetivo, e.pre.dtcs, e.post?.dtcs ?? null, explicados);
  const comparacionDtc: ComparacionDtcOrden = {
    ...r,
    informePreId: e.pre.id,
    informePostId: e.post?.id ?? null,
    explicados,
    objetivoPorDefecto,
    fecha: ctx.ahora,
    perfil: ctx.perfil,
  };
  const cuenta = (res: string) => r.objetivo.filter((f) => f.resultado === res).length;
  const texto =
    `Comparación DTC ${r.estado.toUpperCase()}: ${objetivo.length} objetivo` +
    ` (${cuenta('resuelto')} resueltos, ${cuenta('historico')} en histórico, ${cuenta('persistente')} siguen, ${cuenta('no_verificable')} sin verificar)` +
    (r.nuevos.length ? ` · ${r.nuevos.length} nuevos sin explicar` : '') +
    (e.post ? '' : ' · sin informe posterior');
  return { ok: true, orden: conEvento(o, ctx.perfil, texto, ctx.ahora, { comparacionDtc }) };
}

/** Por qué no se puede empezar una tarea ahora (null = se puede). */
export function bloqueoTarea(o: OrdenTrabajo, t: TareaOrden): string | null {
  if (t.estado === 'hecha') return null;
  if (reglas.ordenes.tareas_solo_en_curso && o.estado !== 'en_curso') {
    return o.estado === 'cerrada' ? 'La orden está cerrada.' : 'La orden aún no está en curso (falta la aprobación del cliente).';
  }
  const pendientes = t.requiere.filter((id) => o.tareas.find((x) => x.id === id)?.estado !== 'hecha');
  if (pendientes.length) return `Antes hay que terminar: ${pendientes.join(', ')}.`;
  if (t.requiereTension) {
    const tens = o.tension ? comprobarTension(o.tension.reposoV, o.tension.marchaV, o.tension.especificacion) : null;
    if (!tens) return 'Apunta la tensión en reposo y en marcha, con la especificación del fabricante.';
    if (tens.referencia !== 'oem') return 'Falta la especificación del fabricante (con fuente) para comparar la tensión.';
    if (!tens.apto) return 'La tensión no cumple la especificación del fabricante.';
  }
  return null;
}

export function actualizarTarea(
  o: OrdenTrabajo,
  id: string,
  cambio: { estado?: EstadoTarea; responsable?: string | null; nota?: string | null },
  ctx: { perfil: PerfilId; ahora: string },
): Resultado {
  const t = o.tareas.find((x) => x.id === id);
  if (!t) return { ok: false, motivo: `La orden no tiene la tarea ${id}.` };
  if (o.estado === 'cerrada') return { ok: false, motivo: 'La orden está cerrada.' };
  if (cambio.estado && cambio.estado !== t.estado) {
    if (cambio.estado !== 'pendiente') {
      const b = bloqueoTarea(o, t);
      if (b) return { ok: false, motivo: b };
    } else if (o.tareas.some((x) => x.requiere.includes(id) && x.estado !== 'pendiente')) {
      return { ok: false, motivo: 'No se puede reabrir: hay tareas posteriores empezadas.' };
    }
  }
  const nueva: TareaOrden = {
    ...t,
    ...(cambio.estado ? { estado: cambio.estado, hechaEn: cambio.estado === 'hecha' ? ctx.ahora : null } : {}),
    ...(cambio.responsable !== undefined ? { responsable: cambio.responsable?.trim() || null } : {}),
    ...(cambio.nota !== undefined ? { nota: cambio.nota?.trim() || null } : {}),
  };
  const texto =
    cambio.estado && cambio.estado !== t.estado
      ? `${id} → ${cambio.estado === 'hecha' ? 'hecha' : cambio.estado === 'en_curso' ? 'empezada' : 'reabierta'}`
      : `${id} actualizada`;
  return { ok: true, orden: conEvento(o, ctx.perfil, texto, ctx.ahora, { tareas: o.tareas.map((x) => (x.id === id ? nueva : x)) }) };
}

/** Guarda la tensión medida por el técnico (no se pide si no hay medida). */
export function registrarTension(
  o: OrdenTrabajo,
  reposoV: number,
  marchaV: number,
  ctx: { perfil: PerfilId; ahora: string },
  especificacion?: EspecTension | null,
): Resultado {
  if (![reposoV, marchaV].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) {
    return { ok: false, motivo: 'Faltan las dos medidas de tensión (reposo y en marcha).' };
  }
  if (especificacion && !especTensionValida(especificacion)) {
    return { ok: false, motivo: 'La especificación del fabricante está incompleta: reposo mín./máx., marcha máx. y fuente.' };
  }
  const espec = especificacion ?? null;
  const r = comprobarTension(reposoV, marchaV, espec);
  const fmt = (v: number) => String(v).replace('.', ',');
  const veredicto = r.referencia === 'oem' ? (r.apto ? `CONFORME a ${espec!.fuente}` : `FUERA de ${espec!.fuente}`) : 'SIN ESPECIFICACIÓN OEM';
  return {
    ok: true,
    orden: conEvento(o, ctx.perfil, `Tensión ${fmt(reposoV)} V reposo / ${fmt(marchaV)} V marcha · ${veredicto}`, ctx.ahora, {
      tension: { reposoV, marchaV, fecha: ctx.ahora, especificacion: espec },
    }),
  };
}

export interface ProgresoOrden {
  hechas: number;
  total: number;
  /** Suma de las horas documentadas de las tareas hechas / de todas. */
  horasHechas: number;
  horasPrevistas: number;
  /** Tareas sin horas documentadas: el total de horas no es completo. */
  sinHoras: number;
  /** Primera tarea que se puede hacer ahora. */
  siguiente: TareaOrden | null;
}

export function progresoOrden(o: OrdenTrabajo): ProgresoOrden {
  const suma = (ts: TareaOrden[]) => Math.round(ts.reduce((s, t) => s + (t.horas ?? 0), 0) * 100) / 100;
  const hechas = o.tareas.filter((t) => t.estado === 'hecha');
  return {
    hechas: hechas.length,
    total: o.tareas.length,
    horasHechas: suma(hechas),
    horasPrevistas: suma(o.tareas),
    sinHoras: o.tareas.filter((t) => t.horas === null).length,
    siguiente:
      o.tareas.find((t) => t.estado === 'en_curso') ??
      o.tareas.find((t) => t.estado === 'pendiente' && bloqueoTarea(o, t) === null) ??
      null,
  };
}
