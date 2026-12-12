'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { interpretarOrden, type ContextoAsistente, type DtcContexto, type FasePlan } from '@mya/core';
import { api, type ResumenInforme } from './api';
import { CASOS } from './casos';

/* ── Voz ──────────────────────────────────────────────── */

const CLAVE_PREFS = 'mya:voz';
export interface PrefsVoz {
  leerEnVozAlta: boolean;
  guiaAlNavegar: boolean;
}
export function leerPrefsVoz(): PrefsVoz {
  try {
    return { leerEnVozAlta: false, guiaAlNavegar: false, ...JSON.parse(localStorage.getItem(CLAVE_PREFS) ?? '{}') };
  } catch {
    return { leerEnVozAlta: false, guiaAlNavegar: false };
  }
}
export function hablar(texto: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto.replace(/\b(\d+)\.(\d+)\b/g, '$1,$2'));
  u.lang = 'es-ES';
  window.speechSynthesis.speak(u);
}

type Reconocedor = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
function crearReconocedor(): Reconocedor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

/* ── Componente ───────────────────────────────────────── */

export interface AccionesAsistente {
  irSistema?: (s: string) => string;
  fase?: (f: FasePlan) => string;
  apuntar?: (comprobacionId: string, valor: number) => string;
  leerSiguiente?: () => string;
  porDondeEmpiezo?: () => string;
  alPorDondeEmpiezo?: () => void;
}

interface Mensaje {
  de: 'tecnico' | 'asistente';
  texto: string;
  fuente?: string;
  opciones?: string[];
}

