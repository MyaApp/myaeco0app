'use client';

import { COOKIE_SESION, SESION_SEGUNDOS, type PerfilId } from '@mya/core';

const CLAVE = 'mya.sesion';

export interface SesionWeb {
  token: string;
  usuario: { nombre: string; perfil: PerfilId };
}

export function leerSesion(): SesionWeb | null {
  try {
    const s = localStorage.getItem(CLAVE);
    return s ? (JSON.parse(s) as SesionWeb) : null;
  } catch {
    return null;
  }
}

/** Guarda la sesión: localStorage para la API y cookie para que el servidor web deje ver las páginas. */
export function guardarSesion(s: SesionWeb) {
  localStorage.setItem(CLAVE, JSON.stringify(s));
  const seguro = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${COOKIE_SESION}=${s.token}; Path=/; Max-Age=${SESION_SEGUNDOS}; SameSite=Lax${seguro}`;
}

export async function cerrarSesion(destino = '/entrar') {
  localStorage.removeItem(CLAVE);
  document.cookie = `${COOKIE_SESION}=; Path=/; Max-Age=0; SameSite=Lax`;
  // Borra las páginas guardadas sin conexión para que no queden a la vista tras salir.
  if ('caches' in window) {
    const claves = await caches.keys();
    await Promise.all(claves.map((k) => caches.delete(k)));
  }
  location.href = destino;
}
