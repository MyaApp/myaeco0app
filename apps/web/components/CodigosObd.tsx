'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { REGLAS, type EstadoCodigo } from '@mya/core';
import { api, ErrorApi } from './api';
import { PegatinasQr } from './PegatinasQr';

interface Codigo {
  sufijo: string;
  lote: string;
  estado: EstadoCodigo;
  matricula: string | null;
  cliente: string | null;
  creadoEn: string;
  vendidoEn: string | null;
  activadoEn: string | null;
}

const ESTADOS = REGLAS.activacion.estados;
const NOMBRE: Record<EstadoCodigo, string> = { libre: 'Libre', vendido: 'Vendido', activado: 'Activado', anulado: 'Anulado' };
const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('es-ES') : '—');
const mensaje = (e: unknown) => (e instanceof ErrorApi && e.estado === 0 ? 'La API no responde.' : (e as Error).message);

/** Enlace del QR de cada caja: la página /activar de esta misma web. */
const enlaceQr = (codigo: string) => `${location.origin}/activar?c=${codigo}`;

/** Panel del taller: generar lotes, vender o anular una caja y ver quién ha activado cada código. */
export function CodigosObd() {
  const [codigos, setCodigos] = useState<Codigo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lote, setLote] = useState('');
  const [filtro, setFiltro] = useState('');

  const cargar = useCallback(() => {
    api<Codigo[]>('/codigos').then(setCodigos).catch((e) => setError(mensaje(e)));
  }, []);
  useEffect(cargar, [cargar]);

  const lotes = useMemo(() => [...new Set((codigos ?? []).map((c) => c.lote))], [codigos]);
  const visibles = useMemo(() => (codigos ?? []).filter((c) => !filtro || c.lote === filtro), [codigos, filtro]);

  if (error) return <div className="aviso error">{error}</div>;
  if (!codigos) return <p>Cargando códigos…</p>;

  return (
    <>
      <div className="codigos-resumen">
        {ESTADOS.map((e) => (
          <div key={e} className="tarjeta">
            <span className={`estado-codigo ${e}`}>{NOMBRE[e]}</span>
            <p className="total">{visibles.filter((c) => c.estado === e).length}</p>
          </div>
        ))}
      </div>

      <div className="codigos-paneles">
        <NuevoLote alCrear={(l) => { setLote(l); cargar(); }} />
        <UnaCaja alCambiar={cargar} />
      </div>

      <section className="seccion">
        <div className="ruta-cabecera">
          <h2>Códigos {filtro ? `del lote ${filtro}` : 'de todos los lotes'}</h2>
          <select aria-label="Filtrar por lote" value={filtro} onChange={(e) => setFiltro(e.target.value)} style={{ maxWidth: 260 }}>
            <option value="">Todos los lotes</option>
            {lotes.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        {lote && <p className="fuente">Último lote generado: {lote}</p>}
        {!visibles.length ? (
          <p className="fuente">Todavía no hay códigos. Genera el primer lote arriba.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabla">
              <thead>
                <tr><th>Caja</th><th>Lote</th><th>Estado</th><th>Cliente</th><th>Matrícula</th><th>Creado</th><th>Activado</th></tr>
              </thead>
              <tbody>
                {visibles.map((c) => (
                  <tr key={`${c.lote}-${c.sufijo}-${c.creadoEn}`}>
                    <td className="mono">…{c.sufijo}</td>
                    <td>{c.lote}</td>
                    <td><span className={`estado-codigo ${c.estado}`}>{NOMBRE[c.estado]}</span></td>
                    <td>{c.cliente ?? '—'}</td>
                    <td className="mono">{c.matricula ?? '—'}</td>
                    <td>{fecha(c.creadoEn)}</td>
                    <td>{fecha(c.activadoEn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="fuente">
          Los códigos completos solo se ven al generar el lote: aquí se guardan cifrados y se reconoce cada caja por sus 4 últimos caracteres.
        </p>
      </section>
    </>
  );
}

function NuevoLote({ alCrear }: { alCrear: (lote: string) => void }) {
  const [lote, setLote] = useState(() => `L${new Date().toISOString().slice(0, 10).replaceAll('-', '')}`);
  const [cantidad, setCantidad] = useState(50);
  const [hecho, setHecho] = useState<{ lote: string; codigos: string[] } | null>(null);
  const [estado, setEstado] = useState<string | null>(null);

  async function generar(e: React.FormEvent) {
    e.preventDefault();
    setEstado('Generando…');
    try {
      const r = await api<{ lote: string; codigos: string[] }>('/codigos/lote', { method: 'POST', body: JSON.stringify({ lote, cantidad }) });
      setHecho(r);
      setEstado(null);
      alCrear(r.lote);
    } catch (err) {
      setEstado(mensaje(err));
    }
  }

  const csv = hecho ? ['codigo,qr', ...hecho.codigos.map((c) => `${c},${enlaceQr(c)}`)].join('\n') : '';

  const [pegatinas, setPegatinas] = useState(false);

  /** Imprime solo la hoja de pegatinas: el resto de la página se oculta mientras dura la impresión. */
  function imprimir() {
    document.body.classList.add('imprimiendo-pegatinas');
    addEventListener('afterprint', () => document.body.classList.remove('imprimiendo-pegatinas'), { once: true });
    print();
  }

  function descargar() {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `codigos-obd-${hecho?.lote}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <form className="tarjeta" onSubmit={generar}>
      <h3>Nuevo lote</h3>
      <div className="fila">
        <div><label htmlFor="lote">Lote</label><input id="lote" value={lote} maxLength={40} onChange={(e) => setLote(e.target.value)} /></div>
        <div>
          <label htmlFor="cantidad">Cajas</label>
          <input id="cantidad" type="number" min={1} max={REGLAS.activacion.lote_maximo} value={cantidad} onChange={(e) => setCantidad(Number(e.target.value))} />
        </div>
      </div>
      <button className="boton" type="submit">Generar códigos</button>
      {estado && <p className="fuente" role="status">{estado}</p>}
      {hecho && (
        <div className="aviso" style={{ marginTop: '0.8rem' }}>
          <p>
            <b>{hecho.codigos.length} códigos del lote {hecho.lote}.</b> Descárgalos ahora para imprimir las tarjetas y los QR:
            después solo se verán sus 4 últimos caracteres.
          </p>
          <div className="ot-acciones">
            <button type="button" className="boton" onClick={() => setPegatinas(true)}>Ver pegatinas con QR</button>
            <button type="button" className="boton-quitar" onClick={descargar}>Descargar CSV</button>
            <button type="button" className="boton-quitar" onClick={() => navigator.clipboard.writeText(csv)}>Copiar</button>
          </div>
          {pegatinas && (
            <>
              <div className="ot-acciones">
                <button type="button" className="boton" onClick={imprimir}>Imprimir o guardar en PDF</button>
              </div>
              <p className="fuente">Hoja A4 de 3 × 7 etiquetas (63,5 × 38,1 mm, formato Avery L7160). En el diálogo, margen «Ninguno» y escala 100 %.</p>
              <PegatinasQr lote={hecho.lote} codigos={hecho.codigos} enlace={enlaceQr} />
            </>
          )}
          <p className="mono" style={{ fontSize: '0.85rem', wordBreak: 'break-all' }}>{hecho.codigos.slice(0, 3).join(' · ')}{hecho.codigos.length > 3 ? ' · …' : ''}</p>
        </div>
      )}
    </form>
  );
}

function UnaCaja({ alCambiar }: { alCambiar: () => void }) {
  const [codigo, setCodigo] = useState('');
  const [estado, setEstado] = useState<string | null>(null);

  async function cambiar(accion: 'vender' | 'anular') {
    if (accion === 'anular' && !confirm(`¿Anular ${codigo}? El cliente ya no podrá activarlo y no se puede deshacer.`)) return;
    try {
      const r = await api<{ codigo: string }>(`/codigos/${accion}`, { method: 'POST', body: JSON.stringify({ codigo }) });
      setEstado(`${r.codigo}: ${accion === 'vender' ? 'marcado como vendido' : 'anulado'}.`);
      setCodigo('');
      alCambiar();
    } catch (err) {
      setEstado(mensaje(err));
    }
  }

  return (
    <div className="tarjeta">
      <h3>Una caja</h3>
      <label htmlFor="codigo-caja">Código de la tarjeta</label>
      <input id="codigo-caja" className="mono" placeholder="MYA-XXXX-XXXX" value={codigo} maxLength={20} onChange={(e) => setCodigo(e.target.value)} />
      <div className="ot-acciones">
        <button type="button" className="boton" disabled={!codigo} onClick={() => cambiar('vender')}>Marcar vendida</button>
        <button type="button" className="boton-quitar" disabled={!codigo} onClick={() => cambiar('anular')}>Anular (perdida o robada)</button>
      </div>
      {estado && <p className="fuente" role="status">{estado}</p>}
      <p className="fuente">Marcar como vendida es opcional: un código libre también se puede activar.</p>
    </div>
  );
}
