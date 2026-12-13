'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type EstadoLaunch, type ResumenInforme } from './api';
import { Asistente } from './Asistente';

const MATCH = {
  ok: { texto: 'Unido al vehículo', clase: 'verde' },
  nuevo: { texto: 'Vehículo nuevo', clase: '' },
  pendiente: { texto: 'VIN sin confirmar', clase: 'ambar' },
} as const;

/** Tarjeta «Launch X-431 → Drive → tu plantilla» de Mi cola. */
export function TarjetaLaunch() {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoLaunch | null>(null);
  const [informes, setInformes] = useState<ResumenInforme[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [nuevo, setNuevo] = useState<{ id: string; texto: string; cuenta: number } | null>(null);
  const conocidos = useRef<Set<string> | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [e, l] = await Promise.all([api<EstadoLaunch>('/launch/estado'), api<ResumenInforme[]>('/launch/informes')]);
      setEstado(e);
      setInformes(l);
      setError(null);
      // Aviso de informe nuevo (solo los que llegan con la pantalla abierta)
      if (conocidos.current) {
        const llega = l.find((i) => !conocidos.current!.has(i.id));
        if (llega) setNuevo({ id: llega.id, texto: `${llega.marca ?? ''} ${llega.matricula ?? llega.vin ?? ''}`.trim(), cuenta: 5 });
      }
      conocidos.current = new Set(l.map((i) => i.id));
    } catch {
      setError('No hay conexión con el servidor de la app.');
    }
  }, []);

  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 60_000);
    return () => clearInterval(t);
  }, [cargar]);

  // El coche se abre solo a los 5 s, salvo que el técnico diga que no.
  useEffect(() => {
    if (!nuevo) return;
    if (nuevo.cuenta <= 0) {
      router.push(`/tecnico/informe/${nuevo.id}`);
      return;
    }
    const t = setTimeout(() => setNuevo((n) => (n ? { ...n, cuenta: n.cuenta - 1 } : n)), 1000);
    return () => clearTimeout(t);
  }, [nuevo, router]);

  const buscarAhora = async () => {
    setBuscando(true);
    setMensaje(null);
    try {
      const r = await api<{ resultados: { estado: string; nombreArchivo: string; error?: string }[] }>('/launch/buscar', { method: 'POST' });
      const n = r.resultados.filter((x) => x.estado === 'importado').length;
      const e = r.resultados.filter((x) => x.estado === 'error');
      setMensaje(n ? `${n} informe(s) nuevo(s).` : 'No hay informes nuevos en Drive.');
      if (e.length) setError(e.map((x) => `${x.nombreArchivo}: ${x.error}`).join(' · '));
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBuscando(false);
    }
  };

  const importarAMano = async (f: File | undefined) => {
    if (!f) return;
    setMensaje(null);
    try {
      const r = await api<{ estado: string; id?: string; avisos: string[] }>('/launch/importar', {
        method: 'POST',
        headers: { 'content-type': 'application/pdf', 'x-nombre-archivo': encodeURIComponent(f.name) },
        body: await f.arrayBuffer(),
      });
      if (r.estado === 'repetido') setMensaje('Ese informe ya estaba importado.');
      else if (r.id) router.push(`/tecnico/informe/${r.id}`);
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const hora = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '—');

  return (
    <section className="tarjeta tarjeta-launch" aria-labelledby="t-launch">
      <span className="etiqueta">Launch X-431 → Drive → tu plantilla</span>
      <h3 id="t-launch">Informes Launch</h3>

      {nuevo && (
        <div className="criterio" role="status">
          <strong>Nuevo informe Launch cargado en tu plantilla</strong> {nuevo.texto}. Se abre en {nuevo.cuenta} s.{' '}
          <button className="boton" onClick={() => router.push(`/tecnico/informe/${nuevo.id}`)}>Abrir ya</button>{' '}
          <button className="boton secundario" onClick={() => setNuevo(null)}>Quedarme aquí</button>
        </div>
      )}

      {estado && !estado.driveConfigurado && (
        <div className="aviso">Falta conectar Google Drive: avisa al jefe de taller. Mientras, usa «Importar Launch».</div>
      )}
      {estado?.driveConfigurado && (
        <p style={{ margin: '0.3rem 0' }}>
          Reviso Drive cada {estado.cadaMinutos} min · última vez {hora(estado.ultimaRevision)}
          {estado.ultimoError && <span className="rojo"> · {estado.ultimoError}</span>}
        </p>
      )}
      {error && <div className="aviso error">{error}</div>}
      {mensaje && <p className="verde" role="status">{mensaje}</p>}

      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', margin: '0.6rem 0' }}>
        <button className="boton" onClick={buscarAhora} disabled={buscando || !estado?.driveConfigurado}>
          {buscando ? 'Buscando…' : 'Buscar ahora'}
        </button>
        <label className="boton secundario" style={{ display: 'inline-flex', alignItems: 'center' }}>
          Importar Launch
          <input type="file" accept="application/pdf,.pdf" className="sr" onChange={(e) => importarAMano(e.target.files?.[0])} />
        </label>
      </div>

      {informes.length > 0 && (
        <ul className="lista-informes">
          {informes.map((i) => (
            <li key={i.id}>
              <Link href={`/tecnico/informe/${i.id}`}>
                <strong>{i.matricula ?? 'Sin matrícula'}</strong> · {i.marca} {i.modelo}
                <span className="mono" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--mya-apagado)' }}>{i.vin ?? 'sin VIN'} · {i.tipo}</span>
                <span>
                  {i.dtcs} DTC · <span className="rojo">{i.activos} activos</span> · <span className={MATCH[i.vehiculoMatch].clase}>{MATCH[i.vehiculoMatch].texto}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Asistente contexto={{ sistemas: [], comprobaciones: [] }} />
    </section>
  );
}
