# Como Resolver o Erro de PostgreSQL

## Erro comum

```
Connection refused (0x0000274D/10061)
Is the server running on that host and accepting TCP/IP connections?
```

Significa que o **PostgreSQL não está rodando** ou não está instalado.

## Soluções

### Opção 1: Usar Docker

1. Abra o **Docker Desktop** e aguarde iniciar.
2. Crie e inicie o container:
   ```powershell
   docker run --name postgres-compras -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=compras_db -p 5432:5432 -d postgres:15
   ```
3. No `.env` use: `EXTERNAL_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/compras_db`
4. Depois: `npm run create-schema`, `npm run init-db`, `npm run build`, `npm start`

### Opção 2: Instalar PostgreSQL manualmente

1. Baixe: https://www.postgresql.org/download/windows/
2. Instale e defina a senha do usuário `postgres`.
3. Atualize o `.env`: `EXTERNAL_DATABASE_URL=postgresql://postgres:SUA_SENHA@localhost:5432/compras_db`
4. Crie o banco (pgAdmin ou psql): `CREATE DATABASE compras_db;`
5. Execute: `npm run create-schema`, `npm run init-db`, `npm run build`, `npm start`

### Verificar se o PostgreSQL está rodando

- **Docker:** `docker ps` (deve listar o container postgres).
- **Windows (serviço):** `Get-Service -Name "*postgres*"`
- **Porta:** `netstat -an | findstr 5432`

Consulte **INSTALAR_POSTGRESQL.md** para mais detalhes de instalação.
