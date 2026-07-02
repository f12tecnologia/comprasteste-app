#!/bin/sh
set -e

# Garantir variáveis de ambiente para o banco (create-schema e init-db leem .env na raiz do app)
export EXTERNAL_DATABASE_URL="${EXTERNAL_DATABASE_URL:-$DATABASE_URL}"
if [ -z "$EXTERNAL_DATABASE_URL" ]; then
  echo "Erro: EXTERNAL_DATABASE_URL ou DATABASE_URL deve estar definida."
  exit 1
fi

# Criar .env para scripts (backend/scripts usam ../../.env = /app/.env) e para server (../.env = /.env)
mkdir -p /app
printf 'EXTERNAL_DATABASE_URL=%s\nSESSION_SECRET=%s\nENVIRONMENT=%s\n' \
  "$EXTERNAL_DATABASE_URL" \
  "${SESSION_SECRET:-change-me-in-production}" \
  "${ENVIRONMENT:-production}" \
  > /app/.env
cp /app/.env /.env 2>/dev/null || true

echo "Aguardando PostgreSQL em $EXTERNAL_DATABASE_URL..."
until node -e "
const { Pool } = require('pg');
const p = new Pool({ connectionString: process.env.EXTERNAL_DATABASE_URL, connectionTimeoutMillis: 3000 });
p.query('SELECT 1')
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
" 2>/dev/null; do
  sleep 2
done
echo "PostgreSQL disponível."

cd /app
echo "Aplicando schema (create-schema)..."
node scripts/create-schema.js || true
echo "Inicializando dados (init-db)..."
node scripts/init-db.js || true

exec "$@"
