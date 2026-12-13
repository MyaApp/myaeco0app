import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CASOS, casoPorVin } from '@/components/casos';
import { OrdenTaller } from '@/components/OrdenTaller';
import { PlantillaTecnico } from '@/components/PlantillaTecnico';

export function generateStaticParams() {
  return CASOS.map((c) => ({ vin: c.vehiculo.vin }));
}

export default async function PlantillaPage({ params }: { params: Promise<{ vin: string }> }) {
  const { vin } = await params;
  const caso = casoPorVin(vin);
  if (!caso) notFound();
  const v = caso.vehiculo;
  return (
    <main className="contenido">
      <Link href="/tecnico" className="etiqueta">← Mi cola</Link>
      <h1>{v.matricula} · {v.marca} {v.modelo}</h1>
      <p className="subtitulo">Orden de trabajo y plantilla del técnico · los sistemas con aviso van primero, del más grave al menos grave</p>
      <div className="barra-verde" />
      <OrdenTaller caso={caso} />
      <div id="plantilla" className="ancla">
        <PlantillaTecnico caso={caso} />
      </div>
    </main>
  );
}
