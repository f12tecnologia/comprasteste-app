# Guia de Deploy - Sistema de Controle de Solicitações

Este guia fornece instruções completas para configurar a aplicação localmente e implantá-la em um VPS com PostgreSQL.

## 📋 Índice

1. [Configuração Local](#configuração-local)
2. [Pré-requisitos](#pré-requisitos)
3. [Instalação Local](#instalação-local)
4. [Deploy em VPS](#deploy-em-vps)
5. [Configuração de Segurança](#configuração-de-segurança)
6. [Otimizações de Produção](#otimizações-de-produção)
7. [Manutenção e Troubleshooting](#manutenção-e-troubleshooting)

---

## 🖥️ Configuração Local

### Pré-requisitos

- **Node.js 18+** instalado
- **PostgreSQL 12+** instalado e rodando
- **npm** (vem com Node)
- **Git** (opcional, para clonar o repositório)

### Instalação Local

#### Passo 1: Clonar/Baixar o Projeto

```bash
# Se usar Git
git clone <url-do-repositorio>
cd Compras-app

# Ou navegue até a pasta do projeto
cd Compras-app
```

#### Passo 2: Instalar dependências

```bash
npm install
cd backend && npm install && cd ..
cd frontend-vite && npm install && cd ..
```

Copie `env.example` para `.env` e configure as variáveis.

#### Passo 3: Configurar Variáveis de Ambiente

Edite o arquivo `.env` criado e configure:

```env
# Banco de Dados PostgreSQL Local
EXTERNAL_DATABASE_URL=postgresql://postgres:sua_senha@localhost:5432/compras_db

# Chave secreta (já gerada automaticamente)
SESSION_SECRET=sua-chave-secreta-gerada

# Ambiente
ENVIRONMENT=development
```

**⚠️ IMPORTANTE:** Substitua `sua_senha` pela senha real do seu PostgreSQL.

#### Passo 4: Criar o Banco de Dados

```bash
# Conecte-se ao PostgreSQL
psql -U postgres

# Crie o banco de dados
CREATE DATABASE compras_db;

# Saia do psql
\q
```

Ou use o comando direto:

```bash
createdb -U postgres compras_db
```

#### Passo 5: Criar tabelas e dados iniciais

```bash
npm run create-schema
npm run init-db
```

Isso cria as tabelas e insere dados iniciais (roles, departamentos, categorias, usuário admin).

**Credenciais padrão do admin:** usuário `admin`, senha `admin123`. Altere após o primeiro login.

#### Passo 6: Build e executar a aplicação

```bash
npm run build
npm start
```

A aplicação estará disponível em: **http://localhost:5000**

---

## 🚀 Deploy em VPS

### Pré-requisitos do VPS

- **Ubuntu 20.04+** ou **Debian 11+** (recomendado)
- Acesso root ou usuário com sudo
- PostgreSQL instalado localmente no VPS
- Node.js 18+ instalado
- Nginx (opcional, mas recomendado como reverse proxy)

### Passo 1: Preparar o Servidor

#### 1.1 Atualizar o Sistema

```bash
sudo apt update
sudo apt upgrade -y
```

#### 1.2 Instalar Dependências do Sistema

```bash
sudo apt install -y nodejs npm postgresql postgresql-contrib nginx git
```
(Se a versão do Node for antiga, use o NodeSource: https://nodejs.org/)

#### 1.3 Configurar PostgreSQL

```bash
# Acessar PostgreSQL
sudo -u postgres psql

# Criar banco de dados
CREATE DATABASE compras_db;

# Criar usuário para a aplicação (recomendado)
CREATE USER compras_user WITH PASSWORD 'senha_forte_aqui';
GRANT ALL PRIVILEGES ON DATABASE compras_db TO compras_user;
ALTER DATABASE compras_db OWNER TO compras_user;

# Sair
\q
```

**⚠️ IMPORTANTE:** Use uma senha forte para o usuário do banco de dados!

#### 1.4 Configurar Firewall (UFW)

```bash
# Permitir SSH
sudo ufw allow 22/tcp

# Permitir HTTP e HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Ativar firewall
sudo ufw enable
```

### Passo 2: Deploy da Aplicação

#### 2.1 Criar Diretório da Aplicação

```bash
sudo mkdir -p /opt/compras-app
sudo chown $USER:$USER /opt/compras-app
cd /opt/compras-app
```

#### 2.2 Fazer Upload dos Arquivos

**Opção A: Usando Git**
```bash
git clone <url-do-repositorio> .
```

**Opção B: Usando SCP (do seu computador local)**
```bash
scp -r /caminho/local/Compras-app/* usuario@vps:/opt/compras-app/
```

**Opção C: Usando SFTP ou cliente FTP**

#### 2.3 Instalar Dependências Node

```bash
npm install
cd backend && npm install && cd ..
cd frontend-vite && npm install && cd ..
npm run build
```

#### 2.5 Configurar Variáveis de Ambiente

```bash
# Copiar arquivo de exemplo
cp env.example .env

# Editar arquivo .env
nano .env
```

Configure o arquivo `.env`:

```env
# Banco de Dados PostgreSQL (use o usuário criado)
EXTERNAL_DATABASE_URL=postgresql://compras_user:senha_forte_aqui@localhost:5432/compras_db

# Gerar chave secreta forte: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
SESSION_SECRET=chave-secreta-forte-gerada

# Ambiente de produção
ENVIRONMENT=production

# Configurações opcionais de produção
PORT=5000
WORKERS=4
DB_POOL_SIZE=20
DB_MAX_OVERFLOW=40
LOG_LEVEL=warning
```

**⚠️ IMPORTANTE:**
- Use uma senha forte para o banco de dados
- Gere uma chave secreta única e segura
- Não compartilhe o arquivo `.env` publicamente

#### 2.6 Inicializar o Banco de Dados

```bash
npm run create-schema && npm run init-db
```

#### 2.7 Testar a Aplicação

```bash
npm start
```

Acesse `http://seu-vps-ip:5000` para verificar se está funcionando. Pressione `Ctrl+C` para parar.

### Passo 3: Configurar como Serviço Systemd

#### 3.1 Criar Arquivo de Serviço

```bash
sudo nano /etc/systemd/system/compras-app.service
```

Cole o conteúdo do arquivo `systemd_service.example`, ajustando os caminhos:

```ini
[Unit]
Description=Compras App - Sistema de Controle de Solicitações
After=network.target postgresql.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/opt/compras-app
EnvironmentFile=/opt/compras-app/.env
ExecStart=/usr/bin/node backend/server.js
ExecReload=/bin/kill -s HUP $MAINPID
Restart=always
RestartSec=10

# Segurança
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/compras-app

# Limites de recursos
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
```

**⚠️ IMPORTANTE:** Ajuste o usuário (`User=www-data`) se necessário.

#### 3.2 Configurar Permissões

```bash
# Dar permissão ao usuário do serviço
sudo chown -R www-data:www-data /opt/compras-app
sudo chmod 640 /opt/compras-app/.env
```

#### 3.3 Ativar e Iniciar o Serviço

```bash
sudo systemctl daemon-reload
sudo systemctl enable compras-app
sudo systemctl start compras-app
sudo systemctl status compras-app
```

### Passo 4: Configurar Nginx como Reverse Proxy

#### 4.1 Criar Configuração do Nginx

```bash
sudo nano /etc/nginx/sites-available/compras-app
```

Cole o conteúdo do arquivo `nginx.conf.example`, ajustando o domínio:

```nginx
upstream compras_app {
    server 127.0.0.1:5000;
    keepalive 32;
}

server {
    listen 80;
    server_name seu-dominio.com www.seu-dominio.com;

    client_max_body_size 50M;

    location / {
        proxy_pass http://compras_app;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    location /static {
        alias /opt/compras-app/frontend/static;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}
```

#### 4.2 Ativar Site

```bash
sudo ln -s /etc/nginx/sites-available/compras-app /etc/nginx/sites-enabled/
sudo nginx -t  # Testar configuração
sudo systemctl reload nginx
```

### Passo 5: Configurar SSL (HTTPS) - Recomendado

#### 5.1 Instalar Certbot

```bash
sudo apt install certbot python3-certbot-nginx
```

#### 5.2 Obter Certificado SSL

```bash
sudo certbot --nginx -d seu-dominio.com -d www.seu-dominio.com
```

O Certbot irá:
- Obter o certificado SSL
- Configurar automaticamente o Nginx para HTTPS
- Configurar renovação automática

#### 5.3 Verificar Renovação Automática

```bash
sudo certbot renew --dry-run
```

---

## 🔒 Configuração de Segurança

### 1. Segurança do Banco de Dados

#### Restringir Acesso do PostgreSQL

Edite `/etc/postgresql/*/main/pg_hba.conf`:

```
# Permitir apenas conexões locais
host    compras_db    compras_user    127.0.0.1/32    md5
```

Reinicie o PostgreSQL:

```bash
sudo systemctl restart postgresql
```

#### Firewall do PostgreSQL

O PostgreSQL por padrão escuta apenas em `127.0.0.1` (localhost), o que é seguro. Não exponha a porta 5432 publicamente.

### 2. Segurança da Aplicação

#### Arquivo .env

```bash
# Proteger arquivo .env
chmod 600 /opt/compras-app/.env
chown www-data:www-data /opt/compras-app/.env
```

#### Atualizar Senha do Admin

Após o primeiro login, **SEMPRE** altere a senha do usuário admin:

Use o script Node (se disponível): `node backend/scripts/recreate-admin.js`  
Ou altere diretamente pela interface web após fazer login.

### 3. Segurança do Sistema

#### Atualizações Regulares

```bash
sudo apt update && sudo apt upgrade -y
```

#### Logs e Monitoramento

Monitore os logs regularmente:

```bash
# Logs da aplicação
sudo journalctl -u compras-app -f

# Logs do Nginx
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

---

## ⚡ Otimizações de Produção

### 1. Configurações do Gunicorn

Ajuste o número de workers no arquivo `.env`:

```env
GUNICORN_WORKERS=4  # Recomendado: 2-4 x número de CPUs
```

### 2. Configurações do Banco de Dados

Ajuste o pool de conexões no arquivo `.env`:

```env
DB_POOL_SIZE=20
DB_MAX_OVERFLOW=40
```

### 3. Cache e Performance

- O Nginx já está configurado para cache de arquivos estáticos
- Considere usar Redis para cache de sessões (opcional)

### 4. Backup do Banco de Dados

Crie um script de backup automático:

```bash
sudo nano /opt/compras-app/backup_db.sh
```

```bash
#!/bin/bash
BACKUP_DIR="/opt/backups/compras-app"
DATE=$(date +%Y%m%d_%H%M%S)
mkdir -p $BACKUP_DIR

pg_dump -U compras_user compras_db > $BACKUP_DIR/backup_$DATE.sql
gzip $BACKUP_DIR/backup_$DATE.sql

# Manter apenas últimos 7 dias
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +7 -delete
```

Tornar executável e agendar:

```bash
chmod +x /opt/compras-app/backup_db.sh
crontab -e
```

Adicione (backup diário às 2h da manhã):

```
0 2 * * * /opt/compras-app/backup_db.sh
```

---

## 🔧 Manutenção e Troubleshooting

### Comandos Úteis

#### Verificar Status do Serviço

```bash
sudo systemctl status compras-app
```

#### Reiniciar Aplicação

```bash
sudo systemctl restart compras-app
```

#### Ver Logs em Tempo Real

```bash
sudo journalctl -u compras-app -f
```

#### Verificar Conexão com Banco

```bash
psql -U compras_user -d compras_db -h localhost
```

#### Testar Configuração do Nginx

```bash
sudo nginx -t
```

### Problemas Comuns

#### 1. Aplicação não inicia

- Verifique os logs: `sudo journalctl -u compras-app -n 50`
- Verifique se o arquivo `.env` está configurado corretamente
- Verifique se o PostgreSQL está rodando: `sudo systemctl status postgresql`

#### 2. Erro de conexão com banco

- Verifique as credenciais no arquivo `.env`
- Teste a conexão: `psql -U compras_user -d compras_db`
- Verifique se o PostgreSQL está escutando: `sudo netstat -tlnp | grep 5432`

#### 3. Erro 502 Bad Gateway

- Verifique se a aplicação está rodando: `sudo systemctl status compras-app`
- Verifique os logs do Nginx: `sudo tail -f /var/log/nginx/error.log`
- Verifique se a porta 5000 está correta no `nginx.conf`

#### 4. Performance lenta

- Aumente o número de workers do Gunicorn
- Aumente o pool de conexões do banco
- Verifique o uso de recursos: `htop` ou `top`

### Atualizar Aplicação

```bash
cd /opt/compras-app
source venv/bin/activate

# Fazer backup do banco primeiro!
/opt/compras-app/backup_db.sh

# Atualizar código (se usar Git)
git pull

# Atualizar dependências
npm install
cd backend && npm install && cd ..
cd frontend-vite && npm install && npm run build && cd ..

# Reiniciar aplicação
sudo systemctl restart compras-app
```

---

## 📞 Suporte

Para problemas ou dúvidas:
1. Verifique os logs da aplicação
2. Verifique os logs do Nginx
3. Verifique os logs do PostgreSQL
4. Consulte a documentação do Express/Node e PostgreSQL

---

## ✅ Checklist de Deploy

- [ ] PostgreSQL instalado e configurado
- [ ] Banco de dados criado
- [ ] Usuário do banco criado com senha forte
- [ ] Aplicação instalada em `/opt/compras-app`
- [ ] Ambiente virtual criado e dependências instaladas
- [ ] Arquivo `.env` configurado com credenciais corretas
- [ ] Banco de dados inicializado (`npm run create-schema` e `npm run init-db`)
- [ ] Serviço systemd criado e ativado
- [ ] Nginx configurado como reverse proxy
- [ ] SSL/HTTPS configurado (recomendado)
- [ ] Firewall configurado
- [ ] Backup automático configurado
- [ ] Senha do admin alterada
- [ ] Testes realizados e aplicação funcionando

---

**Última atualização:** Dezembro 2024
