# API de la Fusión App MYA. Se construye desde la raíz del repo:
#   docker build -f apps/api/Dockerfile -t mya-api .
FROM node:22-slim AS construir
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @mya/core --workspace @mya/api --include-workspace-root
COPY packages/core packages/core
COPY apps/api apps/api
RUN npm run build -w @mya/core && npm run build -w @mya/api && npm prune --omit=dev --workspace @mya/core --workspace @mya/api

FROM node:22-slim
# pdftotext para leer los informes Launch
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production PORT=4000 ALMACEN_INFORMES_DIR=/datos/launch
COPY --from=construir /app/node_modules node_modules
COPY --from=construir /app/package.json ./
COPY --from=construir /app/packages/core/package.json packages/core/
COPY --from=construir /app/packages/core/dist packages/core/dist
COPY --from=construir /app/apps/api/package.json apps/api/
COPY --from=construir /app/apps/api/dist apps/api/dist
# Esquema SQL: lo aplica `aplicar-esquema.js` antes de cada despliegue
COPY db/init db/init
RUN mkdir -p /datos/launch && chown -R node:node /datos
EXPOSE 4000
USER node
CMD ["node", "apps/api/dist/main.js"]
