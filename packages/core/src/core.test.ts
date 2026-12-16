import { describe, expect, it } from 'vitest';
import {
  aCentimos,
  calcularPresupuesto,
  calcularSalud,
  comprobarTension,
  comprobarVerificacion,
  evaluarSaludExpediente,
  evaluarSalud,
  evaluarMedida,
  compararDtcObjetivo,
  tarifasAprobadas,
  REGLAS,
  type ConfigTarifas,
  ordenarRuta,
  estadoPlan,
  formatearEuros,
  multiplicar,
  puede,
  vinValido,
  actualizarTarea,
  bloqueoTarea,
  cambiarEstado,
  crearOrden,
  progresoOrden,
  registrarTension,
  registrarComparacionDtc,
  siguienteCodigo,
  tareasDesdeFases,
  transicionesPosibles,
  type OrdenTrabajo,
} from './index.js';

describe('money', () => {
  it('convierte euros a céntimos sin errores de coma flotante', () => {
    expect(aCentimos(0.1 + 0.2)).toBe(30);
    expect(aCentimos(1141.03)).toBe(114103);
  });
  it('redondea half-up al céntimo', () => {
    expect(multiplicar(5, 0.5)).toBe(3); // 2,5 → 3
    expect(multiplicar(105, 0.21)).toBe(22); // 22,05 → 22
    expect(multiplicar(250, 0.21)).toBe(53); // 52,5 → 53
  });
  it('formatea en español', () => {
    expect(formatearEuros(114103)).toBe('1.141,03 €');
  });
});

/** pricingConfig aprobada solo para los tests: en producción la aprueba dirección en mya-rules. */
const TARIFAS_APROBADAS: ConfigTarifas = {
  version: 'test',
  estado: 'aprobada',
  fecha_efecto: '2026-12-01',
  aprobada_por: 'ceo',
};

