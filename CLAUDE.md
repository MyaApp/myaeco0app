# Fusión App MYA — instrucciones para Claude

- Idioma: español en código de dominio, comentarios, UI y commits.
- Monorepo npm: `packages/core` (ESM, TypeScript), `apps/api` (NestJS 12, ESM: importa con extensión `.js`), `apps/web` (Next.js 16, App Router).
- **Las reglas de negocio solo se cambian en `packages/core/src/mya-rules.ts`** y llevan test en `core.test.ts`. Nunca dupliques tarifas, IVA o pesos en la API o la web.
- Dinero siempre en céntimos enteros con `multiplicar`/`aCentimos` (half-up). Nada de floats para importes.
- Regla anti-invención: no inventar DTC, valores eléctricos, pares de apriete, referencias OEM ni precios. Si falta el dato → «[PENDIENTE]» o «a consultar».
- MEHA es confidencial: nada técnico fuera del módulo `meha` (solo perfil CEO).
- Diseño: tokens `--mya-*` de `apps/web/app/globals.css` (Oswald / Barlow / JetBrains Mono). No usar colores ni fuentes retirados del canon.
- Antes de dar algo por terminado: `npm test` y `npm run build` en la raíz.
