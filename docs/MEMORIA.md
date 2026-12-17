# Memoria de la Fusión App MYA (aplicación y web)

> Documento de contexto para otro asistente de IA (por ejemplo, DeepSeek).
> Estado a 16-12-2026 · commit `689b18d` de `main` · reglas «MYA Core 1.4 · canon v5».
> Léelo entero antes de proponer cambios: las reglas de la sección 3 no son negociables.

---

## 1. Qué es

La **Fusión App MYA** es la aplicación única del ecosistema **MYAeco0mission S.L.** (MYA Energy Systems), un taller mecánico con diagnosis electrónica. En una sola app reúne:

- el taller (Taller Pro);
- la diagnosis;
- un ERP y un CRM sencillos;
- la MyaApp para clientes y flotas.

Cada persona entra con su usuario y ve solo los módulos de su **perfil** (6 perfiles).

La web es una **PWA** instalable: tiene manifiesto, iconos, *service worker* y una página «sin conexión».

**En producción (Render, región Frankfurt):**

| Servicio | URL | Qué es |
|---|---|---|
| `mya-web-y369` | https://mya-web-y369.onrender.com | Web Next.js |
| `mya-api-y369` | https://mya-api-y369.onrender.com/api | API NestJS (salud: `/api/estado`) |
| `mya-db` | (privada) | PostgreSQL 16 |

Los dos servicios se despliegan solos con cada commit en `main`: `autoDeployTrigger: commit` en `render.yaml`.

---

## 2. Arquitectura

Monorepo **npm workspaces**, Node ≥ 20, TypeScript en todo.

```
packages/core   @mya/core · ESM · reglas de negocio puras + tests (vitest)
apps/api        @mya/api  · NestJS 12 · ESM (imports con extensión .js) · puerto 4000, prefijo /api
apps/web        @mya/web  · Next.js 16 App Router · puerto 3000 · PWA
db/init         SQL del esquema (001, 002, 003…), se aplica en orden alfabético e idempotente
db/seed         Semillas SQL generadas desde datos/casos
datos/casos     Expedientes reales en JSON (hoy: BMW E90 3833 DXH)
docs/           Despliegue, prompts de agentes v2.1 y discrepancias
render.yaml     Blueprint de Render (API, web, base de datos, disco para PDF)
```

**Cómo se relacionan las tres piezas:**

- **`@mya/core`** es la única fuente de verdad. La API y la web la importan, y ningún número de negocio se copia a mano.
- **API:**
  - Sin `DATABASE_URL`, arranca y guarda los datos en memoria.
  - Con base de datos, usa PostgreSQL.
  - Antes de cada despliegue, `node apps/api/dist/aplicar-esquema.js` aplica `db/init`.
- **Web:** habla con la API a través de `NEXT_PUBLIC_API_URL`. La sesión es una cookie firmada con `SESION_SECRETO`, que la API y la web comparten. Dura 12 horas en la web y 30 días en la MyaApp (la app envía `app: true` al entrar y el alta siempre da la de app; desde el 17-12-2026). Los tokens no se revocan uno a uno: desactivar al usuario corta todas sus sesiones, porque la API comprueba en cada llamada que sigue activo.

**Comandos:**

```bash
npm install
npm run build -w @mya/core
npm run dev:api        # http://localhost:4000/api
npm run dev:web        # http://localhost:3000
npm test               # tests de @mya/core (90 a 17-12-2026)
npm run build          # core + api + web
```

---

## 3. Reglas obligatorias del proyecto

