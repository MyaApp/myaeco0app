import Link from 'next/link';
import { CodigosObd } from '@/components/CodigosObd';

export const metadata = { title: 'Códigos OBD MYA · Fusión App MYA' };

export default function Codigos() {
  return (
    <main className="contenido">
      <Link href="/" className="etiqueta">← Inicio</Link>
      <h1>Códigos OBD MYA</h1>
      <p className="subtitulo">Un código por caja: el cliente lo escanea, crea su cuenta y vincula su coche</p>
      <div className="barra-verde" />
      <CodigosObd />
    </main>
  );
}