describe('presupuesto (MYA Core 1.4)', () => {
  it('mano de obra a 45 €/h, piezas a coste + 30 % e IVA 21 %', () => {
    const p = calcularPresupuesto(
      {
        manoObra: [{ descripcion: 'Diagnosis', horas: 1.5 }],
        piezas: [{ descripcion: 'Filtro', sistema: 'Admisión', gama: 'standard', cantidad: 2, costeUnitarioEur: 10 }],
      },
      TARIFAS_APROBADAS,
    );
    expect(p.manoObra[0].importeCent).toBe(6750);
    expect(p.piezas[0].precioVentaUnitarioCent).toBe(1300);
    expect(p.piezas[0].importeCent).toBe(2600);
    expect(p.baseImponibleCent).toBe(9350);
    expect(p.ivaCent).toBe(1964); // 1963,5 → 1964
    expect(p.totalCent).toBe(11314);
    expect(p.avisos).toHaveLength(0);
    expect(p.advertenciasTransparentes.length).toBeGreaterThan(0);
  });
  it('marca en rojo las tarifas 55 y 70 €/h', () => {
    const p = calcularPresupuesto({
      manoObra: [
        { descripcion: 'A', horas: 1, tarifaEurHora: 55 },
        { descripcion: 'B', horas: 1, tarifaEurHora: 70 },
      ],
      piezas: [],
    });
    expect(p.avisos.filter((a) => a.codigo === 'TARIFA_NO_VIGENTE' && a.nivel === 'error')).toHaveLength(2);
    expect(p.manoObra.every((l) => !l.tarifaVigente)).toBe(true);
  });
  it('prohíbe la gama Eco en frenos, dirección, airbag e inmovilizador', () => {
    const p = calcularPresupuesto({
      manoObra: [],
      piezas: [{ descripcion: 'Pastillas', sistema: 'Frenos', gama: 'eco', cantidad: 1, costeUnitarioEur: 20 }],
    });
    expect(p.avisos.some((a) => a.codigo === 'ECO_EN_SISTEMA_CRITICO' && a.nivel === 'error')).toBe(true);
  });
  it('las tarifas vigentes están aprobadas por dirección (core-1.4, efecto 16/12/2026)', () => {
    expect(tarifasAprobadas(REGLAS.tarifas_config)).toBe(true);
    const p = calcularPresupuesto({ manoObra: [{ descripcion: 'Diagnosis', horas: 1 }], piezas: [] });
    expect(p).toMatchObject({ tipo: 'firm_quote', vinculante: true, tarifas: { version: 'core-1.4', aprobadaPor: 'Dirección (CEO)' } });
  });
  it('v2.1: sin pricingConfig aprobada es una estimación no vinculante', () => {
    const p = calcularPresupuesto(
      { manoObra: [{ descripcion: 'Diagnosis', horas: 1 }], piezas: [] },
      { ...TARIFAS_APROBADAS, estado: 'pendiente_aprobacion' },
    );
    expect(p.tipo).toBe('estimate');
    expect(p.vinculante).toBe(false);
    expect(p.avisos.map((a) => a.codigo)).toContain('TARIFAS_SIN_APROBAR');
    expect(p.validezDiasHabiles).toBe(12);
    // Aprobación a medias (sin fecha de efecto o sin responsable) no cuenta.
    expect(tarifasAprobadas({ ...TARIFAS_APROBADAS, fecha_efecto: null })).toBe(false);
    expect(tarifasAprobadas({ ...TARIFAS_APROBADAS, aprobada_por: null })).toBe(false);
  });
  it('v2.1: con tarifas aprobadas y sin huecos es presupuesto firme', () => {
    const firme = calcularPresupuesto({ manoObra: [{ descripcion: 'Diagnosis', horas: 1 }], piezas: [] }, TARIFAS_APROBADAS);
    expect(firme).toMatchObject({ tipo: 'firm_quote', vinculante: true });
    const conHueco = calcularPresupuesto(
      { manoObra: [], piezas: [{ descripcion: 'Arnés', sistema: 'Red CAN', gama: 'premium', cantidad: 1 }] },
      TARIFAS_APROBADAS,
    );
    expect(conHueco).toMatchObject({ tipo: 'estimate', vinculante: false });
  });
  it('sin precio real la pieza queda «a consultar» y el total es provisional', () => {
    const p = calcularPresupuesto({
      manoObra: [],
      piezas: [{ descripcion: 'Arnés motor', sistema: 'Red CAN', gama: 'premium', cantidad: 1 }],
    });
    expect(p.piezas[0].aConsultar).toBe(true);
    expect(p.totalProvisional).toBe(true);
    expect(p.totalCent).toBe(0);
  });
});

describe('salud MYA-HS v1', () => {
  it('sin códigos = 100 y verde', () => {
    expect(calcularSalud({ dtcs: [] })).toMatchObject({ puntuacion: 100, semaforo: 'verde' });
  });
  it('aplica pesos y factores de estado', () => {
    const r = calcularSalud({
      dtcs: [
        { codigo: 'P0101', sistema: 'Admisión', estado: 'activo' }, // motor 10
        { codigo: 'C0035', sistema: 'Frenos', estado: 'intermitente' }, // seguridad 7,5
        { codigo: 'B1000', sistema: 'Carrocería', estado: 'historico' }, // 0
      ],
    });
    expect(r.correctivo).toBe(17.5);
    expect(r.puntuacion).toBe(82.5);
  });
  it('cuenta como máximo 3 códigos por subsistema', () => {
    const dtcs = ['A', 'B', 'C', 'D'].map((c) => ({ codigo: c, sistema: 'Carrocería', estado: 'activo' as const }));
    const r = calcularSalud({ dtcs });
    expect(r.correctivo).toBe(15);
    expect(r.descartados).toEqual(['D']);
  });
  it('fallo de seguridad activo → máximo 69', () => {
    const r = calcularSalud({ dtcs: [{ codigo: 'X', sistema: 'Airbag', estado: 'activo' }] });
    expect(r.puntuacion).toBe(69);
    expect(r.topeAplicado).toBe('fallo_seguridad_activo');
    expect(r.semaforo).toBe('ambar');
  });
  it('no arranca → máximo 39 y rojo', () => {
    const r = calcularSalud({ dtcs: [], noArranca: true });
    expect(r).toMatchObject({ puntuacion: 39, semaforo: 'rojo', topeAplicado: 'no_arranca' });
  });
  it('nunca baja de 5', () => {
    const r = calcularSalud({ dtcs: [], penalizacionMantenimiento: 200 });
    expect(r.puntuacion).toBe(5);
  });
});

