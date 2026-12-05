import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PERFILES, esPerfil } from '@mya/core';
import { MODULOS } from '@/components/modulos';

export function generateStaticParams() {
  return Object.keys(PERFILES).map((perfil) => ({ perfil }));
}

export default async function PanelPerfil({ params }: { params: Promise<{ perfil: string }> }) {
  const { perfil } = await params;
  if (!esPerfil(perfil)) notFound();
  const p = PERFILES[perfil];

  return (
    <main className="contenido">
      <Link href="/" className="etiqueta">← Cambiar de perfil</Link>
      <h1>{p.nombre}</h1>
      <p className="subtitulo">{p.descripcion}</p>
      <div className="barra-verde" />
      <div className="rejilla">
        {p.modulos.map((m) => {
          const info = MODULOS[m];
          const contenido = (
            <>
              <span className={`etiqueta ${info.ruta ? 'activa' : ''}`}>{info.ruta ? 'Disponible' : 'Próximamente'}</span>
              <h3>{info.titulo}</h3>
              <p>{info.descripcion}</p>
            </>
          );
          return info.ruta ? (
            <Link key={m} href={`${info.ruta}?perfil=${p.id}`} className="tarjeta">
              {contenido}
            </Link>
          ) : (
            <div key={m} className="tarjeta" aria-disabled="true" style={{ opacity: 0.7 }}>
              {contenido}
            </div>
          );
        })}
      </div>
    </main>
  );
}
