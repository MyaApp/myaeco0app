'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  REGLAS,
  comprobarTension,
  formatearEuros,
  nombreEstadoOrden,
  puede,
  type EstadoOrden,
  type EstadoTarea,
  type PerfilId,
  type TareaOrden,
} from '@mya/core';
import { api, ErrorApi, perfilActual, type OrdenVista } from './api';
import type { Caso } from './casos';
import { ComparacionDtcOT } from './ComparacionDtcOT';

/** Lo que la plantilla del técnico avisa al cambiar (sistemas cerrados y tensión medida en Batería). */
export interface AvisoPlantilla {
  vin: string;
  cerrados: string[];
  tension: { reposoV?: number; marchaV?: number };
}

const ESTADOS = REGLAS.ordenes.estados as readonly EstadoOrden[];
const TEXTO_TAREA: Record<EstadoTarea, string> = { pendiente: 'Pendiente', en_curso: 'En curso', hecha: 'Hecha' };
const BOTON_ESTADO: Partial<Record<EstadoOrden, string>> = {
  aprobada: 'El cliente aprueba',
  abierta: 'Rehacer presupuesto',
  en_curso: 'Empezar el trabajo',
};
const coma = (v: number) => String(v).replace('.', ',');

export function irASistema(sistema: string) {
  window.dispatchEvent(new CustomEvent('mya:ir-sistema', { detail: sistema }));
  document.getElementById('plantilla')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function OrdenTaller({ caso }: { caso: Caso }) {
  const vin = caso.vehiculo.vin;
  const [perfil, setPerfil] = useState<PerfilId>('practicas');
  const [orden, setOrden] = useState<OrdenVista | null>(null);
  const [cargando, setCargando] = useState(true);
  const [sinApi, setSinApi] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<{ texto: string; faltan: string[] } | null>(null);
  const [plantilla, setPlantilla] = useState<AvisoPlantilla | null>(null);
  const [tension, setTension] = useState({ reposo: '', marcha: '', reposoMin: '', reposoMax: '', marchaMax: '', fuente: '' });

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const lista = await api<OrdenVista[]>(`/ordenes?vin=${vin}`);
      setOrden(lista.find((o) => o.estado !== 'cerrada') ?? lista[0] ?? null);
      setSinApi(false);
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 0) setSinApi(true);
      else setError({ texto: (e as Error).message, faltan: [] });
    } finally {
      setCargando(false);
    }
  }, [vin]);

  useEffect(() => {
    setPerfil(perfilActual());
    void cargar();
  }, [cargar]);

  // La plantilla avisa de lo que se va cerrando y de la tensión medida en Batería.
  useEffect(() => {
    const oir = (e: Event) => {
      const d = (e as CustomEvent<AvisoPlantilla>).detail;
      if (d?.vin === vin) setPlantilla(d);
    };
    window.addEventListener('mya:plantilla', oir);
    return () => window.removeEventListener('mya:plantilla', oir);
  }, [vin]);

  const hacer = async (ruta: string, cuerpo: unknown, metodo = 'POST') => {
    setOcupado(true);
    setError(null);
    try {
      setOrden(await api<OrdenVista>(ruta, { method: metodo, body: JSON.stringify(cuerpo) }));
      return true;
    } catch (e) {
      setError({ texto: (e as Error).message, faltan: e instanceof ErrorApi ? e.faltan : [] });
      return false;
    } finally {
      setOcupado(false);
    }
  };

  /** Abre la OT con las fases del plan de taller. Si el VIN no está dado de alta, lo registra antes. */
  const abrir = async () => {
    setOcupado(true);
    setError(null);
    try {
      try {
        await api('/vehiculos', {
          method: 'POST',
          body: JSON.stringify({ vin, matricula: caso.vehiculo.matricula, marca: caso.vehiculo.marca, modelo: caso.vehiculo.modelo, km: caso.vehiculo.km }),
        });
      } catch (e) {
        if (!(e instanceof ErrorApi) || ![403, 409].includes(e.estado)) throw e; // ya registrado o sin permiso: seguimos
      }
      setOrden(
        await api<OrdenVista>('/ordenes', {
          method: 'POST',
          body: JSON.stringify({
            vin,
            fases: caso.fases.map(({ id, titulo, horas, requiere, requiereTension }) => ({ id, titulo, horas, requiere, requiereTension })),
            plantilla: caso.plantilla.map(({ sistema, fases }) => ({ sistema, fases })),
          }),
        }),
      );
    } catch (e) {
      setError({ texto: (e as Error).message, faltan: e instanceof ErrorApi ? e.faltan : [] });
    } finally {
      setOcupado(false);
    }
  };

  if (cargando) return <section className="tarjeta ot"><p>Cargando la orden de trabajo…</p></section>;
  if (sinApi) {
    return (
      <section className="tarjeta ot" aria-label="Orden de trabajo">
        <span className="etiqueta">Orden de trabajo</span>
        <p>La API no responde: la plantilla funciona igual y guarda en este dispositivo. La orden se verá cuando arranque la API.</p>
        <button className="boton secundario" onClick={() => void cargar()}>Reintentar</button>
      </section>
    );
  }

  const avisoError = error && (
    <div className="aviso error" role="alert">
      <strong>{error.texto}</strong>
      {error.faltan.length > 0 && <ul className="lista-mya">{error.faltan.map((f) => <li key={f}>{f}</li>)}</ul>}
    </div>
  );

  if (!orden) {
    const conHoras = caso.fases.filter((f) => typeof f.horas === 'number');
    return (
      <section className="tarjeta ot" aria-label="Orden de trabajo">
        <span className="etiqueta">Orden de trabajo</span>
        <h2 className="ot-titulo">Sin orden abierta</h2>
        <p>
          Se crea con las {caso.fases.length} fases del plan de taller como tareas ({conHoras.length} con horas documentadas). Las
          dependencias y las puertas de tensión se mantienen.
        </p>
        {puede(perfil, 'ordenes') ? (
          <button className="boton" disabled={ocupado || !caso.fases.length} onClick={() => void abrir()}>
            Abrir orden de trabajo
          </button>
        ) : (
          <p className="nota-ambar">Tu perfil no puede abrir órdenes.</p>
        )}
        {avisoError}
      </section>
    );
  }

  const p = orden.progreso;
  const pct = p.total ? Math.round((p.hechas / p.total) * 100) : 0;
  const idxEstado = ESTADOS.indexOf(orden.estado);
  // La puerta de tensión solo se enseña cuando es lo único que frena una tarea (sus dependencias ya están hechas).
  const pendientesTension = orden.tareas.some((t) => t.requiereTension && t.estado !== 'hecha' && orden.bloqueos[t.id]?.includes('tensión'));
  const tensActual = orden.tension ? comprobarTension(orden.tension.reposoV, orden.tension.marchaV, orden.tension.especificacion) : null;
  const tensPlantilla = plantilla?.tension;
  const listasEnPlantilla = orden.tareas.filter(
    (t) => t.sistema && t.estado === 'en_curso' && plantilla?.cerrados.includes(t.sistema),
  );
  const conHoras = orden.tareas.filter((t) => t.horas !== null);

  const presupuestarDesdePlan = () =>
    hacer(`/ordenes/${orden.codigo}/presupuesto`, {
      manoObra: conHoras.map((t) => ({ descripcion: `${t.id} · ${t.titulo}`, horas: t.horas })),
      piezas: [],
    });
  const cerrar = () =>
    hacer(`/ordenes/${orden.codigo}/cerrar`, {
      // Se cierra con los mismos informes de la comparación de DTC exportada a la OT.
      informeLaunchPre: orden.comparacionDtc
        ? { id: orden.comparacionDtc.informePreId }
        : caso.informePre ? { id: caso.informePre.id, vin: caso.informePre.vin } : null,
      informeLaunchPost: orden.comparacionDtc?.informePostId
        ? { id: orden.comparacionDtc.informePostId }
        : caso.informePost ? { id: caso.informePost.id, vin: caso.informePost.vin } : null,
      fotos: caso.fotos,
    });
  const tarea = (t: TareaOrden, estado: EstadoTarea) => hacer(`/ordenes/${orden.codigo}/tareas/${t.id}`, { estado }, 'PATCH');
  const n = (v: string) => Number(v.replace(',', '.'));
  const guardarTension = () =>
    hacer(`/ordenes/${orden.codigo}/tension`, {
      reposoV: n(tension.reposo),
      marchaV: n(tension.marcha),
      especificacion: { reposoMinV: n(tension.reposoMin), reposoMaxV: n(tension.reposoMax), marchaMaxV: n(tension.marchaMax), fuente: tension.fuente.trim() },
    });

  return (
    <details className="tarjeta ot" open aria-label="Orden de trabajo" id="orden">
      <summary className="ot-resumen">
        <span className="mono ot-codigo">{orden.codigo}</span>
        <span className={`estado-ot ${orden.estado}`}>{nombreEstadoOrden(orden.estado)}</span>
        <span className="ot-avance">
          <span className="progreso" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
          <span className="mono">{p.hechas}/{p.total} tareas</span>
        </span>
        {p.siguiente && orden.estado === 'en_curso' && (
          <span className="ot-siguiente">Ahora: <strong>{p.siguiente.id}</strong> {p.siguiente.titulo}</span>
        )}
      </summary>

      <ol className="ot-estados" aria-label="Estado de la orden">
        {ESTADOS.map((e, i) => (
          <li key={e} className={i < idxEstado ? 'hecho' : i === idxEstado ? 'actual' : ''} aria-current={i === idxEstado ? 'step' : undefined}>
            {nombreEstadoOrden(e)}
          </li>
        ))}
      </ol>

      <p className="ot-datos">
        Horas documentadas: <span className="mono">{coma(p.horasHechas)} / {coma(p.horasPrevistas)} h</span>
        {p.sinHoras > 0 && <span className="nota-ambar"> · {p.sinHoras} tarea(s) sin horas: [PENDIENTE]</span>}
        {orden.presupuesto && (
          <>
            {' · '}Presupuesto: <span className="mono">{formatearEuros(orden.presupuesto.totalCent)}</span>
            {orden.presupuesto.totalProvisional && <span className="nota-ambar"> (provisional)</span>}
            {orden.presupuesto.vinculante !== true && <span className="nota-ambar"> · estimación no vinculante (tarifas sin aprobar)</span>}
          </>
        )}
      </p>

      {/* Acciones de la orden según el estado y el perfil */}
      <div className="ot-acciones">
        {orden.estado === 'abierta' && puede(perfil, 'presupuestos') && (
          <button className="boton" disabled={ocupado || !conHoras.length} onClick={() => void presupuestarDesdePlan()}>
            Presupuestar mano de obra del plan ({conHoras.length} tareas a {REGLAS.mano_de_obra.tarifa_vigente_eur_h} €/h)
          </button>
        )}
        {orden.puedePasarA
          .filter((d) => BOTON_ESTADO[d])
          .map((d) => (
            <button key={d} className={d === 'abierta' ? 'boton secundario' : 'boton'} disabled={ocupado} onClick={() => void hacer(`/ordenes/${orden.codigo}/estado`, { destino: d })}>
              {BOTON_ESTADO[d]}
            </button>
          ))}
        {orden.puedePasarA.includes('cerrada') && (
          <button className="boton" disabled={ocupado} onClick={() => void cerrar()}>Cerrar y verificar</button>
        )}
        {orden.estado !== 'cerrada' && orden.estado !== 'en_curso' && !orden.puedePasarA.length && (
          <p className="nota-ambar">
            {orden.estado === 'abierta' || orden.estado === 'presupuestada'
              ? 'Esperando al jefe de taller: presupuesto y aprobación del cliente.'
              : 'Esperando a que el jefe de taller dé paso al trabajo.'}
          </p>
        )}
        {orden.estado === 'abierta' && puede(perfil, 'presupuestos') && (
          <p className="fuente">Solo mano de obra con horas documentadas. Las piezas se añaden en Presupuestos; sin precio real quedan «a consultar».</p>
        )}
      </div>
      {avisoError}

      {listasEnPlantilla.map((t) => (
        <div key={t.id} className="criterio">
          <strong>✓ {t.sistema}</strong> está cerrado en la plantilla.{' '}
          <button className="enlace" disabled={ocupado} onClick={() => void tarea(t, 'hecha')}>Marcar {t.id} como hecha</button>
        </div>
      ))}

      {/* Puerta de tensión */}
      {pendientesTension && orden.estado === 'en_curso' && !tensActual?.apto && (
        <div className="puerta">
          <strong>PUERTA de tensión:</strong> las tareas que programan o codifican esperan a que la tensión en reposo y en marcha cumpla
          la especificación del fabricante para este vehículo ({coma(REGLAS.seguridad_electrica.reposo_min_v)}–{coma(REGLAS.seguridad_electrica.reposo_max_v)} V
          y &lt; {coma(REGLAS.seguridad_electrica.marcha_max_v)} V solo orientan).
          {tensActual && (
            <p className="rojo">
              Última medida: {coma(orden.tension!.reposoV)} V / {coma(orden.tension!.marchaV)} V ·{' '}
              {tensActual.referencia === 'oem' ? 'FUERA de especificación' : 'sin especificación OEM'}
            </p>
          )}
          <form
            className="fila"
            onSubmit={(e) => {
              e.preventDefault();
              void guardarTension();
            }}
          >
            {(
              [
                ['reposo', 'Reposo medido (V)'],
                ['marcha', 'En marcha medido (V)'],
                ['reposoMin', 'Espec. reposo mín. (V)'],
                ['reposoMax', 'Espec. reposo máx. (V)'],
                ['marchaMax', 'Espec. marcha máx. (V)'],
              ] as const
            ).map(([k, etiqueta]) => (
              <div key={k}>
                <label htmlFor={`ot-${k}`}>{etiqueta}</label>
                <input id={`ot-${k}`} inputMode="decimal" className="mono" value={tension[k]} onChange={(e) => setTension({ ...tension, [k]: e.target.value })} />
              </div>
            ))}
            <div>
              <label htmlFor="ot-fuente">Fuente de la especificación</label>
              <input id="ot-fuente" placeholder="ISTA, ElsaWin, Autodata…" value={tension.fuente} onChange={(e) => setTension({ ...tension, fuente: e.target.value })} />
            </div>
            <button className="boton" disabled={ocupado || !tension.reposo || !tension.marcha || !tension.reposoMin || !tension.reposoMax || !tension.marchaMax || !tension.fuente.trim()}>
              Apuntar tensión
            </button>
          </form>
          {tensPlantilla?.reposoV !== undefined && tensPlantilla?.marchaV !== undefined && !tension.reposo && (
            <p>
              <button
                className="enlace"
                type="button"
                onClick={() => setTension({ ...tension, reposo: coma(tensPlantilla.reposoV!), marcha: coma(tensPlantilla.marchaV!) })}
              >
                Rellenar con lo medido en Batería: {coma(tensPlantilla.reposoV)} V / {coma(tensPlantilla.marchaV)} V
              </button>
            </p>
          )}
        </div>
      )}

      {/* Tareas */}
      <ol className="ot-tareas">
        {orden.tareas.map((t) => {
          const bloqueo = orden.bloqueos[t.id];
          const esSiguiente = p.siguiente?.id === t.id && orden.estado === 'en_curso';
          return (
            <li key={t.id} className={`ot-tarea ${t.estado} ${esSiguiente ? 'siguiente' : ''}`}>
              <span className="mono ot-id">{t.id}</span>
              <div className="ot-cuerpo">
                <strong>{t.titulo}</strong>
                <span className="ot-meta">
                  {t.sistema ? (
                    <button className="enlace" onClick={() => irASistema(t.sistema!)} title="Abrir este sistema en la plantilla">
                      {t.sistema} →
                    </button>
                  ) : (
                    <span>Sin sistema en la plantilla</span>
                  )}
                  {' · '}
                  <span className="mono">{t.horas === null ? 'horas [PENDIENTE]' : `${coma(t.horas)} h`}</span>
                  {t.requiere.length > 0 && <> · tras {t.requiere.join(', ')}</>}
                  {t.requiereTension && <> · ⚡ tensión</>}
                </span>
                {bloqueo && t.estado !== 'hecha' && orden.estado === 'en_curso' && <span className="ot-bloqueo">🔒 {bloqueo}</span>}
              </div>
              <span className={`estado-tarea ${t.estado}`}>{TEXTO_TAREA[t.estado]}</span>
              {orden.estado === 'en_curso' && !(bloqueo && t.estado === 'pendiente') && (
                <span className="ot-botones">
                  {t.estado === 'pendiente' && (
                    <button className="btn-check" disabled={ocupado || !!bloqueo} onClick={() => void tarea(t, 'en_curso')}>Empezar</button>
                  )}
                  {t.estado !== 'hecha' && (
                    <button className="btn-check sel-ok" disabled={ocupado || !!bloqueo} onClick={() => void tarea(t, 'hecha')}>Hecha ✓</button>
                  )}
                  {t.estado === 'hecha' && (
                    <button className="btn-check" disabled={ocupado} onClick={() => void tarea(t, 'pendiente')}>Reabrir</button>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {/* Quality Gate v2.1: DTC objetivo antes/después */}
      <ComparacionDtcOT
        orden={orden}
        ocupado={ocupado}
        exportar={async (cuerpo) => {
          await hacer(`/ordenes/${orden.codigo}/comparacion-dtc`, cuerpo);
        }}
      />

      <details className="ot-historial">
        <summary>Historial ({orden.historial.length})</summary>
        <ul>
          {[...orden.historial].reverse().map((h, i) => (
            <li key={i}>
              <span className="mono">{new Date(h.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</span> · {h.perfil} · {h.texto}
            </li>
          ))}
        </ul>
      </details>
    </details>
  );
}
