import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (clave: string, sal: Buffer, largo: number) => Promise<Buffer>;
export const CLAVE_MINIMA = 10;

/** Cifra una contraseña con scrypt y sal aleatoria: «scrypt$sal$hash» en base64url. */
export async function cifrarClave(clave: string): Promise<string> {
  if (clave.length < CLAVE_MINIMA) throw new Error(`La contraseña debe tener al menos ${CLAVE_MINIMA} caracteres.`);
  const sal = randomBytes(16);
  const hash = await scryptAsync(clave, sal, 64);
  return `scrypt$${sal.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function comprobarClave(clave: string, guardado: string): Promise<boolean> {
  const [alg, sal, hash] = guardado.split('$');
  if (alg !== 'scrypt' || !sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64url');
  const calculado = await scryptAsync(clave, Buffer.from(sal, 'base64url'), esperado.length);
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}
