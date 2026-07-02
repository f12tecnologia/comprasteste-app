"""
Script de Migração: SQLite para PostgreSQL
Migra todos os dados do banco SQLite local para o PostgreSQL externo
"""
import os
import sqlite3
from sqlalchemy import create_engine, text, inspect

EXTERNAL_DATABASE_URL = os.getenv("EXTERNAL_DATABASE_URL")

if not EXTERNAL_DATABASE_URL:
    print("EXTERNAL_DATABASE_URL não configurada")
    exit(1)

pg_engine = create_engine(
    EXTERNAL_DATABASE_URL,
    pool_size=5,
    max_overflow=10,
    pool_pre_ping=True,
    isolation_level="AUTOCOMMIT"
)

sqlite_conn = sqlite3.connect("solicitations.db")
sqlite_conn.row_factory = sqlite3.Row
sqlite_cursor = sqlite_conn.cursor()

BOOLEAN_COLUMNS = [
    'is_active', 'is_read', 'more_info_requested', 'is_urgent',
    'requires_quotes', 'is_approved', 'is_selected'
]

TABLES_ORDER = [
    "users",
    "departments", 
    "categories",
    "roles",
    "role_definitions",
    "system_settings",
    "suppliers",
    "item_templates",
    "layout_settings",
    "solicitations",
    "solicitation_items",
    "solicitation_attachments",
    "quotations",
    "approvals",
    "item_suppliers",
    "budgets",
    "budget_items",
    "budget_item_suppliers",
    "purchase_requests",
    "solicitation_history",
    "notifications",
]

def get_sqlite_tables():
    """Lista todas as tabelas do SQLite"""
    sqlite_cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    return [row[0] for row in sqlite_cursor.fetchall()]

def get_table_columns(table_name):
    """Obtém colunas de uma tabela SQLite"""
    sqlite_cursor.execute(f"PRAGMA table_info({table_name})")
    return [row[1] for row in sqlite_cursor.fetchall()]

def get_table_data(table_name):
    """Obtém todos os dados de uma tabela"""
    sqlite_cursor.execute(f"SELECT * FROM {table_name}")
    return sqlite_cursor.fetchall()

def create_postgres_tables():
    """Cria as tabelas no PostgreSQL usando o schema do main.py"""
    import main
    main.Base.metadata.create_all(bind=pg_engine)
    print("Tabelas criadas no PostgreSQL")

def get_postgres_tables():
    """Lista tabelas existentes no PostgreSQL"""
    inspector = inspect(pg_engine)
    return inspector.get_table_names()

def get_postgres_columns(table_name):
    """Obtém informações das colunas de uma tabela PostgreSQL"""
    inspector = inspect(pg_engine)
    columns = inspector.get_columns(table_name)
    return {col['name']: str(col['type']) for col in columns}

def clear_postgres_table(table_name):
    """Limpa uma tabela específica do PostgreSQL"""
    try:
        with pg_engine.connect() as conn:
            conn.execute(text(f"TRUNCATE TABLE {table_name} CASCADE"))
            print(f"  Limpou: {table_name}")
            return True
    except Exception as e:
        print(f"  Erro ao limpar {table_name}: {str(e)[:50]}")
        return False

def convert_value(value, col_name, pg_col_type):
    """Converte valores do SQLite para PostgreSQL"""
    if value is None or value == '':
        return None
    
    if col_name in BOOLEAN_COLUMNS or 'BOOLEAN' in pg_col_type.upper():
        if isinstance(value, int):
            return True if value == 1 else False
        if isinstance(value, str):
            return value.lower() in ('1', 'true', 'yes')
        return bool(value)
    
    return value

def migrate_table(table_name, pg_tables):
    """Migra uma tabela do SQLite para PostgreSQL"""
    if table_name not in pg_tables:
        print(f"  {table_name}: não existe no PostgreSQL (ignorando)")
        return 0
        
    columns = get_table_columns(table_name)
    data = get_table_data(table_name)
    
    if not data:
        print(f"  {table_name}: 0 registros (vazia)")
        return 0
    
    pg_col_info = get_postgres_columns(table_name)
    pg_columns = list(pg_col_info.keys())
    
    common_columns = [col for col in columns if col in pg_columns]
    
    if not common_columns:
        print(f"  {table_name}: nenhuma coluna em comum")
        return 0
    
    cols_str = ", ".join(common_columns)
    placeholders = ", ".join([f":{col}" for col in common_columns])
    
    insert_sql = f"INSERT INTO {table_name} ({cols_str}) VALUES ({placeholders}) ON CONFLICT DO NOTHING"
    
    success_count = 0
    with pg_engine.connect() as conn:
        for row in data:
            full_row = dict(zip(columns, row))
            row_dict = {}
            
            for col in common_columns:
                value = full_row.get(col)
                pg_type = pg_col_info.get(col, '')
                row_dict[col] = convert_value(value, col, pg_type)
            
            try:
                conn.execute(text(insert_sql), row_dict)
                success_count += 1
            except Exception as e:
                print(f"    Erro em {table_name}: {str(e)[:80]}")
    
    print(f"  {table_name}: {success_count}/{len(data)} registros migrados")
    return success_count

def reset_sequences():
    """Reseta as sequences do PostgreSQL para o valor correto"""
    with pg_engine.connect() as conn:
        for table in TABLES_ORDER:
            try:
                result = conn.execute(text(f"SELECT MAX(id) FROM {table}"))
                max_id = result.scalar()
                if max_id:
                    conn.execute(text(f"SELECT setval('{table}_id_seq', {max_id}, true)"))
                    print(f"  {table}_id_seq → {max_id}")
            except Exception:
                pass

def test_connection():
    """Testa a conexão com o PostgreSQL"""
    try:
        with pg_engine.connect() as conn:
            result = conn.execute(text("SELECT version()"))
            version = result.scalar()
            print(f"PostgreSQL: {version[:60]}...")
            return True
    except Exception as e:
        print(f"Erro ao conectar: {e}")
        return False

def main():
    print("=" * 60)
    print("MIGRAÇÃO SQLite → PostgreSQL")
    print("=" * 60)
    
    print("\n1. Testando conexão com PostgreSQL...")
    if not test_connection():
        return
    
    print("\n2. Criando tabelas no PostgreSQL...")
    create_postgres_tables()
    
    pg_tables = get_postgres_tables()
    print(f"   Tabelas no PostgreSQL: {len(pg_tables)}")
    
    sqlite_tables = get_sqlite_tables()
    print(f"   Tabelas no SQLite: {len(sqlite_tables)}")
    
    print("\n3. Limpando dados existentes no PostgreSQL...")
    for table in reversed(TABLES_ORDER):
        if table in pg_tables:
            clear_postgres_table(table)
    
    print("\n4. Migrando dados...")
    total_records = 0
    
    for table in TABLES_ORDER:
        if table in sqlite_tables:
            total_records += migrate_table(table, pg_tables)
    
    print("\n5. Resetando sequences...")
    reset_sequences()
    
    print("\n" + "=" * 60)
    print(f"MIGRAÇÃO CONCLUÍDA! Total: {total_records} registros")
    print("=" * 60)

if __name__ == "__main__":
    main()
