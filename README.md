# Fusión App MYA

App única del ecosistema **MYAeco0mission S.L.** (MYA Energy Systems): taller, diagnosis, ERP Taller Pro, CRM y MyaApp para clientes y flotas, con **6 perfiles** en una sola aplicación.

> 🔧 Taller, diagnosis y flotas en una sola app · 🤖 Desarrollada junto a Claude: escribe `@claude` en cualquier issue o PR y te responde dentro del proyecto.

## Estructura

```
packages/core   MYA Core: reglas del canon v5 (tarifas, presupuestos, salud MYA-HS v1, perfiles, verificación)
apps/api        API NestJS + PostgreSQL (puerto 4000, prefijo /api)
apps/web        Web Next.js (puerto 3000) con selector de perfil y herramientas
db/init         Esquema SQL que carga Docker la primera vez
db/seed         Semillas SQL generadas desde datos/casos (node db/seed/generar.mjs)
datos/casos     Expedientes reales en JSON (fuente: informes Launch y técnicos)
```

Las reglas de negocio viven **solo** en `packages/core/src/mya-rules.ts`. Los agentes siguen los [prompts maestros v2.1](docs/agentes/MYA-4-prompts-maestros-v2.1.md). La API y la web las importan; no se copian números a mano. Los 8 agentes de IA de MYA están en [docs/agentes/AGENTES-IA.md](docs/agentes/AGENTES-IA.md) (definiciones en `.claude/agents/`).

## Arrancar en local

```bash
npm install
cp .env.example .env          # ajusta contraseñas; en local pon PERMITIR_PERFIL_CABECERA=true o crea un usuario
npm run db:up                 # PostgreSQL en Docker (opcional)
npm run build -w @mya/core
npm run dev:api               # http://localhost:4000/api
npm run dev:web               # http://localhost:3000
npm test                      # tests de MYA Core
npm run db:seed               # carga los expedientes de datos/casos en PostgreSQL
```

Sin `DATABASE_URL` la API arranca igual y guarda los vehículos en memoria.

## Instalar como app

La web es instalable (PWA: manifiesto, iconos con el emblema y service worker). Cómo instalarla, cómo levantarla entera
con `docker compose --profile completo up -d --build` y cómo publicarla en Render: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Qué hace ya

| Pieza | Estado |
|---|---|
| 6 perfiles (CEO, Jefe de taller, Prácticas, Cliente, Flotas, Gestoría) con permisos por módulo | ✅ |
| Salud del vehículo (v2.1): avisos de seguridad y prioridad de revisión; Score de Salud **N/D** hasta que dirección apruebe MYA-HS v1 en `mya-rules.ts` (`salud.formula`) | ✅ API + web |
| Presupuesto 45 €/h, piezas coste + 30 %, IVA 21 %, redondeo half-up exacto · `tarifas_config` core-1.4 **aprobada** (efecto 16/12/2026); sin configuración aprobada sería estimación no vinculante; la OT no pasa a «aprobada» sin presupuesto vinculante · validez 12 días hábiles | ✅ API + web |
| Tarifas 55 / 70 €/h marcadas en rojo · Eco prohibida en frenos, dirección, airbag, inmovilizador | ✅ |
| Piezas sin precio real → «a consultar» y total provisional | ✅ |
| Registro VIN con validación | ✅ API |
| «Verificado» solo con Launch antes y después (mismo VIN) + 6 fotos | ✅ API |
| Puerta de tensión contra la **especificación del fabricante** (con fuente); 12,5–13,5 V / 14,8 V solo orientan | ✅ Core + web |
| Gobierno v2.1: sobre entre agentes `mya-agent-envelope/1.0`, estados comunes, consentimientos por finalidad, DTC objetivo antes/después | ✅ Core |
| Ficha técnica del vehículo: causa raíz en cascada, plan por fases con puertas, medidas de tensión, DTC por sistema, presupuesto y pendientes (primer caso: BMW E90 3833 DXH) | ✅ web |
| Pantalla del técnico (guía de Salva): Mi cola, ruta por sistemas (causa raíz primero; si no arranca, inmovilizador/encendido/batería/combustible), medidas EN RANGO / FUERA, OK / FALLA, notas, fuente de cada valor, Plan MYA con puertas, atajos J/K, 1/2/3, V | ✅ web |
| Launch X-431 → Drive → plantilla: revisión de Drive cada 5 min, «Buscar ahora», «Importar Launch» a mano, SHA-256 del original, VIN sin confirmar → no se une al vehículo | ✅ API + web |
| Lector de informes Launch (AllSystemDTC y Códigodeerror): estados Corriente/Historia/MEMORIZADO…, millas → km, sistema propuesto por descripción, centralita o prefijo | ✅ Core |
| MYAasistente: botón y Alt+A, voz (micrófono y lectura en voz alta), guía por voz al navegar, órdenes de la guía sin IA, preguntas con IA configurable (anthropic / gemini) | ✅ |
| Órdenes de trabajo en la API, FlujodeDatos y Multiple VIN, informe de 80 vehículos, Documentos | 🔜 |

