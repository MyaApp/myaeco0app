# Discrepancias · Prompts maestros v2.1 frente a este repositorio

**Fecha:** 16-12-2026 · **Documento:** [MYA-4-prompts-maestros-v2.1.md](MYA-4-prompts-maestros-v2.1.md)

La v2.1 se revisó contra **MYAAPP SUPER 3.4 / Plan Maestro 5.1**, no contra esta Fusión App. Dirección decidió el
16-12-2026 **aplicar la v2.1 al código**. Este archivo registra qué se cambió y qué queda pendiente.

| # | Tema | Dice la v2.1 | Cómo queda el repo | Estado |
|---|---|---|---|---|
| 1 | Health Score | `null` / `formula_not_validated` hasta aprobar y versionar; seguridad, prioridad y score separados. | `evaluarSalud` devuelve `healthScore = null` mientras `REGLAS.salud.formula.estado` no sea «aprobada» con responsable y fecha. Avisos de seguridad y prioridad de revisión siempre. API `/api/salud` y web muestran N/D. `calcularSalud` queda solo para validar la fórmula. | ✅ Aplicado |
| 2 | Tarifa mano de obra | Sin `pricingConfig` aprobada no hay total vinculante. | `REGLAS.tarifas_config` (versión, estado, fecha de efecto, quién aprueba). Sin aprobar → `tipo: 'estimate'`, `vinculante: false`, aviso `TARIFAS_SIN_APROBAR`. · **Aprobada por Dirección (CEO) con efecto 16-12-2026** (45 €/h, piezas + 30 %, IVA 21 %). | ✅ Aplicado y aprobado |
| 3 | Piezas coste + 30 % | No asumir el 30 % como vigente. | Igual que el 2: el 30 % solo cuenta en presupuesto firme con la configuración aprobada. | ✅ Aplicado |
| 4 | Versionado de tarifas | Versión, fecha de efecto, validador y redondeo. | En `tarifas_config`. Cada presupuesto lleva `tarifas` (versión y estado) y `validezDiasHabiles: 12`. | ✅ Aplicado |
| 5 | Umbrales de tensión | No universales; comparar con la especificación aplicable. | `comprobarTension(reposo, marcha, especificacion)`: solo hay «apto» con especificación OEM con fuente. Sin ella, estados en ámbar «(orientativa)». OT, panel del técnico y plantilla exigen la especificación; el rango de reposo del canon en el caso BMW queda marcado `orientativo`. | ✅ Aplicado |
| 6 | Quality Gate | Aceptación por operación; DTC objetivo antes/después; códigos nuevos explicados. | La OT guarda la comparación (`POST /api/ordenes/:codigo/comparacion-dtc`, tabla en la pantalla de la OT). Objetivo indicado o, si no, activos e intermitentes del previo. La OT no se cierra sin PASS ni con informes distintos de los comparados. Un DTC sin estado en el posterior queda «sin verificar». | ✅ Aplicado |
| 7 | Evidencias B2C | 17 + 5 fotos; hash solo del backend. | El cierre de taller sigue con 6 fotos; el SHA-256 ya lo calcula el servidor. | ⏳ Flujo B2C pendiente (no existe en la app) |
| 8 | Estados de expediente | `draft → … → closed` + excepciones. | `validarCambioEstado` en `gobierno.ts` (uno en uno, actor/fecha/motivo/evidencia, el modelo no levanta bloqueos de seguridad ni declara «verified»). La OT mantiene su ciclo propio. | ⚠️ Core hecho; sin persistencia del expediente común |
| 9 | Sobre entre agentes | `mya-agent-envelope/1.0`. | `crearSobre` filtra los campos por traspaso (`REGLAS.gobierno.traspasos`); Oficina nunca recibe diagnosis. | ✅ Core |
| 10 | Consentimientos B2C | Cuatro decisiones separadas. | `consiente(c, finalidad)` con versión del aviso; B2C → Técnico exige `compartir_con_taller`. | ⚠️ Core hecho; falta la pantalla del cliente y su almacenamiento |
| 11 | Conectores | `export_ready` / `pending_connector` / `synced` con acuse real. | No hay CRM, WhatsApp ni agenda conectados. | ⏳ Pendiente |
| 12 | Skills previstas | `mya-presupuesto-automatizado` con 45 €/h + 30 %. | La skill instalada sigue diciendo 45 €/h + 30 % fijo: contradice la v2.1. | ⏳ Actualizar la skill (fuera de este repo) |
| 13 | Prompt del MYAasistente | Mantra y límites del técnico. | Instrucciones ampliadas: mantra, sin confirmar causas ni autorizar, tensión contra OEM, sin score, PDF ≠ conexión en vivo. | ✅ Aplicado |
| 14 | Paleta y fuentes | Hex y Oswald/Barlow por cotejar; nunca #00FF87. | Ya son tokens `--mya-*`; no hay #00FF87. | Compatible · falta el brand kit vectorial |

## Para volver a tener presupuesto firme y Score de Salud

Lo decide dirección y se cambia **solo** en `packages/core/src/mya-rules.ts`:

- `tarifas_config`: **aprobada** el 16-12-2026 por Dirección (CEO). Cualquier cambio de tarifa exige nueva versión, fecha de efecto y aprobación.
- `salud.formula`: `estado: "aprobada"`, `aprobada_por` y `fecha_aprobacion`, después de validar MYA-HS v1 con expedientes reales.
