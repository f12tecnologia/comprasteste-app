# Como deixar a aplicação funcional (Node.js + Vite)

A aplicação foi migrada para **Node.js** (backend) e **Vite** (frontend). O banco de dados continua sendo **PostgreSQL**.

## Pré-requisitos

- **Node.js** 18+ (recomendado LTS)
- **PostgreSQL** instalado com o banco `compras_db` criado
- **Arquivo `.env`** na raiz com `EXTERNAL_DATABASE_URL` e `SESSION_SECRET`

## 1. Configurar o `.env`

Na raiz do projeto, copie `env.example` para `.env` (se ainda não existir) e ajuste:

```env
EXTERNAL_DATABASE_URL=postgresql://postgres:SUA_SENHA@localhost:5432/compras_db
SESSION_SECRET=sua-chave-secreta-forte
```

**Importante:** Após alterar o `.env`, é necessário **reiniciar** o processo do backend (`node backend/server.js`) para que a nova configuração seja carregada.

## 2. Criar o banco e as tabelas

**Fluxo só Node (não é necessário usar Python):**

1. Se o banco ainda não existir, crie-o:

```powershell
# Criar o banco (substitua SUA_SENHA pela senha do postgres)
$env:PGPASSWORD="SUA_SENHA"
psql -U postgres -c "CREATE DATABASE compras_db;"
```

1. Crie todas as tabelas (execute uma vez):

```powershell
npm run create-schema
```

1. Insira os dados iniciais (roles, departamentos, categorias, usuário admin):

```powershell
npm run init-db
```

Com esse fluxo, o projeto usa apenas **Node.js** (sem Python).

## 3. Instalar dependências

```powershell
cd E:\Cursor\Compras-app
npm install
cd backend
npm install
cd ../frontend-vite
npm install
cd ..
```

## 4. Build do frontend (produção)

```powershell
npm run build
```

## 5. Iniciar a aplicação

**Desenvolvimento** (backend + frontend com proxy):

```powershell
# Terminal 1 – backend
node backend/server.js

# Terminal 2 – frontend Vite
cd frontend-vite
npm run dev
```

Acesse: **[http://localhost:5173](http://localhost:5173)** (frontend Vite com proxy para a API em 5000).

**Produção** (após `npm run build`):

```powershell
node backend/server.js
```

Acesse: **[http://localhost:5000](http://localhost:5000)** (o backend serve o frontend estático).

## 6. Usuário padrão

- **Usuário:** `admin`
- **Senha:** `admin123`  
Altere a senha após o primeiro login.

---

## Resumo rápido (após PostgreSQL e .env configurados)

**Primeira vez (banco novo):** criar o banco `compras_db`, depois:

```powershell
cd E:\Cursor\Compras-app
npm install
cd backend && npm install && cd ..
cd frontend-vite && npm install && cd ..
npm run create-schema
npm run init-db
npm run build
node backend/server.js
```

**Se as tabelas e dados iniciais já existirem:**

```powershell
cd E:\Cursor\Compras-app
npm install
cd backend && npm install && cd ..
cd frontend-vite && npm install && cd ..
npm run build
node backend/server.js
```

Abrir **[http://localhost:5000](http://localhost:5000)** e fazer login com `admin` / `admin123`.