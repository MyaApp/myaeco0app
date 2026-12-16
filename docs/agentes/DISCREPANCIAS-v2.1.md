# Discrepancias · Prompts maestros v2.1 frente a este repositorio

**Fecha:** 16-12-2026 · **Documento:** [MYA-4-prompts-maestros-v2.1.md](MYA-4-prompts-maestros-v2.1.md)

La v2.1 se revisó contra **MYAAPP SUPER 3.4 / Plan Maestro 5.1**, no contra esta Fusión App. Su regla de prevalencia
manda «ante conflicto, detente, informa y registra la discrepancia; no elijas silenciosamente una versión». Este archivo
es ese registro. **No se ha cambiado ninguna regla de `packages/core/src/mya-rules.ts`**: cada punto queda pendiente de
decisión de dirección (CEO).

| # | Tema | Dice la v2.1 | Hay hoy en este repo | Estado |
|---|---|---|---|---|
| 1 | Health Score | `healthScore = null`, `formula_not_validated` hasta aprobar y versionar un algoritmo; no exigir verde. | MYA-HS v1 calculado con semáforo y topes (`mya-rules.ts` → `salud`, `salud.ts`), mostrado en API y web. | **Conflicto** · decidir |
| 2 | Tarifa mano de obra | No fijar 45 €/h por defecto; sin `pricingConfig` aprobada no hay total vinculante. | `tarifa_vigente_eur_h: 45`, con nota «según el cartel legal del taller (RD 1457/1986)». | **Conflicto aparente** · la v2.1 no veía esa fuente; confirmar si el cartel cuenta como `pricingConfig` aprobada |
| 3 | Piezas coste + 30 % | No asumir el 30 % como vigente. | Recargo 30 % en `mya-rules.ts`. | Igual que el 2 |
| 4 | Versionado de tarifas | `pricingConfig` con versión, fecha de efecto, validador y redondeo. | Hay redondeo half-up en céntimos; faltan versión, fecha de efecto y validador explícitos. | **Hueco** |
| 5 | Umbrales de tensión | 12,5–13,5 V reposo y 14,8 V marcha no son límites universales; comparar con especificación aplicable. | `seguridad_electrica` los aplica como rango fijo (EN RANGO / FUERA en la pantalla del técnico). | **Conflicto** · decidir |
| 6 | Verificación / Quality Gate | Aceptación por operación; comparar DTC objetivo antes/después; un informe no tiene que estar vacío. | «Verificado» exige Launch antes y después (mismo VIN) + 6 fotos. Compatible, pero no hay comparación por DTC objetivo ni aceptación por operación. | **Hueco** |
| 7 | Evidencias de inspección | B2C: 17 fotos exteriores/vano + 5 interiores; hash solo si lo devuelve el backend. | 6 fotos obligatorias para verificar; SHA-256 lo calcula el servidor (correcto). | Ámbitos distintos (B2C frente a cierre de taller) · revisar |
| 8 | Estados de expediente | `draft → pending → validated → approved → in_progress → verified → closed` + `blocked/rejected/needs_review/partial`. | OT: `abierta → presupuestada → aprobada → en_curso → cerrada`. | **Hueco** · decidir si se mapean |
| 9 | Sobre entre agentes | `mya-agent-envelope/1.0` con `caseId`, `consentRef`, `sourceTrace`… | No existe. | **Pendiente de implementar** |
| 10 | Consentimientos B2C | Cuatro decisiones separadas (alta, envío al taller, recordatorios, marketing). | No hay flujo de consentimiento en la app. | **Pendiente** |
| 11 | Conectores | Estados `export_ready` / `pending_connector` / `synced` solo con acuse real. | Launch → Drive real; no hay CRM, WhatsApp ni agenda. | Coherente; falta modelar los estados |
| 12 | Skills previstas | Nombres como `mya-presupuesto-automatizado` (45 €/h + 30 %). | La skill instalada `mya-presupuesto-automatizado` aplica 45 €/h y 30 %, igual que el repo y en contra de la v2.1. | Conflicto entre skill y v2.1 · igual que el 2 |
| 14 | Paleta y fuentes | #040911, #3fd26a, #a6e22e, #1e9be0 y Oswald/Barlow «por cotejar»; nunca #00FF87. | Los cuatro hex ya son tokens `--mya-*` en `apps/web/app/globals.css` (Oswald / Barlow / JetBrains Mono). No hay #00FF87. | Compatible · falta el brand kit vectorial |
| 13 | Prompt del MYAasistente | Técnico: mantra «Medir antes de sustituir…», etiquetas `observacion`/`hipotesis`/… | `apps/api/src/asistente/asistente.service.ts` ya separa «Dato:» / «Sospecha:» y aplica la regla anti-invención. | Compatible · se puede alinear el texto |

## Decisiones que necesita dirección

1. **Health Score:** ¿mantener MYA-HS v1 como versión aprobada (y documentar su validación) o pasar a `null / N/D` como pide la v2.1?
2. **Tarifas:** ¿el cartel legal del taller con 45 €/h y el 30 % cuentan como `pricingConfig` aprobada? Si sí, falta añadirle versión y fecha de efecto.
3. **Tensión:** ¿convertir los umbrales en valores por defecto «orientativos» que cede ante la especificación OEM del vehículo?
