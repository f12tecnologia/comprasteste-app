# Deploy Compras-app em Docker via aaPanel

Este guia descreve como instalar e rodar a **Compras-app** em um servidor com **aaPanel**, usando Docker e Docker Compose.

## Requisitos

- Servidor com **aaPanel** instalado
- **Docker** e **Docker Compose** instalados (no aaPanel: **App Store** → instalar **Docker** se ainda não estiver)
- Porta **5000** (ou outra que configurar) liberada no firewall

## Opção A: Deploy pelo módulo Compose do aaPanel

### 1. Enviar o projeto para o servidor

No servidor, clone o repositório ou envie os arquivos do projeto (incluindo `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`, pastas `backend` e `frontend-vite`):

```bash
# Exemplo: clone em /www/wwwroot/compras-app
cd /www/wwwroot
git clone <url-do-repositorio> compras-app
cd compras-app
```

### 2. Configurar variáveis de ambiente

Crie o arquivo `.env` na raiz do projeto a partir do exemplo:

```bash
cp .env.docker.example .env
nano .env   # ou use o editor de arquivos do aaPanel
```

Ajuste pelo menos:

- **POSTGRES_PASSWORD**: senha forte para o banco
- **SESSION_SECRET**: chave secreta para JWT (ex.: `openssl rand -base64 32`)
- **APP_PORT**: porta no host (ex.: `5000`)

### 3. No aaPanel: Docker → Compose

1. Acesse o **aaPanel** e abra **Docker** (menu lateral).
2. Vá na aba **Compose**.
3. **Add Compose** (ou **Criar**):
   - **Nome**: ex. `compras-app`
   - **Caminho do projeto**: diretório onde estão o `docker-compose.yml` e o `.env` (ex.: `/www/wwwroot/compras-app`)
4. Salve e use **Start** / **Up** para subir os serviços.

O aaPanel deve executar algo equivalente a `docker compose up -d --build` nesse diretório.

### 4. Acessar a aplicação

- **URL**: `http://SEU_IP:5000` (ou a porta definida em `APP_PORT`).
- **Login inicial**: usuário `admin`, senha `admin123` (troque após o primeiro acesso).

---

## Opção B: Deploy manual no terminal (SSH)

No servidor, na pasta do projeto:

```bash
cd /caminho/para/compras-app
cp .env.docker.example .env
# Edite .env (POSTGRES_PASSWORD, SESSION_SECRET, APP_PORT)
docker compose up -d --build
```

Verificar se os containers estão rodando:

```bash
docker compose ps
```

Aplicação: `http://SEU_IP:5000`.

---

## Proxy reverso (Nginx no aaPanel)

Para usar domínio (ex.: `compras.seudominio.com`) e HTTPS:

1. No aaPanel: **Website** → **Add site** com o domínio desejado.
2. **Settings** do site → **Proxy** (ou **Reverse proxy**):
   - **Target URL**: `http://127.0.0.1:5000` (ou a porta definida em `APP_PORT`).
3. **SSL** → **Let's Encrypt** para ativar HTTPS.

Assim o Nginx encaminha o tráfego para o container da aplicação.

---

## Comandos úteis

| Ação              | Comando                          |
|-------------------|-----------------------------------|
| Subir             | `docker compose up -d --build`   |
| Parar             | `docker compose down`           |
| Ver logs da app   | `docker compose logs -f app`    |
| Ver logs do banco | `docker compose logs -f db`     |
| Entrar no app     | `docker compose exec app sh`    |
| Backup do banco   | `docker compose exec db pg_dump -U postgres compras_db > backup.sql` |

---

## Estrutura dos arquivos Docker

- **Dockerfile**: build do frontend (Vite) e da aplicação Node (backend + frontend estático).
- **docker-compose.yml**: serviços `db` (PostgreSQL 15) e `app` (Compras-app); o `app` espera o banco ficar saudável e aplica schema + dados iniciais no primeiro start.
- **docker-entrypoint.sh**: espera o PostgreSQL, executa `create-schema` e `init-db`, depois inicia o servidor Node.
- **.env.docker.example**: modelo de variáveis para copiar para `.env`.

A aplicação escuta na porta **5000** dentro do container; a porta no host é configurada por **APP_PORT** no `.env`.
