
"""
Script para recriar o usuário admin com permissões totais
Execute: python recreate_admin.py
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from main import User, get_password_hash

# Conectar ao banco de dados
SQLALCHEMY_DATABASE_URL = "sqlite:///./solicitations.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

db = SessionLocal()

try:
    # Remover usuário admin existente
    admin_user = db.query(User).filter(User.username == "admin").first()
    if admin_user:
        db.delete(admin_user)
        db.commit()
        print("✓ Usuário admin antigo removido")
    
    # Criar novo usuário admin
    new_admin = User(
        username="admin",
        email="admin@empresa.com",
        full_name="Administrador Sistema",
        password_hash=get_password_hash("admin123"),
        role="admin",
        department="",
        is_active=True
    )
    db.add(new_admin)
    db.commit()
    
    print("\n" + "="*50)
    print("✓ Usuário ADMIN recriado com sucesso!")
    print("="*50)
    print(f"Usuário: admin")
    print(f"Senha: admin123")
    print(f"Email: admin@empresa.com")
    print(f"Role: admin (permissões totais)")
    print(f"Status: Ativo")
    print("="*50)
    
except Exception as e:
    db.rollback()
    print(f"✗ Erro ao recriar usuário admin: {e}")
finally:
    db.close()