1. **Idioma:** español en el código de dominio, comentarios, interfaz y commits.
2. **Reglas de negocio solo en `packages/core/src/mya-rules.ts`**, y cada cambio lleva su test en `core.test.ts`. Nunca se duplican tarifas, IVA ni pesos en la API o la web.
3. **Dinero en céntimos enteros**, con `multiplicar` / `aCentimos` y redondeo *half-up*. Nada de floats para importes.
4. **Anti-invención:** no se inventan DTC, valores eléctricos, pares de apriete, referencias OEM ni precios. Si falta un dato, se escribe «[PENDIENTE]» o «a consultar».
5. **MEHA es confidencial:** no sale nada técnico fuera del módulo `meha`, que solo ve el perfil CEO. *(Esta memoria no incluye detalles de MEHA a propósito.)*
6. **Diseño:**
   - Usa solo los tokens `--mya-*` de `apps/web/app/globals.css`.
   - Fuentes: Oswald (títulos), Barlow (texto) y JetBrains Mono (datos).
   - No uses colores ni fuentes retirados del canon.
7. **Antes de dar algo por terminado:** `npm test` y `npm run build` deben pasar en la raíz.

---

## 4. Perfiles y permisos

Están definidos en `packages/core/src/perfiles.ts`. La API comprueba el módulo exigido en cada endpoint.

| Perfil | Capa | Módulos | Qué vehículos ve |
|---|---|---|---|
| **CEO / Administrador** | dirección | todos: plantilla, vehículos, diagnosis, órdenes, presupuestos, cerrar_reparación, informe_80, documentos, registro_vin, finanzas, cap_table, meha, compliance, asistente | todos |
| **Jefe de taller** | jefe | plantilla, vehículos, diagnosis, órdenes, presupuestos, cerrar_reparación, informe_80, documentos, registro_vin, asistente | todos |
| **Técnico en prácticas** | técnico | plantilla, vehículos, diagnosis, órdenes, registro_vin, asistente (no cierra reparaciones) | todos |
| **Cliente particular** | conductor | mis_vehiculos, asistente | los suyos |
| **Gestor de flotas** | conductor_flota | flota, asistente | los de su organización |
| **Gestoría / compliance** | oficina | documentos, compliance, finanzas, asistente (sin datos técnicos de clientes) | los de su organización |

---

## 5. Reglas de negocio (MYA Core 1.4)

Todas están en `mya-rules.ts`.

### 5.1 Presupuestos
- **Mano de obra:** 45 €/h sin IVA, según el cartel legal del taller (RD 1457/1986). Las tarifas de 55 y 70 €/h **no están vigentes** y la interfaz las marca en rojo.
- **Piezas:** coste + 30 % de margen. **IVA:** 21 %. Redondeo *half-up* al céntimo por línea.
- **`tarifas_config` (core-1.4):** *aprobada* por Dirección (CEO), con efecto desde el 16-12-2026.
  - Sin configuración aprobada, el presupuesto sale como **estimación no vinculante**.
  - Con ella aprobada, sale como **presupuesto firme**.
- **Validez mínima:** 12 días hábiles. Las averías ocultas se avisan en 48 h como máximo.
- **Piezas sin precio real:** salen como «a consultar» y el total queda **provisional**. Una OT con total provisional no se aprueba.
- **Gamas:**
  - Eco (reacondicionado): **prohibida** en Frenos, Dirección, Airbag e Inmovilizador.
  - Standard (OEM / Bosch, Hella, Beru…).
  - Premium (original con garantía ampliada).

### 5.2 Salud del vehículo (MYA-HS v1)
- La fórmula está **sin validar**, así que `healthScore = null` (se muestra «N/D») hasta que dirección la apruebe en `salud.formula`.
- Mientras tanto sí se muestran:
  - avisos de seguridad (`safetyFlags`);
  - prioridad de revisión;
  - semáforo.
- **Parámetros de la fórmula (pendientes de validar):**

  | Parámetro | Valor |
  |---|---|
  | Base | 100 |
  | Mínimo | 5 |
  | Peso por categoría | seguridad 15 · motor 10 · otro 5 |
  | Factor por estado | activo 1 · intermitente 0,5 · histórico 0 |
  | Tope si no arranca | 39 |
  | Tope con fallo de seguridad activo | 69 |
  | Semáforo | verde ≥ 70 · ámbar ≥ 40 |
  | Objetivo tras reparar | 85 |
