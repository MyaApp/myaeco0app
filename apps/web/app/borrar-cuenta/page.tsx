import type { Metadata } from 'next';
import Link from 'next/link';
import { FormularioBorrarCuenta } from '@/components/FormularioBorrarCuenta';

export const metadata: Metadata = {
  title: 'Borrar mi cuenta · MyaApp · MYA Energy Systems',
  description: 'Borra tu cuenta de la MyaApp y los datos de tu OBD MYA.',
};

/**
 * Página pública para borrar la cuenta de cliente de la MyaApp. Es el enlace de «eliminación de datos»
 * que pide Google Play; la app tiene la misma opción en su pantalla principal.
 */
export default function BorrarCuenta() {
  return (
    <main className="contenido privacidad">
      <span className="etiqueta">MyaApp · OBD-II MYA</span>
      <h1>Borrar mi cuenta</h1>
      <p className="subtitulo">Elimina tu cuenta de la MyaApp y los datos de tu coche</p>
      <div className="barra-verde" />

      <section className="seccion">
        <h2>Qué se borra</h2>
        <ul>
          <li>Tu cuenta: nombre, correo, teléfono y contraseña.</li>
          <li>Todas las lecturas que tu OBD MYA ha enviado y la matrícula que vinculaste.</li>
          <li>La caja del OBD queda anulada: su código ya no se puede volver a usar.</li>
        </ul>
        <h2>Qué se conserva</h2>
        <p>
          Si has reparado el coche en nuestro taller, las órdenes de trabajo, los informes y las facturas se guardan el tiempo que exige la ley
          y después se eliminan. Lo explicamos en la <Link href="/privacidad">política de privacidad</Link>.
        </p>
      </section>

      <section className="seccion">
        <h2>Confirma con tu contraseña</h2>
        <FormularioBorrarCuenta />
        <p className="fuente">
          ¿No recuerdas la contraseña? Escríbenos desde el contacto de la <Link href="/privacidad">política de privacidad</Link> con el correo de tu cuenta.
        </p>
      </section>
    </main>
  );
}
