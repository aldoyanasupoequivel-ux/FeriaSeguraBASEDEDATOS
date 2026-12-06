# ============================================================================
# DOCKERFILE MULTI-STAGE: FERIASEGURA AYACUCHO HUAMANGA (FSAH)
# Etapa 1 (builder): instala solo dependencias de producción
# Etapa 2 (runner): imagen Alpine mínima con usuario no-root y HEALTHCHECK
# ============================================================================

FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ============================================================================
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/node_modules ./node_modules
COPY package.json server.js ./
COPY src ./src
COPY public ./public
COPY docs ./docs
COPY database ./database
COPY imagenes ./imagenes

RUN chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/salud || exit 1

CMD ["node", "server.js"]
