import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { normalizarCodigo } from '@mya/core';

export const metadata: Metadata = {
  title: 'Activa tu OBD MYA · MYA Energy Systems',
  robots: { index: false, follow: false },
};

const PAQUETE = 'com.myaeco0mission.myaapp';

/**
 * Página del QR de la caja del OBD-II MYA (https://<web>/activar?c=MYA-XXXX-XXXX).
 * Sin JavaScript: detecta el móvil por el user-agent y ofrece abrir la app con el código ya puesto
 * o descargarla. Solo se pinta un código normalizado, nunca lo que venga en la URL tal cual.
 */
export default async function Activar({ searchParams }: { searchParams: Promise<{ c?: string | string[] }> }) {
  const { c } = await searchParams;
  const codigo = normalizarCodigo(Array.isArray(c) ? c[0] : c);
  const ua = (await headers()).get('user-agent') ?? '';
  const so = /android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) ? 'ios' : 'otro';

  const tiendaAndroid = process.env.TIENDA_ANDROID || `https://play.google.com/store/apps/details?id=${PAQUETE}`;
  const tiendaIos = process.env.TIENDA_IOS || '';
  const consulta = codigo ? `?c=${codigo}` : '';
  const enlaceApp = `myaapp://activar${consulta}`;
  // Android abre la app si está instalada y, si no, la tienda (S.browser_fallback_url).
  const intent = `intent://activar${consulta}#Intent;scheme=myaapp;package=${PAQUETE};S.browser_fallback_url=${encodeURIComponent(tiendaAndroid)};end`;

  return (
    <main className="contenido activar">
      <span className="etiqueta">OBD-II MYA</span>
      <h1>Activa tu OBD MYA</h1>
      <p className="subtitulo">Crea tu cuenta, vincula tu coche y empieza a ver su salud en la MyaApp</p>
      <div className="barra-verde" />

      {codigo ? (
        <div className="tarjeta">
          <p className="fuente">Código de tu caja</p>
          <p className="codigo-caja">{codigo}</p>
          <p className="fuente">La app lo rellena sola al abrirla desde aquí. Si no, cópialo de la tarjeta de la caja.</p>
        </div>
      ) : (
        <div className="aviso">
          No reconocemos el código de este enlace. Abre la MyaApp y escribe el código de la tarjeta de la caja (MYA-XXXX-XXXX).
        </div>
      )}

      <ol className="pasos activar-pasos">
        <li>Instala la MyaApp en tu móvil.</li>
        <li>Pulsa <b>«Tengo un OBD MYA nuevo»</b>: el código ya estará puesto.</li>
        <li>Escribe tu nombre, correo, contraseña y la matrícula del coche.</li>
        <li>Conecta el OBD al puerto del coche (bajo el volante) y sigue la app.</li>
      </ol>

      <div className="activar-botones">
        {so === 'android' && (
          <a className="boton" href={intent}>Abrir la MyaApp</a>
        )}
        {so === 'ios' && (
          <>
            <a className="boton" href={enlaceApp}>Abrir la MyaApp</a>
            {tiendaIos ? (
              <a className="boton-quitar boton-enlace" href={tiendaIos}>Descargar en el App Store</a>
            ) : (
              <p className="fuente">La versión para iPhone llegará pronto.</p>
            )}
          </>
        )}
        {so === 'otro' && (
          <>
            <a className="boton" href={tiendaAndroid}>MyaApp en Google Play</a>
            {tiendaIos && <a className="boton-quitar boton-enlace" href={tiendaIos}>MyaApp en el App Store</a>}
            <p className="fuente">Abre esta página desde el móvil (escanea el QR de la caja) para instalar la app.</p>
          </>
        )}
      </div>

      <p className="fuente activar-pie">
        ¿Problemas? Escríbenos desde la app o llama al taller. El código solo sirve una vez y no lo compartas con nadie.
      </p>
    </main>
  );
}