describe('verificación', () => {
  const vin = 'WBAVC31010VC43719';
  it('exige Launch antes y después + 6 fotos', () => {
    expect(comprobarVerificacion({ vin, fotos: [] }).verificado).toBe(false);
    const ok = comprobarVerificacion({
      vin,
      fotos: ['1', '2', '3', '4', '5', '6'],
      informeLaunchPre: { id: 'a', vin },
      informeLaunchPost: { id: 'b', vin },
    });
    expect(ok).toEqual({ verificado: true, faltan: [] });
  });
  it('detecta VIN distinto en un informe', () => {
    const r = comprobarVerificacion({
      vin,
      fotos: ['1', '2', '3', '4', '5', '6'],
      informeLaunchPre: { id: 'a', vin },
      informeLaunchPost: { id: 'b', vin: 'WBAVC31010VC00000' },
    });
    expect(r.verificado).toBe(false);
  });
  it('no acepta el mismo informe como previo y posterior', () => {
    const r = comprobarVerificacion({
      vin,
      fotos: ['1', '2', '3', '4', '5', '6'],
      informeLaunchPre: { id: 'a', vin },
      informeLaunchPost: { id: 'a', vin },
    });
    expect(r.verificado).toBe(false);
    expect(r.faltan.some((f) => f.includes('son el mismo'))).toBe(true);
  });
  it('exige que la fase guardada del informe cuadre (pre antes, post después)', () => {
    const fotos = ['1', '2', '3', '4', '5', '6'];
    const mal = comprobarVerificacion({
      vin,
      fotos,
      informeLaunchPre: { id: 'a', vin, fase: 'post' },
      informeLaunchPost: { id: 'b', vin, fase: 'diagnostico' },
    });
    expect(mal.faltan).toHaveLength(2);
    const bien = comprobarVerificacion({
      vin,
      fotos,
      informeLaunchPre: { id: 'a', vin, fase: 'pre' },
      informeLaunchPost: { id: 'b', vin, fase: 'post' },
    });
    expect(bien.verificado).toBe(true);
  });
  it('valida VIN y tensiones', () => {
    expect(vinValido(vin)).toBe(true);
    expect(vinValido('WBAVC31010VC4371O')).toBe(false);
    expect(comprobarTension(12.8, 18.4).marcha).toBe('sobretension');
    expect(comprobarTension(12.8).apto).toBe(false);
  });
  it('v2.1: la tensión se compara con la especificación OEM, no con un rango universal', () => {
    const sinEspec = comprobarTension(12.8, 14.2);
    expect(sinEspec).toMatchObject({ apto: false, referencia: 'orientativa', reposo: 'ok', marcha: 'ok' });
    const agm = { reposoMinV: 12.7, reposoMaxV: 13.2, marchaMaxV: 14.9, fuente: 'ISTA · batería AGM' };
    expect(comprobarTension(12.8, 14.8, agm)).toMatchObject({ apto: true, referencia: 'oem' });
    expect(comprobarTension(12.6, 14.2, agm)).toMatchObject({ apto: false, reposo: 'bajo' });
    expect(comprobarTension(12.8, 14.2, { ...agm, fuente: '' }).referencia).toBe('orientativa');
  });
  it('v2.1: compara los DTC objetivo antes y después de reparar', () => {
    const pre = [
      { codigo: '4A27', estado: 'activo' as const },
      { codigo: '9CB6', estado: 'activo' as const },
      { codigo: 'D90C', estado: 'historico' as const },
    ];
    const ok = compararDtcObjetivo(['4A27', '9CB6'], pre, [{ codigo: 'D90C', estado: 'historico' }]);
    expect(ok.estado).toBe('pass');
    expect(ok.objetivo.map((f) => f.resultado)).toEqual(['resuelto', 'resuelto']);
    const sigue = compararDtcObjetivo(['4A27'], pre, [{ codigo: '4A27', estado: 'intermitente' }]);
    expect(sigue.estado).toBe('blocked');
    // Un informe posterior no tiene que estar vacío: los códigos nuevos se explican.
    const nuevo = compararDtcObjetivo(['4A27'], pre, [{ codigo: 'P0335', estado: 'activo' }]);
    expect(nuevo).toMatchObject({ estado: 'pending', nuevos: ['P0335'] });
    expect(compararDtcObjetivo(['4A27'], pre, [{ codigo: 'P0335', estado: 'activo' }], ['P0335']).estado).toBe('pass');
    expect(compararDtcObjetivo(['4A27'], pre, null).estado).toBe('pending');
  });
});

