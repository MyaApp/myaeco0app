import Link from 'next/link';
import { LecturasObd } from '@/components/LecturasObd';

export const metadata = { title: 'Lecturas del OBD MYA · Fusión App MYA' };

export default function Lecturas() {
  return (
    <main className="contenido">
      <Link href="/" className="etiqueta">← Inicio</Link>
      <h1>Lecturas del OBD MYA</h1>
      <p className="subtitulo">Lo que llega desde la MyaApp: un código es una pista, no una sentencia</p>
      <div className="barra-verde" />
      <LecturasObd />
    </main>
  );
}
