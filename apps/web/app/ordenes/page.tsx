import Link from 'next/link';
import { OrdenesLista } from '@/components/OrdenesLista';

export default function Ordenes() {
  return (
    <main className="contenido">
      <Link href="/" className="etiqueta">← Inicio</Link>
      <h1>Órdenes de trabajo</h1>
      <p className="subtitulo">Abierta → presupuestada → aprobada → en curso → cerrada (solo con Launch antes y después y 6 fotos)</p>
      <div className="barra-verde" />
      <OrdenesLista />
    </main>
  );
}
