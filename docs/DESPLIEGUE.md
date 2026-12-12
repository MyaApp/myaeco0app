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

## 2. Opción A — Un ordenador del taller (sin coste de nube)

```bash
cp .env.example .env               # cambia POSTGRES_PASSWORD
docker compose --profile completo up -d --build
```

- Web en `http://<ip-del-ordenador>:3000`, API en `:4000/api`, PostgreSQL con el esquema de `db/init`.
- Para instalarla en móviles de la red local hace falta HTTPS (p. ej. un túnel o un certificado local); en el propio ordenador `localhost` ya vale.
- Si accedes desde otra IP, pon `NEXT_PUBLIC_API_URL=http://<ip>:4000/api` y `WEB_ORIGIN=http://<ip>:3000` en `.env` y vuelve a construir.

## 3. Opción B — En la nube con Render (`render.yaml`)

1. En Render: **New → Blueprint** y elegir este repositorio.
2. Rellenar en el panel (nunca en el repo): `WEB_ORIGIN` (URL de mya-web), `NEXT_PUBLIC_API_URL` (URL de mya-api + `/api`) y, si se usa el asistente con IA, `ASISTENTE_API_KEY`.
   Render pasa las variables al `docker build` como `ARG`, por eso `NEXT_PUBLIC_API_URL` llega a la web al construir.
3. Cargar el esquema una vez: `psql "$DATABASE_URL" -f db/init/001_esquema.sql` (y las semillas de `db/seed` si se quieren).
4. Revisar planes y precios en render.com/pricing antes de crear nada.

Los Dockerfile (`apps/api/Dockerfile`, `apps/web/Dockerfile`) valen igual para Railway, Fly.io o un VPS.

## ⚠️ Antes de publicar en Internet

- **Login real**: hoy el perfil llega en la cabecera `x-mya-perfil`. Con la URL pública, cualquiera podría elegir perfil CEO y ver o cambiar datos. Hasta tener autenticación, publicar solo en red local o detrás de un acceso protegido.
- Los informes Launch originales se guardan en `ALMACEN_INFORMES_DIR` (`/datos/launch` en Docker): en la nube hace falta un disco persistente.
- Secretos (`ASISTENTE_API_KEY`, cuenta de servicio de Google) solo en el panel del proveedor o en `.env` local, nunca en git.
