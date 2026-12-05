import Link from 'next/link';
import { PERFILES } from '@mya/core';

export default function Inicio() {
  return (
    <main className="contenido">
      <h1>Fusión App MYA</h1>
      <p className="subtitulo">Una sola app para todo el ecosistema MYA</p>
      <div className="barra-verde" />
      <h2 style={{ fontSize: '1.1rem', color: 'var(--mya-texto-2)' }}>¿Con qué perfil entras?</h2>
      <div className="rejilla" role="list">
        {Object.values(PERFILES).map((p) => (
          <Link key={p.id} href={`/${p.id}`} className="tarjeta" role="listitem">
            <span className="etiqueta">Capa {p.capa.replace('_', ' ')}</span>
            <h3>{p.nombre}</h3>
            <p>{p.descripcion}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
