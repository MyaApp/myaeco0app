import { describe, expect, it } from 'vitest';
import {
  aCentimos,
  calcularPresupuesto,
  calcularSalud,
  comprobarTension,
  comprobarVerificacion,
  evaluarSaludExpediente,
  evaluarMedida,
  ordenarRuta,
  estadoPlan,
  formatearEuros,
  multiplicar,
  puede,
  vinValido,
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

describe('presupuesto (MYA Core 1.4)', () => {
  it('mano de obra a 45 €/h, piezas a coste + 30 % e IVA 21 %', () => {
    const p = calcularPresupuesto({
      manoObra: [{ descripcion: 'Diagnosis', horas: 1.5 }],
      piezas: [{ descripcion: 'Filtro', sistema: 'Admisión', gama: 'standard', cantidad: 2, costeUnitarioEur: 10 }],
    });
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
    expect(p.avisos[0].codigo).toBe('ECO_EN_SISTEMA_CRITICO');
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
  it('valida VIN y tensiones', () => {
    expect(vinValido(vin)).toBe(true);
    expect(vinValido('WBAVC31010VC4371O')).toBe(false);
    expect(comprobarTension(12.8, 14.2).apto).toBe(true);
    expect(comprobarTension(12.8, 18.4).marcha).toBe('sobretension');
    expect(comprobarTension(12.8).apto).toBe(false);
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
