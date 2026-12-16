'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  estadoPlan,
  evaluarMedida,
  ordenarRuta,
  type Comprobacion,
  type FasePlan,
  type RegistroSistema,
  type ResultadoMedida,
} from '@mya/core';
import type { CasoPlantilla } from './casos';
import { Asistente, hablar, leerPrefsVoz } from './Asistente';

type Notas = Record<string, string>;
interface Guardado {
  registros: Record<string, RegistroSistema>;
  notas: Notas;
  noArranca: boolean;
  actual: string | null;
  fase: Record<string, FasePlan>;
}

const vacio = (): RegistroSistema => ({ medidas: {}, checks: {} });
const FASES: { id: FasePlan; n: string; texto: string }[] = [
  { id: 'comprobar', n: '1', texto: 'Comprobar' },
  { id: 'reparar', n: '2', texto: 'Reparar' },
  { id: 'verificar', n: '3', texto: 'Verificar' },
];
const ORDEN: FasePlan[] = ['comprobar', 'reparar', 'verificar'];
const RESULTADO: Record<ResultadoMedida, { texto: string; clase: string }> = {
  en_rango: { texto: 'EN RANGO', clase: 'verde' },
  fuera: { texto: 'FUERA', clase: 'rojo' },
  sin_rango: { texto: 'Sin rango documentado', clase: '' },
  sin_medida: { texto: '—', clase: '' },
};

