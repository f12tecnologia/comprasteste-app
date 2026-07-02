# Status da Instalação

## O que foi feito

- Dependências Node instaladas (`npm install`, backend e frontend-vite)
- Arquivo `.env` configurado (EXTERNAL_DATABASE_URL, SESSION_SECRET)

## O que falta (se o app ainda não roda)

### PostgreSQL

1. Instale o PostgreSQL: https://www.postgresql.org/download/windows/
2. Atualize o `.env` com a senha do usuário `postgres`.
3. Crie o banco: `createdb -U postgres compras_db` ou via pgAdmin.
4. Execute: `npm run create-schema` e `npm run init-db`.
5. Execute: `npm run build` e `npm start`.
6. Acesse: http://localhost:5000 (admin / admin123)

Consulte **INSTALAR_POSTGRESQL.md** e **INICIALIZAR.md**.

## Comandos úteis (Node)

- **Criar tabelas:** `npm run create-schema`
- **Dados iniciais:** `npm run init-db`
- **Build:** `npm run build`
- **Executar:** `npm start` ou `npm run dev`
- **Health check:** acesse http://localhost:5000/health com o servidor rodando
