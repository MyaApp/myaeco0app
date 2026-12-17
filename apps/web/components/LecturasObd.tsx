'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ErrorApi } from './api';

/** Lo que usa esta pantalla del paquete mya.hardware.v1 (el resto se conserva en la API tal cual). */
interface Paquete {
  session?: { phase?: string; operator_name?: string };
  source?: { device?: string; interface?: string };
  diagnostic?: {
    dtcs?: { code: string; description_raw?: string; status?: string; status_raw?: string; ecu_reporting?: string | null }[];
    measurements?: { name: string; value: number | string | null; unit?: string; expected_min?: number | null; expected_max?: number | null; pid?: string }[];
  };
  mya_safety?: { reasons?: string[]; missing?: string[] };
  validation?: { vin_match?: string; warnings?: string[] };
}

interface Lectura {
  id: string;
  matricula: string | null;
  vin: string | null;
  nivel: string;
  capturada: string;
  recibida: string;
  usuario: string;
  paquete: Paquete;
}

const NIVELES: Record<string, { texto: string; clase: string }> = {
  rojo: { texto: 'Rojo · revisar ya', clase: 'nivel-rojo' },
  ambar: { texto: 'Ámbar · revisar pronto', clase: 'nivel-ambar' },
  verde: { texto: 'Verde', clase: 'nivel-verde' },
  sin_datos: { texto: 'Sin datos suficientes', clase: 'nivel-sin-datos' },
};
const ORDEN = ['rojo', 'ambar', 'sin_datos', 'verde'];
const nivelDe = (n: string) => NIVELES[n] ?? { texto: n, clase: 'nivel-sin-datos' };
const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
const mensaje = (e: unknown) => (e instanceof ErrorApi && e.estado === 0 ? 'La API no responde.' : (e as Error).message);

