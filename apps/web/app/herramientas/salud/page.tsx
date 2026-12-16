'use client';

import { useState } from 'react';
import { REGLAS, evaluarSalud, type Dtc, type EstadoDtc } from '@mya/core';

const vacio = (): Dtc => ({ codigo: '', sistema: REGLAS.jerarquia_sistemas[0], estado: 'activo' });

export default function SaludPage() {
  const [dtcs, setDtcs] = useState<Dtc[]>([vacio()]);
  const [noArranca, setNoArranca] = useState(false);

  const validos = dtcs.filter((d) => d.codigo.trim());
  const r = evaluarSalud({ dtcs: validos, noArranca });

  const cambiar = (i: number, cambio: Partial<Dtc>) =>
    setDtcs((prev) => prev.map((d, j) => (j === i ? { ...d, ...cambio } : d)));

  return (
    <main className="contenido">
      <h1>Salud del vehículo</h1>
      <p className="subtitulo">Seguridad y prioridad de revisión · introduce los DTC exactos del informe Launch</p>
      <div className="barra-verde" />

      <div className="rejilla" style={{ gridTemplateColumns: 'minmax(0,2fr) minmax(0,1fr)' }}>
        <section className="tarjeta">
          {dtcs.map((d, i) => (
            <div className="fila" key={i}>
              <div>
                <label htmlFor={`c${i}`}>Código DTC</label>
                <input
                  id={`c${i}`}
                  className="mono"
                  value={d.codigo}
                  placeholder="p. ej. 5DF7"
                  onChange={(e) => cambiar(i, { codigo: e.target.value.toUpperCase() })}
                />
              </div>
              <div>
                <label htmlFor={`s${i}`}>Sistema causante</label>
                <select id={`s${i}`} value={d.sistema} onChange={(e) => cambiar(i, { sistema: e.target.value })}>
                  {REGLAS.jerarquia_sistemas.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`e${i}`}>Estado</label>
                <select id={`e${i}`} value={d.estado} onChange={(e) => cambiar(i, { estado: e.target.value as EstadoDtc })}>
                  <option value="activo">Activo</option>
                  <option value="intermitente">Intermitente</option>
                  <option value="historico">Histórico</option>
                </select>
              </div>
              <button
                className="boton-quitar"
                aria-label={`Quitar DTC ${i + 1}`}
                onClick={() => setDtcs((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : [vacio()]))}
              >
                Quitar
              </button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.6rem' }}>
            <button className="boton secundario" onClick={() => setDtcs((p) => [...p, vacio()])}>
              + Añadir DTC
            </button>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', margin: 0 }}>
              <input
                type="checkbox"
                checked={noArranca}
                onChange={(e) => setNoArranca(e.target.checked)}
                style={{ width: 20, minHeight: 20 }}
              />
              El vehículo no arranca
            </label>
          </div>
        </section>

        <aside className="tarjeta" aria-live="polite">
          <span className="etiqueta">Avisos de seguridad</span>
          {r.safetyFlags.length ? (
            <ul className="lista-mya">
              {r.safetyFlags.map((f) => (
                <li key={f}><span className="rojo">{f}</span></li>
              ))}
            </ul>
          ) : (
            <p>Ningún código activo de frenos, dirección o airbag en lo introducido.</p>
          )}
          <span className="etiqueta" style={{ marginTop: '0.8rem' }}>Prioridad de revisión</span>
          <p style={{ textTransform: 'uppercase', fontWeight: 600 }}>
            <span className={r.prioridadRevision === 'alta' ? 'rojo' : ''}>{r.prioridadRevision}</span>
          </p>
          <span className="etiqueta" style={{ marginTop: '0.8rem' }}>Score de Salud</span>
          <div className="marcador" style={{ fontSize: '2.2rem' }}>{r.healthScore ?? 'N/D'}</div>
          {r.motivo && <p className="nota-ambar">{r.motivo}</p>}
        </aside>
      </div>
    </main>
  );
}
