# Como Instalar PostgreSQL no Windows

A aplicação requer PostgreSQL para funcionar. Siga estes passos para instalar:

## Opção 1: Instalação via Instalador Oficial (Recomendado)

1. **Baixe o instalador:**
   - Acesse: https://www.postgresql.org/download/windows/
   - Baixe o instalador do PostgreSQL (versão 12 ou superior)

2. **Execute o instalador:**
   - Execute o arquivo baixado
   - Durante a instalação:
     - **Porta:** Deixe 5432 (padrão)
     - **Senha do usuário postgres:** Defina uma senha (anote esta senha!)
     - **Locale:** Deixe o padrão

3. **Após a instalação:**
   - O PostgreSQL será instalado e iniciado automaticamente
   - O serviço será configurado para iniciar automaticamente

4. **Atualize o arquivo .env:**
   - Edite o arquivo `.env` na pasta do projeto
   - Altere a linha `EXTERNAL_DATABASE_URL` com a senha que você definiu:
   ```
   EXTERNAL_DATABASE_URL=postgresql://postgres:SUA_SENHA_AQUI@localhost:5432/compras_db
   ```

5. **Crie o banco de dados:**
   - Abra o "SQL Shell (psql)" ou "pgAdmin"
   - Ou use o PowerShell:
   ```powershell
   # Se o PostgreSQL estiver no PATH
   psql -U postgres
   # Digite sua senha quando solicitado
   CREATE DATABASE compras_db;
   \q
   ```

## Opção 2: Instalação via Chocolatey

Se você tem o Chocolatey instalado:

```powershell
choco install postgresql
```

## Opção 3: Instalação via Docker (Avançado)

Se você tem Docker instalado:

```powershell
docker run --name postgres-compras -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=compras_db -p 5432:5432 -d postgres:15
```

Depois atualize o `.env`:
```
EXTERNAL_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/compras_db
```

## Verificar se o PostgreSQL está rodando

```powershell
Get-Service -Name "*postgres*"
```

O serviço deve estar com status "Running".

## Após instalar o PostgreSQL

1. Atualize o arquivo `.env` com a senha correta
2. Crie o banco de dados: `createdb -U postgres compras_db` (ou via pgAdmin)
3. Execute: `npm run create-schema` e depois `npm run init-db`
4. Execute: `npm run build` e `npm start`

## Problemas Comuns

### Erro: "Connection refused"
- Verifique se o serviço PostgreSQL está rodando
- Verifique se a porta 5432 está correta no `.env`

### Erro: "password authentication failed"
- Verifique a senha no arquivo `.env`
- A senha deve ser a mesma que você definiu durante a instalação

### Não consigo criar o banco
- Use o pgAdmin (interface gráfica) para criar o banco
- Ou conecte via psql e execute: `CREATE DATABASE compras_db;`