- **Orden de los sistemas (causa raíz primero):**
  Inmovilizador → Turbo → Escape → Combustible → Inyección → Encendido → Admisión → Refrigeración → Batería → Frenos → Airbag → Dirección → Transmisión → Carrocería → Red CAN.

### 5.3 Tensión eléctrica
- 12,5–13,5 V en reposo y 14,8 V máximo en marcha son **solo orientativos**.
- La puerta de tensión compara con la **especificación del fabricante** del vehículo, que debe llevar su fuente.
- Sin especificación OEM, cualquier tarea que programe o codifique queda **bloqueada**.

### 5.4 Órdenes de trabajo (OT)
- **Código:** `OT-0001` (prefijo `OT` y 4 dígitos).
- **Estados y transiciones** (entre paréntesis, el módulo exigido):
  - abierta → presupuestada (presupuestos)
  - presupuestada → aprobada (presupuestos; exige presupuesto vinculante y sin total provisional)
  - presupuestada → abierta (presupuestos)
  - aprobada → en_curso (órdenes)
  - en_curso → cerrada (cerrar_reparación)
- Las tareas solo se empiezan con la OT **en curso**.
- **Para cerrar una OT hacen falta:**
  - informe Launch **antes** y **después** del mismo VIN;
  - 6 fotos;
  - la **comparación de DTC objetivo** en estado **PASS**, hecha con esos mismos informes.
- **Comparación de DTC** (`compararDtcObjetivo`):
  - El objetivo por defecto son los DTC activos e intermitentes del informe previo.
  - Cada código sale como *resuelto*, *persistente*, *histórico* o *no verificable*.
  - Los códigos nuevos se listan aparte.
  - Resultado: `pass` / `blocked` / `pending`.

### 5.5 Gobierno entre agentes (prompts maestros v2.1)
- **Sobre de traspaso:** `mya-agent-envelope/1.0`. Solo pasan los campos permitidos en cada traspaso:

  | Traspaso | Campos que pasan | Consentimiento |
  |---|---|---|
  | **b2c > tech** | identidad, síntomas, evidencias, kilometraje, safetyFlags | requiere `compartir_con_taller` |
  | **tech > manager** | identidad, lecturas, pruebas, hipótesis, causas confirmadas, mediciones, alcance técnico | no requiere |
  | **manager > office** | estado comercial, importe aceptado (céntimos), próxima fecha confirmada, permisos de comunicación | no requiere |
- **Estados del expediente:**
  - normales: draft, pending, validated, approved, in_progress, verified, closed;
  - excepción: blocked, rejected, needs_review, partial.
- **Etiquetas de certeza:** confirmed, measured, reported, inferred, pending, blocked.
- **Consentimientos:** se dan por separado para alta_vehiculo, compartir_con_taller, recordatorios y marketing. Ninguno implica otro.

---

## 6. Módulos del núcleo (`packages/core/src`)

| Archivo | Qué hace |
|---|---|
| `mya-rules.ts` | Todas las cifras y reglas (sección 5) |
| `money.ts` | Céntimos, `aCentimos` y `multiplicar` con redondeo *half-up* |
| `presupuesto.ts` | `calcularPresupuesto`, `tarifasAprobadas`: líneas, IVA, total provisional, estimación o firme |
| `salud.ts` | `evaluarSalud`: score null hasta aprobar, safetyFlags, prioridad, semáforo |
| `verificacion.ts` | `comprobarTension` (OEM u orientativa), `compararDtcObjetivo` |
| `ordenes.ts` | Ciclo de vida de la OT, tareas, tensión, comparación DTC y condiciones de cierre |
| `gobierno.ts` | `crearSobre`, `consiente`, `validarCambioEstado`, `evaluarPuerta` |
| `perfiles.ts` | 6 perfiles, módulos y `puede(perfil, modulo)` |
| `sesion.ts` | Firma y verificación de la cookie de sesión |
| `launch.ts` | Lector de PDF Launch X-431 (AllSystemDTC, Códigodeerror): estados, millas → km, sistema propuesto |
| `sistemas.ts` | Asigna los DTC a los sistemas de la jerarquía |
| `plantilla.ts` | Plantilla del técnico: comprobaciones, rangos (marcados como orientativos cuando lo son) |
| `asistente.ts` | Órdenes de voz y navegación del MYAasistente sin IA |