describe('perfiles', () => {
  it('el técnico en prácticas no cierra reparaciones ni ve MEHA', () => {
    expect(puede('practicas', 'cerrar_reparacion')).toBe(false);
    expect(puede('practicas', 'meha')).toBe(false);
    expect(puede('jefe', 'cap_table')).toBe(false);
    expect(puede('gestoria', 'diagnosis')).toBe(false);
    expect(puede('ceo', 'meha')).toBe(true);
  });
});

describe('salud v2.1: seguridad, prioridad y puntuación separadas', () => {
  const dtcs = [
    { codigo: '5DF7', sistema: 'Frenos', estado: 'activo' as const },
    { codigo: '9CB6', sistema: 'Carrocería', estado: 'historico' as const },
  ];
  it('con la fórmula sin validar el score es null y no hay bandas', () => {
    expect(REGLAS.salud.formula.estado).toBe('no_validada');
    const r = evaluarSalud({ dtcs });
    expect(r).toMatchObject({ healthScore: null, healthScoreStatus: 'formula_not_validated', semaforo: null, prioridadRevision: 'alta' });
    expect(r.safetyFlags).toEqual(['5DF7 · Frenos (activo)']);
  });
  it('solo con la fórmula aprobada hay puntuación', () => {
    const r = evaluarSalud({ dtcs }, true);
    expect(r.healthScoreStatus).toBe('calculado');
    expect(r.healthScore).toBe(69);
    expect(evaluarSalud({ dtcs: [{ codigo: 'X', sistema: 'Turbo', estado: 'sin_estado' }] }, true)).toMatchObject({
      healthScore: null,
      healthScoreStatus: 'faltan_estados',
      prioridadRevision: 'normal',
    });
  });
});

describe('salud de un expediente con DTC sin estado', () => {
  it('no calcula si falta el estado de algún DTC y dice cuáles', () => {
    const r = evaluarSaludExpediente({
      dtcs: [
        { codigo: '9CB6', sistema: 'Carrocería', estado: 'activo' },
        { codigo: '5DF7', sistema: 'Batería', estado: 'sin_estado' },
      ],
    });
    expect(r).toMatchObject({ calculable: false, sinEstado: ['5DF7'] });
  });
  it('calcula normal si todos tienen estado', () => {
    const r = evaluarSaludExpediente({ dtcs: [{ codigo: '9CB6', sistema: 'Carrocería', estado: 'activo' }] });
    expect(r.calculable && r.resultado.puntuacion).toBe(95);
  });
});

