# Web de la Fusión App MYA (Next.js, instalable como app). Se construye desde la raíz del repo:
#   docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://api.ejemplo.com/api -t mya-web .
# NEXT_PUBLIC_API_URL se fija al construir: cambia la URL de la API → vuelve a construir.
FROM node:22-slim AS construir
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @mya/core --workspace @mya/web --include-workspace-root
COPY packages/core packages/core
COPY apps/web apps/web
# Expedientes que la web importa al construir (datos/casos)
COPY datos datos
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @mya/core && npm run build -w @mya/web

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=construir /app /app
EXPOSE 3000
USER node
CMD ["npm", "run", "start", "-w", "@mya/web"]
