'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import type { PerfilId } from '@mya/core';
import { api } from './api';
import { guardarSesion } from './sesion';

export function FormularioEntrar() {
  const volver = useSearchParams().get('volver');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setEnviando(true);
    setError(null);
    try {
      const r = await api<{ token: string; usuario: { nombre: string; perfil: PerfilId } }>('/sesion/entrar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: datos.get('email'), clave: datos.get('clave') }),
      });
      guardarSesion(r);
      // Solo rutas internas: evita redirecciones a otras webs.
      const destino = volver && volver.startsWith('/') && !volver.startsWith('//') ? volver : `/${r.usuario.perfil}`;
      location.href = destino;
    } catch (err) {
      setError((err as Error).message);
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="tarjeta" style={{ maxWidth: 420, display: 'grid', gap: '0.9rem' }}>
      <label style={{ display: 'grid', gap: '0.3rem' }}>
        Correo
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label style={{ display: 'grid', gap: '0.3rem' }}>
        Contraseña
        <input name="clave" type="password" autoComplete="current-password" required />
      </label>
      {error && (
        <p role="alert" style={{ color: 'var(--mya-rojo)', margin: 0 }}>
          {error}
        </p>
      )}
      <button type="submit" className="boton" disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}
