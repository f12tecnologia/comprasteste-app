# Sistema de Controle de Solicitações

Sistema completo de gestão de solicitações de compras com workflow de aprovação sequencial em 6 níveis e controle de acesso baseado em roles.

## Stack

- **Backend:** Node.js (Express) + PostgreSQL
- **Frontend:** Vite (HTML/CSS/JS, Bootstrap 5, Font Awesome)
- **Autenticação:** JWT (HS256) + bcrypt

## Início Rápido

1. **Configure o `.env`:**
   - Copie `env.example` para `.env`
   - Edite `EXTERNAL_DATABASE_URL` com suas credenciais do PostgreSQL e `SESSION_SECRET`

2. **Crie o banco:** `createdb -U postgres compras_db` (ou pelo pgAdmin)

3. **Crie as tabelas:** `npm run create-schema`

4. **Dados iniciais (opcional):** `npm run init-db` (roles, departamentos, categorias, usuário admin)

5. **Build do frontend:** `npm run build`

6. **Inicie a aplicação:** `npm start`  
   Ou em desenvolvimento: `npm run dev` (backend + frontend Vite com hot reload)

7. Acesse **http://localhost:5000** — login: `admin` / senha: `admin123`

Consulte **[INICIALIZAR.md](INICIALIZAR.md)** para mais detalhes.

## Pré-requisitos

- Node.js 18+
- PostgreSQL 12+
- npm

## Scripts npm

| Comando | Descrição |
|--------|-----------|
| `npm run create-schema` | Cria tabelas no PostgreSQL (schema.sql) |
| `npm run init-db` | Insere dados iniciais (roles, admin, departamentos, categorias) |
| `npm run build` | Build do frontend (frontend-vite → dist) |
| `npm start` | Inicia o backend (serve API + frontend buildado) |
| `npm run dev` | Backend + frontend Vite em modo desenvolvimento |

## Variáveis de Ambiente

Arquivo `.env` (base em `env.example`):

```env
EXTERNAL_DATABASE_URL=postgresql://usuario:senha@localhost:5432/compras_db
SESSION_SECRET=sua-chave-secreta-forte
ENVIRONMENT=development
```

## Arquitetura

- **Backend:** Node.js (Express) + pg (PostgreSQL)
- **Frontend:** Vite + HTML5 + Bootstrap 5 + JavaScript
- **Banco de Dados:** PostgreSQL
- **Autenticação:** JWT (HS256) com bcrypt
- **Autorização:** RBAC com múltiplos perfis de acesso

## Estrutura do Projeto

```
Compras-app/
├── backend/                # Backend Node.js (Express)
│   ├── server.js           # Entrada do servidor
│   ├── config/             # Conexão PostgreSQL
│   ├── middleware/         # Auth JWT
│   ├── routes/             # Rotas da API
│   └── scripts/            # create-schema.js, init-db.js, health-check.js, etc.
├── frontend-vite/          # Frontend Vite
│   ├── src/                # app.js, main.js
│   └── public/             # login-view.html, dashboard-body.html
├── env.example
├── package.json
└── INICIALIZAR.md
```

## Documentação

- **[INICIALIZAR.md](INICIALIZAR.md)** — Como colocar a aplicação no ar
- **[DEPLOY.md](DEPLOY.md)** — Deploy em VPS (Node + pm2/systemd + nginx)
- **Configurações de produção:** `systemd_service.example`, `nginx.conf.example`

## Troubleshooting

### Erro de conexão com o banco

1. Verifique se o PostgreSQL está rodando.
2. Confira `EXTERNAL_DATABASE_URL` no `.env`.
3. Teste: `psql -U postgres -d compras_db`.

### Tabelas não existem

1. Execute `npm run create-schema`.
2. Depois `npm run init-db` se quiser dados iniciais.

### Aplicação não inicia

1. Verifique se o banco existe e as tabelas foram criadas.
2. Execute o health check: `node backend/scripts/health-check.js` (se disponível) ou acesse `/health` no navegador após subir o servidor.

## Funcionalidades principais

- Sistema de solicitações multi-itens
- Workflow de aprovação sequencial (6 níveis)
- Gestão de departamentos e categorias
- Controle orçamentário
- Gestão de fornecedores e cotações
- Notificações e dashboard por perfil

## Licença

Uso interno.
