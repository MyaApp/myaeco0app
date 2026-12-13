import { Suspense } from 'react';
import { FormularioEntrar } from '@/components/FormularioEntrar';

export const metadata = { title: 'Entrar · Fusión App MYA' };

export default function Entrar() {
  return (
    <main className="contenido">
      <h1>Entrar</h1>
      <p className="subtitulo">Accede con el usuario que te ha dado el taller</p>
      <div className="barra-verde" />
      <Suspense>
        <FormularioEntrar />
      </Suspense>
    </main>
  );
}
