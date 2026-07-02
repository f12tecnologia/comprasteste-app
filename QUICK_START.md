# Guia Rápido de Início

## Setup em poucos passos

### 1. Dependências
```bash
npm install
cd backend && npm install && cd ..
cd frontend-vite && npm install && cd ..
```

### 2. Ambiente
```bash
# Copie o exemplo
cp env.example .env

# Edite .env:
# EXTERNAL_DATABASE_URL=postgresql://postgres:sua_senha@localhost:5432/compras_db
# SESSION_SECRET=uma-chave-secreta-forte
```

### 3. Banco de dados
```bash
createdb -U postgres compras_db
npm run create-schema
npm run init-db
```

### 4. Build e execução
```bash
npm run build
npm start
```

**Acesse:** http://localhost:5000  
- **Usuário:** `admin`  
- **Senha:** `admin123`

---

## Verificar saúde

Com o servidor rodando, acesse **http://localhost:5000/health** ou execute:
```bash
node backend/scripts/health-check.js
```

---

## Desenvolvimento

```bash
npm run dev
```
(Backend + frontend Vite; frontend em http://localhost:5173)

---

Consulte [DEPLOY.md](DEPLOY.md) para deploy em produção.