describe('plantilla del técnico', () => {
  const bujia = { id: 'b1', texto: 'Bujía cil. 1', tipo: 'medida' as const, unidad: 'Ω', min: 0.4, max: 0.6 };
  const conector = { id: 'c1', texto: 'Conector sin corrosión', tipo: 'check' as const };

  it('evalúa EN RANGO / FUERA y no juzga sin rango', () => {
    expect(evaluarMedida(bujia, 0.5)).toBe('en_rango');
    expect(evaluarMedida(bujia, 1500)).toBe('fuera');
    expect(evaluarMedida(bujia, undefined)).toBe('sin_medida');
    expect(evaluarMedida({}, 12)).toBe('sin_rango');
  });

  it('ordena la ruta por gravedad y jerarquía', () => {
    const dtcs = [
      { sistema: 'Carrocería', estado: 'activo' as const },
      { sistema: 'Batería', estado: 'sin_estado' as const },
      { sistema: 'Encendido', estado: 'historico' as const },
    ];
    expect(ordenarRuta(['Encendido', 'Batería', 'Carrocería', 'Frenos'], dtcs)).toEqual(['Carrocería', 'Batería', 'Encendido', 'Frenos']);
  });

  it('si no arranca, van delante inmovilizador, encendido, batería y combustible', () => {
    const dtcs = [{ sistema: 'Carrocería', estado: 'activo' as const }];
    expect(ordenarRuta(['Carrocería', 'Batería', 'Encendido'], dtcs, { noArranca: true })).toEqual(['Encendido', 'Batería', 'Carrocería']);
  });

  it('puerta 1→2: sin medida que confirme la avería no se repara', () => {
    const e = estadoPlan([bujia, conector], { medidas: { b1: 0.5 }, checks: { c1: 'ok' } });
    expect(e.faseMaxima).toBe('comprobar');
    expect(e.puerta).toMatch(/confirme la avería/);
  });

  it('puertas 2→3 y cierre', () => {
    const comps = [bujia, conector];
    expect(estadoPlan(comps, { medidas: { b1: 1500 }, checks: {} }).faseMaxima).toBe('reparar');
    const montada = estadoPlan(comps, { medidas: { b1: 1500 }, checks: {}, piezaMontada: true });
    expect(montada).toMatchObject({ faseMaxima: 'verificar', terminado: false });
    const ok = estadoPlan(comps, { medidas: { b1: 0.5 }, checks: { c1: 'ok' }, confirmada: true, piezaMontada: true, launchSinActivos: true });
    expect(ok).toMatchObject({ terminado: true, puerta: null });
  });

  it('el técnico en prácticas tiene la plantilla; gestoría no', () => {
    expect(puede('practicas', 'plantilla')).toBe(true);
    expect(puede('gestoria', 'plantilla')).toBe(false);
  });
});

describe('plan: la confirmación de la avería no se pierde al reparar', () => {
  const bujia = { id: 'b1', texto: 'Bujía', tipo: 'medida' as const, min: 0.4, max: 0.6 };
  it('marcar pieza montada sin confirmar no salta la puerta', () => {
    expect(estadoPlan([bujia], { medidas: {}, checks: {}, piezaMontada: true }).faseMaxima).toBe('comprobar');
  });
  it('tras reparar, la medida en rango no devuelve el plan a comprobar', () => {
    const e = estadoPlan([bujia], { medidas: { b1: 0.5 }, checks: {}, confirmada: true, piezaMontada: true, launchSinActivos: true });
    expect(e.terminado).toBe(true);
  });
});

describe('ruta con causa raíz confirmada', () => {
  it('el origen va primero aunque otro sistema tenga más activos', () => {
    const dtcs = [
      { sistema: 'Carrocería', estado: 'activo' as const },
      { sistema: 'Batería', estado: 'sin_estado' as const },
    ];
    expect(ordenarRuta(['Carrocería', 'Batería', 'Red CAN'], dtcs, { causaRaiz: ['Batería', 'Red CAN'] })).toEqual([
      'Batería',
      'Red CAN',
      'Carrocería',
    ]);
  });
});

