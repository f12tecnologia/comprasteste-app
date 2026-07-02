# Como Executar a Aplicação

A aplicação é **Node.js** (backend Express) + **Vite** (frontend). Banco: **PostgreSQL**.

## Pré-requisitos

- Node.js 18+
- PostgreSQL com banco `compras_db`
- Arquivo `.env` na raiz (copie de `env.example`)

## Execução

### Primeira vez (banco novo)

1. Crie o banco: `createdb -U postgres compras_db` (ou pelo pgAdmin)
2. Configure `.env`: `EXTERNAL_DATABASE_URL` e `SESSION_SECRET`
3. Instale dependências: `npm install`, `cd backend && npm install`, `cd frontend-vite && npm install`
4. Crie tabelas: `npm run create-schema`
5. Dados iniciais: `npm run init-db`
6. Build: `npm run build`
7. Inicie: `npm start`

Acesse **http://localhost:5000** — login: `admin` / senha: `admin123`.

### Desenvolvimento

- Backend: `node backend/server.js`
- Frontend (outro terminal): `cd frontend-vite && npm run dev`  
  Acesse **http://localhost:5173** (Vite com proxy para API em 5000).

Ou use **`npm run dev`** (concurrently backend + frontend).

### Já configurado

```bash
npm run build
npm start
```

## Scripts úteis

- **Health check:** Acesse `http://localhost:5000/health` com o servidor rodando, ou execute `node backend/scripts/health-check.js`
- **Recriar admin:** Use `npm run init-db` (cria admin se não existir) ou o script `backend/scripts/recreate-admin.js` se disponível

Consulte **README.md** e **INICIALIZAR.md** para mais detalhes.