export function PlantillaTecnico({ caso, clave: claveProp, conFicha = true }: { caso: CasoPlantilla; clave?: string; conFicha?: boolean }) {
  const router = useRouter();
  const clave = claveProp ?? `mya:plantilla:${caso.vehiculo.vin}`;
  const [g, setG] = useState<Guardado>({ registros: {}, notas: {}, noArranca: false, actual: null, fase: {} });
  const [cargado, setCargado] = useState(false);
  // Texto tal como lo teclea el técnico («13,», «0,»): no se reformatea hasta salir del campo.
  const [borradores, setBorradores] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(clave) ?? 'null');
      if (v) setG((p) => ({ ...p, ...v }));
    } catch {
      /* sin almacenamiento */
    }
    setCargado(true);
  }, [clave]);
  useEffect(() => {
    if (!cargado) return;
    try {
      localStorage.setItem(clave, JSON.stringify(g));
    } catch {
      /* sin almacenamiento */
    }
  }, [clave, g, cargado]);

  const ruta = useMemo(
    () => ordenarRuta(caso.plantilla.map((s) => s.sistema), caso.dtcs, { noArranca: g.noArranca, causaRaiz: caso.causaRaizSistemas }),
    [caso, g.noArranca],
  );
  const actual = g.actual && ruta.includes(g.actual) ? g.actual : ruta[0];
  const idx = ruta.indexOf(actual);
  const sis = caso.plantilla.find((s) => s.sistema === actual)!;
  const reg = g.registros[actual] ?? vacio();
  const plan = estadoPlan(sis.comprobaciones, reg);
  const dtcs = caso.dtcs.filter((d) => d.sistema === actual);

  // Regla de oro: no se repara un sistema mientras las fases de las que depende no estén cerradas
  // ni haya medidas de tensión EN RANGO (si alguna de sus fases las exige).
  const cerrado = (s: string) => {
    const p = caso.plantilla.find((x) => x.sistema === s);
    return !!p && estadoPlan(p.comprobaciones, g.registros[s] ?? vacio()).terminado;
  };
  const sistemaDeFase = (f: string) => caso.plantilla.find((p) => p.fases.includes(f))?.sistema;
  // Los sistemas de la causa raíz son el origen: no esperan a nadie.
  const esOrigen = (caso.causaRaizSistemas ?? []).includes(actual);
  const misFases = esOrigen ? [] : caso.fases.filter((f) => sis.fases.includes(f.id));
  const dependeDe = [
    ...new Set(
      misFases.flatMap((f) => f.requiere).map(sistemaDeFase).filter((s): s is string => !!s && s !== actual),
    ),
  ].filter((s) => !cerrado(s));
  const bat = caso.plantilla.find((p) => p.sistema === 'Batería');
  const regBat = g.registros['Batería'] ?? vacio();
  const tensionOk =
    !!bat &&
    ['bat-reposo', 'bat-marcha'].every((id) => {
      const c = bat.comprobaciones.find((x) => x.id === id);
      return c && !c.orientativo && evaluarMedida(c, regBat.medidas[id]) === 'en_rango';
    });
  const pideTension = misFases.some((f) => f.requiereTension) && actual !== 'Batería';
  const bloqueoReparar = dependeDe.length
    ? `Antes de reparar aquí, cierra: ${dependeDe.join(', ')}.`
    : pideTension && !tensionOk
      ? 'Antes de reparar aquí, apunta en Batería la tensión en reposo y en marcha, comparada con la especificación del fabricante (un rango orientativo no basta).'
      : null;
  const faseMaxima: FasePlan = bloqueoReparar && plan.faseMaxima !== 'comprobar' && !reg.piezaMontada ? 'comprobar' : plan.faseMaxima;
  const faseVista: FasePlan = (() => {
    const pedida = g.fase[actual] ?? 'comprobar';
    return ORDEN.indexOf(pedida) <= ORDEN.indexOf(faseMaxima) ? pedida : faseMaxima;
  })();

  const actualizar = useCallback(
    (cambio: Partial<RegistroSistema>) =>
      setG((p) => {
        const r = { ...(p.registros[actual] ?? vacio()), ...cambio };
        // La confirmación de la avería se queda guardada aunque después se mida en rango.
        if (!r.confirmada) r.confirmada = estadoPlan(sis.comprobaciones, { ...r, confirmada: false }).averiaConfirmada;
        return { ...p, registros: { ...p.registros, [actual]: r } };
      }),
    [actual, sis],
  );
  const ir = useCallback((s: string) => setG((p) => ({ ...p, actual: s })), []);
  const verFase = useCallback((f: FasePlan) => setG((p) => ({ ...p, fase: { ...p.fase, [actual]: f } })), [actual]);

  // Guía por voz al navegar: al cambiar de sistema dice dónde estás y qué toca.
  const siguienteComprobacion = () => {
    const c = sis.comprobaciones.find((x) => (x.tipo === 'medida' ? reg.medidas[x.id] === undefined : !reg.checks[x.id]));
    if (!c) return `En ${actual} ya está todo apuntado. ${plan.puerta ?? ''}`;
    const rango = c.min !== undefined || c.max !== undefined ? `, entre ${c.min ?? '…'} y ${c.max ?? '…'} ${c.unidad ?? ''}` : '';
    return `${c.texto}${rango}.`;
  };
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    if (leerPrefsVoz().guiaAlNavegar) hablar(`Estás en ${actual}. Toca: ${siguienteComprobacion()}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual]);

  const terminados = ruta.filter((s) => {
    const p = caso.plantilla.find((x) => x.sistema === s)!;
    return estadoPlan(p.comprobaciones, g.registros[s] ?? vacio()).terminado;
  });

  // La orden de trabajo puede pedir abrir un sistema concreto.
  useEffect(() => {
    const oir = (e: Event) => {
      const s = (e as CustomEvent<string>).detail;
      if (ruta.includes(s)) ir(s);
    };
    window.addEventListener('mya:ir-sistema', oir);
    return () => window.removeEventListener('mya:ir-sistema', oir);
  }, [ruta, ir]);

  // Y la plantilla le avisa de los sistemas cerrados y de la tensión medida en Batería.
  const cerradosClave = terminados.join('|');
  const reposoBat = regBat.medidas['bat-reposo'];
  const marchaBat = regBat.medidas['bat-marcha'];
  useEffect(() => {
    if (!cargado) return;
    window.dispatchEvent(
      new CustomEvent('mya:plantilla', {
        detail: { vin: caso.vehiculo.vin, cerrados: cerradosClave ? cerradosClave.split('|') : [], tension: { reposoV: reposoBat, marchaV: marchaBat } },
      }),
    );
  }, [cargado, caso.vehiculo.vin, cerradosClave, reposoBat, marchaBat]);

  /* Avance por sistema y hallazgos de toda la ruta */
  const pendiente = (c: Comprobacion, r: RegistroSistema) => (c.tipo === 'medida' ? r.medidas[c.id] === undefined : !r.checks[c.id]);
  const avance = (s: string) => {
    const p = caso.plantilla.find((x) => x.sistema === s)!;
    const r = g.registros[s] ?? vacio();
    return { hechas: p.comprobaciones.filter((c) => !pendiente(c, r)).length, total: p.comprobaciones.length };
  };
  const hallazgos = ruta.flatMap((s) => {
    const p = caso.plantilla.find((x) => x.sistema === s)!;
    const r = g.registros[s] ?? vacio();
    return p.comprobaciones.flatMap((c) => {
      if (c.tipo === 'medida' && evaluarMedida(c, r.medidas[c.id]) === 'fuera') {
        return [{ sistema: s, c, detalle: `${String(r.medidas[c.id]).replace('.', ',')} ${c.unidad ?? ''} · FUERA` }];
      }
      if (c.tipo === 'check' && r.checks[c.id] === 'falla') return [{ sistema: s, c, detalle: 'FALLA' }];
      return [];
    });
  });

  /** Lleva a la siguiente comprobación sin apuntar: primero en este sistema, luego en los siguientes de la ruta. */
  const enfocar = (id: string) =>
    setTimeout(() => {
      const el = document.getElementById(id) ?? document.querySelector<HTMLElement>(`[data-comp="${id}"] button`);
      el?.focus();
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  const siguientePendiente = useCallback(() => {
    for (let k = 0; k < ruta.length; k++) {
      const s = ruta[(idx + k) % ruta.length];
      const p = caso.plantilla.find((x) => x.sistema === s)!;
      const c = p.comprobaciones.find((x) => pendiente(x, g.registros[s] ?? vacio()));
      if (c) {
        setG((prev) => ({ ...prev, actual: s, fase: { ...prev.fase, [s]: prev.fase[s] === 'reparar' ? 'comprobar' : prev.fase[s] ?? 'comprobar' } }));
        enfocar(c.id);
        return `${s}: ${c.texto}`;
      }
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruta, idx, caso, g.registros]);
  const totalPendientes = ruta.reduce((t, s) => t + avance(s).total - avance(s).hechas, 0);

  // Atajos de la guía: J/K o flechas para cambiar de sistema, 1/2/3 para la fase, V para volver a la cola.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const escribiendo =
        el && (['TEXTAREA', 'SELECT'].includes(el.tagName) || (el.tagName === 'INPUT' && !['checkbox', 'radio'].includes((el as HTMLInputElement).type)));
      if (escribiendo) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.key === 'j' || e.key === 'ArrowRight') && idx < ruta.length - 1) ir(ruta[idx + 1]);
      else if ((e.key === 'k' || e.key === 'ArrowLeft') && idx > 0) ir(ruta[idx - 1]);
      else if (['1', '2', '3'].includes(e.key)) verFase(ORDEN[Number(e.key) - 1]);
      else if (e.key === 'v') router.push('/tecnico');
      else if (e.key === 'n') {
        e.preventDefault();
        siguientePendiente();
      } else if (e.key === 'o') document.getElementById('orden')?.scrollIntoView({ behavior: 'smooth' });
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [idx, ruta, ir, verFase, router, siguientePendiente]);


  return (
    <>
      {/* Ruta */}
      <div className="ruta-cabecera">
        <label className="marcar" style={{ margin: 0 }}>
          <input type="checkbox" checked={g.noArranca} onChange={(e) => setG((p) => ({ ...p, noArranca: e.target.checked }))} />
          El coche no arranca
        </label>
        <span>
          {terminados.length}/{ruta.length} sistemas cerrados · <span className="mono">{totalPendientes}</span> comprobaciones sin apuntar
        </span>
        <button className="boton secundario" disabled={!totalPendientes} onClick={() => siguientePendiente()}>
          Siguiente pendiente <kbd>N</kbd>
        </button>
      </div>
      <nav className="ruta" aria-label="Ruta de sistemas">
        {ruta.map((s, i) => {
          const n = caso.dtcs.filter((d) => d.sistema === s && d.estado === 'activo').length;
          const a = avance(s);
          return (
            <button key={s} className={`paso-ruta ${s === actual ? 'actual' : ''} ${terminados.includes(s) ? 'cerrado' : ''}`} onClick={() => ir(s)} aria-current={s === actual ? 'step' : undefined}>
              <span className="mono">{i + 1}</span> {s}
              {n > 0 && <span className="punto-rojo" aria-label={`${n} activos`} />}
              <span className="avance-paso mono" aria-label={`${a.hechas} de ${a.total} apuntadas`}>{a.hechas}/{a.total}</span>
            </button>
          );
        })}
      </nav>

      {/* Sistema actual */}
      <section className="tarjeta" aria-labelledby="sis-tit">
        <span className="etiqueta">Sistema {idx + 1} de {ruta.length}{sis.fases.length ? ` · fases ${sis.fases.join(', ')}` : ''}</span>
        <h2 id="sis-tit" style={{ fontSize: '1.5rem' }}>{actual}</h2>
        <ul className="lista-mya">
          <li><strong>Pieza:</strong> {sis.componente}</li>
          <li><strong>Dónde:</strong> {sis.ubicacion}</li>
        </ul>
        {dtcs.length > 0 && (
          <p style={{ margin: '0.6rem 0' }}>
            {dtcs.map((d, k) => <span key={`${d.codigo}-${k}`} className={`chip ${d.estado}`} title={d.descripcion}>{d.codigo}</span>)}
          </p>
        )}
        {sis.aviso && <div className="puerta"><strong>⚠ </strong>{sis.aviso}</div>}

        {/* Plan MYA */}
        <div className="fases-plan" role="tablist" aria-label="Plan MYA">
          {FASES.map((f) => {
            const bloqueada = ORDEN.indexOf(f.id) > ORDEN.indexOf(faseMaxima);
            return (
              <button key={f.id} role="tab" aria-selected={faseVista === f.id} disabled={bloqueada} className={faseVista === f.id ? 'activa' : ''} onClick={() => verFase(f.id)}>
                <span className="mono">{f.n}</span> {f.texto}{bloqueada ? ' 🔒' : ''}
              </button>
            );
          })}
        </div>
        {bloqueoReparar && faseMaxima === 'comprobar' && <div className="puerta"><strong>PUERTA:</strong> {bloqueoReparar}</div>}
        {plan.puerta && !(bloqueoReparar && faseMaxima === 'comprobar' && plan.averiaConfirmada) && (
          <div className="puerta"><strong>PUERTA:</strong> {plan.puerta}</div>
        )}
        {plan.terminado && <div className="criterio"><strong>✓ Sistema cerrado:</strong> cero fallos activos y valores en rango.</div>}

        {/* Comprobaciones (en comprobar y en verificar se mide) */}
        {faseVista !== 'reparar' && (
          <ol className="comprobaciones">
            {sis.comprobaciones.map((c) => {
              const valor = reg.medidas[c.id];
              const res = c.tipo === 'medida' ? evaluarMedida(c, valor) : null;
              const rango = c.min !== undefined || c.max !== undefined ? `${c.min ?? '…'}–${c.max ?? '…'} ${c.unidad ?? ''}`.replace(/\./g, ',') : null;
              return (
                <li key={c.id} className="comprobacion">
                  <div className="comp-texto">
                    {c.texto}
                    {rango && <span className="rango mono"> · {rango}</span>}
                  </div>
                  {c.tipo === 'medida' ? (
                    <div className="comp-medida">
                      <label className="sr" htmlFor={c.id}>Medido</label>
                      <input
                        id={c.id}
                        inputMode="decimal"
                        className="mono"
                        placeholder={`medido${c.unidad ? ' (' + c.unidad + ')' : ''}`}
                        value={borradores[`${actual}:${c.id}`] ?? (valor === undefined ? '' : String(valor).replace('.', ','))}
                        onChange={(e) => {
                          const crudo = e.target.value;
                          setBorradores((b) => ({ ...b, [`${actual}:${c.id}`]: crudo }));
                          const t = crudo.replace(',', '.').trim();
                          actualizar({ medidas: { ...reg.medidas, [c.id]: t === '' || isNaN(Number(t)) ? undefined : Number(t) } });
                        }}
                        onBlur={() =>
                          setBorradores((b) => {
                            const { [`${actual}:${c.id}`]: _, ...resto } = b;
                            return resto;
                          })
                        }
                      />
                      <strong className={RESULTADO[res!].clase} aria-live="polite">
                        {RESULTADO[res!].texto}
                        {c.orientativo && res !== 'sin_medida' ? ' (orientativo)' : ''}
                      </strong>
                    </div>
                  ) : (
                    <div className="comp-check" role="group" aria-label={c.texto} data-comp={c.id}>
                      {(['ok', 'falla'] as const).map((v) => (
                        <button
                          key={v}
                          className={`btn-check ${reg.checks[c.id] === v ? (v === 'ok' ? 'sel-ok' : 'sel-falla') : ''}`}
                          aria-pressed={reg.checks[c.id] === v}
                          onClick={() => actualizar({ checks: { ...reg.checks, [c.id]: reg.checks[c.id] === v ? undefined : v } })}
                        >
                          {v === 'ok' ? 'OK' : 'FALLA'}
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    className="nota"
                    aria-label={`Nota: ${c.texto}`}
                    placeholder="Nota corta (opcional)"
                    value={g.notas[`${actual}:${c.id}`] ?? ''}
                    onChange={(e) => setG((p) => ({ ...p, notas: { ...p.notas, [`${actual}:${c.id}`]: e.target.value } }))}
                  />
                  {c.fuente && <span className="fuente">fuente: {c.fuente}</span>}
                </li>
              );
            })}
          </ol>
        )}

        {faseVista === 'reparar' && (
          <label className="marcar">
            <input type="checkbox" checked={!!reg.piezaMontada} onChange={(e) => actualizar({ piezaMontada: e.target.checked })} />
            Pieza montada y, si hace falta, emparejada o codificada
          </label>
        )}
        {faseVista === 'verificar' && (
          <label className="marcar">
            <input type="checkbox" checked={!!reg.launchSinActivos} onChange={(e) => actualizar({ launchSinActivos: e.target.checked })} />
            Códigos borrados, coche probado y Launch sin fallos activos
          </label>
        )}

        <div className="nav-sistemas">
          <button className="boton secundario" disabled={idx === 0} onClick={() => ir(ruta[idx - 1])}>← Anterior</button>
          {conFicha && sis.fases[0] && (
            <a href={`/vehiculos/${caso.vehiculo.vin}#fase-${sis.fases[0]}`} className="etiqueta">Ver en el plan de taller</a>
          )}
          <button className="boton" disabled={idx === ruta.length - 1} onClick={() => ir(ruta[idx + 1])}>Siguiente →</button>
        </div>
      </section>

      {hallazgos.length > 0 && (
        <section className="tarjeta hallazgos" aria-label="Hallazgos">
          <span className="etiqueta">Hallazgos · {hallazgos.length}</span>
          <p className="fuente">Lo que confirma averías: medidas FUERA de rango y comprobaciones con FALLA en toda la ruta.</p>
          <ul>
            {hallazgos.map((h) => (
              <li key={`${h.sistema}:${h.c.id}`}>
                <button className="enlace" onClick={() => { ir(h.sistema); enfocar(h.c.id); }}>{h.sistema}</button>
                <span>{h.c.texto}</span>
                <strong className="rojo mono">{h.detalle}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Asistente
        contexto={{
          vehiculos: [{ matricula: caso.vehiculo.matricula, vin: caso.vehiculo.vin }],
          sistemas: ruta,
          comprobaciones: sis.comprobaciones.map((c) => ({ id: c.id, texto: c.texto, tipo: c.tipo })),
        }}
        datos={{
          vehiculo: { marca: caso.vehiculo.marca, modelo: caso.vehiculo.modelo, km: caso.vehiculo.km ?? null },
          sistema: actual,
          fase: faseVista,
          dtcs: caso.dtcs.map((d) => ({ codigo: d.codigo, descripcion: d.descripcion, ecu: d.ecu, estadoLiteral: d.estadoLiteral, sistema: d.sistema })),
        }}
        acciones={{
          irSistema: (s) => {
            ir(s);
            return `Vamos a ${s}.`;
          },
          fase: (f) => {
            if (ORDEN.indexOf(f) > ORDEN.indexOf(faseMaxima)) return `Aún no puedes pasar a ${f}. ${bloqueoReparar ?? plan.puerta ?? ''}`;
            verFase(f);
            return `Fase ${f}.`;
          },
          apuntar: (id, valor) => {
            const c = sis.comprobaciones.find((x) => x.id === id)!;
            actualizar({ medidas: { ...reg.medidas, [id]: valor } });
            const r = evaluarMedida(c, valor);
            return `Apuntado ${String(valor).replace('.', ',')} ${c.unidad ?? ''} en ${c.texto}: ${RESULTADO[r].texto}.`;
          },
          leerSiguiente: siguienteComprobacion,
          porDondeEmpiezo: () => {
            const primero = ruta[0];
            const motivo = (caso.causaRaizSistemas ?? []).includes(primero)
              ? 'porque es la causa raíz'
              : g.noArranca
                ? 'porque el coche no arranca'
                : 'porque es el que tiene los avisos más graves';
            return `Empieza por ${primero}, ${motivo}. Te llevo allí.`;
          },
          alPorDondeEmpiezo: () => ir(ruta[0]),
        }}
      />
      <p className="atajos">Atajos: <kbd>J</kbd>/<kbd>K</kbd> o flechas · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> fases · <kbd>N</kbd> siguiente pendiente · <kbd>O</kbd> orden de trabajo · <kbd>V</kbd> volver a Mi cola · <kbd>Alt</kbd>+<kbd>A</kbd> MYAasistente</p>
    </>
  );
}
