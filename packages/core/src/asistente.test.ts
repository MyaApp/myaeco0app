import { describe, expect, it } from 'vitest';
import { codigosEnTexto, interpretarOrden, responderDesdeDatos, type ContextoAsistente } from './index';

const ctx: ContextoAsistente = {
  vehiculos: [
    { matricula: '3833 DXH', vin: 'WBAVC31010VC43719' },
    { matricula: '4399 BVF', vin: 'WVWZZZ1KZ8W000001' },
  ],
  sistemas: ['Batería', 'Red CAN', 'Carrocería', 'Encendido', 'Admisión'],
  comprobaciones: [
    { id: 'enc-b1', texto: 'Resistencia bujía cilindro 1', tipo: 'medida' },
    { id: 'enc-b2', texto: 'Resistencia bujía cilindro 2', tipo: 'medida' },
    { id: 'enc-clema', texto: 'Clema de 12 V del Beru', tipo: 'check' },
  ],
};

describe('MYAasistente · órdenes de la guía', () => {
  it('abre un coche por matrícula', () => {
    expect(interpretarOrden('Abre el 4399 BVF', ctx)).toEqual({ tipo: 'abrir', vin: 'WVWZZZ1KZ8W000001' });
  });
  it('va a un sistema por nombre o sinónimo', () => {
    expect(interpretarOrden('Ve al encendido', ctx)).toEqual({ tipo: 'ir_sistema', sistema: 'Encendido' });
    expect(interpretarOrden('vete a las luces', ctx)).toEqual({ tipo: 'ir_sistema', sistema: 'Carrocería' });
    expect(interpretarOrden('ve al mazo', ctx)).toEqual({ tipo: 'ir_sistema', sistema: 'Red CAN' });
  });
  it('apunta una medida en la comprobación correcta', () => {
    expect(interpretarOrden('Apunta 0,5 en la bujía del cilindro 2', ctx)).toEqual({ tipo: 'apuntar', comprobacionId: 'enc-b2', valor: 0.5 });
    expect(interpretarOrden('apunta 1500 en la resistencia del cilindro dos', ctx)).toEqual({ tipo: 'apuntar', comprobacionId: 'enc-b2', valor: 1500 });
  });
  it('si la orden es ambigua no ejecuta: pide aclaración', () => {
    const o = interpretarOrden('Apunta 650 en la resistencia de la bujía', ctx);
    expect(o.tipo).toBe('aclarar');
    expect(o.tipo === 'aclarar' && o.opciones).toHaveLength(2);
  });
  it('cambia de fase, lee el siguiente paso y busca informes', () => {
    expect(interpretarOrden('Pasa a verificar', ctx)).toEqual({ tipo: 'fase', fase: 'verificar' });
    expect(interpretarOrden('Léeme la siguiente comprobación', ctx)).toEqual({ tipo: 'leer_siguiente' });
    expect(interpretarOrden('Busca informes Launch nuevos', ctx)).toEqual({ tipo: 'buscar_informes' });
    expect(interpretarOrden('¿Por dónde empiezo con este coche?', ctx)).toEqual({ tipo: 'por_donde_empiezo' });
  });
  it('lo demás es una pregunta', () => {
    expect(interpretarOrden('¿Qué significa el P0335?', ctx)).toEqual({ tipo: 'pregunta', texto: '¿Qué significa el P0335?' });
  });
});

describe('MYAasistente · respuestas con los datos del informe', () => {
  const dtcs = [{ codigo: '4A27', descripcion: 'Sensor inteligente de la batería, comunicación', ecu: 'DDE', estadoLiteral: 'Corriente', sistema: 'Batería' }];
  it('contesta un código que está en el informe, marcado como dato', () => {
    expect(responderDesdeDatos('¿Qué significa el 4A27?', dtcs)).toMatch(/^Dato del informe: 4A27 \(DDE\).*Corriente.*Batería/);
  });
  it('no contesta lo que no tiene', () => {
    expect(responderDesdeDatos('¿Qué significa el P0335?', dtcs)).toBeNull();
    expect(responderDesdeDatos('¿Cómo estás?', dtcs)).toBeNull();
  });
  it('detecta códigos en el texto', () => {
    expect(codigosEnTexto('mira el p0335 y el B1000-002')).toEqual(['P0335', 'B1000-002']);
  });
});