---

## 7. API (`apps/api`, prefijo `/api`)

| Método | Ruta | Módulo exigido |
|---|---|---|
| GET | `/estado`, `/perfiles` | público |
| POST · GET | `/sesion/entrar` · `/sesion/yo` | público · sesión |
| POST | `/salud` | diagnosis |
| POST | `/presupuestos/calcular` | presupuestos |
| GET | `/vehiculos`, `/vehiculos/:vin` | vehiculos |
| POST | `/vehiculos` (alta con validación de VIN) | registro_vin |
| POST | `/vehiculos/:vin/verificacion` | cerrar_reparacion |
| GET | `/launch/estado`, `/launch/informes[?vin=]`, `/launch/informes/:id` | plantilla |
| POST | `/launch/buscar` (revisar Drive ya) · `/launch/importar` (cuerpo `application/pdf`) | plantilla |
| GET · POST | `/ordenes` · `/ordenes` (crear) | ordenes |
| GET | `/ordenes/:codigo` | ordenes |
| POST | `/ordenes/:codigo/presupuesto`, `/estado`, `/cerrar`, `/tension`, `/comparacion-dtc` | según la transición |
| PATCH | `/ordenes/:codigo/tareas/:id` | ordenes |
| GET · POST | `/asistente/estado` · `/asistente/preguntar` | asistente |
| POST | `/alta` (cliente nuevo con el código de su caja del OBD MYA) | público, con freno de intentos |
| POST | `/codigos/activar` (cliente con cuenta añade otro OBD) | mis_vehiculos |
| GET · POST | `/codigos` · `/codigos/lote`, `/codigos/vender`, `/codigos/anular` | codigos_obd (CEO y jefe) |
| POST · GET | `/obd/lecturas` (lecturas de la MyaApp, contrato `mya.hardware.v1` en `apps/api/contrato`) | sesión; al listar, el cliente ve las suyas y el taller todas |

**Base de datos (PostgreSQL 16):**

- Tablas: `vehiculos`, `informes_launch`, `dtcs`, `ordenes_trabajo` (con la columna JSONB `comparacion_dtc`), `presupuestos`, `fotos`, `usuarios` (con `telefono` y `privacidad_aceptada_en`) `codigos_obd` y `lecturas_obd` (clave usuario + id de sesión: un reenvío no duplica).
- `codigos_obd` guarda solo el SHA-256 y los 4 últimos caracteres de cada código MYA-XXXX-XXXX: el código completo solo se ve al generar el lote. Estados: libre → vendido → activado, o anulado.
- Los PDF originales del Launch se guardan en disco (`/datos/launch`) con su SHA-256 y no se suben al repositorio.

**Flujo Launch → Drive:**

1. El Launch X-431 guarda los PDF en una carpeta de Drive.
2. La API revisa esa carpeta cada 5 minutos con una cuenta de servicio. También se puede revisar a mano («Buscar ahora») o importar un PDF directamente.
3. Si el VIN del informe no está confirmado, el informe **no** se une al vehículo.

**Asistente con IA:** el proveedor se configura con `ASISTENTE_PROVEEDOR` (anthropic o gemini). La clave va siempre en el panel de Render, nunca en el repositorio.

---

## 8. Web (`apps/web`, Next.js App Router)

