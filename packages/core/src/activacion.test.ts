import { describe, expect, it } from 'vitest';
import { REGLAS, esActivable, formatearCodigo, normalizarCodigo, normalizarMatricula, puede, puedeBorrarSuCuenta } from './index.js';

describe('códigos de activación del OBD MYA', () => {
  it('acepta lo que teclea el cliente y lo deja en la forma de la caja', () => {
    for (const entrada of ['MYA-7K3P-92QD', 'mya-7k3p-92qd', 'mya 7k3p 92qd', '7K3P92QD', '7k3p-92qd', ' MYA7K3P92QD ']) {
      expect(normalizarCodigo(entrada)).toBe('MYA-7K3P-92QD');
    }
  });

  it('rechaza lo que no puede ser un código', () => {
    // 0, O, 1, I, L y U no están en el alfabeto; la O se lee como 0 y también queda fuera.
    for (const entrada of ['MYA-7K3P-92Q0', 'MYA-7K3P-92QO', 'MYA-1K3P-92QD', 'MYA-7K3P-92QI', 'MYA-7K3P-92Q', 'MYA-7K3P-92QDX', '', 'x'.repeat(41)]) {
      expect(normalizarCodigo(entrada)).toBeNull();
    }
    expect(normalizarCodigo(12345678)).toBeNull();
    expect(normalizarCodigo(null)).toBeNull();
  });

  it('el alfabeto no tiene caracteres que se confundan', () => {
    expect(REGLAS.activacion.alfabeto).not.toMatch(/[01ILOU]/);
    expect(new Set(REGLAS.activacion.alfabeto).size).toBe(REGLAS.activacion.alfabeto.length);
    expect(formatearCodigo('ABCDEFGH')).toBe('MYA-ABCD-EFGH');
  });

  it('solo se activan códigos libres o vendidos', () => {
    expect(esActivable('libre')).toBe(true);
    expect(esActivable('vendido')).toBe(true);
    expect(esActivable('activado')).toBe(false);
    expect(esActivable('anulado')).toBe(false);
  });

  it('normaliza la matrícula sin inventar formato', () => {
    expect(normalizarMatricula('1234 abc')).toBe('1234ABC');
    expect(normalizarMatricula('3833-DXH')).toBe('3833DXH');
    expect(normalizarMatricula('ABC')).toBeNull();
    expect(normalizarMatricula('ABCDEF')).toBeNull(); // sin ningún número
    expect(normalizarMatricula(undefined)).toBeNull();
  });

  it('los lotes de códigos los gestionan Dirección y el jefe de taller', () => {
    expect(puede('ceo', 'codigos_obd')).toBe(true);
    expect(puede('jefe', 'codigos_obd')).toBe(true);
    expect(puede('practicas', 'codigos_obd')).toBe(false);
    expect(puede('cliente', 'codigos_obd')).toBe(false);
    expect(puede('gestoria', 'codigos_obd')).toBe(false);
  });

  it('las lecturas del OBD las ve el taller, no la gestoría ni las flotas', () => {
    expect(puede('ceo', 'lecturas_obd')).toBe(true);
    expect(puede('jefe', 'lecturas_obd')).toBe(true);
    expect(puede('practicas', 'lecturas_obd')).toBe(true);
    expect(puede('gestoria', 'lecturas_obd')).toBe(false);
    expect(puede('flotas', 'lecturas_obd')).toBe(false);
  });

  it('solo un cliente puede borrar su propia cuenta; la caja queda anulada', () => {
    expect(puedeBorrarSuCuenta('cliente')).toBe(true);
    for (const p of ['ceo', 'jefe', 'practicas', 'flotas', 'gestoria', 'desconocido']) expect(puedeBorrarSuCuenta(p)).toBe(false);
    expect(REGLAS.cuentas.estado_codigo_tras_borrar).toBe('anulado');
    expect(esActivable(REGLAS.cuentas.estado_codigo_tras_borrar)).toBe(false);
  });
});