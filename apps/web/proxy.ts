import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE_SESION, PERFILES, verificarSesion } from '@mya/core';

/**
 * Puerta de la web: sin sesión válida no se ve ninguna página (ni las prerenderizadas con datos de casos).
 * La firma se comprueba con el mismo SESION_SECRETO que la API. La API vuelve a comprobar el usuario
 * en cada llamada, así que esto protege las páginas; los datos los protege la API.
 */
// /activar es la página del QR de la caja del OBD MYA: la abre el cliente antes de tener cuenta.
// /privacidad y /borrar-cuenta las enlazan la app y la ficha de Google Play (la segunda pide la contraseña).
const PUBLICAS = new Set(['/entrar', '/sin-conexion', '/activar', '/privacidad', '/borrar-cuenta']);

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLICAS.has(pathname)) return NextResponse.next();

  const secreto = process.env.SESION_SECRETO ?? '';
  if (secreto.length < 32) {
    // En local sin secreto se deja pasar (la API sigue exigiendo login). En producción, nunca.
    if (process.env.NODE_ENV !== 'production') return NextResponse.next();
    return new NextResponse('Falta SESION_SECRETO en el servidor web.', { status: 500 });
  }

  const sesion = await verificarSesion(req.cookies.get(COOKIE_SESION)?.value, secreto);
  if (!sesion) {
    const url = new URL('/entrar', req.url);
    if (pathname !== '/') url.searchParams.set('volver', pathname);
    return NextResponse.redirect(url);
  }

  // Cada perfil entra a su panel; solo Dirección (CEO) puede ver los de los demás.
  const primero = pathname.split('/')[1];
  const esPanel = pathname === '/' || primero in PERFILES;
  if (esPanel && sesion.perfil !== 'ceo' && primero !== sesion.perfil) {
    return NextResponse.redirect(new URL(`/${sesion.perfil}`, req.url));
  }
  return NextResponse.next();
}

export const config = {
  // Todo menos estáticos, manifiesto, iconos, marca y service worker (los necesita la instalación).
  matcher: ['/((?!_next/static|_next/image|manifest.webmanifest|sw.js|icono-|apple-touch-icon|brand/|favicon).*)'],
};