| Ruta | Pantalla |
|---|---|
| `/entrar` | Inicio de sesión (usuario y contraseña) |
| `/` | Redirige a `/entrar` o al panel del perfil |
| `/[perfil]` | Panel del perfil con sus módulos |
| `/vehiculos`, `/vehiculos/[vin]` | Lista y ficha técnica del vehículo |
| `/tecnico`, `/tecnico/[vin]`, `/tecnico/informe/[id]` | Pantalla del técnico e informe Launch importado |
| `/ordenes` | Órdenes de trabajo |
| `/herramientas/presupuesto` | Calculadora de presupuesto |
| `/herramientas/salud` | Evaluación de salud |
| `/sin-conexion` | Página para cuando no hay conexión (PWA) |
| `/activar?c=MYA-XXXX-XXXX` | Página pública del QR de la caja del OBD: abre la MyaApp con el código puesto o lleva a la tienda (`TIENDA_ANDROID`, `TIENDA_IOS`) |
| `/taller/lecturas` | Lecturas del OBD que envía la MyaApp: semáforo (rojo primero), motivos, códigos, medidas sin rango inventado; filtro por matrícula |
| `/taller/codigos` | Panel de códigos OBD: lotes con CSV para imprimir QR, vender, anular y quién ha activado cada caja |

**Ficha técnica del vehículo:**

- causa raíz en cascada;
- plan por fases con puertas;
- medidas de tensión (las orientativas en ámbar);
- DTC por sistema;
- presupuesto y pendientes.

**Pantalla del técnico:**

- Mi cola.
- Ruta por sistemas con la causa raíz primero. Si el coche no arranca: inmovilizador → encendido → batería → combustible.
- Cada medida sale EN RANGO / FUERA, con la fuente de cada valor.
- Cada comprobación se marca OK / FALLA, con notas.
- Plan MYA con puertas.
- Atajos de teclado: J/K, 1/2/3 y V.

**Orden de trabajo:**

- estados;
- tareas;
- campos de especificación OEM de tensión;
- sección «Comparación DTC», con tabla y formulario para elegir los informes previo y posterior.

**MYAasistente:**

- se abre con un botón o con Alt+A;
- micrófono y lectura en voz alta;
- órdenes de navegación que funcionan sin IA;
- preguntas libres respondidas con IA.

**Componentes principales:** `PanelTaller`, `OrdenTaller`, `OrdenesLista`, `PlantillaTecnico`, `ComparacionDtcOT`, `TarjetaLaunch`, `InformeImportadoVista`, `Asistente`, `BarraSesion`.

---

## 9. Caso real cargado

**BMW 320d E90, matrícula 3833 DXH (expediente MYA-2026-0452)**, en `datos/casos/bmw-e90-3833dxh.json`.

- Tiene 8 DTC objetivo: 9CB6, 9CBC, 9309, 930A, 930D, 931B, 931C y 931D.
- Su comparación de DTC está **PENDING** porque aún no hay informe posterior a la reparación.
- La tensión en reposo es orientativa: falta la especificación BMW [PENDIENTE].

---

## 10. Pendiente

- **Alta con el OBD MYA:** el cliente da la matrícula; el VIN lo confirma el taller y entonces se une a `vehiculos` (no se une por matrícula para que nadie reclame un coche ajeno). La MyaApp móvil ya usa esta API (`EXPO_PUBLIC_API_URL` = URL de mya-api + /api).

- **Score de Salud:** dirección debe validar la fórmula MYA-HS v1 y confirmar qué sistemas cuentan como «seguridad» y «motor».
- **Cliente y flotas:**
  - faltan sus pantallas (flujo B2C);
  - la API tendrá que filtrar por `propietario` / `organizacion`.
- **Consentimientos:** falta la pantalla y dónde guardarlos.
- **Conectores:** faltan los de los prompts v2.1 (los estados de cada conector).
- **Funciones por hacer:**
  - informe de 80 vehículos;
  - FlujodeDatos y Multiple VIN del Launch;
  - módulo de Documentos.
- **Marca:** falta el kit de marca.
- **Seguimiento:** detalle en `docs/agentes/DISCREPANCIAS-v2.1.md`.

---

## 11. Cómo pedir cambios a otra IA

- Indica siempre el archivo y respeta las reglas de la sección 3.
- Si un cambio toca tarifas, pesos o estados, debe hacerse **en `mya-rules.ts`**, con su test.
- Si falta un dato técnico o un precio, la respuesta correcta es «[PENDIENTE]», nunca un valor inventado.
