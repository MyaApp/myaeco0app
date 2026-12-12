'use client';

import { useEffect, useState } from 'react';
import { PERFILES } from '@mya/core';
import { cerrarSesion, leerSesion, type SesionWeb } from './sesion';

/** Nombre del usuario y botón «Salir» en la cabecera. */
export function BarraSesion() {
  const [s, setS] = useState<SesionWeb | null>(null);
  useEffect(() => setS(leerSesion()), []);
  if (!s) return null;
  return (
    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
      <span style={{ color: 'var(--mya-texto-2)', fontSize: '0.9rem' }}>
        {s.usuario.nombre} · {PERFILES[s.usuario.perfil]?.nombre}
      </span>
      <button type="button" className="boton-quitar" onClick={() => cerrarSesion()}>
        Salir
      </button>
    </div>
  );
}
