'use client';

import { useState, type FormEvent } from 'react';
import { API } from './api';

/**
 * Borrado de la cuenta de cliente desde la web (enlace que pide Google Play).
 * Llama a la API directamente y no con api(): con una contraseña mal escrita, api() llevaría al login.
 */
export function FormularioBorrarCuenta() {
  const [estado, setEstado] = useState<'formulario' | 'enviando' | 'borrada'>('formulario');
  const [error, setError] = useState<string | null>(null);
  const [seguro, setSeguro] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setEstado('enviando');
    setError(null);
    try {
      const r = await fetch(`${API}/cuenta/borrar`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: datos.get('email'), clave: datos.get('clave') }),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { message?: string };
        throw new Error(j.message ?? `Error ${r.status}`);
      }
      setEstado('borrada');
    } catch (err) {
      setError(err instanceof TypeError ? 'No hay conexión con el servidor. Inténtalo de nuevo.' : (err as Error).message);
      setEstado('formulario');
    }
  }

  if (estado === 'borrada') {
    return (
      <div className="aviso" role="status">
        <b>Tu cuenta está borrada.</b> Hemos eliminado tus datos de acceso y las lecturas de tu OBD. Si tienes la MyaApp
        instalada, al abrirla te pedirá entrar de nuevo: ya puedes desinstalarla.
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="tarjeta" style={{ maxWidth: 460, display: 'grid', gap: '0.9rem' }}>
      <label style={{ display: 'grid', gap: '0.3rem' }}>
        Correo de tu cuenta
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label style={{ display: 'grid', gap: '0.3rem' }}>
        Contraseña
        <input name="clave" type="password" autoComplete="current-password" required />
      </label>
      <label style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start' }}>
        <input type="checkbox" checked={seguro} onChange={(e) => setSeguro(e.target.checked)} style={{ width: 'auto', marginTop: '0.3rem' }} />
        <span>Entiendo que el borrado es definitivo y que la caja de mi OBD MYA no se podrá volver a activar.</span>
      </label>
      {error && (
        <p role="alert" style={{ color: 'var(--mya-rojo)', margin: 0 }}>
          {error}
        </p>
      )}
      <button type="submit" className="boton boton-peligro" disabled={!seguro || estado === 'enviando'}>
        {estado === 'enviando' ? 'Borrando…' : 'Borrar mi cuenta'}
      </button>
    </form>
  );
}
