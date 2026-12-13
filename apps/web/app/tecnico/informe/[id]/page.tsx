import Link from 'next/link';
import { InformeImportadoVista } from '@/components/InformeImportadoVista';

export default async function InformePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="contenido">
      <Link href="/tecnico" className="etiqueta">← Mi cola</Link>
      <InformeImportadoVista id={id} />
    </main>
  );
}
