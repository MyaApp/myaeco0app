import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Política de privacidad · MYA Energy Systems',
  description: 'Cómo trata MYAeco0mission los datos de la MyaApp, el OBD-II MYA y el taller.',
};

// Los datos del responsable se leen al servir la página (variables de Render), no al compilar.
export const dynamic = 'force-dynamic';

/** Versión del aviso: es la que se guarda como `avisoVersion` cuando alguien acepta (ver gobierno.ts del core). */
const VERSION = 'privacidad-1.0';
const FECHA = '18 de diciembre de 2026';

/**
 * Política de privacidad de la MyaApp, el OBD-II MYA y la web del taller (RGPD art. 13 y LOPDGDD).
 * Es la página que enlazan la pantalla «Crear cuenta» de la app y la ficha de Google Play.
 * Lo que aún no existe (NIF, domicilio, correo) sale como [PENDIENTE] hasta que se ponga en Render:
 * PRIVACIDAD_NIF, PRIVACIDAD_DOMICILIO y PRIVACIDAD_EMAIL. Revisar con la gestoría antes de publicar la app.
 * PRIVACIDAD_RESPONSABLE sustituye a la S.L. mientras se constituye (la app se publica a nombre del promotor);
 * vacía, el responsable es la sociedad.
 */
export default function Privacidad() {
  const responsable = process.env.PRIVACIDAD_RESPONSABLE?.trim() || 'MYAeco0mission S.L.';
  const nif = process.env.PRIVACIDAD_NIF?.trim() || '[PENDIENTE]';
  const domicilio = process.env.PRIVACIDAD_DOMICILIO?.trim() || 'Aldaia (Valencia) · [PENDIENTE: dirección completa]';
  const email = process.env.PRIVACIDAD_EMAIL?.trim() || '';

  return (
    <main className="contenido privacidad">
      <span className="etiqueta">MyaApp · OBD-II MYA · Taller</span>
      <h1>Política de privacidad</h1>
      <p className="subtitulo">Qué datos tratamos, para qué y cómo puedes decidir sobre ellos</p>
      <div className="barra-verde" />
      <p className="fuente">Versión {VERSION} · {FECHA}</p>

      <section className="seccion">
        <h2>1. Quién es el responsable</h2>
        <ul>
          <li><b>{responsable}</b> · marca comercial MYA Energy Systems</li>
          <li>NIF: <span className="mono">{nif}</span></li>
          <li>Domicilio: {domicilio}</li>
          <li>Contacto para privacidad: {email ? <a href={`mailto:${email}`}>{email}</a> : '[PENDIENTE]'}</li>
        </ul>
      </section>

      <section className="seccion">
        <h2>2. Qué datos tratamos</h2>
        <ul>
          <li><b>Tu cuenta:</b> nombre, correo electrónico, teléfono si lo das y tu contraseña (guardada cifrada, nunca en claro).</li>
          <li><b>Tu coche:</b> matrícula y, cuando el taller lo confirma, el número de bastidor (VIN).</li>
          <li><b>El OBD-II MYA:</b> el código de la caja que activaste y las lecturas que la app envía: códigos de avería (DTC), kilometraje del cuadro y datos técnicos del motor. <b>No recogemos tu ubicación.</b></li>
          <li><b>Si traes el coche al taller:</b> informes de diagnosis, fotos de la reparación, presupuestos y órdenes de trabajo.</li>
          <li><b>Datos técnicos de uso:</b> la sesión iniciada en la app (dura 30 días; en la web, 12 horas).</li>
        </ul>
        <p>No pedimos DNI, domicilio ni documentos del coche para usar la app.</p>
      </section>

      <section className="seccion">
        <h2>3. Para qué y con qué base legal</h2>
        <div style={{ overflowX: 'auto' }}>
          <table className="tabla">
            <thead><tr><th>Finalidad</th><th>Base legal (RGPD art. 6)</th></tr></thead>
            <tbody>
              <tr><td>Crear tu cuenta, vincular tu coche y mostrarte su salud en la MyaApp</td><td>Contrato: es el servicio que pides</td></tr>
              <tr><td>Diagnosticar, presupuestar y reparar tu vehículo en el taller</td><td>Contrato y obligaciones legales del taller (RD 1457/1986)</td></tr>
              <tr><td>Facturación y contabilidad</td><td>Obligación legal</td></tr>
              <tr><td>Seguridad de la cuenta y prevención de fraude con los códigos</td><td>Interés legítimo</td></tr>
              <tr><td>Recordatorios de mantenimiento y comunicaciones comerciales</td><td>Tu consentimiento, aparte y revocable. Hoy no enviamos ninguna</td></tr>
            </tbody>
          </table>
        </div>
        <p>No tomamos decisiones automatizadas con efectos jurídicos sobre ti. El estado de salud del coche es orientativo: lo confirma siempre un técnico.</p>
      </section>

      <section className="seccion">
        <h2>4. Quién más los ve</h2>
        <p>No vendemos ni cedemos tus datos. Solo acceden proveedores que trabajan para nosotros, con contrato de encargado del tratamiento:</p>
        <ul>
          <li><b>Render</b> (alojamiento de la app y la base de datos), en su región de Frankfurt (UE).</li>
          <li><b>Google</b> (Google Drive del taller, donde se guardan los informes de diagnosis).</li>
          <li><b>Proveedor de inteligencia artificial</b> (Anthropic o Google), solo cuando el personal del taller usa el asistente técnico, y únicamente con los datos técnicos de la consulta.</li>
        </ul>
        <p>
          Algunos de estos proveedores son empresas de EE. UU. Cuando un dato sale del Espacio Económico Europeo, se ampara en el Marco de Privacidad de Datos UE-EE. UU.
          o en las cláusulas contractuales tipo de la Comisión Europea.
        </p>
        <p>También comunicaremos datos a las autoridades cuando una ley nos obligue.</p>
      </section>

      <section className="seccion">
        <h2>5. Cuánto tiempo los guardamos</h2>
        <ul>
          <li>Cuenta, coche y lecturas del OBD: mientras tengas la cuenta. Si la borras, se eliminan o se anonimizan.</li>
          <li>Documentación de reparaciones y facturas: el tiempo que exigen las leyes mercantiles, fiscales y de consumo; después se borran.</li>
          <li>Datos bloqueados: tras la baja, solo se conservan los necesarios para atender posibles responsabilidades, sin usarlos para nada más.</li>
        </ul>
      </section>

      <section className="seccion">
        <h2>6. Tus derechos</h2>
        <p>
          Puedes pedir acceso, rectificación, supresión, oposición, limitación y portabilidad de tus datos, y retirar un consentimiento en cualquier momento,
          escribiendo {email ? <>a <a href={`mailto:${email}`}>{email}</a></> : 'al contacto de privacidad [PENDIENTE]'}. Tu cuenta la puedes borrar tú mismo desde la MyaApp o en <a href="/borrar-cuenta">esta página</a>. Te contestamos en un mes como máximo.
        </p>
        <p>
          Si crees que no hemos atendido bien tu petición, puedes reclamar ante la <b>Agencia Española de Protección de Datos</b> (aepd.es).
        </p>
      </section>

      <section className="seccion">
        <h2>7. Menores</h2>
        <p>La MyaApp es para mayores de 14 años, la edad mínima en España para consentir el tratamiento de datos (LOPDGDD art. 7).</p>
      </section>

      <section className="seccion">
        <h2>8. Cambios</h2>
        <p>Si cambiamos esta política, publicaremos aquí la nueva versión con su fecha y, si el cambio es importante, te avisaremos en la app.</p>
      </section>
    </main>
  );
}
