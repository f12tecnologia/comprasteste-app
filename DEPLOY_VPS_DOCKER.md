# Deploy da Compras-app na VPS com Docker

O projeto já está preparado para Docker: existem `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh` e `.env.docker.example`. O fluxo é: **build do frontend (Vite)** → **imagem da app (Node + frontend estático)** → **compose sobe PostgreSQL + app**, com o entrypoint aplicando schema e init-db antes de iniciar o servidor.

---

## 1. Pré-requisitos na VPS

- **SO:** Linux (Ubuntu 20.04+, Debian 11+ ou similar).
- **Docker** e **Docker Compose** (v2) instalados. Se não tiver:
  - Instalação rápida: [Get Docker](https://docs.docker.com/engine/install/) (script para Ubuntu/Debian).
  - Verificar: `docker --version` e `docker compose version`.
- **Porta** que a aplicação vai usar (ex.: 5000) liberada no firewall do provedor e no UFW (se ativo): `sudo ufw allow 5000/tcp` (e `sudo ufw reload`).

---

## 2. Enviar o projeto para a VPS

No servidor, em um diretório de sua escolha (ex.: `/opt/compras-app` ou `/www/wwwroot/compras-app`):

**Opção A – Git (recomendado):**

```bash
sudo mkdir -p /opt/compras-app && sudo chown $USER:$USER /opt/compras-app
cd /opt/compras-app
git clone <url-do-seu-repositorio> .
```

**Opção B – SCP a partir da sua máquina (Windows/PowerShell):**

```powershell
scp -r E:\Cursor\Compras-app\* usuario@IP_DA_VPS:/opt/compras-app/
```

Garanta que na VPS existam na raiz do projeto: `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`, pastas `backend/` e `frontend-vite/`. O `.dockerignore` já evita enviar `node_modules` e `.env` no build.

### 2.1 Verificar estrutura na VPS antes do build

Na pasta onde você vai rodar o Docker (ex.: `/www/Compras-app`), confira se tudo está presente:

```bash
cd /www/Compras-app   # ou /opt/compras-app
ls -la Dockerfile docker-compose.yml docker-entrypoint.sh
ls -d backend frontend-vite
```

Se `backend` ou `frontend-vite` não existirem, o build falhará com **"/frontend-vite": not found** (ou "backend" not found). Nesse caso:

- **Se usou Git:** faça um clone completo na pasta correta: `git clone <url> .` (o ponto faz o conteúdo ir para a pasta atual). Não use `--depth 1` se o repositório tiver a estrutura em subpastas. Se clonou em uma subpasta (ex.: `Compras-app/Compras-app`), rode `docker compose` de dentro da pasta que contém `backend` e `frontend-vite`, ou mova esses diretórios para cima.
- **Se usou SCP/upload:** envie de novo as pastas `backend` e `frontend-vite` inteiras (com todo o código-fonte; `node_modules` pode ser omitido, o Docker instala no build). Exemplo no PowerShell, na sua máquina:  
  `scp -r E:\Cursor\Compras-app\backend E:\Cursor\Compras-app\frontend-vite usuario@IP_DA_VPS:/www/Compras-app/`

Só prossiga para o passo 3 quando `ls -d backend frontend-vite` listar as duas pastas.

---

## 3. Configurar variáveis de ambiente na VPS

Na pasta do projeto na VPS:

```bash
cd /opt/compras-app
cp .env.docker.example .env
nano .env   # ou vim / vi
```

Ajustar no `.env`:

| Variável | Obrigatório | Descrição |
|----------|-------------|-----------|
| `POSTGRES_PASSWORD` | Sim | Senha forte do PostgreSQL (ex.: `openssl rand -base64 24`) |
| `SESSION_SECRET` | Sim | Chave para JWT (ex.: `openssl rand -base64 32`) |
| `APP_PORT` | Não | Porta no host (padrão: 5000) |
| `POSTGRES_USER`, `POSTGRES_DB` | Não | Padrão: postgres, compras_db |
| `ENVIRONMENT` | Não | Padrão: production |

Não commitar o `.env` (já está no `.gitignore`).

---

## 4. Subir a aplicação

Na mesma pasta:

```bash
docker compose up -d --build
```

- **Primeira vez:** o Compose sobe o serviço `db` (PostgreSQL 15), espera o healthcheck, depois sobe o `app` (build da imagem, entrypoint aplica schema + init-db e inicia o Node na porta 5000).
- Acesso: `http://IP_DA_VPS:5000` (ou a porta definida em `APP_PORT`).
- Login inicial: usuário `admin`, senha `admin123` — **altere após o primeiro acesso**.

Comandos úteis:

```bash
docker compose ps          # status dos containers
docker compose logs -f app # logs da aplicação
docker compose logs -f db  # logs do PostgreSQL
docker compose down        # parar e remover containers (volume do DB permanece)
```

---

## 5. (Opcional) Domínio e HTTPS

Se quiser usar domínio (ex.: `compras.seudominio.com`) e HTTPS:

1. **Apontar DNS:** registro A (ou CNAME) do domínio para o IP da VPS.
2. **Proxy reverso:** instalar Nginx (ou usar o do aaPanel) e configurar um server que faça `proxy_pass` para `http://127.0.0.1:5000` (ou `http://127.0.0.1:${APP_PORT}`).
3. **SSL:** usar Certbot (Let's Encrypt), ex.: `sudo certbot --nginx -d compras.seudominio.com`.

Se usar **aaPanel**, seguir o fluxo do arquivo `DOCKER_AApanel.md`: criar o Compose no painel apontando para a pasta do projeto e configurar o site no Nginx do aaPanel com proxy para a porta da app.

---

## 6. Resumo do fluxo

```mermaid
flowchart LR
  subgraph vps [VPS]
    A[Projeto no disco]
    B[.env]
    C[docker compose up]
    D[PostgreSQL 15]
    E[App Node:5000]
  end
  A --> C
  B --> C
  C --> D
  C --> E
  D -->|healthy| E
```

---

## 7. Possíveis problemas

- **Erro "/frontend-vite": not found ou "backend" not found no build:** o Docker está sendo executado em uma pasta onde faltam as pastas `backend` e/ou `frontend-vite`. O build context é o diretório onde está o `docker-compose.yml`; esse diretório precisa conter também `backend/` e `frontend-vite/`. Siga a seção **2.1 Verificar estrutura na VPS** acima: confira com `ls -d backend frontend-vite` e, se faltar, use clone completo ou envie de novo essas pastas (por SCP ou painel de arquivos) para a mesma pasta do `Dockerfile` e do `docker-compose.yml`.
- **Build falha dentro de `frontend-vite` (npm/erro de código):** aí a pasta existe; confira se `npm run build` funciona localmente (dependências em `frontend-vite/package.json`).
- **App não conecta no banco:** o `docker-compose.yml` já define `EXTERNAL_DATABASE_URL` com host `db`. Se tiver alterado usuário/senha no `.env`, conferir se estão corretos e se o container `db` está healthy (`docker compose ps`).
- **Porta 5000 em uso:** trocar `APP_PORT` no `.env` (ex.: 8080) e liberar essa porta no firewall.
- **Permissão em `docker-entrypoint.sh`:** na VPS, se o script não for executável: `chmod +x docker-entrypoint.sh` e rodar `docker compose up -d --build` de novo.

---

## Documentação relacionada

- `DOCKER_AApanel.md`: deploy com aaPanel (Compose no painel ou manual) e proxy Nginx.
- `DEPLOY.md`: deploy **sem** Docker (Node + PostgreSQL + systemd + Nginx no host); use apenas se não for usar containers.

Seguindo os passos 1 a 4 você sobe a aplicação na VPS em Docker; o passo 5 e o aaPanel são opcionais para domínio e HTTPS.
