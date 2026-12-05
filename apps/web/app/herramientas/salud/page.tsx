'use client';

import { useState } from 'react';
import { REGLAS, calcularSalud, type Dtc, type EstadoDtc } from '@mya/core';

const vacio = (): Dtc => ({ codigo: '', sistema: REGLAS.jerarquia_sistemas[0], estado: 'activo' });

export default function SaludPage() {
  const [dtcs, setDtcs] = useState<Dtc[]>([vacio()]);
  const [noArranca, setNoArranca] = useState(false);

  const validos = dtcs.filter((d) => d.codigo.trim());
  const r = calcularSalud({ dtcs: validos, noArranca });

  const cambiar = (i: number, cambio: Partial<Dtc>) =>
    setDtcs((prev) => prev.map((d, j) => (j === i ? { ...d, ...cambio } : d)));

  return (
    <main className="contenido">
      <h1>Score de salud</h1>
      <p className="subtitulo">{REGLAS.salud.modelo} · introduce los DTC exactos del informe Launch</p>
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
          <span className="etiqueta">Resultado</span>
          <div className={`marcador ${r.semaforo}`}>{r.puntuacion}</div>
          <p style={{ textTransform: 'uppercase', fontWeight: 600 }} className={r.semaforo}>
            {r.semaforo === 'ambar' ? 'Ámbar' : r.semaforo === 'verde' ? 'Verde' : 'Rojo'}
          </p>
          <ul className="lista-mya">
            <li>Correctivo: −{r.correctivo}</li>
            {r.topeAplicado && (
              <li>Tope aplicado: {r.topeAplicado === 'no_arranca' ? 'no arranca (máx. 39)' : 'fallo de seguridad activo (máx. 69)'}</li>
            )}
            {r.descartados.length > 0 && <li>No cuentan (máx. 3 por sistema): {r.descartados.join(', ')}</li>}
            <li>Objetivo tras reparar: {REGLAS.salud.objetivo_tras_reparar}</li>
          </ul>
        </aside>
      </div>
    </main>
  );
}
