# Fusión App MYA

App única del ecosistema **MYAeco0mission S.L.** (MYA Energy Systems): taller, diagnosis, ERP Taller Pro, CRM y MyaApp para clientes y flotas, con **6 perfiles** en una sola aplicación.

## Estructura

```
packages/core   MYA Core: reglas del canon v5 (tarifas, presupuestos, salud MYA-HS v1, perfiles, verificación)
apps/api        API NestJS + PostgreSQL (puerto 4000, prefijo /api)
apps/web        Web Next.js (puerto 3000) con selector de perfil y herramientas
db/init         Esquema SQL que carga Docker la primera vez
db/seed         Semillas SQL generadas desde datos/casos (node db/seed/generar.mjs)
datos/casos     Expedientes reales en JSON (fuente: informes Launch y técnicos)
```

Las reglas de negocio viven **solo** en `packages/core/src/mya-rules.ts`. La API y la web las importan; no se copian números a mano.

## Arrancar en local

```bash
npm install
cp .env.example .env          # ajusta la contraseña
npm run db:up                 # PostgreSQL en Docker (opcional)
npm run build -w @mya/core
npm run dev:api               # http://localhost:4000/api
npm run dev:web               # http://localhost:3000
npm test                      # tests de MYA Core
npm run db:seed               # carga los expedientes de datos/casos en PostgreSQL
```

Sin `DATABASE_URL` la API arranca igual y guarda los vehículos en memoria.

## Qué hace ya

| Pieza | Estado |
|---|---|
| 6 perfiles (CEO, Jefe de taller, Prácticas, Cliente, Flotas, Gestoría) con permisos por módulo | ✅ |
| Score de Salud MYA-HS v1 con semáforo y topes (no arranca ≤ 39, seguridad activa ≤ 69) | ✅ API + web |
| Presupuesto 45 €/h, piezas coste + 30 %, IVA 21 %, redondeo half-up exacto | ✅ API + web |
| Tarifas 55 / 70 €/h marcadas en rojo · Eco prohibida en frenos, dirección, airbag, inmovilizador | ✅ |
| Piezas sin precio real → «a consultar» y total provisional | ✅ |
| Registro VIN con validación | ✅ API |
| «Verificado» solo con Launch antes y después (mismo VIN) + 6 fotos | ✅ API |
| Comprobación de tensión (12,5–13,5 V reposo, < 14,8 V marcha, > 18 V sobretensión) | ✅ Core |
| Ficha técnica del vehículo: causa raíz en cascada, plan por fases con puertas, medidas de tensión, DTC por sistema, presupuesto y pendientes (primer caso: BMW E90 3833 DXH) | ✅ web |
| Pantalla del técnico (guía de Salva): Mi cola, ruta por sistemas (causa raíz primero; si no arranca, inmovilizador/encendido/batería/combustible), medidas EN RANGO / FUERA, OK / FALLA, notas, fuente de cada valor, Plan MYA con puertas, atajos J/K, 1/2/3, V | ✅ web |
| Órdenes de trabajo en la API, importador Launch, informe de 80 vehículos, Documentos, MYAasistente | 🔜 tablas creadas, pantallas pendientes |

## Endpoints

| Método | Ruta | Módulo exigido |
|---|---|---|
| GET | `/api/estado`, `/api/perfiles` | público |
| POST | `/api/salud` | diagnosis |
| POST | `/api/presupuestos/calcular` | presupuestos |
| GET | `/api/vehiculos`, `/api/vehiculos/:vin` | vehiculos |
| POST | `/api/vehiculos` | registro_vin |
| POST | `/api/vehiculos/:vin/verificacion` | cerrar_reparacion |

## ⚠️ Antes de producción

- **Autenticación**: el perfil llega ahora en la cabecera `x-mya-perfil` (solo para desarrollo). Hay que poner login real y sacar el perfil del usuario autenticado.
- **Filtrado por datos**: cliente y flotas aún no tienen pantallas; cuando las tengan, la API debe filtrar por `propietario` / `organizacion`.
- **Por confirmar en el canon**: qué sistemas cuentan como «seguridad» y «motor» en MYA-HS v1 (`categoria_por_sistema`) y cómo se calculan las penalizaciones de mantenimiento y antigüedad (ahora se introducen a mano).
- **Marca**: copia `emblema.png` y `logo.jpg` en `apps/web/public/brand/`.