/** Lecturas que envía la MyaApp: semáforo, códigos de avería y medidas, con lo más urgente primero. */
export function LecturasObd() {
  const [lecturas, setLecturas] = useState<Lectura[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [matricula, setMatricula] = useState('');
  const [buscada, setBuscada] = useState('');
  const [nivel, setNivel] = useState<string>('todas');

  const cargar = useCallback((m: string) => {
    setLecturas(null);
    setError(null);
    api<Lectura[]>(m ? `/obd/lecturas?matricula=${encodeURIComponent(m)}` : '/obd/lecturas')
      .then(setLecturas)
      .catch((e) => setError(mensaje(e)));
  }, []);
  useEffect(() => cargar(''), [cargar]);

  const visibles = useMemo(
    () =>
      (lecturas ?? [])
        .filter((l) => nivel === 'todas' || l.nivel === nivel)
        .sort((a, b) => ORDEN.indexOf(a.nivel) - ORDEN.indexOf(b.nivel) || b.recibida.localeCompare(a.recibida)),
    [lecturas, nivel],
  );

  return (
    <>
      <form
        className="ot-acciones"
        onSubmit={(e) => {
          e.preventDefault();
          setBuscada(matricula.trim());
          cargar(matricula.trim());
        }}
      >
        <input aria-label="Matrícula" className="mono" placeholder="Matrícula (vacío = todas)" value={matricula} maxLength={20}
          onChange={(e) => setMatricula(e.target.value)} style={{ maxWidth: 260 }} />
        <button className="boton" type="submit">Buscar</button>
        <button className="boton-quitar" type="button" onClick={() => cargar(buscada)}>Actualizar</button>
      </form>

      {error && <div className="aviso error">{error}</div>}
      {!error && !lecturas && <p>Cargando lecturas…</p>}

      {lecturas && (
        <>
          <div className="filtros" role="group" aria-label="Filtrar por semáforo">
            {['todas', ...ORDEN].map((n) => {
              const cuantas = n === 'todas' ? lecturas.length : lecturas.filter((l) => l.nivel === n).length;
              return (
                <button key={n} type="button" className={`btn-check ${nivel === n ? 'sel-ok' : ''}`} aria-pressed={nivel === n} onClick={() => setNivel(n)}>
                  {n === 'todas' ? 'Todas' : nivelDe(n).texto} <span className="mono">{cuantas}</span>
                </button>
              );
            })}
          </div>

          {!visibles.length ? (
            <p className="fuente">
              {buscada ? `No hay lecturas de ${buscada}.` : 'Todavía no ha llegado ninguna lectura.'} Se envían solas desde la MyaApp cuando el móvil tiene internet.
            </p>
          ) : (
            <div className="lecturas">{visibles.map((l) => <TarjetaLectura key={`${l.usuario}-${l.id}`} l={l} />)}</div>
          )}
          <p className="fuente">Se muestran las 100 más recientes{buscada ? ` de ${buscada}` : ''}. Los datos salen tal cual del OBD: confírmalos con una medida antes de reparar.</p>
        </>
      )}
    </>
  );
}

function TarjetaLectura({ l }: { l: Lectura }) {
  const n = nivelDe(l.nivel);
  const p = l.paquete ?? {};
  const dtcs = p.diagnostic?.dtcs ?? [];
  const medidas = p.diagnostic?.measurements ?? [];
  const motivos = [...(p.mya_safety?.reasons ?? []), ...(p.validation?.warnings ?? [])];
  const faltan = p.mya_safety?.missing ?? [];

  return (
    <details className={`tarjeta lectura ${n.clase}`}>
      <summary className="lectura-resumen">
        <span className={`semaforo ${n.clase}`}>{n.texto}</span>
        <b className="mono">{l.matricula ?? 'Sin matrícula'}</b>
        <span>{l.usuario}</span>
        <span className="fuente">{fechaHora(l.capturada)}</span>
        <span className="mono">{dtcs.length} {dtcs.length === 1 ? 'código' : 'códigos'}</span>
      </summary>

      <p className="ot-datos">
        VIN: {l.vin ? <span className="mono">{l.vin}</span> : 'no lo dio el coche'}
        {p.validation?.vin_match && p.validation.vin_match !== 'ok' && <span className="nota-ambar"> · VIN sin confirmar en el taller</span>}
        {' · '}Equipo: {[p.source?.device, p.source?.interface].filter(Boolean).join(' · ') || '—'}
        {' · '}Recibida: {fechaHora(l.recibida)}
      </p>

      {!!motivos.length && (
        <ul className="lista-mya">{motivos.map((m, i) => <li key={i} className="puerta">{m}</li>)}</ul>
      )}
      {!!faltan.length && <p className="nota-ambar">Falta: {faltan.join(', ')}</p>}

      {dtcs.length ? (
        <table className="tabla">
          <thead><tr><th>Código</th><th>Estado</th><th>Centralita</th><th>Descripción</th></tr></thead>
          <tbody>
            {dtcs.map((d, i) => (
              <tr key={`${d.code}-${i}`}>
                <td className="mono">{d.code}</td>
                <td>{d.status ?? '—'}{d.status_raw ? <span className="fuente"> ({d.status_raw})</span> : null}</td>
                <td>{d.ecu_reporting ?? '—'}</td>
                <td>{d.description_raw || <span className="fuente">a consultar</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="fuente">Sin códigos de avería en esta lectura.</p>
      )}

      {!!medidas.length && (
        <div className="medidas" style={{ marginTop: '0.8rem' }}>
          {medidas.map((m, i) => (
            <div key={`${m.pid ?? m.name}-${i}`} className="nodo">
              <p className="fuente">{m.name}</p>
              <p className="dato-mono">{m.value ?? '—'} {m.unit}</p>
              <p className="fuente">
                {m.expected_min != null || m.expected_max != null
                  ? `Rango ${m.expected_min ?? '…'}–${m.expected_max ?? '…'} ${m.unit ?? ''}`
                  : 'Sin rango del fabricante [PENDIENTE]'}
              </p>
            </div>
          ))}
        </div>
      )}
    </details>
  );
}
