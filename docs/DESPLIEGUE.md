# Instalar y publicar Taller Pro

La web (`apps/web`) es una **app instalable (PWA)**: manifiesto, iconos con el emblema oficial y service worker.
No hay archivo que descargar: se abre la URL y se instala desde el navegador.

## 1. Instalar la app (cuando haya URL)

| Dispositivo | Cómo |
|---|---|
| Android (Chrome) | Abrir la URL → menú ⋮ → **Instalar app** |
| iPhone / iPad (Safari) | Abrir la URL → Compartir → **Añadir a pantalla de inicio** |
| Windows / Mac (Chrome o Edge) | Abrir la URL → icono de instalar en la barra de direcciones |

Requisito del navegador: la web debe servirse por **HTTPS** (o `localhost`).
El service worker solo guarda páginas e iconos; los datos de la API se piden siempre en vivo.
Sin red se muestra la página «Sin conexión».

## 2. Inicio de sesión

- Cada persona entra con correo y contraseña en `/entrar`. El perfil (CEO, Jefe, Prácticas…) lo decide su usuario, no la web.
- Contraseñas cifradas con scrypt; sesión firmada de 12 h; 5 intentos fallidos bloquean ese correo desde esa IP 15 minutos.
- La API y la web comparten `SESION_SECRETO` (mínimo 32 caracteres, `openssl rand -hex 32`). Sin él la API no arranca en producción.
- Primer usuario: `ADMIN_EMAIL` + `ADMIN_CLAVE` crean un CEO si la tabla `usuarios` está vacía.
- Más usuarios: `DATABASE_URL=… npm run usuario:crear -w @mya/api -- correo@ejemplo.es "Nombre" jefe` (pide la contraseña).
- Cada perfil solo ve su panel; Dirección (CEO) ve todos. Al salir se borran las páginas guardadas sin conexión.
- En local, `PERMITIR_PERFIL_CABECERA=true` deja usar la cabecera `x-mya-perfil` sin login. Nunca en un servidor accesible desde fuera.

## 3. Opción A — Un ordenador del taller (sin coste de nube)

```bash
cp .env.example .env               # cambia POSTGRES_PASSWORD, SESION_SECRETO, ADMIN_EMAIL y ADMIN_CLAVE
docker compose --profile completo up -d --build
```

- Web en `http://<ip-del-ordenador>:3000`, API en `:4000/api`, PostgreSQL con el esquema de `db/init`.
- Para instalarla en móviles de la red local hace falta HTTPS (p. ej. un túnel o un certificado local); en el propio ordenador `localhost` ya vale.
- Si accedes desde otra IP, pon `NEXT_PUBLIC_API_URL=http://<ip>:4000/api` y `WEB_ORIGIN=http://<ip>:3000` en `.env` y vuelve a construir.

## 4. Opción B — En la nube con Render (`render.yaml`)

1. En Render: **New → Blueprint** y elegir este repositorio.
2. Rellenar en el panel (nunca en el repo): `WEB_ORIGIN` (URL de mya-web), `NEXT_PUBLIC_API_URL` (URL de mya-api + `/api`), `ADMIN_EMAIL`, `ADMIN_CLAVE` y, si se usa el asistente con IA, `ASISTENTE_API_KEY`. `SESION_SECRETO` lo genera Render.
   Render pasa las variables al `docker build` como `ARG`, por eso `NEXT_PUBLIC_API_URL` llega a la web al construir.
3. El esquema de `db/init` se aplica solo: `preDeployCommand` ejecuta `aplicar-esquema.js` antes de cada despliegue (los scripts son idempotentes). Las semillas de `db/seed` se cargan a mano si se quieren. Fuera de Render: `DATABASE_URL=… npm run esquema:aplicar -w @mya/api`.
4. Coste previsto con `render.yaml` (precios del 13/12/2026): 2 servicios Starter (7 $ + 7 $), PostgreSQL Basic 256 MB (6 $ + 1 GB a 0,30 $) y disco de 1 GB para los informes Launch (0,25 $) = **20,55 $/mes** en el espacio Hobby (0 $), más tráfico por encima de 5 GB/mes. El plan gratuito no sirve: los servicios se duermen a los 15 min y la base de datos gratuita caduca a los 30 días.

Los Dockerfile (`apps/api/Dockerfile`, `apps/web/Dockerfile`) valen igual para Railway, Fly.io o un VPS.

## ⚠️ Antes de publicar en Internet

- **Filtrado por datos**: cliente y flotas aún no tienen pantallas; cuando las tengan, la API debe filtrar por `propietario` / `organizacion`. Hasta entonces, no des usuarios de cliente o flotas.
- La sesión se guarda en el navegador (localStorage + cookie legible por la página): mantener la web sin scripts de terceros.
- Los informes Launch originales se guardan en `ALMACEN_INFORMES_DIR` (`/datos/launch` en Docker): en la nube hace falta un disco persistente.
- Secretos (`ASISTENTE_API_KEY`, cuenta de servicio de Google) solo en el panel del proveedor o en `.env` local, nunca en git.
