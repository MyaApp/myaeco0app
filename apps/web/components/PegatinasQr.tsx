'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';

/** Formato Avery L7160: A4 con 3 × 7 etiquetas de 63,5 × 38,1 mm. */
const POR_HOJA = 21;

/**
 * Pegatinas del lote recién generado: una por caja con el emblema, el QR que abre /activar?c=…
 * y el código impreso por si el cliente no puede escanear. Los QR se dibujan aquí, en el navegador:
 * los códigos completos nunca salen hacia otro servicio.
 *
 * Se pintan dos veces: la vista previa en el panel y una copia colgada de <body> (`.hoja-impresion`),
 * que es lo único que sale al imprimir (ver globals.css). Así el resto de la página no deja huecos ni hojas en blanco.
 */
export function PegatinasQr({ lote, codigos, enlace }: { lote: string; codigos: string[]; enlace: (codigo: string) => string }) {
  const [qrs, setQrs] = useState<string[] | null>(null);

  useEffect(() => {
    let vivo = true;
    // Corrección M: aguanta un 15 % de pegatina rayada sin que el QR crezca demasiado.
    Promise.all(
      codigos.map((c) =>
        QRCode.toString(enlace(c), { type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#040911', light: '#ffffff' } }),
      ),
    ).then((svgs) => vivo && setQrs(svgs));
    return () => {
      vivo = false;
    };
  }, [codigos, enlace]);

  if (!qrs) return <p className="fuente">Preparando los QR…</p>;

  const hojas: number[][] = [];
  for (let i = 0; i < codigos.length; i += POR_HOJA) hojas.push(codigos.slice(i, i + POR_HOJA).map((_, j) => i + j));

  const pintar = () =>
    hojas.map((indices, h) => (
      <div key={h} className="hoja-pegatinas">
        {indices.map((i) => (
          <div key={codigos[i]} className="pegatina">
            {/* El SVG lo genera la librería a partir de nuestro propio enlace: no hay texto del usuario dentro. */}
            <div className="pegatina-qr" dangerouslySetInnerHTML={{ __html: qrs[i] }} />
            <div className="pegatina-texto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/emblema.png" alt="" className="pegatina-emblema" />
              <p className="pegatina-titulo">ACTIVA TU OBD MYA</p>
              <p className="pegatina-codigo">{codigos[i]}</p>
              <p className="pegatina-pie">Escanea o escribe el código en la MyaApp</p>
            </div>
          </div>
        ))}
      </div>
    ));

  return (
    <>
      <div className="vista-pegatinas" aria-label={`Pegatinas del lote ${lote}`}>
        <p className="fuente">{codigos.length} pegatinas · {hojas.length} {hojas.length === 1 ? 'hoja' : 'hojas'} A4</p>
        {pintar()}
      </div>
      {createPortal(<div className="hoja-impresion" aria-hidden="true">{pintar()}</div>, document.body)}
    </>
  );
}