export function Asistente({
  contexto,
  datos,
  acciones = {},
}: {
  contexto: Omit<ContextoAsistente, 'vehiculos'> & { vehiculos?: ContextoAsistente['vehiculos'] };
  datos?: { vehiculo?: { marca?: string; modelo?: string; km?: number | null }; sistema?: string; fase?: string; dtcs?: DtcContexto[] };
  acciones?: AccionesAsistente;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [mensajes, setMensajes] = useState<Mensaje[]>([
    { de: 'asistente', texto: 'Hola, soy MYAasistente. Pídeme que abra un coche, vaya a un sistema, apunte una medida o pregúntame por un código.' },
  ]);
  const [prefs, setPrefs] = useState<PrefsVoz>({ leerEnVozAlta: false, guiaAlNavegar: false });
  const [escuchando, setEscuchando] = useState(false);
  const [pensando, setPensando] = useState(false);
  const [microDisponible, setMicroDisponible] = useState(false);
  const [cola, setCola] = useState<ResumenInforme[]>([]);
  const pendiente = useRef<{ tipo: 'apuntar'; valor: number } | { tipo: 'abrir' } | { tipo: 'ir' } | null>(null);
  const reconocedor = useRef<Reconocedor | null>(null);
  const fin = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPrefs(leerPrefsVoz());
    setMicroDisponible(!!crearReconocedor());
    api<ResumenInforme[]>('/launch/informes').then(setCola).catch(() => undefined);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_PREFS, JSON.stringify(prefs));
    } catch {
      /* sin almacenamiento */
    }
  }, [prefs]);
  useEffect(() => {
    fin.current?.scrollIntoView({ block: 'end' });
  }, [mensajes]);
  useEffect(() => {
    if (abierto) entrada.current?.focus();
  }, [abierto]);

  // Alt + A abre y cierra el panel
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'a' || e.key === 'A' || e.code === 'KeyA')) {
        e.preventDefault();
        setAbierto((a) => !a);
      } else if (e.key === 'Escape') setAbierto(false);
    };
    window.addEventListener('keydown', t);
    return () => window.removeEventListener('keydown', t);
  }, []);

  const vehiculos: ContextoAsistente['vehiculos'] = [
    ...CASOS.map((c) => ({ matricula: c.vehiculo.matricula, vin: c.vehiculo.vin })),
    ...cola.filter((i) => i.vin || i.matricula).map((i) => ({ matricula: i.matricula, vin: i.vin ?? `informe:${i.id}` })),
    ...(contexto.vehiculos ?? []),
  ].filter((v, k, arr) => v.vin && arr.findIndex((x) => x.vin === v.vin) === k);

  const responder = useCallback(
    (t: string, extra: Partial<Mensaje> = {}) => {
      setMensajes((m) => [...m, { de: 'asistente', texto: t, ...extra }]);
      if (prefs.leerEnVozAlta) hablar(t);
    },
    [prefs.leerEnVozAlta],
  );

  const abrirVin = (vin: string) => {
    if (vin.startsWith('informe:')) return router.push(`/tecnico/informe/${vin.slice(8)}`);
    if (CASOS.some((c) => c.vehiculo.vin === vin)) return router.push(`/tecnico/${vin}`);
    const inf = cola.find((i) => i.vin === vin);
    if (inf) router.push(`/tecnico/informe/${inf.id}`);
  };

  const procesar = async (dicho: string) => {
    const limpio = dicho.trim();
    if (!limpio) return;
    setMensajes((m) => [...m, { de: 'tecnico', texto: limpio }]);
    pendiente.current = null;
    const o = interpretarOrden(limpio, { ...contexto, vehiculos });
    const noAqui = 'Eso lo puedo hacer con un coche abierto. Dime «abre el» y la matrícula.';

    switch (o.tipo) {
      case 'abrir': {
        const v = vehiculos.find((x) => x.vin === o.vin);
        responder(`Abro el ${v?.matricula ?? o.vin}.`);
        return abrirVin(o.vin);
      }
      case 'ir_sistema':
        return responder(acciones.irSistema ? acciones.irSistema(o.sistema) : noAqui);
      case 'fase':
        return responder(acciones.fase ? acciones.fase(o.fase) : noAqui);
      case 'apuntar':
        return responder(acciones.apuntar ? acciones.apuntar(o.comprobacionId, o.valor) : noAqui);
      case 'leer_siguiente':
        return responder(acciones.leerSiguiente ? acciones.leerSiguiente() : noAqui);
      case 'por_donde_empiezo':
        if (!acciones.porDondeEmpiezo) return responder('Abre primero un coche de la cola y te digo por dónde empezar.');
        responder(acciones.porDondeEmpiezo());
        return acciones.alPorDondeEmpiezo?.();
      case 'buscar_informes': {
        setPensando(true);
        try {
          const r = await api<{ resultados: { estado: string; nombreArchivo: string; id?: string }[] }>('/launch/buscar', { method: 'POST' });
          const nuevos = r.resultados.filter((x) => x.estado === 'importado');
          responder(nuevos.length ? `He encontrado ${nuevos.length} informe(s) nuevo(s): ${nuevos.map((n) => n.nombreArchivo).join(', ')}.` : 'No hay informes nuevos en Drive.');
          api<ResumenInforme[]>('/launch/informes').then(setCola).catch(() => undefined);
        } catch (e) {
          responder(`No he podido mirar Drive: ${(e as Error).message}`);
        } finally {
          setPensando(false);
        }
        return;
      }
      case 'aclarar': {
        const orig = interpretarOrdenTipo(limpio);
        pendiente.current = orig;
        return responder(o.mensaje, { opciones: o.opciones });
      }
      case 'pregunta': {
        setPensando(true);
        try {
          const r = await api<{ respuesta: string; fuente: string }>('/asistente/preguntar', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ texto: o.texto, contexto: datos ?? {} }),
          });
          responder(r.respuesta, { fuente: r.fuente });
        } catch {
          responder('Ahora mismo no puedo contestar. Sigue con la plantilla a mano y vuelve a preguntar en un momento.');
        } finally {
          setPensando(false);
        }
      }
    }
  };

  /** Qué quería hacer el técnico cuando la orden fue ambigua, para resolverla al elegir una opción. */
  const interpretarOrdenTipo = (t: string) => {
    const n = t.toLowerCase();
    const v = n.match(/(-?\d+(?:[.,]\d+)?)/);
    if (/^(apunta|anota|pon|mide|medido)/.test(n) && v) return { tipo: 'apuntar' as const, valor: Number(v[1].replace(',', '.')) };
    if (/^(abre|abrir|carga)/.test(n)) return { tipo: 'abrir' as const };
    return { tipo: 'ir' as const };
  };

  const elegir = (op: string) => {
    const p = pendiente.current;
    pendiente.current = null;
    setMensajes((m) => [...m, { de: 'tecnico', texto: op }]);
    if (p?.tipo === 'apuntar') {
      const c = contexto.comprobaciones.find((x) => x.texto === op);
      if (c && acciones.apuntar) return responder(acciones.apuntar(c.id, p.valor));
    }
    if (p?.tipo === 'abrir') {
      const v = vehiculos.find((x) => (x.matricula ?? x.vin) === op);
      if (v) {
        responder(`Abro el ${op}.`);
        return abrirVin(v.vin);
      }
    }
    if (acciones.irSistema && contexto.sistemas.includes(op)) return responder(acciones.irSistema(op));
    responder('Vale. Dímelo otra vez con más detalle.');
  };

  const microfono = () => {
    if (escuchando) {
      reconocedor.current?.stop();
      return;
    }
    const r = crearReconocedor();
    if (!r) return;
    r.lang = 'es-ES';
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => procesar(e.results[0][0].transcript);
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setMicroDisponible(false);
        responder('Has denegado el micrófono. Actívalo en los permisos del navegador o escríbeme.');
      }
    };
    r.onend = () => setEscuchando(false);
    reconocedor.current = r;
    setEscuchando(true);
    r.start();
  };

  return (
    <>
      <button className="asistente-boton" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} aria-controls="panel-asistente" title="MYAasistente (Alt + A)">
        🎙 MYAasistente
      </button>
      {abierto && (
        <section id="panel-asistente" className="asistente-panel" role="dialog" aria-label="MYAasistente">
          <header>
            <strong>MYAasistente</strong>
            <button className="boton-quitar" onClick={() => setAbierto(false)} aria-label="Cerrar">✕</button>
          </header>
          <div className="asistente-mensajes" aria-live="polite">
            {mensajes.map((m, i) => (
              <div key={i} className={`msg ${m.de}`}>
                <p>{m.texto}</p>
                {m.fuente && <span className="fuente">{m.fuente === 'datos' ? 'del informe' : m.fuente === 'ia' ? 'IA · comprueba lo que sea sospecha' : 'sin IA'}</span>}
                {m.opciones && (
                  <div className="opciones">
                    {m.opciones.map((op) => (
                      <button key={op} className="boton secundario" onClick={() => elegir(op)}>{op}</button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {pensando && <div className="msg asistente"><p>Pensando…</p></div>}
            <div ref={fin} />
          </div>
          <form
            className="asistente-entrada"
            onSubmit={(e) => {
              e.preventDefault();
              procesar(texto);
              setTexto('');
            }}
          >
            {microDisponible && (
              <button type="button" className={`boton ${escuchando ? 'escuchando' : 'secundario'}`} onClick={microfono} aria-pressed={escuchando} aria-label={escuchando ? 'Dejar de escuchar' : 'Hablar'}>
                {escuchando ? '● Escuchando' : '🎙'}
              </button>
            )}
            <input ref={entrada} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe o habla…" aria-label="Orden o pregunta" />
            <button className="boton" type="submit">Enviar</button>
          </form>
          <div className="asistente-prefs">
            <label className="marcar">
              <input type="checkbox" checked={prefs.leerEnVozAlta} onChange={(e) => setPrefs((p) => ({ ...p, leerEnVozAlta: e.target.checked }))} />
              Leer respuestas en voz alta
            </label>
            <label className="marcar">
              <input type="checkbox" checked={prefs.guiaAlNavegar} onChange={(e) => setPrefs((p) => ({ ...p, guiaAlNavegar: e.target.checked }))} />
              Guía por voz al navegar
            </label>
          </div>
        </section>
      )}
    </>
  );
}
