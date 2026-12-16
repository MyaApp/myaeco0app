import { describe, expect, it } from 'vitest';
import { consiente, crearSobre, evaluarPuerta, validarCambioEstado, type Consentimientos } from './index.js';

const AHORA = '2026-12-16T10:00:00+01:00';
const decision = { otorgado: true, fecha: AHORA, avisoVersion: 'privacidad-1.0' };

describe('consentimientos separados (v2.1)', () => {
  it('autorizar una finalidad no autoriza las demás', () => {
    const c: Consentimientos = { ref: 'C-1', decisiones: { alta_vehiculo: decision } };
    expect(consiente(c, 'alta_vehiculo')).toBe(true);
    expect(consiente(c, 'compartir_con_taller')).toBe(false);
    expect(consiente(c, 'marketing')).toBe(false);
    expect(consiente({ ref: 'C-2', decisiones: { marketing: { ...decision, avisoVersion: '' } } }, 'marketing')).toBe(false);
  });
});

describe('sobre entre agentes (mya-agent-envelope/1.0)', () => {
  const datos = { identidad: { vin: 'WBAVC31010VC43719' }, sintomas: ['«no arranca en frío»'], telefono: '600000000', dni: 'X' };

  it('B2C → Técnico exige consentimiento para compartir con el taller', () => {
    const r = crearSobre({ origen: 'b2c', destino: 'tech', caseId: 'MYA-1', datos, ahora: AHORA });
    expect(r.ok).toBe(false);
  });

  it('solo pasan los campos permitidos del traspaso', () => {
    const c: Consentimientos = { ref: 'C-9', decisiones: { compartir_con_taller: decision } };
    const r = crearSobre({ origen: 'b2c', destino: 'tech', caseId: 'MYA-1', datos, consentimientos: c, ahora: AHORA });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.sobre.data)).toEqual(['identidad', 'sintomas']);
    expect(r.descartados).toEqual(['telefono', 'dni']);
    expect(r.sobre).toMatchObject({ schemaVersion: 'mya-agent-envelope/1.0', consentRef: 'C-9', workflowStatus: 'pending' });
  });

  it('Oficina nunca recibe la diagnosis', () => {
    const r = crearSobre({
      origen: 'manager',
      destino: 'office',
      caseId: 'MYA-1',
      datos: { hipotesis: ['regulador'], lecturas: [], importeAceptadoCent: 12000, estadoComercial: 'aceptado' },
      ahora: AHORA,
    });
    expect(r.ok && Object.keys(r.sobre.data)).toEqual(['importeAceptadoCent', 'estadoComercial']);
  });

  it('no hay traspasos fuera de los previstos ni sin caseId', () => {
    expect(crearSobre({ origen: 'tech', destino: 'office', caseId: 'MYA-1', datos, ahora: AHORA }).ok).toBe(false);
    expect(crearSobre({ origen: 'tech', destino: 'manager', caseId: ' ', datos, ahora: AHORA }).ok).toBe(false);
  });
});

describe('estados comunes del expediente', () => {
  const base = { actor: 'jefe', esModelo: false, fecha: AHORA, motivo: 'ok', evidencia: ['EV-1'] };
  it('se avanza de uno en uno y con evidencia', () => {
    expect(validarCambioEstado({ ...base, de: 'draft', a: 'pending' }).ok).toBe(true);
    expect(validarCambioEstado({ ...base, de: 'pending', a: 'approved' }).ok).toBe(false);
    expect(validarCambioEstado({ ...base, de: 'pending', a: 'validated', evidencia: [] }).ok).toBe(false);
    expect(validarCambioEstado({ ...base, de: 'validated', a: 'approved', motivo: '' }).ok).toBe(false);
  });
  it('el modelo no levanta una puerta de seguridad ni declara la verificación', () => {
    expect(validarCambioEstado({ ...base, de: 'blocked', a: 'in_progress', esModelo: true, bloqueoSeguridad: true }).ok).toBe(false);
    expect(validarCambioEstado({ ...base, de: 'blocked', a: 'in_progress', bloqueoSeguridad: true }).ok).toBe(true);
    expect(validarCambioEstado({ ...base, de: 'in_progress', a: 'verified', esModelo: true }).ok).toBe(false);
    expect(validarCambioEstado({ ...base, de: 'closed', a: 'blocked' }).ok).toBe(false);
  });
  it('una puerta sin evidencia no pasa', () => {
    expect(evaluarPuerta({ id: 'P1', criterio: 'VIN confirmado', evidencia: [], fecha: AHORA, cumple: true }).estado).toBe('pending');
    expect(evaluarPuerta({ id: 'P1', criterio: 'VIN confirmado', evidencia: ['foto'], fecha: AHORA, cumple: true }).estado).toBe('pass');
    expect(evaluarPuerta({ id: 'P1', criterio: 'VIN confirmado', evidencia: ['foto'], fecha: AHORA, cumple: false }).estado).toBe('blocked');
  });
});
