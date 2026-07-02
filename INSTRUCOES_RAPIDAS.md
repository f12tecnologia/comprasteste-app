# Instruções Rápidas

## Forma rápida (Node.js)

1. Configure o `.env` (copie de `env.example`, ajuste `EXTERNAL_DATABASE_URL` e `SESSION_SECRET`).
2. Crie o banco: `createdb -U postgres compras_db` (ou pgAdmin).
3. Instale e prepare:
   ```powershell
   npm install
   cd backend && npm install && cd ..
   cd frontend-vite && npm install && cd ..
   npm run create-schema
   npm run init-db
   npm run build
   npm start
   ```
4. Acesse **http://localhost:5000** — usuário: `admin`, senha: `admin123`.

## Desenvolvimento

```powershell
npm run dev
```
(Frontend em http://localhost:5173 com proxy para API.)

## Verificação

- Health: http://localhost:5000/health (com o servidor rodando)
- Ou: `node backend/scripts/health-check.js`

Consulte **INICIALIZAR.md** e **INSTALAR_POSTGRESQL.md** para mais detalhes.
