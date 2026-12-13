import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { BarraSesion } from '@/components/BarraSesion';
import { RegistrarSW } from '@/components/RegistrarSW';
import './globals.css';

export const metadata: Metadata = {
  title: 'Fusión App MYA · MYA Energy Systems',
  description: 'Una sola app para taller, diagnosis, ERP y clientes de MYAeco0mission.',
  applicationName: 'Fusión App MYA',
  appleWebApp: { capable: true, title: 'MYA Taller', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/icono-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = { themeColor: '#040911', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600&family=JetBrains+Mono:wght@400;600&family=Oswald:wght@500;600&display=swap"
        />
      </head>
      <body>
        <header className="cabecera">
          <Link href="/" className="marca" aria-label="Inicio · MYA Energy Systems">
            {/* Emblema oficial: coloca el archivo en public/brand/emblema.png (ver README de esa carpeta). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/emblema.png" alt="" />
            <span className="marca-texto">
              MYA Energy <b>Systems</b>
            </span>
          </Link>
          <BarraSesion />
        </header>
        {children}
        <RegistrarSW />
      </body>
    </html>
  );
}