describe('órdenes de trabajo', () => {
  const VIN = 'WBAVC31010VC43719';
  const AHORA = '2026-12-12T10:00:00.000Z';
  const fases = [
    { id: 'T000', titulo: 'Preparación', horas: null, requiere: [], requiereTension: false },
    { id: 'T001', titulo: 'Regulador', horas: 2, requiere: ['T000'], requiereTension: false },
    { id: 'T003', titulo: 'Beru', horas: 1.5, requiere: ['T001', 'T999'], requiereTension: true },
  ];
  const nueva = (): OrdenTrabajo =>
    crearOrden({ codigo: 'OT-2026-0001', vin: VIN, perfil: 'jefe', ahora: AHORA, tareas: tareasDesdeFases(fases, [{ sistema: 'Batería', fases: ['T001'] }]) });
  const presupuestoOk = calcularPresupuesto({ manoObra: [{ descripcion: 'Regulador', horas: 2 }], piezas: [] }, TARIFAS_APROBADAS);
  const avanzar = (o: OrdenTrabajo, ...destinos: Parameters<typeof cambiarEstado>[1][]) =>
    destinos.reduce((acc, d) => {
      const r = cambiarEstado(acc, d, { perfil: 'jefe', ahora: AHORA, presupuesto: presupuestoOk });
      if (!r.ok) throw new Error(r.motivo);
      return r.orden;
    }, o);

  it('numera las órdenes por año sin repetir', () => {
    expect(siguienteCodigo(2026, ['OT-2026-0145', 'OT-2025-0900'])).toBe('OT-2026-0146');
    expect(siguienteCodigo(2027, ['OT-2026-0145'])).toBe('OT-2027-0001');
  });

  it('las tareas salen de las fases sin inventar horas ni dependencias', () => {
    const o = nueva();
    expect(o.tareas.map((t) => t.horas)).toEqual([null, 2, 1.5]);
    expect(o.tareas[1].sistema).toBe('Batería');
    expect(o.tareas[2].requiere).toEqual(['T001']); // T999 no existe en el plan
    expect(progresoOrden(o)).toMatchObject({ total: 3, horasPrevistas: 3.5, sinHoras: 1 });
  });

  it('el técnico en prácticas no presupuesta ni cierra', () => {
    const o = nueva();
    expect(transicionesPosibles(o, 'practicas')).toEqual([]);
    expect(transicionesPosibles(o, 'jefe')).toEqual(['presupuestada']);
    const r = cambiarEstado(avanzar(o, 'presupuestada', 'aprobada', 'en_curso'), 'cerrada', { perfil: 'practicas', ahora: AHORA });
    expect(r.ok).toBe(false);
  });

  it('no se presupuesta con errores ni se aprueba con precios a consultar', () => {
    const malo = calcularPresupuesto({ manoObra: [{ descripcion: 'X', horas: 1, tarifaEurHora: 55 }], piezas: [] });
    expect(cambiarEstado(nueva(), 'presupuestada', { perfil: 'jefe', ahora: AHORA, presupuesto: malo }).ok).toBe(false);
    const provisional = calcularPresupuesto(
      {
        manoObra: [{ descripcion: 'X', horas: 1 }],
        piezas: [{ descripcion: 'Regulador', sistema: 'Batería', gama: 'standard', cantidad: 1 }],
      },
      TARIFAS_APROBADAS,
    );
    const r = cambiarEstado(nueva(), 'presupuestada', { perfil: 'jefe', ahora: AHORA, presupuesto: provisional });
    expect(r.ok).toBe(true);
    if (r.ok) expect(cambiarEstado(r.orden, 'aprobada', { perfil: 'jefe', ahora: AHORA }).ok).toBe(false);
  });

  it('v2.1: una estimación no vinculante no se aprueba', () => {
    const estimacion = calcularPresupuesto(
      { manoObra: [{ descripcion: 'X', horas: 1 }], piezas: [] },
      { ...TARIFAS_APROBADAS, estado: 'pendiente_aprobacion' },
    );
    const r = cambiarEstado(nueva(), 'presupuestada', { perfil: 'jefe', ahora: AHORA, presupuesto: estimacion });
    expect(r.ok).toBe(true);
    const a = r.ok && cambiarEstado(r.orden, 'aprobada', { perfil: 'jefe', ahora: AHORA });
    expect(a && !a.ok && a.motivo).toMatch(/no vinculante/);
  });

  it('no salta estados', () => {
    expect(cambiarEstado(nueva(), 'en_curso', { perfil: 'ceo', ahora: AHORA }).ok).toBe(false);
  });

  it('las tareas esperan a la aprobación, a sus dependencias y a la tensión', () => {
    let o = nueva();
    expect(bloqueoTarea(o, o.tareas[0])).toMatch(/aprobación/);
    o = avanzar(o, 'presupuestada', 'aprobada', 'en_curso');
    expect(bloqueoTarea(o, o.tareas[0])).toBeNull();
    expect(actualizarTarea(o, 'T001', { estado: 'en_curso' }, { perfil: 'practicas', ahora: AHORA }).ok).toBe(false);
    for (const id of ['T000', 'T001']) {
      const r = actualizarTarea(o, id, { estado: 'hecha' }, { perfil: 'practicas', ahora: AHORA });
      if (!r.ok) throw new Error(r.motivo);
      o = r.orden;
    }
    expect(bloqueoTarea(o, o.tareas[2])).toMatch(/tensión/);
    const espec = { reposoMinV: 12.4, reposoMaxV: 13.3, marchaMaxV: 14.8, fuente: 'ISTA' };
    const sinEspec = registrarTension(o, 12.6, 14.1, { perfil: 'practicas', ahora: AHORA });
    expect(sinEspec.ok && bloqueoTarea(sinEspec.orden, sinEspec.orden.tareas[2])).toMatch(/especificación/);
    const fuera = registrarTension(o, 12.6, 18.4, { perfil: 'practicas', ahora: AHORA }, espec);
    expect(fuera.ok && bloqueoTarea(fuera.orden, fuera.orden.tareas[2])).toMatch(/tensión/);
    const bien = registrarTension(o, 12.6, 14.1, { perfil: 'practicas', ahora: AHORA }, espec);
    expect(bien.ok && bloqueoTarea(bien.orden, bien.orden.tareas[2])).toBeNull();
    expect(registrarTension(o, 12.6, 14.1, { perfil: 'practicas', ahora: AHORA }, { ...espec, fuente: ' ' }).ok).toBe(false);
    expect(registrarTension(o, NaN, 14, { perfil: 'practicas', ahora: AHORA }).ok).toBe(false);
  });

  it('no se reabre una tarea si hay posteriores empezadas', () => {
    let o = avanzar(nueva(), 'presupuestada', 'aprobada', 'en_curso');
    for (const id of ['T000', 'T001']) {
      const r = actualizarTarea(o, id, { estado: 'hecha' }, { perfil: 'jefe', ahora: AHORA });
      if (r.ok) o = r.orden;
    }
    expect(actualizarTarea(o, 'T000', { estado: 'pendiente' }, { perfil: 'jefe', ahora: AHORA }).ok).toBe(false);
  });

  const pre = {
    id: '10',
    vin: VIN,
    fase: 'pre',
    dtcs: [
      { codigo: '4A27', estado: 'activo' as const },
      { codigo: '9CB6', estado: 'intermitente' as const },
      { codigo: 'D90C', estado: 'historico' as const },
    ],
  };
  const post = { id: '11', vin: VIN, fase: 'post', dtcs: [{ codigo: 'D90C', estado: 'historico' as const }] };

  it('exporta a la OT la comparación de DTC objetivo antes/después', () => {
    const o = avanzar(nueva(), 'presupuestada', 'aprobada', 'en_curso');
    const r = registrarComparacionDtc(o, { pre, post }, { perfil: 'practicas', ahora: AHORA });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.orden.comparacionDtc).toMatchObject({ estado: 'pass', informePreId: '10', informePostId: '11', objetivoPorDefecto: true });
    expect(r.orden.comparacionDtc!.objetivo.map((f) => f.codigo)).toEqual(['4A27', '9CB6']); // activos e intermitentes del previo
    expect(r.orden.historial.at(-1)!.texto).toMatch(/^Comparación DTC PASS: 2 objetivo \(2 resueltos/);
    // Sin informe posterior se exporta igual, pero sin verificar.
    const sinPost = registrarComparacionDtc(o, { pre, post: null, objetivo: ['4a27'] }, { perfil: 'practicas', ahora: AHORA });
    expect(sinPost.ok && sinPost.orden.comparacionDtc).toMatchObject({ estado: 'pending', informePostId: null, objetivoPorDefecto: false });
  });

  it('la comparación no acepta informes de otro coche, de otra fase ni repetidos', () => {
    const o = nueva();
    const ctx = { perfil: 'practicas' as const, ahora: AHORA };
    expect(registrarComparacionDtc(o, { pre: { ...pre, vin: 'WBAVC31010VC43710' }, post }, ctx).ok).toBe(false);
    expect(registrarComparacionDtc(o, { pre, post: { ...post, fase: 'pre' } }, ctx).ok).toBe(false);
    expect(registrarComparacionDtc(o, { pre, post: { ...post, id: '10' } }, ctx).ok).toBe(false);
    expect(registrarComparacionDtc(o, { pre: { ...pre, dtcs: [] }, post }, ctx).ok).toBe(false);
  });

  it('solo se cierra con todo hecho, la verificación completa y los DTC objetivo resueltos', () => {
    let o = avanzar(nueva(), 'presupuestada', 'aprobada', 'en_curso');
    const exp = {
      informeLaunchPre: { id: '10', vin: VIN },
      informeLaunchPost: { id: '11', vin: VIN },
      fotos: ['1', '2', '3', '4', '5', '6'],
    };
    const r1 = cambiarEstado(o, 'cerrada', { perfil: 'jefe', ahora: AHORA, expediente: exp });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.faltan).toHaveLength(4); // 3 tareas + sin comparación
    o = { ...o, tareas: o.tareas.map((t) => ({ ...t, estado: 'hecha' as const })) };
    expect(cambiarEstado(o, 'cerrada', { perfil: 'jefe', ahora: AHORA, expediente: exp }).ok).toBe(false);

    const sigue = registrarComparacionDtc(o, { pre, post: { ...post, dtcs: [{ codigo: '4A27', estado: 'activo' }] } }, { perfil: 'jefe', ahora: AHORA });
    if (!sigue.ok) throw new Error(sigue.motivo);
    const r2 = cambiarEstado(sigue.orden, 'cerrada', { perfil: 'jefe', ahora: AHORA, expediente: exp });
    expect(!r2.ok && r2.faltan).toEqual(['DTC objetivo que siguen tras reparar: 4A27']);

    const bien = registrarComparacionDtc(o, { pre, post }, { perfil: 'jefe', ahora: AHORA });
    if (!bien.ok) throw new Error(bien.motivo);
    expect(cambiarEstado(bien.orden, 'cerrada', { perfil: 'jefe', ahora: AHORA, expediente: { ...exp, fotos: ['1'] } }).ok).toBe(false);
    const otroInforme = cambiarEstado(bien.orden, 'cerrada', {
      perfil: 'jefe',
      ahora: AHORA,
      expediente: { ...exp, informeLaunchPost: { id: '12', vin: VIN } },
    });
    expect(!otroInforme.ok && otroInforme.faltan?.join(' ')).toMatch(/otro informe posterior/);
    const r3 = cambiarEstado(bien.orden, 'cerrada', { perfil: 'jefe', ahora: AHORA, expediente: exp });
    expect(r3.ok && r3.orden.senior).toBe('jefe');
  });
});
