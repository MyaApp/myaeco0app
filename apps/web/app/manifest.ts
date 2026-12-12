import type { MetadataRoute } from 'next';

// Manifiesto de la app instalable (PWA). Colores = tokens --mya-fondo / --mya-fondo-2 de globals.css.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Fusión App MYA · Taller Pro',
    short_name: 'MYA Taller',
    description: 'Una sola app para taller, diagnosis, ERP y clientes de MYAeco0mission.',
    lang: 'es',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#040911',
    theme_color: '#07111b',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
