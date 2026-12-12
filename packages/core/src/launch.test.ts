import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asignarSistema, clasificarEstado, parsearInformeLaunch } from './index';

const fx = (n: string) => readFileSync(join(__dirname, 'fixtures', n), 'utf8');

describe('estados de los informes Launch', () => {
  it('«No presente» es histórico aunque contenga «presente»', () => {
    expect(clasificarEstado('Sensor X No presente').estado).toBe('historico');
  });
  it('mapea los literales sin perderlos', () => {
    expect(clasificarEstado('Borne 15 salida 1 Corriente')).toMatchObject({ estado: 'activo', literal: 'Corriente', resto: 'Borne 15 salida 1' });
    expect(clasificarEstado('Regulación ABS MEMORIZADO')).toMatchObject({ estado: 'historico', literal: 'MEMORIZADO' });
    expect(clasificarEstado('Señal no plausible').estado).toBe('sin_estado');
  });
});

describe('Códigodeerror · BMW E90', () => {
  const inf = parsearInformeLaunch(fx('bmw-codigodeerror.txt'), 'BMW_WBAVC31010VC43719_2026-01-29013952AM.pdf');
  it('lee la cabecera y convierte las millas', () => {
    expect(inf).toMatchObject({
      tipo: 'Codigodeerror',
      vin: 'WBAVC31010VC43719',
      vinValido: true,
      marca: 'BMW',
      modelo: '320d',
      kmInforme: 275706,
      unidadKm: 'millas',
      km: 443706,
      fecha: '2026-01-29T01:39:52',
      matricula: null,
    });
    expect(inf.procedencia.matricula).toBe('missing');
  });
  it('lee los DTC con su centralita y estado, y une los repetidos con el más grave', () => {
    const a0be = inf.dtcs.find((d) => d.codigo === 'A0BE')!;
    expect(a0be).toMatchObject({ ecu: 'CAS', estado: 'activo', estadoLiteral: 'Corriente' });
    // 9CBD aparece como Historia y como Corriente: se queda Corriente
    expect(inf.dtcs.filter((d) => d.codigo === '9CBD')).toHaveLength(1);
    expect(inf.dtcs.find((d) => d.codigo === '9CBD')!.estado).toBe('activo');
    // 931B está en dos centralitas distintas: se conservan los dos
    expect(inf.dtcs.filter((d) => d.codigo === '931B').map((d) => d.ecu).sort()).toEqual(['FRM', 'KOMBI']);
    expect(inf.dtcs.length).toBe(29);
  });
  it('propone el sistema', () => {
    expect(inf.dtcs.find((d) => d.codigo === '4A27')!.sistema).toBe('Batería');
    expect(inf.dtcs.find((d) => d.codigo === 'A6D1')!.sistema).toBe('Refrigeración');
    expect(inf.dtcs.find((d) => d.codigo === '9309')!.sistema).toBe('Carrocería');
    expect(inf.dtcs.find((d) => d.codigo === 'A3B2')!.sistema).toBe('Red CAN');
  });
});

describe('AllSystemDTC · VW Golf V', () => {
  const inf = parsearInformeLaunch(fx('vw-allsystemdtc.txt'), 'VW_WVWZZZ1KZ8W000001_AllSystemDTC_20261208185939.pdf');
  it('lee la cabecera de una sola línea', () => {
    expect(inf).toMatchObject({
      tipo: 'AllSystemDTC',
      fase: 'pre',
      vin: 'WVWZZZ1KZ8W000001',
      matricula: '0000AAA',
      anio: '2008',
      km: 225570,
      unidadKm: 'km',
      tecnico: 'Salva',
      fecha: '2026-12-08T18:59:39',
      observaciones: 'cambio de distribución, cambio cojinetes cigueñal, y cambio de correas y fluidos.',
    });
  });
  it('lee los 17 DTC por sistema y los sistemas OK', () => {
    expect(inf.dtcs).toHaveLength(17);
    expect(inf.dtcs.find((d) => d.codigo === 'P3102')).toMatchObject({ ecu: '01 Electrónica del motor', sistema: 'Admisión' });
    expect(inf.dtcs.find((d) => d.codigo === '00668')).toMatchObject({ ecu: '03 Electrónica de los frenos', sistema: 'Batería' });
    expect(inf.dtcs.find((d) => d.codigo === '00857')!.ecu).toBe('56 Radio');
    expect(inf.sistemasOk).toContain('25 Inmovilizador');
    expect(inf.sistemasOk).toHaveLength(6);
  });
  it('los tipos de fallo VW no son estados: quedan sin estado y se avisa', () => {
    expect(inf.dtcs.every((d) => d.estado === 'sin_estado')).toBe(true);
    expect(inf.avisos.some((a) => a.includes('sin estado'))).toBe(true);
  });
});

describe('AllSystemDTC · Mercedes con texto desordenado', () => {
  const inf = parsearInformeLaunch(fx('mercedes-allsystemdtc.txt'), 'Mercedes-BenzCV_WDF63960313000001_AllSystemDTC_20260924003716.pdf');
  it('separa el nombre del sistema pegado al final de una línea', () => {
    expect(inf.dtcs.filter((d) => d.ecu === 'ECM - Módulo de Control del Motor (CDI4) Cilindro')).toHaveLength(3);
    expect(inf.dtcs.filter((d) => d.ecu === 'ESP - Programa Electrónico de Estabilidad').map((d) => d.codigo)).toEqual(['6800', '6808']);
  });
  it('usa el código entre paréntesis en los códigos Mercedes con comas', () => {
    expect(inf.dtcs.find((d) => d.codigo === 'P3432')).toMatchObject({ estado: 'historico', estadoLiteral: 'Almacenado' });
  });
  it('lee estados en mayúsculas y en otra línea', () => {
    expect(inf.dtcs.find((d) => d.codigo === 'B1000-002')!.estado).toBe('historico');
    expect(inf.dtcs.find((d) => d.codigo === '9393')).toMatchObject({ estado: 'historico', sistema: 'Airbag' });
    expect(inf.dtcs).toHaveLength(9);
  });
});

describe('asignarSistema', () => {
  it('por prefijo cuando no hay pistas', () => {
    expect(asignarSistema('U0100', 'Sin texto', null).sistema).toBe('Red CAN');
    expect(asignarSistema('ZZZZ', 'Sin texto', null)).toEqual({ sistema: 'Sin asignar', regla: 'ninguna' });
  });
  it('por centralita', () => {
    expect(asignarSistema('A0BE', 'Borne 15 salida 1', 'CAS')).toEqual({ sistema: 'Inmovilizador', regla: 'centralita' });
  });
});
