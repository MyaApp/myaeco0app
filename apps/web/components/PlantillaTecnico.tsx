'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  estadoPlan,
  evaluarMedida,
  ordenarRuta,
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
      return c && evaluarMedida(c, regBat.medidas[id]) === 'en_rango';
    });
  const pideTension = misFases.some((f) => f.requiereTension) && actual !== 'Batería';
  const bloqueoReparar = dependeDe.length
    ? `Antes de reparar aquí, cierra: ${dependeDe.join(', ')}.`
    : pideTension && !tensionOk
      ? 'Antes de reparar aquí, apunta en Batería la tensión en reposo y en marcha, y que salgan EN RANGO.'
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
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [idx, ruta, ir, verFase, router]);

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

  return (
    <>
      {/* Ruta */}
      <div className="ruta-cabecera">
        <label className="marcar" style={{ margin: 0 }}>
          <input type="checkbox" checked={g.noArranca} onChange={(e) => setG((p) => ({ ...p, noArranca: e.target.checked }))} />
          El coche no arranca
        </label>
        <span>{terminados.length}/{ruta.length} sistemas cerrados</span>
      </div>
      <nav className="ruta" aria-label="Ruta de sistemas">
        {ruta.map((s, i) => {
          const n = caso.dtcs.filter((d) => d.sistema === s && d.estado === 'activo').length;
          return (
            <button key={s} className={`paso-ruta ${s === actual ? 'actual' : ''} ${terminados.includes(s) ? 'cerrado' : ''}`} onClick={() => ir(s)} aria-current={s === actual ? 'step' : undefined}>
              <span className="mono">{i + 1}</span> {s}
              {n > 0 && <span className="punto-rojo" aria-label={`${n} activos`} />}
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
                        value={valor === undefined ? '' : String(valor).replace('.', ',')}
                        onChange={(e) => {
                          const t = e.target.value.replace(',', '.').trim();
                          actualizar({ medidas: { ...reg.medidas, [c.id]: t === '' || isNaN(Number(t)) ? undefined : Number(t) } });
                        }}
                      />
                      <strong className={RESULTADO[res!].clase} aria-live="polite">{RESULTADO[res!].texto}</strong>
                    </div>
                  ) : (
                    <div className="comp-check" role="group" aria-label={c.texto}>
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
      <p className="atajos">Atajos: <kbd>J</kbd>/<kbd>K</kbd> o flechas · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> fases · <kbd>V</kbd> volver a Mi cola · <kbd>Alt</kbd>+<kbd>A</kbd> MYAasistente</p>
    </>
  );
}
