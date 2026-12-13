import Link from 'next/link';
import { ordenarRuta } from '@mya/core';
import { CASOS } from '@/components/casos';
import { EstadoOtCola } from '@/components/OrdenesLista';
import { TarjetaLaunch } from '@/components/TarjetaLaunch';

export default function MiCola() {
  return (
    <main className="contenido">
      <Link href="/practicas" className="etiqueta">← Perfil técnico</Link>
      <h1>Mi cola</h1>
      <p className="subtitulo">Coches con informe Launch cargado, listos para rellenar la plantilla</p>
      <div className="barra-verde" />

      <TarjetaLaunch />

      <h2 style={{ fontSize: '1.1rem', margin: '1.5rem 0 0.6rem' }}>Expedientes en curso</h2>
      <div className="rejilla">
        {CASOS.map((c) => {
          const activos = c.dtcs.filter((d) => d.estado === 'activo').length;
          const ruta = ordenarRuta(c.plantilla.map((s) => s.sistema), c.dtcs, { causaRaiz: c.causaRaizSistemas });
          return (
            <Link key={c.id} href={`/tecnico/${c.vehiculo.vin}`} className="tarjeta">
              <span className="etiqueta">{c.vehiculo.matricula}</span>
              <h3>{c.vehiculo.marca} {c.vehiculo.modelo}</h3>
              <p>{c.dtcs.length} DTC · <span className="rojo">{activos} activos</span></p>
              <p>Empieza por: <strong>{ruta[0]}</strong></p>
              <EstadoOtCola vin={c.vehiculo.vin} />
            </Link>
          );
        })}
      </div>

      <section className="seccion">
        <h2>Antes de empezar</h2>
        <ul className="lista-mya">
          <li>Tablet Launch X-431 cargada y con la sesión de Drive del taller.</li>
          <li>Perfil Técnico elegido en la app.</li>
          <li>Polímetro y, si hace falta, osciloscopio a mano.</li>
          <li>Mantenedor de batería conectado antes de programar o codificar.</li>
        </ul>
        <h2 style={{ marginTop: '1.5rem' }}>Reglas de oro</h2>
        <ul className="lista-mya">
          <li>No cambies una pieza sin una medida que lo confirme. Un código es una pista, no una sentencia.</li>
          <li>El módulo que da el código no siempre es el culpable: mira el sistema que marca la app.</li>
          <li>No uses el óhmetro en un sensor Hall: confirma antes el tipo de sensor.</li>
          <li>Apunta lo que mides aunque esté bien: un EN RANGO también descarta una sospecha.</li>
          <li>Desconecta la batería antes de tocar el airbag o alta tensión, y cuidado con el combustible.</li>
          <li>Los datos del cliente son privados: nada de capturas ni WhatsApp personal.</li>
        </ul>
      </section>
    </main>
  );
}
