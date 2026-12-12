'use client';

import { useEffect } from 'react';

/** Registra el service worker para que la app se pueda instalar (solo en producción). */
export function RegistrarSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* Sin service worker la web sigue funcionando; solo no se instala. */
    });
  }, []);
  return null;
}
