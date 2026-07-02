#!/bin/bash
# Script de Backup do Banco de Dados PostgreSQL
# Uso: ./backup_db.sh

# Carregar variáveis de ambiente
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

# Configurações
BACKUP_DIR="${BACKUP_DIR:-/opt/backups/compras-app}"
DATE=$(date +%Y%m%d_%H%M%S)
RETENTION_DAYS="${RETENTION_DAYS:-7}"

# Extrair informações do banco da URL
# Formato: postgresql://usuario:senha@host:porta/nome_do_banco
DB_URL="${EXTERNAL_DATABASE_URL}"

if [ -z "$DB_URL" ]; then
    echo "ERRO: EXTERNAL_DATABASE_URL não configurada"
    exit 1
fi

# Criar diretório de backup se não existir
mkdir -p "$BACKUP_DIR"

# Nome do arquivo de backup
BACKUP_FILE="$BACKUP_DIR/backup_$DATE.sql"

echo "Iniciando backup do banco de dados..."
echo "Destino: $BACKUP_FILE"

# Fazer backup usando pg_dump
# Extrair componentes da URL
DB_NAME=$(echo $DB_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
DB_USER=$(echo $DB_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
DB_PASS=$(echo $DB_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
DB_HOST=$(echo $DB_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
DB_PORT=$(echo $DB_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')

# Exportar senha para pg_dump
export PGPASSWORD="$DB_PASS"

# Executar backup
if pg_dump -h "$DB_HOST" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" > "$BACKUP_FILE" 2>/dev/null; then
    # Comprimir backup
    gzip "$BACKUP_FILE"
    BACKUP_FILE="${BACKUP_FILE}.gz"
    
    # Obter tamanho do arquivo
    SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    
    echo "✓ Backup concluído com sucesso!"
    echo "  Arquivo: $BACKUP_FILE"
    echo "  Tamanho: $SIZE"
    
    # Remover backups antigos
    echo "Removendo backups com mais de $RETENTION_DAYS dias..."
    find "$BACKUP_DIR" -name "backup_*.sql.gz" -mtime +$RETENTION_DAYS -delete
    echo "✓ Limpeza concluída"
    
    exit 0
else
    echo "✗ Erro ao fazer backup"
    rm -f "$BACKUP_FILE"
    exit 1
fi
