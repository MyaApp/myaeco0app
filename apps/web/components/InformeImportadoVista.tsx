'use client';

import { useEffect, useState } from 'react';
import { api, casoDesdeInforme, type InformeImportado } from './api';
import { PlantillaTecnico } from './PlantillaTecnico';

export function InformeImportadoVista({ id }: { id: string }) {
  const [inf, setInf] = useState<InformeImportado | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<InformeImportado>(`/launch/informes/${encodeURIComponent(id)}`).then(setInf).catch((e) => setError((e as Error).message));
  }, [id]);

  if (error) return <div className="aviso error" style={{ marginTop: '1rem' }}>{error}</div>;
  if (!inf) return <p style={{ marginTop: '1rem' }}>Cargando informe…</p>;

  const caso = casoDesdeInforme(inf);
  const fecha = inf.fecha ? new Date(inf.fecha).toLocaleString('es-ES') : 'sin fecha';
  return (
    <>
      <h1>{caso.vehiculo.matricula} · {caso.vehiculo.marca} {caso.vehiculo.modelo}</h1>
      <p className="subtitulo">Informe Launch {inf.tipo} · {inf.fase === 'pre' ? 'pre-reparación' : inf.fase === 'post' ? 'post-reparación' : 'diagnosis'} · {fecha}</p>
      <ul className="lista-mya">
        <li>VIN <span className="dato-mono">{inf.vin ?? '[PENDIENTE]'}</span></li>
        {inf.km !== null && (
          <li>
            Kilometraje <span className="dato-mono">{inf.km.toLocaleString('es-ES')} km</span>
            {inf.unidadKm === 'millas' && <span className="nota-ambar"> · informe en millas</span>}
          </li>
        )}
        {inf.tecnico && <li>Técnico: {inf.tecnico}</li>}
        {inf.observaciones && <li>Observaciones: {inf.observaciones}</li>}
      </ul>
      {inf.avisos.map((a) => <div key={a} className="aviso">{a}</div>)}
      <div className="barra-verde" />
      {caso.plantilla.length ? (
        <PlantillaTecnico caso={caso} clave={`mya:plantilla:informe:${inf.id}`} conFicha={false} />
      ) : (
        <div className="criterio">El informe no trae códigos de avería{inf.sistemasOk.length ? `: ${inf.sistemasOk.length} sistemas OK` : ''}.</div>
      )}
    </>
  );
}
