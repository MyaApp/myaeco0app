'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { REGLAS, nombreEstadoOrden, type EstadoOrden } from '@mya/core';
import { api, ErrorApi, type OrdenVista } from './api';
import { CASOS } from './casos';

const ESTADOS = REGLAS.ordenes.estados as readonly EstadoOrden[];

function useOrdenes(vin?: string) {
  const [ordenes, setOrdenes] = useState<OrdenVista[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<OrdenVista[]>(vin ? `/ordenes?vin=${vin}` : '/ordenes')
      .then(setOrdenes)
      .catch((e) => setError(e instanceof ErrorApi && e.estado === 0 ? 'La API no responde.' : (e as Error).message));
  }, [vin]);
  return { ordenes, error };
}

/** Etiqueta pequeña para la tarjeta de Mi cola. */
export function EstadoOtCola({ vin }: { vin: string }) {
  const { ordenes } = useOrdenes(vin);
  if (!ordenes) return null;
  const o = ordenes.find((x) => x.estado !== 'cerrada') ?? ordenes[0];
  if (!o) return <p className="fuente">Sin orden de trabajo</p>;
  return (
    <p>
      <span className="mono">{o.codigo}</span> <span className={`estado-ot ${o.estado}`}>{nombreEstadoOrden(o.estado)}</span>{' '}
      <span className="mono">{o.progreso.hechas}/{o.progreso.total}</span>
    </p>
  );
}

/** Tablero de órdenes por estado para el jefe de taller. */
export function OrdenesLista() {
  const { ordenes, error } = useOrdenes();
  const [filtro, setFiltro] = useState<EstadoOrden | 'todas'>('todas');
  const visibles = useMemo(() => (ordenes ?? []).filter((o) => filtro === 'todas' || o.estado === filtro), [ordenes, filtro]);

  if (error) return <div className="aviso error">{error}</div>;
  if (!ordenes) return <p>Cargando órdenes…</p>;

  return (
    <>
      <div className="filtros" role="group" aria-label="Filtrar por estado">
        {(['todas', ...ESTADOS] as const).map((e) => {
          const n = e === 'todas' ? ordenes.length : ordenes.filter((o) => o.estado === e).length;
          return (
            <button key={e} className={`btn-check ${filtro === e ? 'sel-ok' : ''}`} aria-pressed={filtro === e} onClick={() => setFiltro(e)}>
              {e === 'todas' ? 'Todas' : nombreEstadoOrden(e)} <span className="mono">{n}</span>
            </button>
          );
        })}
      </div>
      {!visibles.length ? (
        <p className="fuente">
          No hay órdenes{filtro !== 'todas' ? ' en este estado' : ''}. Se abren desde la ficha del técnico de cada vehículo.
        </p>
      ) : (
        <div className="rejilla">
          {visibles.map((o) => {
            const caso = CASOS.find((c) => c.vehiculo.vin === o.vin);
            const pct = o.progreso.total ? Math.round((o.progreso.hechas / o.progreso.total) * 100) : 0;
            const contenido = (
              <>
                <span className={`estado-ot ${o.estado}`}>{nombreEstadoOrden(o.estado)}</span>
                <h3 className="mono">{o.codigo}</h3>
                <p>{caso ? `${caso.vehiculo.matricula} · ${caso.vehiculo.marca} ${caso.vehiculo.modelo}` : o.vin}</p>
                <div className="progreso" style={{ margin: '0.6rem 0 0.3rem' }} aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
                <p className="mono">{o.progreso.hechas}/{o.progreso.total} tareas</p>
                {o.progreso.siguiente && o.estado === 'en_curso' && <p>Ahora: {o.progreso.siguiente.id} · {o.progreso.siguiente.titulo}</p>}
              </>
            );
            return caso ? (
              <Link key={o.codigo} href={`/tecnico/${o.vin}#orden`} className="tarjeta">{contenido}</Link>
            ) : (
              <div key={o.codigo} className="tarjeta">{contenido}</div>
            );
          })}
        </div>
      )}
    </>
  );
}
