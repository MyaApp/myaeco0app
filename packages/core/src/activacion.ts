/**
 * Códigos de activación del OBD-II MYA (canon en REGLAS.activacion).
 * Funciones puras: las usan la API (alta y panel del taller) y la web (página del QR).
 * Generar códigos y calcular su huella necesita node:crypto, así que eso vive en la API.
 */
import { REGLAS } from './mya-rules.js';

const A = REGLAS.activacion;
const CUERPO_VALIDO = new RegExp(`^[${A.alfabeto}]{${A.longitud}}$`);

export type EstadoCodigo = (typeof A.estados)[number];

/** «7K3P92QD» → «MYA-7K3P-92QD». */
export function formatearCodigo(cuerpo: string): string {
  const mitad = A.longitud / 2;
  return `${A.prefijo}-${cuerpo.slice(0, mitad)}-${cuerpo.slice(mitad)}`;
}

/**
 * Lo que teclea o escanea el cliente, en la forma canónica MYA-XXXX-XXXX; null si no puede ser un código.
 * Acepta minúsculas, espacios, guiones y el prefijo opcional («mya 7k3p 92qd», «7K3P92QD»…).
 * La O se lee como 0 a petición de Dirección: como el alfabeto no tiene ni O ni 0, el código queda inválido
 * igual, pero así el error es el mismo para cualquier letra fuera del alfabeto.
 */
export function normalizarCodigo(entrada: unknown): string | null {
  if (typeof entrada !== 'string' || entrada.length > 40) return null;
  const limpio = entrada.toUpperCase().replace(/O/g, '0').replace(/[^A-Z0-9]/g, '');
  const conPrefijo = limpio.length === A.prefijo.length + A.longitud && limpio.startsWith(A.prefijo);
  const cuerpo = conPrefijo ? limpio.slice(A.prefijo.length) : limpio;
  return CUERPO_VALIDO.test(cuerpo) ? formatearCodigo(cuerpo) : null;
}

/**
 * Matrícula en mayúsculas y sin espacios ni guiones («1234 abc» → «1234ABC»); null si no lo parece.
 * No se comprueba el formato de cada país: el VIN lo confirma después el taller.
 */
export function normalizarMatricula(entrada: unknown): string | null {
  if (typeof entrada !== 'string' || entrada.length > 20) return null;
  const m = entrada.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{4,10}$/.test(m) && /\d/.test(m) ? m : null;
}

export function esActivable(estado: string): boolean {
  return (A.activables as readonly string[]).includes(estado);
}

/** ¿Puede este perfil borrar su propia cuenta? Solo clientes (ver REGLAS.cuentas). */
export function puedeBorrarSuCuenta(perfil: string): boolean {
  return (REGLAS.cuentas.borrado_propio as readonly string[]).includes(perfil);
}
