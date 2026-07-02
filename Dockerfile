# ============================================================
# Stage 1: Build do frontend (Vite)
# ============================================================
FROM node:20-alpine AS frontend-build

WORKDIR /build

COPY frontend-vite/ ./
RUN npm install && npm run build

# ============================================================
# Stage 2: Aplicação (backend + frontend estático)
# ============================================================
FROM node:20-alpine

WORKDIR /app

# Dependências e código do backend
COPY backend/ ./
RUN npm install --omit=dev

# Frontend buildado (servido pelo Express)
COPY --from=frontend-build /build/dist ./../frontend-vite/dist

# Script de entrada: espera PostgreSQL, aplica schema, init-db, inicia servidor
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN sed -i 's/\r$//' /docker-entrypoint.sh && chmod +x /docker-entrypoint.sh

EXPOSE 5000

ENV NODE_ENV=production
ENV PORT=5000

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["node", "server.js"]
