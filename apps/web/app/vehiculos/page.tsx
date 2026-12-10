import Link from 'next/link';
import { evaluarSaludExpediente } from '@mya/core';
import { CASOS } from '@/components/casos';

export default function Vehiculos() {
  return (
    <main className="contenido">
      <Link href="/" className="etiqueta">← Inicio</Link>
      <h1>Vehículos</h1>
      <p className="subtitulo">Expedientes con diagnosis Launch</p>
      <div className="barra-verde" />
      <div className="rejilla">
        {CASOS.map((c) => {
          const s = evaluarSaludExpediente({ dtcs: c.dtcs });
          const activos = c.dtcs.filter((d) => d.estado === 'activo').length;
          return (
            <Link key={c.id} href={`/vehiculos/${c.vehiculo.vin}`} className="tarjeta">
              <span className="etiqueta">{c.vehiculo.matricula}</span>
              <h3>{c.vehiculo.marca} {c.vehiculo.modelo}</h3>
              <p className="mono" style={{ fontSize: '0.85rem' }}>{c.vehiculo.vin}</p>
              <p>
                {c.dtcs.length} DTC · <span className="rojo">{activos} activos</span> · salud{' '}
                {s.calculable ? <span className={s.resultado.semaforo}>{s.resultado.puntuacion}</span> : <span className="ambar">pendiente</span>}
              </p>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
