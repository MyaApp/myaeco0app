import { REGLAS as reglas } from './mya-rules.js';
import { aCentimos, multiplicar } from './money.js';

export type Gama = 'eco' | 'standard' | 'premium';

export interface LineaManoObra {
  descripcion: string;
  horas: number;
  /** Por defecto la tarifa vigente (45 €/h). Otras tarifas salen marcadas. */
  tarifaEurHora?: number;
}

export interface LineaPieza {
  descripcion: string;
  sistema: string;
  gama: Gama;
  cantidad: number;
  /** Coste real de proveedor sin IVA. Si falta → «a consultar», nunca se inventa. */
  costeUnitarioEur?: number;
  referencia?: string;
}

export interface Aviso {
  nivel: 'error' | 'aviso';
  codigo: 'TARIFA_NO_VIGENTE' | 'ECO_EN_SISTEMA_CRITICO' | 'PRECIO_A_CONSULTAR' | 'CANTIDAD_INVALIDA' | 'TARIFAS_SIN_APROBAR';
  mensaje: string;
}

export interface Presupuesto {
  manoObra: Array<LineaManoObra & { tarifaEurHora: number; importeCent: number; tarifaVigente: boolean }>;
  piezas: Array<LineaPieza & { precioVentaUnitarioCent: number | null; importeCent: number | null; aConsultar: boolean }>;
  baseImponibleCent: number;
  ivaCent: number;
  totalCent: number;
  /** true si hay líneas «a consultar»: el total no es definitivo. */
  totalProvisional: boolean;
  /**
   * v2.1: «estimate» (orientativo) mientras la pricingConfig no esté aprobada o haya precios a consultar;
   * «firm_quote» solo con tarifas aprobadas, sin errores y sin líneas a consultar.
   */
  tipo: 'estimate' | 'firm_quote';
  vinculante: boolean;
  tarifas: { version: string; estado: string; fechaEfecto: string | null; aprobadaPor: string | null };
  /** RD 1457/1986 art. 14: validez mínima del presupuesto escrito. */
  validezDiasHabiles: number;
  avisos: Aviso[];
  advertenciasTransparentes: string[];
}

const TARIFA = reglas.mano_de_obra.tarifa_vigente_eur_h;

export interface ConfigTarifas {
  version: string;
  estado: 'pendiente_aprobacion' | 'aprobada';
  fecha_efecto: string | null;
  aprobada_por: string | null;
}

/** La pricingConfig solo cuenta como aprobada con estado, fecha de efecto y responsable. */
export function tarifasAprobadas(c: ConfigTarifas = reglas.tarifas_config): boolean {
  return c.estado === 'aprobada' && !!c.fecha_efecto && !!c.aprobada_por;
}
const CRITICOS = new Set<string>(reglas.sistemas_criticos_sin_eco);

/**
 * Calcula un presupuesto según MYA Core 1.4:
 * mano de obra a 45 €/h, piezas a coste + 30 %, IVA 21 % desglosado.
 */
export function calcularPresupuesto(
  entrada: {
    manoObra: LineaManoObra[];
    piezas: LineaPieza[];
  },
  config: ConfigTarifas = reglas.tarifas_config,
): Presupuesto {
  const avisos: Aviso[] = [];
  const aprobadas = tarifasAprobadas(config);
  if (!aprobadas) {
    avisos.push({
      nivel: 'aviso',
      codigo: 'TARIFAS_SIN_APROBAR',
      mensaje: `Tarifas ${config.version} pendientes de aprobación: estimación orientativa, no vinculante.`,
    });
  }

  const manoObra = entrada.manoObra.map((l) => {
    const tarifa = l.tarifaEurHora ?? TARIFA;
    const tarifaVigente = tarifa === TARIFA;
    if (!tarifaVigente) {
      avisos.push({
        nivel: 'error',
        codigo: 'TARIFA_NO_VIGENTE',
        mensaje: `«${l.descripcion}» usa ${tarifa} €/h; la tarifa del cartel es ${TARIFA} €/h.`,
      });
    }
    if (!(l.horas > 0)) {
      avisos.push({ nivel: 'error', codigo: 'CANTIDAD_INVALIDA', mensaje: `«${l.descripcion}»: horas no válidas.` });
    }
    return { ...l, tarifaEurHora: tarifa, tarifaVigente, importeCent: multiplicar(aCentimos(tarifa), l.horas) };
  });

  const piezas = entrada.piezas.map((p) => {
    if (p.gama === 'eco' && CRITICOS.has(p.sistema)) {
      avisos.push({
        nivel: 'error',
        codigo: 'ECO_EN_SISTEMA_CRITICO',
        mensaje: `«${p.descripcion}»: la gama Eco-Friendly no se permite en ${p.sistema}.`,
      });
    }
    if (!(p.cantidad > 0)) {
      avisos.push({ nivel: 'error', codigo: 'CANTIDAD_INVALIDA', mensaje: `«${p.descripcion}»: cantidad no válida.` });
    }
    if (p.costeUnitarioEur === undefined || p.costeUnitarioEur === null) {
      avisos.push({ nivel: 'aviso', codigo: 'PRECIO_A_CONSULTAR', mensaje: `«${p.descripcion}»: precio a consultar.` });
      return { ...p, precioVentaUnitarioCent: null, importeCent: null, aConsultar: true };
    }
    const venta = multiplicar(aCentimos(p.costeUnitarioEur), 1 + reglas.moneda.margen_piezas);
    return { ...p, precioVentaUnitarioCent: venta, importeCent: multiplicar(venta, p.cantidad), aConsultar: false };
  });

  const baseImponibleCent =
    manoObra.reduce((s, l) => s + l.importeCent, 0) + piezas.reduce((s, p) => s + (p.importeCent ?? 0), 0);
  const ivaCent = multiplicar(baseImponibleCent, reglas.moneda.iva);

  const totalProvisional = piezas.some((p) => p.aConsultar);
  const vinculante = aprobadas && !totalProvisional && !avisos.some((a) => a.nivel === 'error');
  return {
    manoObra,
    piezas,
    baseImponibleCent,
    ivaCent,
    totalCent: baseImponibleCent + ivaCent,
    totalProvisional,
    tipo: vinculante ? 'firm_quote' : 'estimate',
    vinculante,
    tarifas: { version: config.version, estado: config.estado, fechaEfecto: config.fecha_efecto, aprobadaPor: config.aprobada_por },
    validezDiasHabiles: reglas.presupuesto_legal.validez_minima_dias_habiles,
    avisos,
    advertenciasTransparentes: [...reglas.advertencias_transparentes],
  };
}
