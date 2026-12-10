'use client';

import { useEffect, useState } from 'react';
import { REGLAS, comprobarTension, type EstadoTension } from '@mya/core';
import type { Fase } from './casos';

const TEXTO_TENSION: Record<EstadoTension, string> = {
  ok: 'Correcta',
  bajo: 'Baja',
  alto: 'Alta',
  sobretension: 'SOBRETENSIÓN (> 18 V)',
  sin_medida: 'Sin medir',
};

const S = REGLAS.seguridad_electrica;

/** Plan de taller con puertas: no deja avanzar una fase sin sus requisitos ni sin las dos medidas de tensión. */
export function PanelTaller({ vin, fases }: { vin: string; fases: Fase[] }) {
  const clave = `mya:taller:${vin}`;
  const [hechas, setHechas] = useState<string[]>([]);
  const [reposo, setReposo] = useState('');
  const [marcha, setMarcha] = useState('');
  const [cargado, setCargado] = useState(false);

  // Progreso guardado en este navegador (provisional hasta tener las órdenes en la API).
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(clave) ?? 'null');
      if (g) {
        setHechas(g.hechas ?? []);
        setReposo(g.reposo ?? '');
        setMarcha(g.marcha ?? '');
      }
    } catch {
      /* sin almacenamiento disponible */
    }
    setCargado(true);
  }, [clave]);

  useEffect(() => {
    if (!cargado) return;
    try {
      localStorage.setItem(clave, JSON.stringify({ hechas, reposo, marcha }));
    } catch {
      /* sin almacenamiento disponible */
    }
  }, [clave, hechas, reposo, marcha, cargado]);

  const num = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));
  const t = comprobarTension(num(reposo), num(marcha));

  const bloqueo = (f: Fase): string | null => {
    const faltan = f.requiere.filter((r) => !hechas.includes(r));
    if (faltan.length) return `Primero termina ${faltan.join(', ')}.`;
    if (f.requiereTension && !t.apto) {
      return `Necesitas las dos medidas correctas: reposo ${S.reposo_min_v}–${S.reposo_max_v} V y marcha < ${S.marcha_max_v} V.`;
    }
    return null;
  };

  const alternar = (id: string) =>
    setHechas((prev) => {
      if (prev.includes(id)) {
        // Al desmarcar una fase, se desmarcan también las que dependían de ella.
        const quitar = new Set([id]);
        let cambio = true;
        while (cambio) {
          cambio = false;
          for (const f of fases) {
            if (!quitar.has(f.id) && f.requiere.some((r) => quitar.has(r)) && prev.includes(f.id)) {
              quitar.add(f.id);
              cambio = true;
            }
          }
        }
        return prev.filter((x) => !quitar.has(x));
      }
      return [...prev, id];
    });

  const progreso = Math.round((hechas.length / fases.length) * 100);
  const siguiente = fases.find((f) => !hechas.includes(f.id) && !bloqueo(f));

  return (
    <>
      <section className="tarjeta" aria-labelledby="t-medidas">
        <h3 id="t-medidas">Seguridad eléctrica · mantenedor conectado</h3>
        <div className="medidas">
          <div>
            <label htmlFor="reposo">Tensión en reposo (V)</label>
            <input id="reposo" inputMode="decimal" className="mono" placeholder={`${S.reposo_min_v}–${S.reposo_max_v}`} value={reposo} onChange={(e) => setReposo(e.target.value)} />
          </div>
          <div>
            <label htmlFor="marcha">Tensión en marcha (V)</label>
            <input id="marcha" inputMode="decimal" className="mono" placeholder={`< ${S.marcha_max_v}`} value={marcha} onChange={(e) => setMarcha(e.target.value)} />
          </div>
          <div aria-live="polite">
            <p style={{ margin: 0 }}>
              Reposo: <span className={`estado-tension ${t.reposo === 'ok' ? 'verde' : t.reposo === 'sin_medida' ? 'ambar' : 'rojo'}`}>{TEXTO_TENSION[t.reposo]}</span>
            </p>
            <p style={{ margin: 0 }}>
              Marcha: <span className={`estado-tension ${t.marcha === 'ok' ? 'verde' : t.marcha === 'sin_medida' ? 'ambar' : 'rojo'}`}>{TEXTO_TENSION[t.marcha]}</span>
            </p>
          </div>
        </div>
        {!t.apto && (
          <p className="nota-ambar" style={{ marginBottom: 0 }}>
            Sin estas dos medidas correctas no se programa, no se codifica la DDE y no se resetea el FRM.
          </p>
        )}
      </section>

      <div style={{ margin: '1.2rem 0 0.4rem', display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
        <span>Progreso: {hechas.length}/{fases.length} fases</span>
        {siguiente && (
          <a href={`#fase-${siguiente.id}`} className="verde">
            Siguiente: {siguiente.id} →
          </a>
        )}
      </div>
      <div className="progreso" role="progressbar" aria-valuenow={progreso} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${progreso}%` }} />
      </div>

      {fases.map((f) => {
        const hecha = hechas.includes(f.id);
        const motivo = hecha ? null : bloqueo(f);
        return (
          <details key={f.id} id={`fase-${f.id}`} className={`fase ${hecha ? 'hecha' : ''} ${motivo ? 'bloqueada' : ''}`} open={f.id === siguiente?.id}>
            <summary>
              <span className="id">{f.id}</span>
              <span className="tit">{f.titulo}</span>
              <span aria-hidden>{hecha ? '✓' : motivo ? '🔒' : '○'}</span>
            </summary>
            <div className="cuerpo">
              <p className="subtitulo" style={{ margin: '0.8rem 0' }}>{f.objetivo}</p>
              <ul className="lista-mya">
                <li><strong>Componente:</strong> {f.componente}</li>
                <li><strong>Ubicación:</strong> {f.ubicacion}</li>
                <li><strong>Herramientas:</strong> {f.herramientas.join(' · ')}</li>
                {f.horas !== null && <li><strong>Tiempo previsto:</strong> {String(f.horas).replace('.', ',')} h</li>}
              </ul>
              {f.dtcs.length > 0 && (
                <p style={{ margin: '0.6rem 0' }}>
                  {f.dtcs.map((c) => <span key={c} className="chip">{c}</span>)}
                </p>
              )}
              {motivo && <div className="puerta"><strong>PUERTA:</strong> {motivo}</div>}
              <ol className="pasos">{f.pasos.map((p) => <li key={p}>{p}</li>)}</ol>
              <div className="criterio"><strong>✓ Criterio:</strong> {f.criterio}</div>
              <label className="marcar">
                <input type="checkbox" checked={hecha} disabled={!hecha && !!motivo} onChange={() => alternar(f.id)} />
                Fase {f.id} terminada y comprobada
              </label>
            </div>
          </details>
        );
      })}
    </>
  );
}
