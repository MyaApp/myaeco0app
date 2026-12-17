import { esPerfil, type PerfilId } from './perfiles.js';

/**
 * Sesión firmada (HMAC-SHA256) compartida por la API y la web.
 * Formato: base64url(JSON de la carga) + "." + base64url(firma).
 * Usa Web Crypto, que existe en Node ≥ 20 y en el navegador / proxy de Next.
 */
export interface CargaSesion {
  /** id del usuario */
  sub: string;
  perfil: PerfilId;
  nombre: string;
  /** caducidad, en segundos Unix */
  exp: number;
}

/** Duración de una sesión en la web: 12 horas (una jornada de taller). */
export const SESION_SEGUNDOS = 12 * 60 * 60;
/**
 * Duración de una sesión en la MyaApp móvil: 30 días (decisión de Dirección, 17/12/2026),
 * para que el cliente no tenga que volver a entrar cada día. La API sigue comprobando en cada
 * llamada que el usuario existe y está activo, así que desactivarlo corta también estas sesiones.
 */
export const SESION_APP_SEGUNDOS = 30 * 24 * 60 * 60;
export const COOKIE_SESION = 'mya_sesion';

const codificador = new TextEncoder();

function aBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deBase64Url(texto: string): Uint8Array<ArrayBuffer> {
  const b = texto.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function clave(secreto: string): Promise<CryptoKey> {
  if (!secreto || secreto.length < 32) throw new Error('SESION_SECRETO debe tener al menos 32 caracteres.');
  return crypto.subtle.importKey('raw', codificador.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

export async function firmarSesion(
  datos: Omit<CargaSesion, 'exp'>,
  secreto: string,
  ahora = Math.floor(Date.now() / 1000),
  segundos: number = SESION_SEGUNDOS,
): Promise<string> {
  const carga: CargaSesion = { ...datos, exp: ahora + segundos };
  const cuerpo = aBase64Url(codificador.encode(JSON.stringify(carga)));
  const firma = new Uint8Array(await crypto.subtle.sign('HMAC', await clave(secreto), codificador.encode(cuerpo)));
  return `${cuerpo}.${aBase64Url(firma)}`;
}

/** Devuelve la carga si la firma es válida y no ha caducado; si no, null. */
export async function verificarSesion(
  token: string | undefined | null,
  secreto: string,
  ahora = Math.floor(Date.now() / 1000),
): Promise<CargaSesion | null> {
  if (!token) return null;
  const partes = token.split('.');
  if (partes.length !== 2) return null;
  try {
    const [cuerpo, firma] = partes;
    const ok = await crypto.subtle.verify('HMAC', await clave(secreto), deBase64Url(firma), codificador.encode(cuerpo));
    if (!ok) return null;
    const carga = JSON.parse(new TextDecoder().decode(deBase64Url(cuerpo))) as CargaSesion;
    if (typeof carga.sub !== 'string' || !esPerfil(carga.perfil) || typeof carga.exp !== 'number') return null;
    if (carga.exp <= ahora) return null;
    return carga;
  } catch {
    return null;
  }
}
