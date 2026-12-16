'use client';

import { useEffect, useState } from 'react';
import type { ResultadoDtcObjetivo } from '@mya/core';
import { api, type OrdenVista, type ResumenInforme } from './api';

const TEXTO: Record<ResultadoDtcObjetivo, { texto: string; clase: string }> = {
  resuelto: { texto: 'Resuelto', clase: 'verde' },
  historico: { texto: 'En histórico', clase: 'ambar' },
  persistente: { texto: 'Sigue', clase: 'rojo' },
  no_verificable: { texto: 'Sin verificar', clase: 'ambar' },
};
const ESTADO = { pass: { texto: 'PASS', clase: 'verde' }, pending: { texto: 'PENDIENTE', clase: 'ambar' }, blocked: { texto: 'BLOQUEADA', clase: 'rojo' } };

const lista = (t: string) =>
  t
    .split(/[\s,;]+/)
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);

/**
 * Quality Gate v2.1 en la OT: compara los DTC objetivo del informe Launch previo con el posterior
 * y guarda el resultado en la orden. Sin «pass» la orden no se cierra.
 */
export function ComparacionDtcOT({
  orden,
  ocupado,
  exportar,
}: {
  orden: OrdenVista;
  ocupado: boolean;
  exportar: (cuerpo: { informePreId: string; informePostId: string | null; objetivo: string[]; explicados: string[] }) => Promise<void>;
}) {
  const c = orden.comparacionDtc ?? null;
  const [informes, setInformes] = useState<ResumenInforme[] | null>(null);
  const [preId, setPreId] = useState(c?.informePreId ?? '');
  const [postId, setPostId] = useState(c?.informePostId ?? '');
  const [objetivo, setObjetivo] = useState(c && !c.objetivoPorDefecto ? c.objetivo.map((f) => f.codigo).join(', ') : '');
  const [explicados, setExplicados] = useState(c?.explicados.join(', ') ?? '');

  useEffect(() => {
    api<ResumenInforme[]>(`/launch/informes?vin=${orden.vin}`)
      .then((l) => {
        setInformes(l);
        setPreId((v) => v || l.find((i) => i.fase === 'pre')?.id || '');
        setPostId((v) => v || l.find((i) => i.fase === 'post')?.id || '');
      })
      .catch(() => setInformes([]));
  }, [orden.vin]);

  const opciones = (fase: string) => (informes ?? []).filter((i) => i.fase === fase);
  const etiqueta = (i: ResumenInforme) =>
    `#${i.id} · ${i.fecha ? new Date(i.fecha).toLocaleDateString('es-ES') : 'sin fecha'} · ${i.dtcs} DTC (${i.activos} activos)${i.origen === 'semilla' ? ' · expediente' : ''}`;

  return (
    <section className="tarjeta" aria-labelledby="t-comparacion" style={{ marginTop: '1rem' }}>
      <h3 id="t-comparacion">Comparación de DTC objetivo · antes / después</h3>
      {c ? (
        <>
          <p>
            Estado: <strong className={ESTADO[c.estado].clase}>{ESTADO[c.estado].texto}</strong> · informe previo #{c.informePreId} ·{' '}
            {c.informePostId ? `posterior #${c.informePostId}` : <span className="ambar">sin informe posterior</span>} ·{' '}
            {new Date(c.fecha).toLocaleString('es-ES')}
            {c.objetivoPorDefecto && <span className="nota-ambar"> · objetivo: activos e intermitentes del previo</span>}
          </p>
          <table className="tabla">
            <thead>
              <tr><th>DTC</th><th>Antes</th><th>Después</th><th>Resultado</th></tr>
            </thead>
            <tbody>
              {c.objetivo.map((f) => (
                <tr key={f.codigo}>
                  <td className="mono">{f.codigo}</td>
                  <td>{f.antes ?? 'no estaba'}</td>
                  <td>{f.despues ?? (c.informePostId ? 'no aparece' : '—')}</td>
                  <td><span className={TEXTO[f.resultado].clase}>{TEXTO[f.resultado].texto}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {c.nuevos.length > 0 && (
            <p className="nota-ambar">Códigos nuevos en el posterior sin explicar: <span className="mono">{c.nuevos.join(', ')}</span></p>
          )}
        </>
      ) : (
        <p className="nota-ambar">Aún no se ha exportado ninguna comparación a esta orden: sin ella en PASS no se cierra.</p>
      )}

      {orden.estado !== 'cerrada' && (
        <form
          className="fila"
          style={{ flexWrap: 'wrap', marginTop: '0.8rem' }}
          onSubmit={(e) => {
            e.preventDefault();
            void exportar({ informePreId: preId, informePostId: postId || null, objetivo: lista(objetivo), explicados: lista(explicados) });
          }}
        >
          <div>
            <label htmlFor="cmp-pre">Informe Launch previo</label>
            <select id="cmp-pre" value={preId} onChange={(e) => setPreId(e.target.value)}>
              <option value="">{informes === null ? 'Cargando…' : 'Elige el informe previo'}</option>
              {opciones('pre').map((i) => <option key={i.id} value={i.id}>{etiqueta(i)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cmp-post">Informe Launch posterior</label>
            <select id="cmp-post" value={postId} onChange={(e) => setPostId(e.target.value)}>
              <option value="">Sin informe posterior (queda sin verificar)</option>
              {opciones('post').map((i) => <option key={i.id} value={i.id}>{etiqueta(i)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cmp-obj">DTC objetivo</label>
            <input id="cmp-obj" className="mono" placeholder="Vacío = activos del previo" value={objetivo} onChange={(e) => setObjetivo(e.target.value)} />
          </div>
          <div>
            <label htmlFor="cmp-exp">Nuevos ya explicados</label>
            <input id="cmp-exp" className="mono" placeholder="p. ej. P0335" value={explicados} onChange={(e) => setExplicados(e.target.value)} />
          </div>
          <button className="boton" disabled={ocupado || !preId}>
            Exportar comparación a la OT
          </button>
        </form>
      )}
      {informes !== null && !opciones('pre').length && orden.estado !== 'cerrada' && (
        <p className="nota-ambar">No hay informes Launch previos registrados para este VIN: impórtalo antes de comparar.</p>
      )}
    </section>
  );
}