## Endpoints

| Método | Ruta | Módulo exigido |
|---|---|---|
| GET | `/api/estado`, `/api/perfiles` | público |
| POST · GET | `/api/sesion/entrar` · `/api/sesion/yo` | público · sesión |
| POST | `/api/salud` | diagnosis |
| POST | `/api/presupuestos/calcular` | presupuestos |
| GET | `/api/vehiculos`, `/api/vehiculos/:vin` | vehiculos |
| POST | `/api/vehiculos` | registro_vin |
| POST | `/api/vehiculos/:vin/verificacion` | cerrar_reparacion |
| GET | `/api/launch/estado`, `/api/launch/informes[?vin=]`, `/api/launch/informes/:id` | plantilla |
| POST | `/api/launch/buscar` (Buscar ahora) · `/api/launch/importar` (cuerpo `application/pdf`) | plantilla |
| GET · POST | `/api/asistente/estado` · `/api/asistente/preguntar` | asistente |
| POST | `/api/ordenes/:codigo/comparacion-dtc` (DTC objetivo antes/después; sin PASS no se cierra) | ordenes |

## Launch → Drive

1. En Google Cloud, crea una cuenta de servicio y descarga su JSON.
2. Comparte la carpeta de Drive donde el Launch guarda los informes con el correo de la cuenta (solo lectura).
3. Pon `GOOGLE_SERVICE_ACCOUNT_JSON` y `LAUNCH_DRIVE_FOLDER_ID` en `.env`.
4. El servidor necesita `pdftotext` (paquete `poppler-utils`).

Los PDF originales se guardan en `ALMACEN_INFORMES_DIR` con su SHA-256 y no se suben al repositorio.

## ⚠️ Antes de producción

- **Autenticación**: login con usuario y contraseña (`/entrar`, `/api/sesion/*`); el perfil sale del usuario. Detalles en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md#2-inicio-de-sesión).
- **Filtrado por datos**: cliente y flotas aún no tienen pantallas; cuando las tengan, la API debe filtrar por `propietario` / `organizacion`.
- **Por confirmar en el canon**: qué sistemas cuentan como «seguridad» y «motor» en MYA-HS v1 (`categoria_por_sistema`) y cómo se calculan las penalizaciones de mantenimiento y antigüedad (ahora se introducen a mano).

## Trabajar con Claude en GitHub

El repositorio tiene a Claude conectado mediante GitHub Actions (`.github/workflows/claude.yml`).

- **Pedir algo:** escribe `@claude` en un issue, un comentario de PR o una revisión, seguido de lo que necesitas. También puedes abrir un issue con la plantilla «Tarea para Claude».
- **Qué hace:** lee el código, responde en el mismo hilo y, si se lo pides, crea una rama con los cambios y abre un PR para que lo revises.
- **Reglas que sigue:** las de `CLAUDE.md`: español, reglas de negocio solo en `packages/core/src/mya-rules.ts`, dinero en céntimos, sin inventar DTC, precios ni referencias, y `npm test` + `npm run build` antes de dar algo por terminado.
- **Quién puede usarlo:** solo personas con permiso de escritura en el repositorio.

**Puesta en marcha (una vez):**

1. Instala la app de Claude en el repositorio: <https://github.com/apps/claude>.
2. En *Settings → Secrets and variables → Actions*, crea el secreto `ANTHROPIC_API_KEY` (clave de <https://console.anthropic.com>). Si usas una suscripción Claude, crea en su lugar `CLAUDE_CODE_OAUTH_TOKEN` (se genera con `claude setup-token`) y cambia la línea correspondiente del workflow.
