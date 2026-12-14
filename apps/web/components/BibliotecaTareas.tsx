'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { RecursoTarea, TareaOrden } from '@mya/core';
import { api } from './api';

export function BibliotecaTareas({ tareas, puedeEditar }: { tareas: Pick<TareaOrden, 'id' | 'titulo'>[]; puedeEditar: boolean }) {
  const ids = useMemo(() => tareas.map((t) => t.id).join(','), [tareas]);
  const [recursos, setRecursos] = useState<RecursoTarea[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      setRecursos(await api<RecursoTarea[]>(`/recursos-tarea?ids=${encodeURIComponent(ids)}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, [ids]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const porTarea = useMemo(() => {
    const grupos = new Map<string, RecursoTarea[]>();
    for (const recurso of recursos) grupos.set(recurso.tareaId, [...(grupos.get(recurso.tareaId) ?? []), recurso]);
    return grupos;
  }, [recursos]);

  if (!ids) return null;

  return (
    <section className="tarjeta biblioteca-tareas" aria-label="Biblioteca de vídeos y audios">
      <h3>Vídeos y audios de las tareas</h3>
      <p className="fuente">Enlaces compartidos para guiar la ejecución de cada tarea.</p>
      {cargando && <p role="status">Cargando biblioteca…</p>}
      {error && (
        <div className="aviso error" role="alert">
          {error} <button className="enlace" onClick={() => void cargar()}>Reintentar</button>
        </div>
      )}
      {!cargando && !error && tareas.map((tarea) => (
        <GrupoTarea
          key={tarea.id}
          tarea={tarea}
          recursos={porTarea.get(tarea.id) ?? []}
          puedeEditar={puedeEditar}
          onCambio={cargar}
        />
      ))}
    </section>
  );
}

function GrupoTarea({
  tarea,
  recursos,
  puedeEditar,
  onCambio,
}: {
  tarea: Pick<TareaOrden, 'id' | 'titulo'>;
  recursos: RecursoTarea[];
  puedeEditar: boolean;
  onCambio: () => Promise<void>;
}) {
  const [tipo, setTipo] = useState<'video' | 'audio'>('video');
  const [titulo, setTitulo] = useState('');
  const [url, setUrl] = useState('');
  const [editando, setEditando] = useState<RecursoTarea | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  const guardar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setOcupado(true);
    setError('');
    try {
      await api<RecursoTarea>(editando ? `/recursos-tarea/${editando.id}` : '/recursos-tarea', {
        method: editando ? 'PATCH' : 'POST',
        body: JSON.stringify({ tareaId: tarea.id, tipo, titulo, url }),
      });
      setTitulo('');
      setUrl('');
      setTipo('video');
      setEditando(null);
      await onCambio();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const eliminar = async (recurso: RecursoTarea) => {
    setOcupado(true);
    setError('');
    try {
      await api<{ eliminado: boolean }>(`/recursos-tarea/${recurso.id}`, { method: 'DELETE' });
      if (editando?.id === recurso.id) cancelarEdicion();
      await onCambio();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const editar = (recurso: RecursoTarea) => {
    setEditando(recurso);
    setTipo(recurso.tipo);
    setTitulo(recurso.titulo);
    setUrl(recurso.url);
  };

  const cancelarEdicion = () => {
    setEditando(null);
    setTipo('video');
    setTitulo('');
    setUrl('');
  };

  return (
    <details className="biblioteca-tarea">
      <summary>
        <span className="mono">{tarea.id}</span> · {tarea.titulo}
        <span className="biblioteca-contador">{recursos.length} recurso(s)</span>
      </summary>
      {error && <div className="aviso error" role="alert">{error}</div>}
      {recursos.length ? (
        <ul className="biblioteca-recursos">
          {recursos.map((recurso) => (
            <li key={recurso.id}>
              <span className={`recurso-tipo ${recurso.tipo}`}>{recurso.tipo === 'video' ? 'Vídeo' : 'Audio'}</span>
              <a href={recurso.url} target="_blank" rel="noopener noreferrer">{recurso.titulo} ↗</a>
              {puedeEditar && (
                <span className="recurso-acciones">
                  <button className="enlace" disabled={ocupado} onClick={() => editar(recurso)}>Editar</button>
                  <button className="enlace" disabled={ocupado} onClick={() => void eliminar(recurso)}>Eliminar</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="fuente">Todavía no hay recursos para esta tarea.</p>}

      {puedeEditar && (
        <details className="recurso-formulario" open={!!editando}>
          <summary>{editando ? 'Editar recurso' : 'Añadir vídeo o audio'}</summary>
          <form onSubmit={(e) => void guardar(e)}>
            <label>
              Tipo de recurso
              <select value={tipo} onChange={(e) => setTipo(e.target.value === 'audio' ? 'audio' : 'video')}>
                <option value="video">Vídeo</option>
                <option value="audio">Audio</option>
              </select>
            </label>
            <label>
              Título
              <input required maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
            </label>
            <label>
              Enlace HTTPS
              <input required type="url" pattern="https://.*" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
            </label>
            <div className="recurso-form-acciones">
              <button className="boton" disabled={ocupado}>{ocupado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Añadir recurso'}</button>
              {editando && <button className="boton secundario" type="button" disabled={ocupado} onClick={cancelarEdicion}>Cancelar</button>}
            </div>
          </form>
        </details>
      )}
    </details>
  );
}
