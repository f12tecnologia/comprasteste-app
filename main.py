"""
Sistema de Controle de Solicitações
Arquitetura: FastAPI + SQLAlchemy + JWT Auth + Role-based Permissions
"""
import os
from openai import OpenAI

# Nota: O código de teste da OpenAI foi removido.
# Se você precisar usar a API da OpenAI, adicione OPENAI_API_KEY nos Secrets do Replit
# e descomente o código abaixo:
#
# api_key = os.environ.get("OPENAI_API_KEY")
# if api_key:
#     client = OpenAI(api_key=api_key)
#     # seu código aqui
# else:
#     print("Aviso: OPENAI_API_KEY não configurada")


from fastapi import FastAPI, Depends, HTTPException, Request, Form, Header, File, UploadFile, Query
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse, StreamingResponse
from io import BytesIO
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.units import cm
from sqlalchemy.orm import Session
from sqlalchemy import create_engine, Column, Integer, String, Text, DECIMAL, Boolean, DateTime, ForeignKey, Date, func, or_
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship, joinedload
from jose import JWTError, jwt
from datetime import datetime, timedelta, date
from typing import Optional, List
from pydantic import BaseModel
from decimal import Decimal
import uvicorn
import os
import bcrypt
import json
import re
import xml.etree.ElementTree as ET

SECRET_KEY = os.getenv("SESSION_SECRET")
if not SECRET_KEY:
    raise ValueError("SESSION_SECRET environment variable must be set")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 1440  # 24 horas

EXTERNAL_DATABASE_URL = os.getenv("EXTERNAL_DATABASE_URL")
if not EXTERNAL_DATABASE_URL:
    EXTERNAL_DATABASE_URL = os.getenv("DATABASE_URL")

if not EXTERNAL_DATABASE_URL:
    # Tenta construir a partir das variáveis individuais do PG
    pg_user = os.getenv("PGUSER")
    pg_password = os.getenv("PGPASSWORD")
    pg_host = os.getenv("PGHOST")
    pg_port = os.getenv("PGPORT", "5432")
    pg_db = os.getenv("PGDATABASE")
    
    if pg_user and pg_password and pg_host and pg_db:
        EXTERNAL_DATABASE_URL = f"postgresql://{pg_user}:{pg_password}@{pg_host}:{pg_port}/{pg_db}"

if not EXTERNAL_DATABASE_URL:
    # Se ainda não tiver, não lança erro agora, espera o startup
    print("Aviso: DATABASE_URL não configurada. O sistema tentará conectar durante o startup.")
    SQLALCHEMY_DATABASE_URL = "postgresql://localhost/fallback" # Placeholder
else:
    SQLALCHEMY_DATABASE_URL = EXTERNAL_DATABASE_URL

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    pool_size=10,
    max_overflow=20,
    pool_pre_ping=True
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# Desabilitar logs desnecessários do Uvicorn
import logging
logging.getLogger("uvicorn.access").setLevel(logging.WARNING)

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    full_name = Column(String(100), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)
    department = Column(String(50), default="")
    managed_category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    managed_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

    solicitations = relationship("Solicitation", back_populates="requester", foreign_keys="Solicitation.requester_id")
    approvals = relationship("Approval", back_populates="approver")
    managed_category = relationship("Category", foreign_keys=[managed_category_id])
    managed_department = relationship("Department", foreign_keys=[managed_department_id])

class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)
    budget_limit = Column(DECIMAL(12, 2), default=50000)
    created_at = Column(DateTime, default=func.now())

    solicitations = relationship("Solicitation", back_populates="department", foreign_keys="Solicitation.department_id")
    responsible_solicitations = relationship("Solicitation", back_populates="responsible_department", foreign_keys="Solicitation.responsible_department_id")

class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    description = Column(Text)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

    solicitations = relationship("Solicitation", back_populates="category_obj")

class Destination(Base):
    __tablename__ = "destinations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    description = Column(Text)
    city_id = Column(Integer, ForeignKey("cities.id"), nullable=True)
    company_id = Column(Integer, ForeignKey("companies.id"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

    solicitations = relationship("Solicitation", back_populates="destination_obj")
    city = relationship("City", back_populates="destinations")
    company = relationship("Company", backref="destinations")

class City(Base):
    __tablename__ = "cities"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    uf = Column(String(2), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

    destinations = relationship("Destination", back_populates="city")
    companies = relationship("Company", back_populates="city")

class Company(Base):
    __tablename__ = "companies"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    cnpj = Column(String(20))
    city_id = Column(Integer, ForeignKey("cities.id"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

    city = relationship("City", back_populates="companies")

class Solicitation(Base):
    __tablename__ = "solicitations"

    id = Column(Integer, primary_key=True, index=True)
    requester_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    responsible_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    destination_id = Column(Integer, ForeignKey("destinations.id"), nullable=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(50), nullable=False)
    priority = Column(String(20), default="media")
    total_value = Column(DECIMAL(12, 2), nullable=False)
    expected_delivery = Column(Date)
    justification = Column(Text, nullable=False)
    observations = Column(Text)
    status = Column(String(50), default="pendente")
    current_approval_level = Column(Integer, default=1)
    current_stage = Column(String(30), default="responsible")
    additional_info = Column(Text)
    product_link = Column(String(500))
    technical_specs = Column(Text)
    required_quantity = Column(Integer)
    desired_delivery_date = Column(Date)
    reviewed_by = Column(Integer, ForeignKey("users.id"))
    reviewed_at = Column(DateTime)
    more_info_requested = Column(Boolean, default=False)
    more_info_notes = Column(Text)
    scheduled_release_date = Column(Date)
    final_approved_value = Column(DECIMAL(12, 2))
    release_notes = Column(Text)
    payment_type = Column(String(20))  # dinheiro, boleto, pix, faturado
    payment_confirmed_at = Column(DateTime)
    payment_confirmed_by = Column(Integer, ForeignKey("users.id"))
    selected_quotation_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    requester = relationship("User", back_populates="solicitations", foreign_keys=[requester_id])
    department = relationship("Department", back_populates="solicitations", foreign_keys=[department_id])
    responsible_department = relationship("Department", back_populates="responsible_solicitations", foreign_keys=[responsible_department_id])
    category_obj = relationship("Category", back_populates="solicitations")
    destination_obj = relationship("Destination", back_populates="solicitations")
    items = relationship("SolicitationItem", back_populates="solicitation", cascade="all, delete-orphan")
    approvals = relationship("Approval", back_populates="solicitation")
    attachments = relationship("SolicitationAttachment", back_populates="solicitation", cascade="all, delete-orphan")

class SolicitationItem(Base):
    __tablename__ = "solicitation_items"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id"), nullable=False)
    item_name = Column(String(200), nullable=False)
    description = Column(Text)
    quantity = Column(Integer, nullable=False)
    unit_price = Column(DECIMAL(10, 2), nullable=False)
    supplier = Column(String(100))
    created_at = Column(DateTime, default=func.now())

    solicitation = relationship("Solicitation", back_populates="items")

class Approval(Base):
    __tablename__ = "approvals"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id", ondelete="CASCADE"), nullable=False)
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(20), nullable=False)
    comments = Column(Text)
    approved_value = Column(DECIMAL(12, 2))
    approval_level = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=func.now())

    solicitation = relationship("Solicitation", back_populates="approvals")
    approver = relationship("User", back_populates="approvals")


class ApprovalRule(Base):
    """Regras de aprovação dinâmicas baseadas em valor"""
    __tablename__ = "approval_rules"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    description = Column(Text)
    approval_level = Column(Integer, nullable=False)  # Nível onde a regra se aplica (4 ou 5)
    min_value = Column(DECIMAL(12, 2), nullable=False, default=0)  # Valor mínimo para aplicar regra
    max_value = Column(DECIMAL(12, 2))  # Valor máximo (null = sem limite)
    required_approvers = Column(Integer, nullable=False, default=1)  # Número de aprovadores necessários
    category_id = Column(Integer, ForeignKey("categories.id"))  # Regra específica por categoria (opcional)
    department_id = Column(Integer, ForeignKey("departments.id"))  # Regra específica por departamento (opcional)
    priority_order = Column(Integer, default=0)  # Ordem de aplicação das regras
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
    
    category = relationship("Category")
    department = relationship("Department")


class ItemTemplate(Base):
    __tablename__ = "item_templates"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    external_code = Column(String(100), nullable=True, index=True)
    description = Column(Text)
    category = Column(String(50), nullable=False)
    default_price = Column(DECIMAL(10, 2))
    default_supplier = Column(Integer, ForeignKey("suppliers.id"))
    department_id = Column(Integer, ForeignKey("departments.id"))
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

    suppliers = relationship("ItemSupplier", back_populates="item", cascade="all, delete-orphan")
    default_supplier_obj = relationship("Supplier", foreign_keys=[default_supplier])
    department = relationship("Department")
    stock = relationship("ItemStock", back_populates="item", uselist=False, cascade="all, delete-orphan")

class ItemSupplier(Base):
    __tablename__ = "item_suppliers"

    id = Column(Integer, primary_key=True, index=True)
    item_id = Column(Integer, ForeignKey("item_templates.id"), nullable=False)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    price = Column(DECIMAL(10, 2), nullable=False)
    is_preferred = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())

    item = relationship("ItemTemplate", back_populates="suppliers")
    supplier = relationship("Supplier")

class ItemStock(Base):
    __tablename__ = "item_stock"

    id = Column(Integer, primary_key=True, index=True)
    item_id = Column(Integer, ForeignKey("item_templates.id", ondelete="CASCADE"), nullable=False, unique=True)
    quantity_available = Column(DECIMAL(14, 3), nullable=False, default=0)
    last_entry_quantity = Column(DECIMAL(14, 3), nullable=False, default=0)
    last_entry_source = Column(String(50), nullable=True)
    last_entry_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    item = relationship("ItemTemplate", back_populates="stock")

class InternalInventory(Base):
    __tablename__ = "internal_inventory"

    id = Column(Integer, primary_key=True, index=True)
    source_item_id = Column(Integer, ForeignKey("item_templates.id"), nullable=False, unique=True)
    tool_name = Column(String(200), nullable=False)
    category = Column(String(100), nullable=False, default="Uso Interno")
    conservation_state = Column(String(20), nullable=False, default="BOM")
    warehouse_location = Column(String(200), nullable=False)
    status = Column(String(20), nullable=False, default="DISPONIVEL")  # DISPONIVEL, EMPRESTADO, MANUTENCAO, INATIVO
    qr_code = Column(String(255), unique=True, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    source_item = relationship("ItemTemplate")
    loans = relationship("ToolLoan", back_populates="inventory_item")
    movement_logs = relationship("ToolMovementLog", back_populates="inventory_item")

class ToolLoan(Base):
    __tablename__ = "tool_loans"

    id = Column(Integer, primary_key=True, index=True)
    inventory_id = Column(Integer, ForeignKey("internal_inventory.id"), nullable=False)
    employee_identifier = Column(String(100), nullable=False)
    checkout_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    checkin_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    checkout_at = Column(DateTime, nullable=False, default=func.now())
    expected_checkin_at = Column(DateTime, nullable=False)
    checkin_at = Column(DateTime, nullable=True)
    checkout_state = Column(String(20), nullable=False)
    checkin_state = Column(String(20), nullable=True)
    status = Column(String(30), nullable=False, default="EMPRESTADO")  # EMPRESTADO, DEVOLVIDO, ATRASADO, DEVOLVIDO_COM_RESSALVA
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    inventory_item = relationship("InternalInventory", back_populates="loans")
    checkout_by_user = relationship("User", foreign_keys=[checkout_by_user_id])
    checkin_by_user = relationship("User", foreign_keys=[checkin_by_user_id])

class ToolMovementLog(Base):
    __tablename__ = "tool_movement_logs"

    id = Column(Integer, primary_key=True, index=True)
    inventory_id = Column(Integer, ForeignKey("internal_inventory.id"), nullable=False)
    loan_id = Column(Integer, ForeignKey("tool_loans.id"), nullable=True)
    movement_type = Column(String(30), nullable=False)  # CHECKOUT, CHECKIN, STATUS_CHANGE, SYNC
    actor_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    employee_identifier = Column(String(100), nullable=True)
    previous_status = Column(String(20), nullable=True)
    new_status = Column(String(20), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=func.now())

    inventory_item = relationship("InternalInventory", back_populates="movement_logs")
    loan = relationship("ToolLoan")
    actor = relationship("User")

class ToolMaintenanceHistory(Base):
    __tablename__ = "tool_maintenance_history"

    id = Column(Integer, primary_key=True, index=True)
    inventory_id = Column(Integer, ForeignKey("internal_inventory.id"), nullable=False)
    maintenance_type = Column(String(50), nullable=False, default="corretiva")
    description = Column(Text, nullable=False)
    opened_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    started_at = Column(DateTime, default=func.now())
    finished_at = Column(DateTime, nullable=True)
    status = Column(String(20), nullable=False, default="ABERTA")  # ABERTA, CONCLUIDA

    inventory_item = relationship("InternalInventory")
    opened_by_user = relationship("User")

class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False)
    name = Column(String(100), nullable=False)
    description = Column(Text)
    approval_level = Column(Integer)
    is_active = Column(Boolean, default=True)
    can_approve = Column(Boolean, default=False)
    can_request = Column(Boolean, default=True)
    can_view_items = Column(Boolean, default=False)
    can_manage_items = Column(Boolean, default=False)
    can_edit_solicitation_data = Column(Boolean, default=False)
    can_view_all_solicitations = Column(Boolean, default=False)
    can_view_values = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

class RoleDefinition(Base):
    __tablename__ = "role_definitions"

    id = Column(Integer, primary_key=True, index=True)
    role_key = Column(String(50), unique=True, nullable=False)
    role_name = Column(String(100), nullable=False)
    description = Column(Text)
    permissions = Column(Text)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

class LayoutSettings(Base):
    __tablename__ = "layout_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    theme_color = Column(String(20), default="purple")
    theme_mode = Column(String(10), default="light")
    sidebar_color = Column(String(20), default="light")
    font_size = Column(String(20), default="medium")
    compact_mode = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

class SystemSettings(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True)
    system_name = Column(String(255), default="Sistema de Solicitações")
    company_name = Column(String(255))
    approval_timeout_days = Column(Integer, default=7)
    auto_escalation = Column(Boolean, default=True)
    email_notifications = Column(Boolean, default=True)
    primary_color = Column(String(20), default="#6366f1")
    secondary_color = Column(String(20), default="#8b5cf6")
    hide_watermark = Column(Boolean, default=False)
    company_logo_path = Column(String(500))
    company_logo_data = Column(Text)
    level1_limit = Column(DECIMAL(12, 2), default=5000)
    level2_limit = Column(DECIMAL(12, 2), default=20000)
    level3_limit = Column(DECIMAL(12, 2), default=50000)
    min_quotations = Column(Integer, default=3)
    allow_level3_financial_access = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

class CategoryRouting(Base):
    """Mapeamento de categorias para departamentos responsáveis (auto-atribuição)"""
    __tablename__ = "category_routings"

    id = Column(Integer, primary_key=True, index=True)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    category = relationship("Category")
    department = relationship("Department")

class PaymentReceipt(Base):
    """Comprovantes de pagamento anexados pelo Nível 5"""
    __tablename__ = "payment_receipts"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id"), nullable=False)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50))
    file_size = Column(Integer)
    payment_date = Column(Date)
    payment_amount = Column(DECIMAL(12, 2))
    transaction_number = Column(String(100))
    payment_method = Column(String(50))
    notes = Column(Text)
    created_at = Column(DateTime, default=func.now())

    solicitation = relationship("Solicitation", backref="payment_receipts")
    uploader = relationship("User")

class SolicitationComment(Base):
    """Comentários e chat dentro da solicitação"""
    __tablename__ = "solicitation_comments"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    is_internal = Column(Boolean, default=False)
    parent_id = Column(Integer, ForeignKey("solicitation_comments.id"), nullable=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    solicitation = relationship("Solicitation", backref="comments")
    user = relationship("User")
    replies = relationship("SolicitationComment", backref="parent", remote_side=[id])

class TaskPool(Base):
    """Pool de tarefas para distribuição de trabalho"""
    __tablename__ = "task_pool"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id"), nullable=False)
    approval_level = Column(Integer, nullable=False)  # Nível do pool (2 ou 3)
    assigned_to = Column(Integer, ForeignKey("users.id"), nullable=True)  # Usuário que pegou a tarefa
    assigned_at = Column(DateTime, nullable=True)
    status = Column(String(20), default="available")  # available, assigned, completed, returned
    priority = Column(Integer, default=0)  # 0=normal, 1=high, 2=urgent
    notes = Column(Text)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    solicitation = relationship("Solicitation", backref="task_pool_entries")
    assignee = relationship("User")

class SLAConfiguration(Base):
    """Configuração de SLA por etapa do workflow"""
    __tablename__ = "sla_configurations"

    id = Column(Integer, primary_key=True, index=True)
    stage = Column(String(50), nullable=False, unique=True)  # draft, manager_review, quotation, etc.
    stage_name = Column(String(100), nullable=False)
    max_hours = Column(Integer, nullable=False, default=24)
    warning_hours = Column(Integer, nullable=False, default=12)  # Alerta amarelo
    critical_hours = Column(Integer, nullable=False, default=20)  # Alerta vermelho
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

class SLAAlert(Base):
    """Registro de alertas de SLA gerados"""
    __tablename__ = "sla_alerts"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id"), nullable=False)
    stage = Column(String(50), nullable=False)
    alert_type = Column(String(20), nullable=False)  # warning, critical, breached
    triggered_at = Column(DateTime, default=func.now())
    acknowledged = Column(Boolean, default=False)
    acknowledged_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    acknowledged_at = Column(DateTime, nullable=True)

    solicitation = relationship("Solicitation", backref="sla_alerts")
    acknowledger = relationship("User")

class Supplier(Base):
    __tablename__ = "suppliers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    cnpj = Column(String(18), unique=True)
    email = Column(String(255))
    phone = Column(String(20))
    address = Column(Text)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())

    quotations = relationship("Quotation", back_populates="supplier")

class Quotation(Base):
    __tablename__ = "quotations"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id", ondelete="CASCADE"), nullable=False)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    total_amount = Column(DECIMAL(15, 2), nullable=False)
    validity_date = Column(Date)
    status = Column(String(50), default="active")
    notes = Column(Text)
    created_at = Column(DateTime, default=func.now())

    solicitation = relationship("Solicitation", backref="quotations")
    supplier = relationship("Supplier", back_populates="quotations")
    items = relationship("QuotationItem", back_populates="quotation", cascade="all, delete-orphan")


class QuotationItem(Base):
    """Itens de uma cotação"""
    __tablename__ = "quotation_items"
    
    id = Column(Integer, primary_key=True, index=True)
    quotation_id = Column(Integer, ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False)
    item_name = Column(String(200), nullable=False)
    description = Column(Text)
    quantity = Column(Integer, nullable=False, default=1)
    unit_price = Column(DECIMAL(12, 2), nullable=False, default=0)
    unit = Column(String(50), default="unidade")
    subtotal = Column(DECIMAL(12, 2), nullable=False, default=0)
    order_index = Column(Integer, default=0)
    
    quotation = relationship("Quotation", back_populates="items")


class QuotationTemplate(Base):
    """Template de cotação reutilizável"""
    __tablename__ = "quotation_templates"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    description = Column(Text)
    category_id = Column(Integer, ForeignKey("categories.id"))
    default_supplier_id = Column(Integer, ForeignKey("suppliers.id"))
    default_validity_days = Column(Integer, default=30)
    is_active = Column(Boolean, default=True)
    created_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
    
    category = relationship("Category")
    default_supplier = relationship("Supplier")
    creator = relationship("User")
    items = relationship("QuotationTemplateItem", back_populates="template", cascade="all, delete-orphan")


class QuotationTemplateItem(Base):
    """Item de template de cotação"""
    __tablename__ = "quotation_template_items"
    
    id = Column(Integer, primary_key=True, index=True)
    template_id = Column(Integer, ForeignKey("quotation_templates.id", ondelete="CASCADE"), nullable=False)
    item_name = Column(String(200), nullable=False)
    description = Column(Text)
    default_quantity = Column(Integer, default=1)
    default_unit_price = Column(DECIMAL(12, 2), default=0)
    unit = Column(String(50), default="unidade")
    order_index = Column(Integer, default=0)
    
    template = relationship("QuotationTemplate", back_populates="items")


class Budget(Base):
    __tablename__ = "budgets"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id", ondelete="CASCADE"), nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String(50), default="draft")  # draft, submitted, approved, rejected
    total_amount = Column(DECIMAL(15, 2), default=0)
    notes = Column(Text)
    attached_quotation = Column(Text)  # Cotação anexada (texto)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    solicitation = relationship("Solicitation", backref="budgets")
    creator = relationship("User")
    items = relationship("BudgetItem", back_populates="budget", cascade="all, delete-orphan")

class BudgetItem(Base):
    __tablename__ = "budget_items"

    id = Column(Integer, primary_key=True, index=True)
    budget_id = Column(Integer, ForeignKey("budgets.id", ondelete="CASCADE"), nullable=False)
    item_name = Column(String(255), nullable=False)
    description = Column(Text)
    quantity = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=func.now())

    budget = relationship("Budget", back_populates="items")
    supplier_prices = relationship("BudgetItemSupplier", back_populates="budget_item", cascade="all, delete-orphan")

class BudgetItemSupplier(Base):
    __tablename__ = "budget_item_suppliers"

    id = Column(Integer, primary_key=True, index=True)
    budget_item_id = Column(Integer, ForeignKey("budget_items.id", ondelete="CASCADE"), nullable=False)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    unit_price = Column(DECIMAL(12, 2), nullable=False)
    total_price = Column(DECIMAL(12, 2), nullable=False)
    is_selected = Column(Boolean, default=False)
    notes = Column(Text)
    created_at = Column(DateTime, default=func.now())

    budget_item = relationship("BudgetItem", back_populates="supplier_prices")
    supplier = relationship("Supplier")

class PurchaseRequest(Base):
    __tablename__ = "purchase_requests"

    id = Column(Integer, primary_key=True, index=True)
    request_number = Column(String(20), unique=True, nullable=False)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id", ondelete="SET NULL"))
    title = Column(String(255), nullable=False)
    description = Column(Text)
    requester_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    total_amount = Column(DECIMAL(15, 2), default=0)
    status = Column(String(50), default="draft")
    priority = Column(String(20), default="medium")
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    requester = relationship("User", foreign_keys=[requester_id])
    department = relationship("Department")
    solicitation = relationship("Solicitation", backref="purchase_request")

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id", ondelete="CASCADE"), nullable=False)
    notification_type = Column(String(50), nullable=False)  # new_solicitation, approval, rejection, escalation
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())

    user = relationship("User", backref="notifications")
    solicitation = relationship("Solicitation", backref="notifications")

class SolicitationAttachment(Base):
    __tablename__ = "solicitation_attachments"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id", ondelete="CASCADE"), nullable=False)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    file_type = Column(String(20), nullable=False)  # image, link
    file_name = Column(String(255))
    file_path = Column(Text)  # Alterado para Text para suportar imagens Base64
    url = Column(String(500))
    description = Column(Text)
    created_at = Column(DateTime, default=func.now())

    solicitation = relationship("Solicitation", back_populates="attachments")
    user = relationship("User")

class SolicitationHistory(Base):
    __tablename__ = "solicitation_history"

    id = Column(Integer, primary_key=True, index=True)
    solicitation_id = Column(Integer, ForeignKey("solicitations.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(50), nullable=False)  # created, approved, rejected, escalated, commented
    description = Column(Text, nullable=False)
    approval_level = Column(Integer)
    created_at = Column(DateTime, default=func.now())

    solicitation = relationship("Solicitation", backref="history")
    user = relationship("User", backref="history_actions")

Base.metadata.create_all(bind=engine)

def run_migrations():
    from sqlalchemy import inspect, text
    inspector = inspect(engine)
    
    with engine.connect() as conn:
        if 'categories' not in inspector.get_table_names():
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS categories (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name VARCHAR(100) UNIQUE NOT NULL,
                    description TEXT,
                    is_active BOOLEAN DEFAULT 1,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """))
            conn.execute(text("INSERT OR IGNORE INTO categories (name, description) VALUES ('Material de Escritório', 'Materiais de escritório em geral')"))
            conn.execute(text("INSERT OR IGNORE INTO categories (name, description) VALUES ('Equipamentos', 'Equipamentos e dispositivos')"))
            conn.execute(text("INSERT OR IGNORE INTO categories (name, description) VALUES ('Software', 'Licenças e softwares')"))
            conn.execute(text("INSERT OR IGNORE INTO categories (name, description) VALUES ('Serviços', 'Serviços terceirizados')"))
            conn.execute(text("INSERT OR IGNORE INTO categories (name, description) VALUES ('Outros', 'Outros itens')"))
            conn.commit()
        
        columns = [col['name'] for col in inspector.get_columns('solicitations')]
        
        if 'responsible_department_id' not in columns:
            conn.execute(text("ALTER TABLE solicitations ADD COLUMN responsible_department_id INTEGER REFERENCES departments(id)"))
            conn.commit()
        
        if 'category_id' not in columns:
            conn.execute(text("ALTER TABLE solicitations ADD COLUMN category_id INTEGER REFERENCES categories(id)"))
            conn.commit()
        
        if 'current_stage' not in columns:
            conn.execute(text("ALTER TABLE solicitations ADD COLUMN current_stage VARCHAR(30) DEFAULT 'responsible'"))
            conn.commit()
        
        user_columns = [col['name'] for col in inspector.get_columns('users')]
        if 'managed_category_id' not in user_columns:
            conn.execute(text("ALTER TABLE users ADD COLUMN managed_category_id INTEGER REFERENCES categories(id)"))
            conn.commit()
        
        if 'payment_type' not in columns:
            conn.execute(text("ALTER TABLE solicitations ADD COLUMN payment_type VARCHAR(20)"))
            conn.commit()
        
        if 'payment_confirmed_at' not in columns:
            conn.execute(text("ALTER TABLE solicitations ADD COLUMN payment_confirmed_at TIMESTAMP"))
            conn.commit()
        
        if 'payment_confirmed_by' not in columns:
            conn.execute(text("ALTER TABLE solicitations ADD COLUMN payment_confirmed_by INTEGER REFERENCES users(id)"))
            conn.commit()
        
        if 'roles' in inspector.get_table_names():
            conn.execute(text("UPDATE roles SET can_view_all_solicitations = true WHERE code = 'perfil3' AND can_view_all_solicitations = false"))
            conn.commit()
        
        # Migrar tabela approvals para nova estrutura
        if 'approvals' in inspector.get_table_names():
            approval_columns = [col['name'] for col in inspector.get_columns('approvals')]
            
            # Adicionar coluna approval_level se não existir (banco antigo usa 'level')
            if 'approval_level' not in approval_columns:
                conn.execute(text("ALTER TABLE approvals ADD COLUMN approval_level INTEGER"))
                # Copiar valores de 'level' para 'approval_level' se 'level' existe
                if 'level' in approval_columns:
                    conn.execute(text("UPDATE approvals SET approval_level = level WHERE approval_level IS NULL"))
                conn.commit()
            
            # Adicionar coluna action se não existir (banco antigo usa 'status')
            if 'action' not in approval_columns:
                conn.execute(text("ALTER TABLE approvals ADD COLUMN action VARCHAR(20)"))
                # Copiar valores de 'status' para 'action' se 'status' existe
                if 'status' in approval_columns:
                    conn.execute(text("UPDATE approvals SET action = status WHERE action IS NULL"))
                conn.commit()
            
            # Adicionar coluna approved_value se não existir
            if 'approved_value' not in approval_columns:
                conn.execute(text("ALTER TABLE approvals ADD COLUMN approved_value DECIMAL(12,2)"))
                conn.commit()
        
        # Migrar tabela solicitation_attachments para nova estrutura
        if 'solicitation_attachments' in inspector.get_table_names():
            attach_columns = [col['name'] for col in inspector.get_columns('solicitation_attachments')]
            
            # Adicionar colunas do modelo ORM se não existirem
            if 'file_type' not in attach_columns:
                conn.execute(text("ALTER TABLE solicitation_attachments ADD COLUMN file_type VARCHAR(20) DEFAULT 'image'"))
                conn.commit()
            
            if 'file_name' not in attach_columns:
                conn.execute(text("ALTER TABLE solicitation_attachments ADD COLUMN file_name VARCHAR(255)"))
                # Copiar de filename ou original_filename se existir
                if 'filename' in attach_columns:
                    conn.execute(text("UPDATE solicitation_attachments SET file_name = filename WHERE file_name IS NULL"))
                elif 'original_filename' in attach_columns:
                    conn.execute(text("UPDATE solicitation_attachments SET file_name = original_filename WHERE file_name IS NULL"))
                conn.commit()
            
            if 'url' not in attach_columns:
                conn.execute(text("ALTER TABLE solicitation_attachments ADD COLUMN url VARCHAR(500)"))
                conn.commit()
            
            if 'description' not in attach_columns:
                conn.execute(text("ALTER TABLE solicitation_attachments ADD COLUMN description TEXT"))
                conn.commit()
        
        # Adicionar coluna selected_quotation_id para armazenar a cotação selecionada
        if 'selected_quotation_id' not in columns:
            conn.execute(text("ALTER TABLE solicitations ADD COLUMN selected_quotation_id INTEGER"))
            conn.commit()
        
        # Criar tabela destinations se não existir
        if 'destinations' not in inspector.get_table_names():
            conn.execute(text("""
                CREATE TABLE destinations (
                    id SERIAL PRIMARY KEY,
                    name VARCHAR(100) NOT NULL,
                    description TEXT,
                    is_active BOOLEAN DEFAULT true,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """))
            conn.commit()
        
        # Adicionar coluna destination_id na tabela solicitations
        if 'destination_id' not in columns:
            conn.execute(text("ALTER TABLE solicitations ADD COLUMN destination_id INTEGER REFERENCES destinations(id)"))
            conn.commit()
        
        # Corrigir tipo da coluna file_path para TEXT (para suportar dados base64 grandes)
        if 'solicitation_attachments' in inspector.get_table_names():
            attach_cols = inspector.get_columns('solicitation_attachments')
            file_path_col = next((c for c in attach_cols if c['name'] == 'file_path'), None)
            if file_path_col and 'VARCHAR' in str(file_path_col.get('type', '')).upper():
                conn.execute(text("ALTER TABLE solicitation_attachments ALTER COLUMN file_path TYPE TEXT"))
                conn.commit()
        
        # Adicionar coluna company_logo_data para armazenar logo em base64
        if 'system_settings' in inspector.get_table_names():
            settings_cols = [col['name'] for col in inspector.get_columns('system_settings')]
            if 'company_logo_data' not in settings_cols:
                conn.execute(text("ALTER TABLE system_settings ADD COLUMN company_logo_data TEXT"))
                conn.commit()
            if 'allow_level3_financial_access' not in settings_cols:
                conn.execute(text("ALTER TABLE system_settings ADD COLUMN allow_level3_financial_access BOOLEAN DEFAULT false"))
                conn.commit()

        # Adicionar código externo para itens importados por XML
        if 'item_templates' in inspector.get_table_names():
            item_template_cols = [col['name'] for col in inspector.get_columns('item_templates')]
            if 'external_code' not in item_template_cols:
                conn.execute(text("ALTER TABLE item_templates ADD COLUMN external_code VARCHAR(100)"))
                conn.commit()

        # Adicionar modo de tema por usuário
        if 'layout_settings' in inspector.get_table_names():
            layout_cols = [col['name'] for col in inspector.get_columns('layout_settings')]
            if 'theme_mode' not in layout_cols:
                conn.execute(text("ALTER TABLE layout_settings ADD COLUMN theme_mode VARCHAR(10) DEFAULT 'light'"))
                conn.commit()

        # Criar tabela cities se não existir
        if 'cities' not in inspector.get_table_names():
            conn.execute(text("""
                CREATE TABLE cities (
                    id SERIAL PRIMARY KEY,
                    name VARCHAR(100) NOT NULL,
                    uf VARCHAR(2) NOT NULL,
                    is_active BOOLEAN DEFAULT true,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """))
            conn.commit()
            print("Tabela 'cities' criada com sucesso.")

        # Criar tabela companies se não existir
        if 'companies' not in inspector.get_table_names():
            conn.execute(text("""
                CREATE TABLE companies (
                    id SERIAL PRIMARY KEY,
                    name VARCHAR(200) NOT NULL,
                    cnpj VARCHAR(20),
                    city_id INTEGER REFERENCES cities(id),
                    is_active BOOLEAN DEFAULT true,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """))
            conn.commit()
            print("Tabela 'companies' criada com sucesso.")

        # Adicionar colunas city_id e company_id na tabela destinations
        if 'destinations' in inspector.get_table_names():
            dest_columns = [col['name'] for col in inspector.get_columns('destinations')]
            if 'city_id' not in dest_columns:
                conn.execute(text("ALTER TABLE destinations ADD COLUMN city_id INTEGER REFERENCES cities(id)"))
                conn.commit()
                print("Coluna 'city_id' adicionada à tabela 'destinations'.")
            if 'company_id' not in dest_columns:
                conn.execute(text("ALTER TABLE destinations ADD COLUMN company_id INTEGER REFERENCES companies(id)"))
                conn.commit()
                print("Coluna 'company_id' adicionada à tabela 'destinations'.")

run_migrations()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))

def get_password_hash(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def authenticate_user(db: Session, username: str, password: str):
    user = db.query(User).filter(User.username == username).first()
    if not user or not verify_password(password, user.password_hash):
        return False
    return user

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def get_current_user(token: str, db: Session):
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise HTTPException(status_code=401, detail="Token inválido")

        user = db.query(User).filter(User.username == username).first()
        if user is None:
            raise HTTPException(status_code=401, detail="Usuário não encontrado")

        if not user.is_active:
            raise HTTPException(status_code=401, detail="Usuário inativo")

        return user
    except JWTError as e:
        print(f"Erro JWT: {e}")
        raise HTTPException(status_code=401, detail="Token inválido")
    except Exception as e:
        print(f"Erro ao validar token: {e}")
        raise HTTPException(status_code=401, detail="Erro de autenticação")

def get_user_permissions(user, db: Session):
    # SEMPRE verificar perfil0 e admin PRIMEIRO - eles têm acesso total SEMPRE
    # perfil0 é o perfil administrativo com nível 0
    if user.role in ["admin", "perfil0"]:
        return {
            "can_approve": True,
            "can_request": True,
            "can_view_items": True,
            "can_manage_items": True,
            "can_edit_solicitation_data": True,
            "can_view_all_solicitations": True,
            "can_view_values": True,
            "can_edit_solicitations": True,
            "can_delete_solicitations": True,
            "approval_level": 0,
            "is_admin": True
        }

    # Buscar pelo code ou pelo name do role
    role_data = db.query(Role).filter(
        (Role.code == user.role) | (Role.name == user.role)
    ).first()

    # Verificar se é admin por approval_level ou por código
    # Códigos de admin: "admin", "perfil0", "Administrador"
    is_admin = (
        role_data and role_data.approval_level == 0
    ) or user.role in ["admin", "perfil0", "Administrador"]

    # Nível 0 ou códigos de admin têm todas as permissões - SEMPRE
    if is_admin:
        return {
            "can_approve": True,
            "can_request": True,
            "can_view_items": True,
            "can_manage_items": True,
            "can_edit_solicitation_data": True,
            "can_view_all_solicitations": True,
            "can_view_values": True,
            "can_edit_solicitations": True,
            "can_delete_solicitations": True,
            "approval_level": 0,
            "is_admin": True
        }

    if not role_data:
        return {
            "can_approve": False,
            "can_request": False,
            "can_view_items": False,
            "can_manage_items": False,
            "can_edit_solicitation_data": False,
            "can_view_all_solicitations": False,
            "can_view_values": False,
            "approval_level": None,
            "is_admin": False
        }

    return {
        "can_approve": role_data.can_approve,
        "can_request": role_data.can_request,
        "can_view_items": role_data.can_view_items,
        "can_manage_items": role_data.can_manage_items,
        "can_edit_solicitation_data": role_data.can_edit_solicitation_data,
        "can_view_all_solicitations": role_data.can_view_all_solicitations,
        "can_view_values": role_data.can_view_values if role_data.can_view_values is not None else True,
        "approval_level": role_data.approval_level,
        "is_admin": False
    }

def normalize_text(value: Optional[str]) -> str:
    if value is None:
        return ""
    return value.strip().lower()

def is_internal_use_category(value: Optional[str]) -> bool:
    normalized = normalize_text(value)
    return normalized in {"uso interno", "uso_interno", "interno"}

def validate_tool_condition(value: str) -> str:
    valid_states = {"NOVO", "BOM", "REGULAR", "RUIM"}
    parsed = (value or "").strip().upper()
    if parsed not in valid_states:
        raise HTTPException(status_code=400, detail=f"Estado de conservação inválido. Use: {', '.join(sorted(valid_states))}")
    return parsed

def validate_inventory_status(value: str) -> str:
    valid_statuses = {"DISPONIVEL", "EMPRESTADO", "MANUTENCAO", "INATIVO"}
    parsed = (value or "").strip().upper()
    if parsed not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Status inválido. Use: {', '.join(sorted(valid_statuses))}")
    return parsed

def can_manage_tool_loans(current_user: User, permissions: dict) -> bool:
    if permissions.get("is_admin", False):
        return True
    if permissions.get("can_manage_items", False):
        return True
    return current_user.role in ["perfil2", "perfil3"]

def can_checkout_tools(current_user: User, permissions: dict) -> bool:
    if can_manage_tool_loans(current_user, permissions):
        return True
    return permissions.get("can_request", False)

def get_authenticated_user_and_permissions(authorization: str, db: Session):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    return current_user, permissions

def can_access_financial_module(current_user: User, permissions: dict, db: Session) -> bool:
    if permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']:
        return True
    if permissions.get("approval_level") == 5:
        return True
    if permissions.get("approval_level") == 3:
        settings = db.query(SystemSettings).first()
        return bool(settings and settings.allow_level3_financial_access)
    return False

def parse_decimal_safe(value, default=Decimal("0")) -> Decimal:
    if value is None:
        return default
    if isinstance(value, Decimal):
        return value
    value_str = str(value).strip().replace(",", ".")
    if not value_str:
        return default
    try:
        return Decimal(value_str)
    except Exception:
        return default

def extract_nfe_items_from_xml(xml_content: bytes):
    try:
        root = ET.fromstring(xml_content)
    except ET.ParseError as exc:
        raise HTTPException(status_code=400, detail=f"XML inválido: {str(exc)}")

    det_nodes = [node for node in root.iter() if node.tag.endswith("det")]
    if not det_nodes:
        raise HTTPException(status_code=400, detail="Nenhum item <det> encontrado no XML NFe")

    parsed_items = []
    for det in det_nodes:
        prod_node = next((child for child in det if child.tag.endswith("prod")), None)
        if prod_node is None:
            continue

        prod_data = {re.sub(r"^\{.*\}", "", child.tag): (child.text or "").strip() for child in list(prod_node)}
        name = prod_data.get("xProd", "")
        if not name:
            continue

        parsed_items.append({
            "external_code": prod_data.get("cProd") or None,
            "name": name,
            "ncm": prod_data.get("NCM") or None,
            "unit": prod_data.get("uCom") or None,
            "quantity": parse_decimal_safe(prod_data.get("qCom"), Decimal("0")),
            "unit_price": parse_decimal_safe(prod_data.get("vUnCom"), Decimal("0")),
            "total_price": parse_decimal_safe(prod_data.get("vProd"), Decimal("0")),
            "cfop": prod_data.get("CFOP") or None
        })

    if not parsed_items:
        raise HTTPException(status_code=400, detail="Nenhum item de produto válido foi encontrado no XML")
    return parsed_items

class SolicitationItemCreate(BaseModel):
    item_name: str
    description: Optional[str] = None
    quantity: int
    unit_price: Decimal
    supplier: Optional[str] = None

class SolicitationCreate(BaseModel):
    title: str
    description: str
    category: str
    priority: str = "media"
    expected_delivery: Optional[date] = None
    justification: str
    observations: Optional[str] = None
    destination_id: Optional[int] = None
    items: Optional[List[SolicitationItemCreate]] = []

class ApprovalCreate(BaseModel):
    action: str
    comments: Optional[str] = None
    approved_value: Optional[Decimal] = None
    scheduled_release_date: Optional[date] = None
    final_approved_value: Optional[Decimal] = None
    release_notes: Optional[str] = None

class FinancialScheduleCreate(BaseModel):
    scheduled_release_date: date
    final_approved_value: Decimal
    release_notes: Optional[str] = None

class PaymentConfirmation(BaseModel):
    payment_type: str  # dinheiro, boleto, pix, faturado
    notes: Optional[str] = None
    document_data: Optional[str] = None  # Base64 encoded document
    document_name: Optional[str] = None

class UserCreate(BaseModel):
    username: str
    email: Optional[str] = None
    full_name: Optional[str] = None
    password: str
    role: str
    department: Optional[str] = None
    managed_category_id: Optional[int] = None

class UserUpdate(BaseModel):
    email: Optional[str] = None
    full_name: Optional[str] = None
    role: Optional[str] = None
    department: Optional[str] = None
    is_active: Optional[bool] = None
    managed_category_id: Optional[int] = None

class ProfileUpdate(BaseModel):
    email: Optional[str] = None
    full_name: Optional[str] = None

class PasswordChange(BaseModel):
    current_password: str
    new_password: str

class DepartmentCreate(BaseModel):
    name: str
    budget_limit: Decimal

class DepartmentUpdate(BaseModel):
    name: Optional[str] = None
    budget_limit: Optional[Decimal] = None

class ItemSupplierCreate(BaseModel):
    supplier_id: int
    price: Decimal
    is_preferred: bool = False

class ItemTemplateCreate(BaseModel):
    item_name: str
    external_code: Optional[str] = None
    description: Optional[str] = None
    category: str
    estimated_price: Optional[Decimal] = None
    default_supplier: Optional[int] = None
    department_id: int
    is_active: bool = True
    suppliers: Optional[List[ItemSupplierCreate]] = []

class ItemTemplateUpdate(BaseModel):
    item_name: Optional[str] = None
    external_code: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    estimated_price: Optional[Decimal] = None
    default_supplier: Optional[int] = None
    department_id: Optional[int] = None
    is_active: Optional[bool] = None
    suppliers: Optional[List[ItemSupplierCreate]] = None

class InternalInventoryCreate(BaseModel):
    source_item_id: int
    tool_name: str
    category: str
    conservation_state: str
    warehouse_location: str
    qr_code: Optional[str] = None
    is_active: bool = True

class InternalInventoryUpdate(BaseModel):
    tool_name: Optional[str] = None
    conservation_state: Optional[str] = None
    warehouse_location: Optional[str] = None
    status: Optional[str] = None
    qr_code: Optional[str] = None
    is_active: Optional[bool] = None

class ToolCheckoutRequest(BaseModel):
    inventory_id: Optional[int] = None
    qr_code: Optional[str] = None
    employee_identifier: str
    expected_checkin_at: datetime
    notes: Optional[str] = None

class ToolCheckinRequest(BaseModel):
    conservation_state: str
    notes: Optional[str] = None

class RoleFunctionCreate(BaseModel):
    code: str
    name: str
    description: Optional[str] = None
    approval_level: Optional[int] = None
    can_approve: bool = False
    can_request: bool = True
    can_view_items: bool = False
    can_manage_items: bool = False
    can_edit_solicitation_data: bool = False
    can_view_all_solicitations: bool = False
    can_view_values: bool = True
    is_active: bool = True

class RoleFunctionUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    approval_level: Optional[int] = None
    can_approve: Optional[bool] = None
    can_request: Optional[bool] = None
    can_view_items: Optional[bool] = None
    can_manage_items: Optional[bool] = None
    can_edit_solicitation_data: Optional[bool] = None
    can_view_all_solicitations: Optional[bool] = None
    can_view_values: Optional[bool] = None
    is_active: Optional[bool] = None

class RoleCreate(BaseModel):
    role_name: str
    display_name: str
    description: Optional[str] = None
    permissions: Optional[dict] = None
    is_active: bool = True

class RoleUpdate(BaseModel):
    role_name: Optional[str] = None
    display_name: Optional[str] = None
    description: Optional[str] = None
    permissions: Optional[dict] = None
    is_active: Optional[bool] = None

class LayoutSettingsUpdate(BaseModel):
    theme_color: Optional[str] = None
    theme_mode: Optional[str] = None
    sidebar_color: Optional[str] = None
    font_size: Optional[str] = None
    compact_mode: Optional[bool] = None

class SystemSettingsUpdate(BaseModel):
    system_name: Optional[str] = None
    company_name: Optional[str] = None
    approval_timeout_days: Optional[int] = None
    auto_escalation: Optional[bool] = None
    email_notifications: Optional[bool] = None
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    hide_watermark: Optional[bool] = None
    company_logo_path: Optional[str] = None
    company_logo_data: Optional[str] = None
    level1_limit: Optional[Decimal] = None
    level2_limit: Optional[Decimal] = None
    level3_limit: Optional[Decimal] = None
    min_quotations: Optional[int] = None
    allow_level3_financial_access: Optional[bool] = None

class SupplierCreate(BaseModel):
    name: str
    cnpj: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    is_active: bool = True

class SupplierUpdate(BaseModel):
    name: Optional[str] = None
    cnpj: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    is_active: Optional[bool] = None

class QuotationCreate(BaseModel):
    solicitation_id: int
    supplier_id: int
    total_amount: Decimal
    validity_date: Optional[date] = None
    notes: Optional[str] = None

class QuotationUpdate(BaseModel):
    total_amount: Optional[Decimal] = None
    validity_date: Optional[date] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class SolicitationReview(BaseModel):
    additional_info: Optional[str] = None
    product_link: Optional[str] = None
    technical_specs: Optional[str] = None
    required_quantity: Optional[int] = None
    desired_delivery_date: Optional[date] = None
    send_to_quotation: bool = False

class RequestMoreInfo(BaseModel):
    notes: str

class AttachmentCreate(BaseModel):
    file_type: str
    file_name: Optional[str] = None
    file_path: Optional[str] = None
    url: Optional[str] = None
    description: Optional[str] = None

class BudgetItemSupplierCreate(BaseModel):
    supplier_id: int
    unit_price: Decimal
    notes: Optional[str] = None

class BudgetItemCreate(BaseModel):
    item_name: str
    description: Optional[str] = None
    quantity: int
    suppliers: List[BudgetItemSupplierCreate]

class BudgetCreate(BaseModel):
    solicitation_id: int
    notes: Optional[str] = None
    attached_quotation: Optional[str] = None
    payment_type: Optional[str] = None  # dinheiro, boleto, pix, faturado
    items: List[BudgetItemCreate]

class BudgetUpdate(BaseModel):
    notes: Optional[str] = None
    attached_quotation: Optional[str] = None
    items: Optional[List[BudgetItemCreate]] = None

app = FastAPI(title="Sistema de Controle de Solicitações", version="1.0.0")

@app.on_event("startup")
async def startup_event():
    global engine, SessionLocal
    # Verifica a conexão no startup
    try:
        with engine.connect() as connection:
            print("Conectado ao PostgreSQL com sucesso no startup")
            # Cria as tabelas se necessário
            Base.metadata.create_all(bind=engine)
    except Exception as e:
        print(f"Erro ao conectar ao banco de dados no startup: {e}")
        # Se falhou, tenta reconfigurar o engine se o DATABASE_URL mudou (comum em deploys)
        new_url = os.getenv("DATABASE_URL") or os.getenv("EXTERNAL_DATABASE_URL")
        if new_url and new_url != SQLALCHEMY_DATABASE_URL:
            print("Tentando reconectar com nova DATABASE_URL...")
            engine = create_engine(new_url, pool_size=10, max_overflow=20, pool_pre_ping=True)
            SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
            Base.metadata.create_all(bind=engine)

@app.post("/api/solicitations/{solicitation_id}/review")
async def review_solicitation(
    solicitation_id: int,
    review_data: SolicitationReview,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Perfil 2 (Gestor) e Admin podem revisar
    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_gestor = current_user.role == 'perfil2' or permissions.get("approval_level") == 2
    if not is_gestor and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Perfil 2 (Gestor)")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Verificar se o gerente é do departamento destino (se não for admin)
    if not is_admin and is_gestor:
        is_manager_of_department = False
        if current_user.managed_department_id:
            is_manager_of_department = (solicitation.responsible_department_id == current_user.managed_department_id)
        else:
            user_department = db.query(Department).filter(
                Department.name == current_user.department
            ).first()
            if user_department:
                is_manager_of_department = (solicitation.responsible_department_id == user_department.id)
        
        if not is_manager_of_department:
            raise HTTPException(status_code=403, detail="Você não é gerente do departamento destino desta solicitação")

    # Atualizar informações adicionais
    if review_data.additional_info:
        solicitation.additional_info = review_data.additional_info

    if review_data.product_link:
        solicitation.product_link = review_data.product_link

    if review_data.technical_specs:
        solicitation.technical_specs = review_data.technical_specs

    if review_data.required_quantity:
        solicitation.required_quantity = review_data.required_quantity

    if review_data.desired_delivery_date:
        solicitation.desired_delivery_date = review_data.desired_delivery_date

    solicitation.reviewed_by = current_user.id
    solicitation.reviewed_at = datetime.now()

    # Se enviar para cotação, avançar para nível 3 (Compras)
    if review_data.send_to_quotation:
        solicitation.current_approval_level = 3
        solicitation.current_stage = "quotation"
        solicitation.status = "em_cotacao"
        
        # Adicionar ao pool de tarefas do nível 3
        priority = 2 if solicitation.priority == "urgent" else (1 if solicitation.priority == "high" else 0)
        add_to_task_pool(solicitation_id, 3, priority, db)

        # Registrar no histórico
        add_solicitation_history(
            db,
            solicitation_id,
            current_user.id,
            'reviewed',
            f'Solicitação revisada pelo Gestor e enviada para Compras (Nível 3)',
            3
        )

        # Notificar todos os stakeholders sobre envio para Compras
        notify_all_stakeholders(
            db,
            solicitation_id,
            'escalation',
            f'Solicitação #{solicitation_id} Enviada para Compras',
            f'{current_user.full_name} revisou a solicitação "{solicitation.title}" e enviou para o setor de Compras. Aguardando inserção de cotações.',
            actor_id=current_user.id,
            include_next_level=True,
            next_level=3
        )
    else:
        # Apenas salvou como rascunho
        add_solicitation_history(
            db,
            solicitation_id,
            current_user.id,
            'updated',
            f'Informações adicionais incluídas por {current_user.full_name}',
            solicitation.current_approval_level
        )

    db.commit()

    return {"message": "Revisão salva com sucesso" if not review_data.send_to_quotation else "Solicitação enviada para Compras"}

@app.get("/api/notifications")
async def get_notifications(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    notifications = db.query(Notification).filter(
        Notification.user_id == current_user.id
    ).order_by(Notification.created_at.desc()).limit(50).all()

    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "notification_type": n.notification_type,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat()
        }
        for n in notifications
    ]

@app.post("/api/notifications/{notification_id}/read")
async def mark_notification_as_read(
    notification_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id
    ).first()

    if notification:
        notification.is_read = True
        db.commit()

    return {"message": "Notificação marcada como lida"}

@app.post("/api/notifications/mark-all-read")
async def mark_all_notifications_as_read(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).update({"is_read": True})

    db.commit()

    return {"message": "Todas as notificações marcadas como lidas"}

@app.get("/api/notifications/unread-count")
async def get_unread_notifications_count(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    count = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).count()

    return {"count": count}

@app.get("/api/solicitations/{solicitation_id}/attachments")
async def get_solicitation_attachments(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    get_current_user(token, db)

    attachments = db.query(SolicitationAttachment).filter(
        SolicitationAttachment.solicitation_id == solicitation_id
    ).all()

    return [
        {
            "id": att.id,
            "file_type": att.file_type,
            "file_name": att.file_name,
            "file_path": att.file_path,
            "url": att.url,
            "description": att.description,
            "uploaded_by": att.user.full_name,
            "created_at": att.created_at.isoformat()
        }
        for att in attachments
    ]

@app.get("/api/attachments/{attachment_id}/download")
async def download_attachment(
    attachment_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    get_current_user(token, db)

    attachment = db.query(SolicitationAttachment).filter(
        SolicitationAttachment.id == attachment_id
    ).first()

    if not attachment:
        raise HTTPException(status_code=404, detail="Anexo não encontrado")

    if not attachment.file_path:
        raise HTTPException(status_code=404, detail="Arquivo não disponível")

    file_data = attachment.file_path
    file_name = attachment.file_name or "documento"

    if file_data.startswith('data:'):
        parts = file_data.split(',', 1)
        if len(parts) == 2:
            header, base64_data = parts
            import base64
            try:
                file_bytes = base64.b64decode(base64_data)
            except Exception:
                raise HTTPException(status_code=500, detail="Erro ao decodificar arquivo")
            
            media_type = "application/octet-stream"
            if 'image/png' in header:
                media_type = "image/png"
            elif 'image/jpeg' in header or 'image/jpg' in header:
                media_type = "image/jpeg"
            elif 'image/gif' in header:
                media_type = "image/gif"
            elif 'application/pdf' in header:
                media_type = "application/pdf"
            
            from fastapi.responses import Response
            return Response(
                content=file_bytes,
                media_type=media_type,
                headers={
                    "Content-Disposition": f'attachment; filename="{file_name}"'
                }
            )
    
    if file_data.startswith('http://') or file_data.startswith('https://'):
        from fastapi.responses import RedirectResponse
        return RedirectResponse(url=file_data)
    
    raise HTTPException(status_code=400, detail="Formato de arquivo não suportado")

@app.post("/api/solicitations/{solicitation_id}/attachments")
async def add_solicitation_attachment(
    solicitation_id: int,
    attachment_data: AttachmentCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    attachment = SolicitationAttachment(
        solicitation_id=solicitation_id,
        uploaded_by=current_user.id,
        file_type=attachment_data.file_type,
        file_name=attachment_data.file_name,
        file_path=attachment_data.file_path,
        url=attachment_data.url,
        description=attachment_data.description
    )

    db.add(attachment)
    db.commit()
    db.refresh(attachment)

    return {
        "id": attachment.id,
        "file_type": attachment.file_type,
        "file_name": attachment.file_name,
        "file_path": attachment.file_path,
        "url": attachment.url,
        "uploaded_by": current_user.full_name
    }

@app.delete("/api/solicitations/{solicitation_id}/attachments/{attachment_id}")
async def delete_solicitation_attachment(
    solicitation_id: int,
    attachment_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    get_current_user(token, db)

    attachment = db.query(SolicitationAttachment).filter(
        SolicitationAttachment.id == attachment_id,
        SolicitationAttachment.solicitation_id == solicitation_id
    ).first()

    if not attachment:
        raise HTTPException(status_code=404, detail="Anexo não encontrado")

    db.delete(attachment)
    db.commit()

    return {"message": "Anexo deletado com sucesso"}

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def add_cache_control_headers(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/static/") and request.url.path.endswith(".js"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response

app.mount("/static", StaticFiles(directory="frontend/static"), name="static")
templates = Jinja2Templates(directory="frontend/templates")

def init_database():
    db = SessionLocal()

    try:
        if db.query(User).first():
            db.close()
            return

        # Criar roles padrão primeiro - Nova estrutura de perfis
        default_roles = [
            # Perfil 0: Administrativo - Acesso total ao sistema
            Role(code="perfil0", name="Administrativo", description="Acesso total ao sistema - Nível 0",
                 approval_level=0, can_approve=True, can_request=True, can_view_items=True,
                 can_manage_items=True, can_edit_solicitation_data=True,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),

            # Perfil 1: Solicitante - Usuário básico que pode fazer solicitações
            Role(code="perfil1", name="Solicitante", description="Usuário com acesso básico - pode fazer solicitações para qualquer setor",
                 approval_level=None, can_approve=False, can_request=True, can_view_items=False,
                 can_manage_items=False, can_edit_solicitation_data=False,
                 can_view_all_solicitations=False, can_view_values=True, is_active=True),

            # Perfil 2: Gestor - Recebe do Perfil 1 e pode editar/adicionar informações
            Role(code="perfil2", name="Gestor", description="Recebe solicitações do Perfil 1, pode editar, adicionar informações, fotos e links",
                 approval_level=2, can_approve=False, can_request=True, can_view_items=True,
                 can_manage_items=False, can_edit_solicitation_data=True,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),

            # Perfil 3: Compras - Recebe do Perfil 2 e insere cotações
            Role(code="perfil3", name="Compras", description="Recebe solicitações do Gestor e insere cotações usando módulos de compras e produtos",
                 approval_level=3, can_approve=False, can_request=True, can_view_items=True,
                 can_manage_items=True, can_edit_solicitation_data=False,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),

            # Perfil 4: Gerência - Recebe solicitações cotadas e aprova/reprova/solicita mais informações
            Role(code="perfil4", name="Gerência", description="Recebe solicitações cotadas, pode aprovar, reprovar ou solicitar mais informações",
                 approval_level=4, can_approve=True, can_request=True, can_view_items=True,
                 can_manage_items=False, can_edit_solicitation_data=False,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),

            # Perfil 5: Financeiro - Recebe aprovações e gerencia agendamentos
            Role(code="perfil5", name="Financeiro", description="Recebe solicitações aprovadas pela Gerência e cria agenda de pagamentos",
                 approval_level=5, can_approve=True, can_request=True, can_view_items=True,
                 can_manage_items=False, can_edit_solicitation_data=True,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),

            # Manter admin para compatibilidade
            Role(code="admin", name="Administrador (Legacy)", description="Acesso total ao sistema - compatibilidade",
                 approval_level=0, can_approve=True, can_request=True, can_view_items=True,
                 can_manage_items=True, can_edit_solicitation_data=True,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),
        ]

        # Remover perfil0 se existir (não deve aparecer como nível de acesso gerenciável)
        perfil0_role = db.query(Role).filter(Role.code == "perfil0").first()
        if perfil0_role:
            db.delete(perfil0_role)
            db.commit()

        for role in default_roles:
            existing = db.query(Role).filter(Role.code == role.code).first()
            if not existing:
                db.add(role)

        db.commit()

        dept_names = ["TI", "RH", "Financeiro", "Marketing", "Operações"]
        budgets = [50000, 25000, 100000, 30000, 75000]

        for dept_name, budget in zip(dept_names, budgets):
            existing = db.query(Department).filter(Department.name == dept_name).first()
            if not existing:
                dept = Department(name=dept_name, budget_limit=budget)
                db.add(dept)

        db.commit()

        # Remover usuário admin existente se houver e recriar
        admin_user = db.query(User).filter(User.username == "admin").first()
        if admin_user:
            db.delete(admin_user)
            db.commit()

        # Criar novo usuário admin com permissões totais
        admin_user = User(
            username="admin",
            email="admin@empresa.com",
            full_name="Administrador Sistema",
            password_hash=get_password_hash("admin123"),
            role="admin",
            department="",
            is_active=True
        )
        db.add(admin_user)

        # Verificar e atualizar usuário suporte
        suporte_user = db.query(User).filter(User.email == "suporte@intelfoz.com.br").first()
        if suporte_user:
            suporte_user.role = "admin"
        else:
            suporte_user = User(
                username="suporte",
                email="suporte@intelfoz.com.br",
                full_name="Suporte Intelfoz",
                password_hash=get_password_hash("suporte123"),
                role="admin",
                department=""
            )
            db.add(suporte_user)

        # Atualizar todos os usuários com perfil 'perfil0' para garantir que tenham privilégios de admin
        perfil0_users = db.query(User).filter(User.role == "perfil0").all()
        for user in perfil0_users:
            # Garantir que usuários perfil0 não tenham restrições
            user.is_active = True
            print(f"Usuário {user.username} ({user.email}) configurado com perfil0 (privilégios de administrador)")

        # Outros usuários padrão com novos perfis
        default_users = [
            {
                "username": "solicitante",
                "email": "solicitante@empresa.com",
                "full_name": "Usuário Solicitante",
                "password": "solicitante123",
                "role": "perfil1",
                "department": "TI"
            },
            {
                "username": "gestor",
                "email": "gestor@empresa.com",
                "full_name": "Gestor de Solicitações",
                "password": "gestor123",
                "role": "perfil2",
                "department": "TI"
            },
            {
                "username": "compras",
                "email": "compras@empresa.com",
                "full_name": "Setor de Compras",
                "password": "compras123",
                "role": "perfil3",
                "department": "Compras"
            },
            {
                "username": "gerente",
                "email": "gerente@empresa.com",
                "full_name": "Gerente de Aprovações",
                "password": "gerente123",
                "role": "perfil4",
                "department": "TI"
            },
            {
                "username": "financeiro",
                "email": "financeiro@empresa.com",
                "full_name": "Analista Financeiro",
                "password": "financeiro123",
                "role": "perfil5",
                "department": "Financeiro"
            }
        ]

        for user_data in default_users:
            existing = db.query(User).filter(User.username == user_data["username"]).first()
            if not existing:
                user = User(
                    username=user_data["username"],
                    email=user_data["email"],
                    full_name=user_data["full_name"],
                    password_hash=get_password_hash(user_data["password"]),
                    role=user_data["role"],
                    department=user_data["department"]
                )
                db.add(user)

        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error initializing database: {e}")
    finally:
        db.close()

@app.get("/api/system-settings")
async def get_system_settings(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    settings = db.query(SystemSettings).first()

    if not settings:
        # Criar configurações padrão se não existirem
        settings = SystemSettings()
        db.add(settings)
        db.commit()
        db.refresh(settings)

    return {
        "id": settings.id,
        "system_name": settings.system_name,
        "company_name": settings.company_name,
        "approval_timeout_days": settings.approval_timeout_days,
        "auto_escalation": settings.auto_escalation,
        "email_notifications": settings.email_notifications,
        "primary_color": settings.primary_color,
        "secondary_color": settings.secondary_color,
        "hide_watermark": settings.hide_watermark,
        "company_logo_path": settings.company_logo_path,
        "company_logo_data": settings.company_logo_data,
        "level1_limit": float(settings.level1_limit) if settings.level1_limit else 5000,
        "level2_limit": float(settings.level2_limit) if settings.level2_limit else 20000,
        "level3_limit": float(settings.level3_limit) if settings.level3_limit else 50000,
        "min_quotations": settings.min_quotations,
        "allow_level3_financial_access": settings.allow_level3_financial_access,
        "updated_at": settings.updated_at.isoformat() if settings.updated_at else None
    }

@app.put("/api/system-settings")
async def update_system_settings(
    settings_data: SystemSettingsUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificar se é admin de múltiplas formas
    is_admin = (
        permissions.get("is_admin", False) or
        current_user.role in ['admin', 'perfil0', 'Administrador'] or
        permissions.get("approval_level") == 0
    )

    if not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito a administradores")

    # Validar tamanho da logo (máximo 2MB em base64)
    if settings_data.company_logo_data:
        logo_data = settings_data.company_logo_data
        logo_size = len(logo_data)
        max_logo_size = 2 * 1024 * 1024  # 2MB
        if logo_size > max_logo_size:
            raise HTTPException(status_code=400, detail="Logo muito grande. O tamanho máximo é 2MB")
        # Validar formato base64 de imagem (apenas tipos seguros)
        allowed_prefixes = ['data:image/png', 'data:image/jpeg', 'data:image/jpg', 'data:image/gif', 'data:image/webp']
        if not any(logo_data.startswith(prefix) for prefix in allowed_prefixes):
            raise HTTPException(status_code=400, detail="Formato de imagem inválido. Use PNG, JPG, GIF ou WebP")

    settings = db.query(SystemSettings).first()

    if not settings:
        settings = SystemSettings()
        db.add(settings)

    # Atualizar apenas os campos fornecidos
    update_data = settings_data.dict(exclude_unset=True)
    for key, value in update_data.items():
        if value is not None:  # Só atualizar se o valor não for None
            setattr(settings, key, value)

    settings.updated_at = datetime.now()
    db.commit()
    db.refresh(settings)

    return {
        "message": "Configurações salvas com sucesso",
        "settings": {
            "id": settings.id,
            "system_name": settings.system_name,
            "company_name": settings.company_name,
            "approval_timeout_days": settings.approval_timeout_days,
            "auto_escalation": settings.auto_escalation,
            "email_notifications": settings.email_notifications,
            "primary_color": settings.primary_color,
            "secondary_color": settings.secondary_color,
            "hide_watermark": settings.hide_watermark,
            "level1_limit": float(settings.level1_limit) if settings.level1_limit else 5000,
            "level2_limit": float(settings.level2_limit) if settings.level2_limit else 20000,
            "level3_limit": float(settings.level3_limit) if settings.level3_limit else 50000,
            "min_quotations": settings.min_quotations,
            "allow_level3_financial_access": settings.allow_level3_financial_access
        }
    }

@app.post("/api/maintenance/backup")
async def create_backup(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role != 'admin':
        raise HTTPException(status_code=403, detail="Acesso restrito a administradores")

    from datetime import datetime

    try:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        
        # Para PostgreSQL, retornar estatísticas do banco
        stats = {
            "users": db.query(User).count(),
            "solicitations": db.query(Solicitation).count(),
            "approvals": db.query(Approval).count(),
            "notifications": db.query(Notification).count(),
            "quotations": db.query(Quotation).count(),
            "suppliers": db.query(Supplier).count(),
            "departments": db.query(Department).count(),
            "budgets": db.query(Budget).count(),
            "task_pool": db.query(TaskPool).count(),
            "comments": db.query(SolicitationComment).count(),
            "history": db.query(SolicitationHistory).count(),
        }
        
        total_records = sum(stats.values())

        return {
            "message": "Backup simulado com sucesso (PostgreSQL gerenciado)",
            "backup_id": f"backup_{timestamp}",
            "timestamp": datetime.now().isoformat(),
            "stats": stats,
            "total_records": total_records,
            "note": "O banco PostgreSQL é gerenciado pelo Replit. Use a interface do Replit para backups completos."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro ao criar backup: {str(e)}")

@app.get("/api/maintenance/logs")
async def get_system_logs(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    limit: int = 100
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role != 'admin':
        raise HTTPException(status_code=403, detail="Acesso restrito a administradores")

    logs = db.query(SolicitationHistory).order_by(
        SolicitationHistory.created_at.desc()
    ).limit(limit).all()

    return {
        "logs": [
            {
                "id": log.id,
                "user_name": log.user.full_name if log.user else "Sistema",
                "action": log.action,
                "description": log.description,
                "approval_level": log.approval_level,
                "created_at": log.created_at.isoformat()
            }
            for log in logs
        ]
    }

@app.post("/api/maintenance/cleanup")
async def cleanup_old_data(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role != 'admin':
        raise HTTPException(status_code=403, detail="Acesso restrito a administradores")

    from datetime import datetime, timedelta

    try:
        # Remover notificações com mais de 6 meses
        six_months_ago = datetime.now() - timedelta(days=180)

        notifications_deleted = db.query(Notification).filter(
            Notification.created_at < six_months_ago
        ).delete(synchronize_session=False)

        # Remover histórico com mais de 6 meses
        history_deleted = db.query(SolicitationHistory).filter(
            SolicitationHistory.created_at < six_months_ago
        ).delete(synchronize_session=False)

        db.commit()

        return {
            "message": "Limpeza concluída com sucesso",
            "notifications_deleted": notifications_deleted,
            "history_deleted": history_deleted
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erro ao limpar dados: {str(e)}")

@app.post("/api/maintenance/reset")
async def reset_system(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role != 'admin':
        raise HTTPException(status_code=403, detail="Acesso restrito a administradores")

    try:
        # Deletar TODOS os dados na ordem correta (dependências primeiro)
        
        # 1. Tabelas que dependem de solicitations
        db.query(SLAAlert).delete(synchronize_session=False)
        db.query(PaymentReceipt).delete(synchronize_session=False)
        db.query(TaskPool).delete(synchronize_session=False)
        db.query(SolicitationComment).delete(synchronize_session=False)
        db.query(Notification).delete(synchronize_session=False)
        db.query(SolicitationHistory).delete(synchronize_session=False)
        db.query(SolicitationAttachment).delete(synchronize_session=False)
        
        # 2. QuotationItem antes de Quotation
        db.query(QuotationItem).delete(synchronize_session=False)
        db.query(Quotation).delete(synchronize_session=False)
        
        # 3. Aprovações
        db.query(Approval).delete(synchronize_session=False)
        
        # 4. BudgetItemSupplier → BudgetItem → Budget
        db.query(BudgetItemSupplier).delete(synchronize_session=False)
        db.query(BudgetItem).delete(synchronize_session=False)
        db.query(Budget).delete(synchronize_session=False)
        
        # 5. SolicitationItem → Solicitation
        db.query(SolicitationItem).delete(synchronize_session=False)
        db.query(Solicitation).delete(synchronize_session=False)
        
        # 6. Fornecedores e produtos
        db.query(ItemSupplier).delete(synchronize_session=False)
        db.query(ItemTemplate).delete(synchronize_session=False)
        db.query(Supplier).delete(synchronize_session=False)
        
        # 7. Regras de aprovação e SLA config
        db.query(ApprovalRule).delete(synchronize_session=False)
        db.query(SLAConfiguration).delete(synchronize_session=False)
        db.query(CategoryRouting).delete(synchronize_session=False)
        
        # 8. LayoutSettings (dependem de User)
        db.query(LayoutSettings).delete(synchronize_session=False)

        # 9. Deletar usuários não-admin
        db.query(User).filter(
            ~User.role.in_(['admin', 'perfil0'])
        ).delete(synchronize_session=False)

        # 9. Resetar configurações do sistema
        settings = db.query(SystemSettings).first()
        if settings:
            db.delete(settings)

        db.commit()

        # Recriar apenas estrutura básica (sem usuários demo)
        # Criar roles padrão
        default_roles = [
            Role(code="perfil0", name="Administrativo", description="Acesso total ao sistema - Nível 0",
                 approval_level=0, can_approve=True, can_request=True, can_view_items=True,
                 can_manage_items=True, can_edit_solicitation_data=True,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),
            Role(code="perfil1", name="Solicitante", description="Usuário com acesso básico",
                 approval_level=None, can_approve=False, can_request=True, can_view_items=False,
                 can_manage_items=False, can_edit_solicitation_data=False,
                 can_view_all_solicitations=False, can_view_values=True, is_active=True),
            Role(code="perfil2", name="Gestor", description="Recebe solicitações do Perfil 1",
                 approval_level=2, can_approve=False, can_request=True, can_view_items=True,
                 can_manage_items=False, can_edit_solicitation_data=True,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),
            Role(code="perfil3", name="Compras", description="Insere cotações",
                 approval_level=3, can_approve=False, can_request=True, can_view_items=True,
                 can_manage_items=True, can_edit_solicitation_data=False,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),
            Role(code="perfil4", name="Gerência", description="Aprova solicitações cotadas",
                 approval_level=4, can_approve=True, can_request=True, can_view_items=True,
                 can_manage_items=False, can_edit_solicitation_data=False,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),
            Role(code="perfil5", name="Financeiro", description="Gerencia pagamentos",
                 approval_level=5, can_approve=True, can_request=True, can_view_items=True,
                 can_manage_items=False, can_edit_solicitation_data=True,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),
            Role(code="admin", name="Administrador (Legacy)", description="Acesso total ao sistema",
                 approval_level=0, can_approve=True, can_request=True, can_view_items=True,
                 can_manage_items=True, can_edit_solicitation_data=True,
                 can_view_all_solicitations=True, can_view_values=True, is_active=True),
        ]
        
        for role in default_roles:
            existing = db.query(Role).filter(Role.code == role.code).first()
            if not existing:
                db.add(role)
        
        # Criar departamentos padrão
        dept_names = ["TI", "RH", "Financeiro", "Marketing", "Operações", "Compras", "Comercial"]
        for dept_name in dept_names:
            existing = db.query(Department).filter(Department.name == dept_name).first()
            if not existing:
                dept = Department(name=dept_name, budget_limit=50000)
                db.add(dept)
        
        # Criar configurações do sistema
        if not db.query(SystemSettings).first():
            settings = SystemSettings(
                system_name="Sistema de Solicitações",
                company_name="Empresa",
                approval_timeout_days=7,
                min_quotations=3
            )
            db.add(settings)
        
        db.commit()

        return {
            "message": "Sistema resetado com sucesso. Apenas administradores foram mantidos."
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erro ao resetar sistema: {str(e)}")

# ===========================
# ENDPOINTS DE ORÇAMENTOS
# ===========================

@app.post("/api/budgets")
async def create_budget(
    budget_data: BudgetCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Apenas Nível 3 (Compras) e Admin podem criar orçamentos
    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_compras = current_user.role == 'perfil3' or permissions.get("approval_level") == 3

    if not is_compras and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 3 (Compras)")

    # Verificar se a solicitação existe
    solicitation = db.query(Solicitation).filter(
        Solicitation.id == budget_data.solicitation_id
    ).first()

    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Salvar tipo de pagamento na solicitação se fornecido
    if budget_data.payment_type:
        valid_payment_types = ["dinheiro", "boleto", "pix", "faturado"]
        if budget_data.payment_type.lower() in valid_payment_types:
            solicitation.payment_type = budget_data.payment_type.lower()

    # Criar orçamento
    budget = Budget(
        solicitation_id=budget_data.solicitation_id,
        created_by=current_user.id,
        status="draft",
        notes=budget_data.notes,
        attached_quotation=budget_data.attached_quotation
    )

    db.add(budget)
    db.flush()

    # Adicionar itens e preços de fornecedores
    total_amount = Decimal('0.00')
    for item_data in budget_data.items:
        budget_item = BudgetItem(
            budget_id=budget.id,
            item_name=item_data.item_name,
            description=item_data.description,
            quantity=item_data.quantity
        )
        db.add(budget_item)
        db.flush()

        # Adicionar preços de fornecedores
        for supplier_data in item_data.suppliers:
            total_price = Decimal(str(supplier_data.unit_price)) * Decimal(str(item_data.quantity))

            budget_item_supplier = BudgetItemSupplier(
                budget_item_id=budget_item.id,
                supplier_id=supplier_data.supplier_id,
                unit_price=supplier_data.unit_price,
                total_price=total_price,
                notes=supplier_data.notes
            )
            db.add(budget_item_supplier)

    db.commit()
    db.refresh(budget)

    # Registrar no histórico
    add_solicitation_history(
        db,
        budget_data.solicitation_id,
        current_user.id,
        'budget_created',
        f'Orçamento #{budget.id} criado pelo setor de Compras',
        3
    )

    return {
        "message": "Orçamento criado com sucesso",
        "budget_id": budget.id
    }

@app.get("/api/budgets/solicitation/{solicitation_id}")
async def get_budgets_by_solicitation(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    get_current_user(token, db)

    budgets = db.query(Budget).filter(
        Budget.solicitation_id == solicitation_id
    ).all()

    result = []
    for budget in budgets:
        items_data = []
        for item in budget.items:
            suppliers_data = []
            for supplier_price in item.supplier_prices:
                suppliers_data.append({
                    "id": supplier_price.id,
                    "supplier_id": supplier_price.supplier_id,
                    "supplier_name": supplier_price.supplier.name if supplier_price.supplier else None,
                    "unit_price": float(supplier_price.unit_price),
                    "total_price": float(supplier_price.total_price),
                    "is_selected": supplier_price.is_selected,
                    "notes": supplier_price.notes
                })

            items_data.append({
                "id": item.id,
                "item_name": item.item_name,
                "description": item.description,
                "quantity": item.quantity,
                "suppliers": suppliers_data
            })

        result.append({
            "id": budget.id,
            "status": budget.status,
            "total_amount": float(budget.total_amount),
            "notes": budget.notes,
            "attached_quotation": budget.attached_quotation,
            "created_by": budget.creator.full_name if budget.creator else None,
            "created_at": budget.created_at.isoformat(),
            "items": items_data
        })

    return result

@app.put("/api/budgets/{budget_id}")
async def update_budget(
    budget_id: int,
    budget_data: BudgetUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_compras = current_user.role == 'perfil3' or permissions.get("approval_level") == 3

    if not is_compras and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 3 (Compras)")

    budget = db.query(Budget).filter(Budget.id == budget_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Orçamento não encontrado")

    # Atualizar campos
    if budget_data.notes is not None:
        budget.notes = budget_data.notes
    if budget_data.attached_quotation is not None:
        budget.attached_quotation = budget_data.attached_quotation

    # Atualizar itens se fornecidos
    if budget_data.items:
        # Remover itens antigos
        db.query(BudgetItem).filter(BudgetItem.budget_id == budget_id).delete()

        # Adicionar novos itens
        for item_data in budget_data.items:
            budget_item = BudgetItem(
                budget_id=budget.id,
                item_name=item_data.item_name,
                description=item_data.description,
                quantity=item_data.quantity
            )
            db.add(budget_item)
            db.flush()

            for supplier_data in item_data.suppliers:
                total_price = Decimal(str(supplier_data.unit_price)) * Decimal(str(item_data.quantity))

                budget_item_supplier = BudgetItemSupplier(
                    budget_item_id=budget_item.id,
                    supplier_id=supplier_data.supplier_id,
                    unit_price=supplier_data.unit_price,
                    total_price=total_price,
                    notes=supplier_data.notes
                )
                db.add(budget_item_supplier)

    budget.updated_at = datetime.now()
    db.commit()

    return {"message": "Orçamento atualizado com sucesso"}

@app.post("/api/budgets/{budget_id}/submit")
async def submit_budget_for_approval(
    budget_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_compras = current_user.role == 'perfil3' or permissions.get("approval_level") == 3

    if not is_compras and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 3 (Compras)")

    budget = db.query(Budget).filter(Budget.id == budget_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Orçamento não encontrado")

    if budget.status != "draft":
        raise HTTPException(status_code=400, detail="Orçamento já foi enviado")

    # Calcular valor total selecionado
    total_amount = Decimal('0.00')
    for item in budget.items:
        selected = [sp for sp in item.supplier_prices if sp.is_selected]
        if selected:
            total_amount += selected[0].total_price

    budget.total_amount = total_amount
    budget.status = "submitted"
    budget.updated_at = datetime.now()

    # Atualizar solicitação para nível 4
    solicitation = budget.solicitation
    solicitation.current_approval_level = 4
    solicitation.current_stage = "purchase_approval"
    solicitation.status = "em_analise"

    # Registrar no histórico
    add_solicitation_history(
        db,
        solicitation.id,
        current_user.id,
        'budget_submitted',
        f'Orçamento #{budget.id} enviado para aprovação da Gerência (Nível 4)',
        4
    )

    # Notificar Nível 4 com função específica
    notify_level_4_for_approval(
        db,
        solicitation.id,
        solicitation.title,
        current_user.full_name,
        total_amount
    )

    db.commit()

    return {
        "success": True,
        "message": "Orçamento enviado para aprovação com sucesso",
        "new_level": 4,
        "total_amount": float(total_amount)
    }

@app.put("/api/budgets/{budget_id}/items/{item_id}/select-supplier/{supplier_price_id}")
async def select_supplier_for_item(
    budget_id: int,
    item_id: int,
    supplier_price_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_compras = current_user.role == 'perfil3' or permissions.get("approval_level") == 3

    if not is_compras and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 3 (Compras)")

    # Desmarcar todos os fornecedores deste item
    db.query(BudgetItemSupplier).filter(
        BudgetItemSupplier.budget_item_id == item_id
    ).update({"is_selected": False})

    # Marcar o fornecedor selecionado
    supplier_price = db.query(BudgetItemSupplier).filter(
        BudgetItemSupplier.id == supplier_price_id,
        BudgetItemSupplier.budget_item_id == item_id
    ).first()

    if not supplier_price:
        raise HTTPException(status_code=404, detail="Fornecedor não encontrado")

    supplier_price.is_selected = True
    db.commit()

    return {"message": "Fornecedor selecionado com sucesso"}

@app.delete("/api/budgets/{budget_id}")
async def delete_budget(
    budget_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_compras = current_user.role == 'perfil3' or permissions.get("approval_level") == 3

    if not is_compras and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 3 (Compras)")

    budget = db.query(Budget).filter(Budget.id == budget_id).first()
    if not budget:
        raise HTTPException(status_code=404, detail="Orçamento não encontrado")

    if budget.status != "draft":
        raise HTTPException(status_code=400, detail="Não é possível excluir orçamento já enviado")

    db.delete(budget)
    db.commit()

    return {"message": "Orçamento excluído com sucesso"}

@app.on_event("startup")
async def startup_event():
    init_database()

@app.get("/")
async def dashboard(request: Request):
    return templates.TemplateResponse("dashboard.html", {"request": request})

@app.get("/login")
async def login_page(request: Request):
    return templates.TemplateResponse("login.html", {"request": request})

@app.post("/api/auth/login")
async def login(username: str = Form(...), password: str = Form(...), db: Session = Depends(get_db)):
    user = authenticate_user(db, username, password)
    if not user:
        raise HTTPException(status_code=401, detail="Credenciais inválidas")

    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "username": user.username,
            "full_name": user.full_name,
            "role": user.role,
            "department": user.department
        }
    }

@app.get("/api/user/permissions")
async def get_user_permissions_endpoint(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    try:
        current_user = get_current_user(token, db)
        permissions = get_user_permissions(current_user, db)
        return permissions
    except Exception as e:
        print(f"Erro ao carregar permissões: {e}")
        raise HTTPException(status_code=500, detail=f"Erro ao carregar permissões: {str(e)}")

@app.get("/api/items")
async def get_items(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("can_view_items", False) and not permissions.get("can_manage_items", False):
        raise HTTPException(status_code=403, detail="Acesso negado")

    items = db.query(ItemTemplate).all()
    stock_rows = db.query(ItemStock).all()
    stock_map = {row.item_id: row for row in stock_rows}

    return [
        {
            "id": item.id,
            "name": item.name,
            "external_code": item.external_code,
            "description": item.description,
            "category": item.category,
            "default_price": float(item.default_price) if item.default_price else 0,
            "stock_quantity": float(stock_map[item.id].quantity_available) if item.id in stock_map else 0,
            "default_supplier": item.default_supplier,
            "default_supplier_name": item.default_supplier_obj.name if item.default_supplier_obj else None,
            "department_id": item.department_id,
            "department_name": item.department.name if item.department else None,
            "is_active": item.is_active,
            "created_at": item.created_at.isoformat() if item.created_at else None
        }
        for item in items
    ]

@app.get("/api/items/{item_id}")
async def get_item(
    item_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("can_view_items", False) and not permissions.get("can_manage_items", False):
        raise HTTPException(status_code=403, detail="Acesso negado")

    item = db.query(ItemTemplate).filter(ItemTemplate.id == item_id).first()

    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")

    # Buscar fornecedores do item
    suppliers = []
    if hasattr(item, 'suppliers'):
        for supplier_item in item.suppliers:
            suppliers.append({
                "supplier_id": supplier_item.supplier_id,
                "supplier_name": supplier_item.supplier.name if supplier_item.supplier else None,
                "price": float(supplier_item.price) if supplier_item.price else 0,
                "is_preferred": supplier_item.is_preferred
            })

    return {
        "id": item.id,
        "name": item.name,
        "external_code": item.external_code,
        "description": item.description,
        "category": item.category,
        "default_price": float(item.default_price) if item.default_price else 0,
        "stock_quantity": float(item.stock.quantity_available) if item.stock and item.stock.quantity_available is not None else 0,
        "default_supplier": item.default_supplier,
        "default_supplier_name": item.default_supplier_obj.name if item.default_supplier_obj else None,
        "department_id": item.department_id,
        "department_name": item.department.name if item.department else None,
        "is_active": item.is_active,
        "suppliers": suppliers,
        "created_at": item.created_at.isoformat() if item.created_at else None
    }

@app.post("/api/items")
async def create_item(
    item_data: ItemTemplateCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("can_manage_items", False):
        raise HTTPException(status_code=403, detail="Acesso negado")

    item = ItemTemplate(
        name=item_data.item_name,
        external_code=item_data.external_code.strip() if item_data.external_code else None,
        description=item_data.description,
        category=item_data.category,
        default_price=item_data.estimated_price,
        default_supplier=item_data.default_supplier,
        department_id=item_data.department_id,
        is_active=item_data.is_active
    )

    db.add(item)
    db.commit()
    db.refresh(item)

    return {
        "message": "Produto criado com sucesso",
        "id": item.id
    }

@app.delete("/api/items/{item_id}")
async def delete_item(
    item_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("can_manage_items", False):
        raise HTTPException(status_code=403, detail="Acesso negado")

    item = db.query(ItemTemplate).filter(ItemTemplate.id == item_id).first()

    if not item:
        raise HTTPException(status_code=404, detail="Produto não encontrado")

    db.delete(item)
    db.commit()

    return {"message": "Produto excluído com sucesso"}

@app.put("/api/items/{item_id}")
async def update_item(
    item_id: int,
    item_data: ItemTemplateUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("can_manage_items", False):
        raise HTTPException(status_code=403, detail="Acesso negado")

    item = db.query(ItemTemplate).filter(ItemTemplate.id == item_id).first()

    if not item:
        raise HTTPException(status_code=404, detail="Produto não encontrado")

    update_data = item_data.dict(exclude_unset=True)
    if 'item_name' in update_data:
        item.name = update_data['item_name']
    if 'external_code' in update_data:
        item.external_code = update_data['external_code'].strip() if update_data['external_code'] else None
    if 'description' in update_data:
        item.description = update_data['description']
    if 'category' in update_data:
        item.category = update_data['category']
    if 'estimated_price' in update_data:
        item.default_price = update_data['estimated_price']
    if 'default_supplier' in update_data:
        item.default_supplier = update_data['default_supplier']
    if 'department_id' in update_data:
        item.department_id = update_data['department_id']
    if 'is_active' in update_data:
        item.is_active = update_data['is_active']

    db.commit()
    db.refresh(item)

    return {
        "message": "Produto atualizado com sucesso",
        "id": item.id
    }

@app.post("/api/items/import-nfe-xml")
async def import_items_from_nfe_xml(
    file: UploadFile = File(...),
    include_financial: bool = Query(False),
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    is_level3 = permissions.get("approval_level") == 3 or current_user.role == "perfil3"
    if not (permissions.get("can_manage_items", False) or permissions.get("is_admin", False) or is_level3):
        raise HTTPException(status_code=403, detail="Acesso negado para importação de XML")

    if not file.filename or not file.filename.lower().endswith(".xml"):
        raise HTTPException(status_code=400, detail="Envie um arquivo XML válido")

    content = await file.read()
    parsed_items = extract_nfe_items_from_xml(content)

    created_count = 0
    updated_count = 0
    errors = []
    imported_items = []
    financial_total = Decimal("0")

    for item_data in parsed_items:
        try:
            external_code = item_data["external_code"]
            item_name = item_data["name"]
            quantity = item_data["quantity"]
            unit_price = item_data["unit_price"]

            item = None
            if external_code:
                item = db.query(ItemTemplate).filter(ItemTemplate.external_code == external_code).first()
            if not item:
                item = db.query(ItemTemplate).filter(func.lower(ItemTemplate.name) == item_name.lower()).first()

            if not item:
                item = ItemTemplate(
                    name=item_name,
                    external_code=external_code,
                    description=f"Importado de XML NFe ({item_data.get('cfop') or 'sem CFOP'})",
                    category="Produtos",
                    default_price=unit_price,
                    default_supplier=None,
                    department_id=None,
                    is_active=True
                )
                db.add(item)
                db.flush()
                created_count += 1
            else:
                item.default_price = unit_price
                if external_code and not item.external_code:
                    item.external_code = external_code
                updated_count += 1

            stock = db.query(ItemStock).filter(ItemStock.item_id == item.id).first()
            if not stock:
                stock = ItemStock(
                    item_id=item.id,
                    quantity_available=Decimal("0"),
                    last_entry_quantity=Decimal("0"),
                    last_entry_source="xml_nfe"
                )
                db.add(stock)
                db.flush()

            stock.quantity_available = parse_decimal_safe(stock.quantity_available, Decimal("0")) + quantity
            stock.last_entry_quantity = quantity
            stock.last_entry_source = "xml_nfe"
            stock.last_entry_at = datetime.now()

            item_total = item_data["total_price"] if item_data["total_price"] > 0 else quantity * unit_price
            financial_total += item_total

            imported_items.append({
                "item_id": item.id,
                "name": item.name,
                "external_code": item.external_code,
                "quantity_added": float(quantity),
                "new_stock_quantity": float(stock.quantity_available),
                "unit_price": float(unit_price),
                "total_price": float(item_total)
            })
        except Exception as exc:
            errors.append({
                "name": item_data.get("name"),
                "external_code": item_data.get("external_code"),
                "error": str(exc)
            })

    db.commit()

    response = {
        "message": "Importação XML concluída",
        "summary": {
            "total_xml_items": len(parsed_items),
            "created_items": created_count,
            "updated_items": updated_count,
            "errors_count": len(errors)
        },
        "items": imported_items,
        "errors": errors
    }
    if include_financial:
        response["financial"] = {
            "total_import_value": float(financial_total),
            "currency": "BRL"
        }

    return response

@app.get("/api/internal-inventory")
async def get_internal_inventory(
    status: Optional[str] = Query(None),
    only_internal_use: bool = Query(True),
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    if not (permissions.get("can_view_items", False) or permissions.get("can_manage_items", False) or permissions.get("is_admin", False)):
        raise HTTPException(status_code=403, detail="Acesso negado")

    query = db.query(InternalInventory)
    if only_internal_use:
        query = query.filter(InternalInventory.category == "Uso Interno")
    if status:
        parsed_status = validate_inventory_status(status)
        query = query.filter(InternalInventory.status == parsed_status)

    items = query.order_by(InternalInventory.tool_name.asc()).all()
    return [
        {
            "id": item.id,
            "source_item_id": item.source_item_id,
            "tool_name": item.tool_name,
            "category": item.category,
            "conservation_state": item.conservation_state,
            "warehouse_location": item.warehouse_location,
            "status": item.status,
            "qr_code": item.qr_code,
            "is_active": item.is_active,
            "created_at": item.created_at.isoformat() if item.created_at else None,
            "updated_at": item.updated_at.isoformat() if item.updated_at else None
        }
        for item in items
    ]

@app.post("/api/internal-inventory")
async def create_internal_inventory_item(
    payload: InternalInventoryCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    if not can_manage_tool_loans(current_user, permissions):
        raise HTTPException(status_code=403, detail="Acesso negado")

    if not is_internal_use_category(payload.category):
        raise HTTPException(status_code=400, detail="Apenas itens de categoria 'Uso Interno' podem ser cadastrados")

    source_item = db.query(ItemTemplate).filter(ItemTemplate.id == payload.source_item_id).first()
    if not source_item:
        raise HTTPException(status_code=404, detail="Item de origem não encontrado")

    if not is_internal_use_category(source_item.category):
        raise HTTPException(status_code=400, detail="Item de origem não pertence à categoria 'Uso Interno'")

    existing = db.query(InternalInventory).filter(InternalInventory.source_item_id == payload.source_item_id).first()
    if existing:
        raise HTTPException(status_code=409, detail="Item já está no inventário interno")

    new_item = InternalInventory(
        source_item_id=payload.source_item_id,
        tool_name=payload.tool_name.strip(),
        category="Uso Interno",
        conservation_state=validate_tool_condition(payload.conservation_state),
        warehouse_location=payload.warehouse_location.strip(),
        status="DISPONIVEL",
        qr_code=payload.qr_code.strip() if payload.qr_code else None,
        is_active=payload.is_active
    )
    db.add(new_item)
    db.commit()
    db.refresh(new_item)
    return {"message": "Item interno cadastrado com sucesso", "id": new_item.id}

@app.post("/api/internal-inventory/sync")
async def sync_internal_inventory(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    if not can_manage_tool_loans(current_user, permissions):
        raise HTTPException(status_code=403, detail="Acesso negado")

    source_items = db.query(ItemTemplate).filter(ItemTemplate.is_active == True).all()
    created = 0
    updated = 0
    for source in source_items:
        if not is_internal_use_category(source.category):
            continue
        inv = db.query(InternalInventory).filter(InternalInventory.source_item_id == source.id).first()
        default_location = source.department.name if source.department else "Almoxarifado Central"
        if not inv:
            inv = InternalInventory(
                source_item_id=source.id,
                tool_name=source.name,
                category="Uso Interno",
                conservation_state="BOM",
                warehouse_location=default_location,
                status="DISPONIVEL",
                is_active=True
            )
            db.add(inv)
            created += 1
        else:
            inv.tool_name = source.name
            inv.category = "Uso Interno"
            if not inv.warehouse_location:
                inv.warehouse_location = default_location
            updated += 1

    db.commit()
    return {"message": "Sincronização concluída", "created": created, "updated": updated}

@app.put("/api/internal-inventory/{inventory_id}")
async def update_internal_inventory_item(
    inventory_id: int,
    payload: InternalInventoryUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    if not can_manage_tool_loans(current_user, permissions):
        raise HTTPException(status_code=403, detail="Acesso negado")

    item = db.query(InternalInventory).filter(InternalInventory.id == inventory_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item do inventário interno não encontrado")

    update_data = payload.dict(exclude_unset=True)
    if "tool_name" in update_data and update_data["tool_name"]:
        item.tool_name = update_data["tool_name"].strip()
    if "conservation_state" in update_data and update_data["conservation_state"]:
        item.conservation_state = validate_tool_condition(update_data["conservation_state"])
    if "warehouse_location" in update_data and update_data["warehouse_location"]:
        item.warehouse_location = update_data["warehouse_location"].strip()
    if "status" in update_data and update_data["status"]:
        item.status = validate_inventory_status(update_data["status"])
    if "qr_code" in update_data:
        item.qr_code = update_data["qr_code"].strip() if update_data["qr_code"] else None
    if "is_active" in update_data:
        item.is_active = bool(update_data["is_active"])

    db.commit()
    db.refresh(item)
    return {"message": "Item interno atualizado com sucesso", "id": item.id}

@app.post("/api/tool-loans/checkout")
async def checkout_tool(
    payload: ToolCheckoutRequest,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    if not can_checkout_tools(current_user, permissions):
        raise HTTPException(status_code=403, detail="Acesso negado")

    if payload.expected_checkin_at <= datetime.utcnow():
        raise HTTPException(status_code=400, detail="Data prevista de devolução deve ser futura")

    if not payload.inventory_id and not payload.qr_code:
        raise HTTPException(status_code=400, detail="Informe inventory_id ou qr_code para realizar o checkout")

    query = db.query(InternalInventory)
    if payload.inventory_id:
        query = query.filter(InternalInventory.id == payload.inventory_id)
    else:
        query = query.filter(InternalInventory.qr_code == payload.qr_code.strip())

    inventory_item = query.with_for_update().first()
    if not inventory_item:
        raise HTTPException(status_code=404, detail="Item interno não encontrado")

    if inventory_item.status != "DISPONIVEL":
        raise HTTPException(status_code=409, detail=f"Ferramenta indisponível para saída. Status atual: {inventory_item.status}")

    existing_loan = db.query(ToolLoan).filter(
        ToolLoan.inventory_id == inventory_item.id,
        ToolLoan.status.in_(["EMPRESTADO", "ATRASADO"])
    ).first()
    if existing_loan:
        raise HTTPException(status_code=409, detail="Ferramenta já está emprestada")

    loan = ToolLoan(
        inventory_id=inventory_item.id,
        employee_identifier=payload.employee_identifier.strip(),
        checkout_by_user_id=current_user.id,
        expected_checkin_at=payload.expected_checkin_at,
        checkout_state=inventory_item.conservation_state,
        status="EMPRESTADO",
        notes=payload.notes
    )
    inventory_previous_status = inventory_item.status
    inventory_item.status = "EMPRESTADO"

    db.add(loan)
    db.flush()
    db.add(
        ToolMovementLog(
            inventory_id=inventory_item.id,
            loan_id=loan.id,
            movement_type="CHECKOUT",
            actor_user_id=current_user.id,
            employee_identifier=payload.employee_identifier.strip(),
            previous_status=inventory_previous_status,
            new_status=inventory_item.status,
            details=payload.notes
        )
    )

    db.commit()
    db.refresh(loan)
    return {"message": "Checkout realizado com sucesso", "loan_id": loan.id}

@app.post("/api/tool-loans/{loan_id}/checkin")
async def checkin_tool(
    loan_id: int,
    payload: ToolCheckinRequest,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    if not can_manage_tool_loans(current_user, permissions):
        raise HTTPException(status_code=403, detail="Acesso negado")

    loan = db.query(ToolLoan).filter(ToolLoan.id == loan_id).with_for_update().first()
    if not loan:
        raise HTTPException(status_code=404, detail="Empréstimo não encontrado")
    if loan.status not in ["EMPRESTADO", "ATRASADO"]:
        raise HTTPException(status_code=400, detail="Este empréstimo já foi finalizado")

    checkin_state = validate_tool_condition(payload.conservation_state)
    inventory_item = db.query(InternalInventory).filter(InternalInventory.id == loan.inventory_id).with_for_update().first()
    if not inventory_item:
        raise HTTPException(status_code=404, detail="Item do inventário não encontrado")

    loan.checkin_by_user_id = current_user.id
    loan.checkin_at = datetime.utcnow()
    loan.checkin_state = checkin_state
    loan.notes = payload.notes or loan.notes
    loan.status = "DEVOLVIDO_COM_RESSALVA" if checkin_state == "RUIM" else "DEVOLVIDO"

    previous_status = inventory_item.status
    inventory_item.conservation_state = checkin_state
    inventory_item.status = "MANUTENCAO" if checkin_state == "RUIM" else "DISPONIVEL"

    db.add(
        ToolMovementLog(
            inventory_id=inventory_item.id,
            loan_id=loan.id,
            movement_type="CHECKIN",
            actor_user_id=current_user.id,
            employee_identifier=loan.employee_identifier,
            previous_status=previous_status,
            new_status=inventory_item.status,
            details=payload.notes
        )
    )

    if checkin_state == "RUIM":
        db.add(
            ToolMaintenanceHistory(
                inventory_id=inventory_item.id,
                maintenance_type="corretiva",
                description=payload.notes or "Aberta automaticamente após devolução em estado RUIM",
                opened_by_user_id=current_user.id,
                status="ABERTA"
            )
        )

    db.commit()
    return {"message": "Check-in realizado com sucesso", "loan_status": loan.status, "inventory_status": inventory_item.status}

@app.get("/api/tool-loans")
async def list_tool_loans(
    status: Optional[str] = Query(None),
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    if not (can_manage_tool_loans(current_user, permissions) or permissions.get("can_view_items", False)):
        raise HTTPException(status_code=403, detail="Acesso negado")

    now = datetime.utcnow()
    overdue_candidates = db.query(ToolLoan).filter(
        ToolLoan.status == "EMPRESTADO",
        ToolLoan.expected_checkin_at < now,
        ToolLoan.checkin_at.is_(None)
    ).all()
    for overdue in overdue_candidates:
        overdue.status = "ATRASADO"
    if overdue_candidates:
        db.commit()

    query = db.query(ToolLoan).options(joinedload(ToolLoan.inventory_item)).order_by(ToolLoan.created_at.desc())
    if status:
        query = query.filter(ToolLoan.status == status.strip().upper())
    loans = query.all()
    return [
        {
            "id": loan.id,
            "inventory_id": loan.inventory_id,
            "tool_name": loan.inventory_item.tool_name if loan.inventory_item else None,
            "employee_identifier": loan.employee_identifier,
            "checkout_by_user_id": loan.checkout_by_user_id,
            "checkin_by_user_id": loan.checkin_by_user_id,
            "checkout_at": loan.checkout_at.isoformat() if loan.checkout_at else None,
            "expected_checkin_at": loan.expected_checkin_at.isoformat() if loan.expected_checkin_at else None,
            "checkin_at": loan.checkin_at.isoformat() if loan.checkin_at else None,
            "checkout_state": loan.checkout_state,
            "checkin_state": loan.checkin_state,
            "status": loan.status,
            "notes": loan.notes
        }
        for loan in loans
    ]

@app.get("/api/tool-loans/dashboard")
async def tool_loans_dashboard(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    current_user, permissions = get_authenticated_user_and_permissions(authorization, db)
    if not (can_manage_tool_loans(current_user, permissions) or permissions.get("can_view_items", False)):
        raise HTTPException(status_code=403, detail="Acesso negado")

    now = datetime.utcnow()
    total_items = db.query(InternalInventory).filter(InternalInventory.is_active == True).count()
    loaned_items = db.query(ToolLoan).filter(ToolLoan.status.in_(["EMPRESTADO", "ATRASADO"])).count()
    overdue_items = db.query(ToolLoan).filter(
        ToolLoan.status.in_(["EMPRESTADO", "ATRASADO"]),
        ToolLoan.expected_checkin_at < now,
        ToolLoan.checkin_at.is_(None)
    ).count()
    in_maintenance = db.query(InternalInventory).filter(
        InternalInventory.status == "MANUTENCAO",
        InternalInventory.is_active == True
    ).count()
    open_maintenance = db.query(ToolMaintenanceHistory).filter(ToolMaintenanceHistory.status == "ABERTA").count()

    active_loans = db.query(ToolLoan).options(joinedload(ToolLoan.inventory_item)).filter(
        ToolLoan.status.in_(["EMPRESTADO", "ATRASADO"])
    ).order_by(ToolLoan.expected_checkin_at.asc()).all()

    return {
        "totals": {
            "total_items": total_items,
            "loaned_items": loaned_items,
            "overdue_items": overdue_items,
            "in_maintenance": in_maintenance,
            "open_maintenance_orders": open_maintenance
        },
        "items_in_possession": [
            {
                "loan_id": loan.id,
                "inventory_id": loan.inventory_id,
                "tool_name": loan.inventory_item.tool_name if loan.inventory_item else None,
                "employee_identifier": loan.employee_identifier,
                "checkout_at": loan.checkout_at.isoformat() if loan.checkout_at else None,
                "expected_checkin_at": loan.expected_checkin_at.isoformat() if loan.expected_checkin_at else None,
                "status": "ATRASADO" if loan.expected_checkin_at and loan.expected_checkin_at < now else loan.status
            }
            for loan in active_loans
        ]
    }

@app.get("/api/role-functions/{role_id}")
async def get_role_function(
    role_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Acesso negado")

    role = db.query(Role).filter(Role.id == role_id).first()

    if not role:
        raise HTTPException(status_code=404, detail="Nível de acesso não encontrado")

    return {
        "id": role.id,
        "code": role.code,
        "name": role.name,
        "description": role.description,
        "approval_level": role.approval_level,
        "is_active": role.is_active,
        "can_approve": role.can_approve,
        "can_request": role.can_request,
        "can_view_items": role.can_view_items,
        "can_manage_items": role.can_manage_items,
        "can_edit_solicitation_data": role.can_edit_solicitation_data,
        "can_view_all_solicitations": role.can_view_all_solicitations,
        "can_view_values": role.can_view_values
    }

@app.get("/api/role-functions/by-code/{role_code}")
async def get_role_function_by_code(
    role_code: str,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Acesso negado")

    role = db.query(Role).filter(Role.code == role_code).first()

    if not role:
        raise HTTPException(status_code=404, detail="Nível de acesso não encontrado")

    return {
        "id": role.id,
        "code": role.code,
        "name": role.name,
        "description": role.description,
        "approval_level": role.approval_level,
        "is_active": role.is_active,
        "can_approve": role.can_approve,
        "can_request": role.can_request,
        "can_view_items": role.can_view_items,
        "can_manage_items": role.can_manage_items,
        "can_edit_solicitation_data": role.can_edit_solicitation_data,
        "can_view_all_solicitations": role.can_view_all_solicitations,
        "can_view_values": role.can_view_values
    }

@app.post("/api/role-functions")
async def create_role_function(
    role_data: RoleFunctionCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Acesso negado")

    # Verificar se já existe um role com o mesmo código
    existing = db.query(Role).filter(Role.code == role_data.code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Já existe um nível de acesso com este código")

    role = Role(
        code=role_data.code,
        name=role_data.name,
        description=role_data.description,
        approval_level=role_data.approval_level,
        can_approve=role_data.can_approve,
        can_request=role_data.can_request,
        can_view_items=role_data.can_view_items,
        can_manage_items=role_data.can_manage_items,
        can_edit_solicitation_data=role_data.can_edit_solicitation_data,
        can_view_all_solicitations=role_data.can_view_all_solicitations,
        can_view_values=role_data.can_view_values,
        is_active=role_data.is_active
    )

    db.add(role)
    db.commit()
    db.refresh(role)

    return {
        "message": "Nível de acesso criado com sucesso",
        "id": role.id,
        "code": role.code
    }

@app.put("/api/role-functions/{role_id}")
async def update_role_function(
    role_id: int,
    role_data: RoleFunctionUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Acesso negado")

    role = db.query(Role).filter(Role.id == role_id).first()

    if not role:
        raise HTTPException(status_code=404, detail="Nível de acesso não encontrado")

    update_data = role_data.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(role, key, value)

    role.updated_at = datetime.now()
    db.commit()
    db.refresh(role)

    return {
        "message": "Nível de acesso atualizado com sucesso",
        "id": role.id,
        "code": role.code
    }

@app.get("/api/departments")
async def get_departments(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    try:
        current_user = get_current_user(token, db)
    except Exception as e:
        raise HTTPException(status_code=401, detail="Token inválido")

    departments = db.query(Department).all()

    return [
        {
            "id": dept.id,
            "name": dept.name,
            "budget_limit": float(dept.budget_limit) if dept.budget_limit else 0,
            "is_active": dept.is_active if hasattr(dept, 'is_active') else True
        }
        for dept in departments
    ]

@app.get("/api/dashboard/stats")
async def dashboard_stats(authorization: str = Header(None), db: Session = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    try:
        current_user = get_current_user(token, db)
    except Exception as e:
        raise HTTPException(status_code=401, detail="Token inválido")

    permissions = get_user_permissions(current_user, db)
    user_level = permissions.get("approval_level") or 0
    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']

    my_solicitations = db.query(Solicitation).filter(
        Solicitation.requester_id == current_user.id
    ).all()

    all_solicitations = db.query(Solicitation).all()

    pending_at_my_level = []
    if user_level >= 1:
        pending_at_my_level = [s for s in all_solicitations
                               if s.status in ["pendente", "em_analise"]
                               and s.current_approval_level == user_level]

    # Contar solicitações aguardando confirmação para nível 2
    awaiting_confirmation_count = 0
    if user_level == 2 or is_admin:
        awaiting_confirmation_count = len([s for s in all_solicitations
                                          if s.current_approval_level == 2
                                          and s.status in ["pendente", "em_analise"]
                                          and s.reviewed_by is None])

    # Contar solicitações pendentes para nível 4 (Gerente de Compras)
    pending_level4_count = 0
    if user_level == 4 or is_admin:
        pending_level4_count = len([s for s in all_solicitations
                                   if s.current_stage == "purchase_approval"
                                   and s.status in ["pendente", "em_analise"]])

    # Métricas adicionais para operações
    pending_level3 = len([s for s in all_solicitations if s.current_approval_level == 3 and s.status in ["pendente", "em_analise", "em_cotacao"]])
    pending_level5 = len([s for s in all_solicitations if s.current_approval_level == 5 and s.status in ["pendente", "em_analise", "em_financeiro"]])
    
    # Contagem por nível de aprovação
    by_level = {
        "level_1": len([s for s in all_solicitations if s.current_approval_level == 1 and s.status in ["pendente", "em_analise"]]),
        "level_2": len([s for s in all_solicitations if s.current_approval_level == 2 and s.status in ["pendente", "em_analise"]]),
        "level_3": pending_level3,
        "level_4": pending_level4_count,
        "level_5": pending_level5
    }

    # Alertas de SLA
    sla_alerts = db.query(SLAAlert).filter(SLAAlert.acknowledged == False).count()
    sla_critical = db.query(SLAAlert).filter(SLAAlert.acknowledged == False, SLAAlert.alert_type == 'critical').count()
    
    # Task Pool
    task_pool_pending = db.query(TaskPool).filter(TaskPool.status == 'pending').count()
    task_pool_assigned = db.query(TaskPool).filter(TaskPool.status == 'assigned').count()
    
    # Notificações não lidas do usuário
    unread_notifications = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).count()

    stats = {
        "my_total": len(my_solicitations),
        "my_pending": len([s for s in my_solicitations if s.status not in ["aprovada", "rejeitada"]]),
        "my_approved": len([s for s in my_solicitations if s.status == "aprovada"]),
        "my_rejected": len([s for s in my_solicitations if s.status == "rejeitada"]),
        "pending_approvals": len(pending_at_my_level),
        "awaiting_confirmation": awaiting_confirmation_count,
        "pending_level4": pending_level4_count,
        "pending_level3": pending_level3,
        "pending_level5": pending_level5,
        "by_level": by_level,
        "sla_alerts": sla_alerts,
        "sla_critical": sla_critical,
        "task_pool_pending": task_pool_pending,
        "task_pool_assigned": task_pool_assigned,
        "unread_notifications": unread_notifications,
        "total_solicitations": len(all_solicitations) if is_admin or user_level >= 4 else 0,
        "total_approved": len([s for s in all_solicitations if s.status == "aprovada"]) if is_admin or user_level >= 4 else 0,
        "total_pending": len([s for s in all_solicitations if s.status in ["pendente", "em_analise"]]) if is_admin or user_level >= 4 else 0,
        "total_value": float(sum([s.total_value for s in all_solicitations])) if is_admin or user_level >= 5 else 0
    }

    menu_permissions = {
        "can_view_my_solicitations": True,
        "can_view_all_solicitations": is_admin or user_level >= 2,
        "can_view_pending_approvals": permissions.get("can_approve", False) or is_admin,
        "can_view_financial": can_access_financial_module(current_user, permissions, db),
        "can_view_manager_reviews": is_admin or user_level >= 4,
        "can_view_suppliers": is_admin or user_level == 3,
        "can_view_products": is_admin or user_level == 3,
        "can_view_settings": is_admin
    }

    return {
        "user": {
            "name": current_user.full_name,
            "role": current_user.role,
            "level": user_level,
            "is_admin": is_admin
        },
        "stats": stats,
        "permissions": menu_permissions
    }

@app.post("/api/solicitations/")
async def create_solicitation(
    solicitation_data: SolicitationCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    # Buscar categoria e validar
    if not solicitation_data.category:
        raise HTTPException(status_code=400, detail="Categoria é obrigatória")

    category = db.query(Category).filter(
        Category.name == solicitation_data.category,
        Category.is_active == True
    ).first()

    if not category:
        raise HTTPException(status_code=400, detail="Categoria não encontrada")

    category_id = category.id

    # Buscar departamento responsável pela categoria (via CategoryRouting)
    category_routing = db.query(CategoryRouting).filter(
        CategoryRouting.category_id == category_id,
        CategoryRouting.is_active == True
    ).first()

    if not category_routing:
        raise HTTPException(
            status_code=400, 
            detail=f'A categoria "{solicitation_data.category}" não tem um departamento responsável configurado. Por favor, configure o roteamento da categoria nas configurações.'
        )

    responsible_department_id = category_routing.department_id
    department = db.query(Department).filter(Department.id == responsible_department_id).first()

    if not department:
        raise HTTPException(status_code=400, detail="Departamento responsável não encontrado")

    items_list = solicitation_data.items if solicitation_data.items else []
    total_value = sum(item.quantity * item.unit_price for item in items_list) if items_list else 0

    user_permissions = get_user_permissions(current_user, db)
    user_approval_level = user_permissions.get("approval_level")

    initial_level = 2

    solicitation = Solicitation(
        requester_id=current_user.id,
        department_id=responsible_department_id,
        responsible_department_id=responsible_department_id,
        category_id=category_id,
        destination_id=solicitation_data.destination_id,
        title=solicitation_data.title,
        description=solicitation_data.description,
        category=solicitation_data.category,
        priority=solicitation_data.priority,
        total_value=total_value,
        expected_delivery=solicitation_data.expected_delivery,
        justification=solicitation_data.justification,
        observations=solicitation_data.observations,
        current_approval_level=initial_level,
        current_stage="manager_review",
        status="pendente"
    )

    db.add(solicitation)
    db.flush()

    for item_data in items_list:
        item = SolicitationItem(
            solicitation_id=solicitation.id,
            item_name=item_data.item_name,
            description=item_data.description,
            quantity=item_data.quantity,
            unit_price=item_data.unit_price,
            supplier=item_data.supplier
        )
        db.add(item)

    # Registrar no histórico
    add_solicitation_history(
        db,
        solicitation.id,
        current_user.id,
        'created',
        f'Solicitação criada: {solicitation.title}',
        solicitation.current_approval_level
    )
    
    # Adicionar ao pool de tarefas do nível 2 (Gestores)
    priority = 2 if solicitation.priority == "urgent" else (1 if solicitation.priority == "high" else 0)
    add_to_task_pool(solicitation.id, 2, priority, db)

    # Notificar Nível 2 (Gestores) do departamento responsável
    notification_msg = f'{current_user.full_name} criou a solicitação "{solicitation.title}" na categoria "{category.name}". Encaminhada automaticamente para {department.name}. Prioridade: {solicitation.priority.upper()}.'

    notify_all_stakeholders(
        db,
        solicitation.id,
        'new_solicitation',
        f'Nova Solicitação #{solicitation.id}',
        notification_msg,
        actor_id=current_user.id,
        include_next_level=True,
        next_level=2
    )

    db.commit()

    return {
        "message": "Solicitação criada com sucesso",
        "solicitation_id": solicitation.id,
        "department": department.name,
        "total_value": float(total_value)
    }

@app.get("/api/solicitations/my-solicitations")
async def get_my_solicitations(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    limit: int = 50
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    try:
        current_user = get_current_user(token, db)

        # Retornar APENAS solicitações criadas pelo usuário logado
        solicitations = db.query(Solicitation).filter(
            Solicitation.requester_id == current_user.id
        ).order_by(Solicitation.created_at.desc()).limit(limit).all()

        result = []
        for sol in solicitations:
            try:
                result.append({
                    "id": sol.id,
                    "title": sol.title,
                    "description": sol.description,
                    "category": sol.category,
                    "priority": sol.priority,
                    "total_value": float(sol.total_value) if sol.total_value else 0.0,
                    "expected_delivery": sol.expected_delivery.isoformat() if sol.expected_delivery else None,
                    "justification": sol.justification,
                    "observations": sol.observations,
                    "status": sol.status,
                    "current_approval_level": sol.current_approval_level,
                    "current_approval_level_name": get_approval_level_name(sol.current_approval_level),
                    "created_at": sol.created_at.isoformat() if sol.created_at else datetime.now().isoformat(),
                    "requester_name": sol.requester.full_name if sol.requester else "Desconhecido",
                    "department_name": sol.department.name if sol.department else "Desconhecido",
                    "items_count": len(sol.items) if sol.items else 0
                })
            except Exception as item_error:
                print(f"Erro ao processar solicitação {sol.id}: {item_error}")
                continue

        return result

    except HTTPException:
        raise
    except Exception as e:
        print(f"Erro ao carregar solicitações: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Erro ao carregar solicitações")

@app.get("/api/solicitations/pending-approvals")
async def get_pending_approvals(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    limit: int = 50
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    permissions = get_user_permissions(current_user, db)

    # Verificar se é admin de múltiplas formas
    is_admin = (
        current_user.role in ['admin', 'perfil0'] or
        permissions.get("is_admin", False) or
        permissions.get("approval_level") == 0
    )

    user_approval_level = get_approval_level_for_role(current_user.role, current_user.department, db)

    # Para Nível 3 (Compras) e Admin, mostrar solicitações aprovadas pelo Nível 2 (Gestor)
    # que estão prontas para gerar pedido de compra
    if user_approval_level == 3 or is_admin:
        # Buscar solicitações aprovadas pelo nível 2 (status em_cotacao ou pendente nível 3)
        query = db.query(Solicitation).filter(
            Solicitation.current_approval_level == 3,
            Solicitation.status.in_(["em_cotacao", "pendente", "em_analise"])
        )
    # Para Nível 5 (Financeiro), buscar solicitações que foram aprovadas pelo Nível 4
    elif user_approval_level == 5:
        # IDs das solicitações aprovadas pelo nível 4
        approved_by_level_4 = db.query(Approval.solicitation_id).filter(
            Approval.approval_level == 4,
            Approval.action == "aprovada"
        ).scalar_subquery()

        # IDs das solicitações já aprovadas pelo nível 5
        approved_by_level_5 = db.query(Approval.solicitation_id).filter(
            Approval.approval_level == 5
        ).scalar_subquery()

        query = db.query(Solicitation).filter(
            Solicitation.status.in_(["pendente", "em_analise", "aprovada"]),  # Inclui "aprovada" após nível 4
            Solicitation.current_approval_level == 5,
            Solicitation.id.in_(approved_by_level_4),
            ~Solicitation.id.in_(approved_by_level_5)
        )
    else:
        # Para outros níveis, manter lógica original
        query = db.query(Solicitation).filter(
            Solicitation.status.in_(["pendente", "em_analise"]),
            Solicitation.current_approval_level == user_approval_level
        )

        approved_ids_at_this_level = db.query(Approval.solicitation_id).filter(
            Approval.approval_level == user_approval_level
        ).scalar_subquery()

        query = query.filter(~Solicitation.id.in_(approved_ids_at_this_level))
        
        # Para Nível 2 (Gestor), filtrar por departamento
        if user_approval_level == 2 and not is_admin:
            user_department = db.query(Department).filter(
                Department.name == current_user.department
            ).first()
            
            if user_department:
                query = query.filter(Solicitation.department_id == user_department.id)
            else:
                # Se o gestor não tem departamento definido, não mostrar solicitações
                return []

    solicitations = query.order_by(
        Solicitation.created_at.asc()
    ).limit(limit).all()

    return [
        {
            "id": sol.id,
            "title": sol.title,
            "description": sol.description,
            "category": sol.category,
            "priority": sol.priority,
            "total_value": float(sol.total_value),
            "expected_delivery": sol.expected_delivery.isoformat() if sol.expected_delivery else None,
            "justification": sol.justification,
            "observations": sol.observations,
            "status": sol.status,
            "current_approval_level": sol.current_approval_level,
            "current_approval_level_name": get_approval_level_name(sol.current_approval_level),
            "created_at": sol.created_at.isoformat(),
            "requester_name": sol.requester.full_name,
            "department_name": sol.department.name,
            "items_count": len(sol.items),
            "additional_info": sol.additional_info,
            "technical_specs": sol.technical_specs,
            "required_quantity": sol.required_quantity,
            "product_link": sol.product_link
        }
        for sol in solicitations
    ]

@app.get("/api/solicitations/awaiting-confirmation")
async def get_awaiting_confirmation(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    limit: int = 50
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificar se é admin
    is_admin = (
        current_user.role in ['admin', 'perfil0'] or
        permissions.get("is_admin", False) or
        permissions.get("approval_level") == 0
    )

    # Apenas Nível 2 (Gestor) e Admin podem acessar
    if permissions.get("approval_level") != 2 and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 2 (Gestor)")

    # Construir query base - solicitações pendentes no nível 2 (aguardando gestor)
    query = db.query(Solicitation).filter(
        Solicitation.status == "pendente",
        Solicitation.current_approval_level == 2  # Solicitações que estão no nível 2 (Gestor)
    )
    
    # Se NÃO for admin, filtrar pelo departamento DESTINO (responsible_department_id)
    if not is_admin:
        # Primeiro tentar usar managed_department_id (novo campo)
        if current_user.managed_department_id:
            query = query.filter(Solicitation.responsible_department_id == current_user.managed_department_id)
        else:
            # Fallback: buscar o departamento do gestor pelo nome
            user_department = db.query(Department).filter(
                Department.name == current_user.department
            ).first()
            
            if user_department:
                # Filtrar por departamento DESTINO (responsible_department_id)
                query = query.filter(Solicitation.responsible_department_id == user_department.id)
            else:
                # Se o gestor não tem departamento definido, não mostrar nenhuma solicitação
                return []
    
    solicitations = query.order_by(Solicitation.created_at.asc()).limit(limit).all()

    return [
        {
            "id": sol.id,
            "title": sol.title,
            "description": sol.description,
            "category": sol.category,
            "priority": sol.priority,
            "total_value": float(sol.total_value),
            "expected_delivery": sol.expected_delivery.isoformat() if sol.expected_delivery else None,
            "justification": sol.justification,
            "observations": sol.observations,
            "additional_info": sol.additional_info,
            "product_link": sol.product_link,
            "status": sol.status,
            "created_at": sol.created_at.isoformat(),
            "requester_name": sol.requester.full_name,
            "requester_email": sol.requester.email,
            "department_name": sol.department.name,
            "items_count": len(sol.items),
            "attachments_count": len(sol.attachments) if hasattr(sol, 'attachments') else 0
        }
        for sol in solicitations
    ]

@app.get("/api/solicitations/awaiting-review")
async def get_awaiting_review(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    limit: int = 50
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Apenas Nível 2 (Seleção) pode acessar
    if permissions.get("approval_level") != 2:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 2")

    # Buscar solicitações que passaram pelo Nível 1 mas ainda não foram revisadas pelo Nível 2
    solicitations = db.query(Solicitation).filter(
        Solicitation.current_approval_level == 2,
        Solicitation.status.in_(["pendente", "em_analise"]),
        Solicitation.reviewed_by == None
    ).order_by(Solicitation.created_at.asc()).limit(limit).all()

    return [
        {
            "id": sol.id,
            "title": sol.title,
            "description": sol.description,
            "category": sol.category,
            "priority": sol.priority,
            "total_value": float(sol.total_value),
            "expected_delivery": sol.expected_delivery.isoformat() if sol.expected_delivery else None,
            "justification": sol.justification,
            "observations": sol.observations,
            "additional_info": sol.additional_info,
            "product_link": sol.product_link,
            "status": sol.status,
            "created_at": sol.created_at.isoformat(),
            "requester_name": sol.requester.full_name,
            "requester_email": sol.requester.email,
            "department_name": sol.department.name,
            "items_count": len(sol.items),
            "attachments_count": len(sol.attachments) if hasattr(sol, 'attachments') else 0
        }
        for sol in solicitations
    ]

@app.post("/api/solicitations/{solicitation_id}/send-to-purchasing")
async def send_to_purchasing(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Gerente (Nível 2) envia solicitação para Compras (Nível 3) após revisar e adicionar informações"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificar se é admin
    is_admin = (
        current_user.role in ['admin', 'perfil0'] or
        permissions.get("is_admin", False) or
        permissions.get("approval_level") == 0
    )

    # Apenas Nível 2 (Gestor) e Admin podem enviar para Compras
    if permissions.get("approval_level") != 2 and not is_admin:
        raise HTTPException(status_code=403, detail="Apenas gerentes (Nível 2) podem enviar para Compras")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Verificar se a solicitação está no nível correto
    if solicitation.current_approval_level != 2:
        raise HTTPException(status_code=400, detail="Solicitação não está aguardando revisão do gestor")

    if solicitation.status != "pendente":
        raise HTTPException(status_code=400, detail="Solicitação não está pendente")

    # Verificar se o gerente é do departamento destino (se não for admin)
    if not is_admin:
        is_manager_of_department = False
        if current_user.managed_department_id:
            is_manager_of_department = (solicitation.responsible_department_id == current_user.managed_department_id)
        else:
            user_department = db.query(Department).filter(
                Department.name == current_user.department
            ).first()
            if user_department:
                is_manager_of_department = (solicitation.responsible_department_id == user_department.id)
        
        if not is_manager_of_department:
            raise HTTPException(status_code=403, detail="Você não é gerente do departamento destino desta solicitação")

    # Avançar para Nível 3 (Compras)
    solicitation.current_approval_level = 3
    solicitation.current_stage = "quotation"
    solicitation.reviewed_by = current_user.id
    solicitation.reviewed_at = datetime.now()
    
    # Adicionar ao pool de tarefas do nível 3
    priority = 2 if solicitation.priority == "urgent" else (1 if solicitation.priority == "high" else 0)
    add_to_task_pool(solicitation_id, 3, priority, db)

    # Registrar histórico
    add_solicitation_history(
        db,
        solicitation_id,
        current_user.id,
        'sent_to_purchasing',
        f'Solicitação enviada para Compras por {current_user.full_name}',
        3
    )

    # Criar notificação para usuários do nível 3 (Compras)
    purchasing_users = db.query(User).join(Role, User.role == Role.code).filter(
        Role.approval_level == 3,
        User.is_active == True
    ).all()

    for user in purchasing_users:
        notification = Notification(
            user_id=user.id,
            solicitation_id=solicitation_id,
            notification_type="new_solicitation",
            title="Nova solicitação para cotação",
            message=f"A solicitação '{solicitation.title}' está aguardando cotação"
        )
        db.add(notification)

    db.commit()

    return {
        "message": "Solicitação enviada para Compras com sucesso",
        "solicitation_id": solicitation_id,
        "new_level": 3,
        "new_stage": "quotation"
    }

@app.post("/api/solicitations/{solicitation_id}/quotations")
async def add_quotation(
    solicitation_id: int,
    quotation_data: QuotationCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Apenas Perfil 3 (Compras) e Admin podem adicionar cotações
    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_compras = current_user.role == 'perfil3' or permissions.get("approval_level") == 3

    if not is_compras and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Perfil 3 (Compras)")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Verificar se já existem 3 cotações
    existing_count = db.query(Quotation).filter(
        Quotation.solicitation_id == solicitation_id,
        Quotation.status == "active"
    ).count()

    if existing_count >= 3:
        raise HTTPException(status_code=400, detail="Limite de 3 cotações por solicitação atingido")

    quotation = Quotation(
        solicitation_id=solicitation_id,
        supplier_id=quotation_data.supplier_id,
        total_amount=quotation_data.total_amount,
        validity_date=quotation_data.validity_date,
        notes=quotation_data.notes,
        status="active"
    )

    db.add(quotation)
    db.flush()

    # Notificar todos os stakeholders sobre a nova cotação
    notify_all_stakeholders(
        db,
        solicitation_id,
        'quotation',
        f'Cotação Adicionada - Solicitação #{solicitation_id}',
        f'{current_user.full_name} adicionou uma cotação à solicitação "{solicitation.title}". Fornecedor: {quotation.supplier.name if quotation.supplier else "N/A"}. Valor: R$ {float(quotation_data.total_amount):,.2f}.',
        actor_id=current_user.id
    )

    # Se atingiu 3 cotações, enviar para Nível 4 (Gerência)
    if existing_count + 1 >= 3:
        solicitation.current_approval_level = 4
        solicitation.current_stage = "purchase_approval"
        solicitation.status = "em_analise"

        # Registrar histórico
        add_solicitation_history(
            db,
            solicitation_id,
            current_user.id,
            'quotations_completed',
            f'Cotações completas. Enviado para Gerência (Nível 4)',
            4
        )

        # Calcular valor total das cotações
        total_value = db.query(func.sum(Quotation.total_amount)).filter(
            Quotation.solicitation_id == solicitation_id,
            Quotation.status == "active"
        ).scalar() or Decimal('0.00')

        # Notificar Nível 4 (Gerência) com função específica
        notify_level_4_for_approval(
            db,
            solicitation_id,
            solicitation.title,
            current_user.full_name,
            total_value,
            existing_count + 1
        )
        
        # Notificar todos os stakeholders sobre a escalação
        notify_all_stakeholders(
            db,
            solicitation_id,
            'escalation',
            f'Cotações Completas - Solicitação #{solicitation_id}',
            f'A solicitação "{solicitation.title}" atingiu 3 cotações e foi enviada para aprovação da Gerência (Nível 4).',
            actor_id=current_user.id,
            include_next_level=True,
            next_level=4
        )

    db.commit()
    db.refresh(quotation)

    return {
        "id": quotation.id,
        "solicitation_id": quotation.solicitation_id,
        "supplier_id": quotation.supplier_id,
        "supplier_name": quotation.supplier.name,
        "total_amount": float(quotation.total_amount),
        "validity_date": quotation.validity_date.isoformat() if quotation.validity_date else None,
        "notes": quotation.notes,
        "status": quotation.status
    }


@app.post("/api/solicitations/{solicitation_id}/submit-quotation")
async def submit_quotation_for_approval(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Envia cotação para aprovação do Nível 4 (Gerência) manualmente, mesmo sem 3 cotações"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_compras = current_user.role == 'perfil3' or permissions.get("approval_level") == 3

    if not is_compras and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 3 (Compras)")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    if solicitation.current_approval_level != 3:
        raise HTTPException(status_code=400, detail="Solicitação não está no estágio de cotação")

    # Verificar se há pelo menos 1 cotação
    quotation_count = db.query(Quotation).filter(
        Quotation.solicitation_id == solicitation_id,
        Quotation.status == "active"
    ).count()

    if quotation_count == 0:
        raise HTTPException(status_code=400, detail="Necessário pelo menos uma cotação para enviar para aprovação")

    # Calcular valor total das cotações
    total_value = db.query(func.sum(Quotation.total_amount)).filter(
        Quotation.solicitation_id == solicitation_id,
        Quotation.status == "active"
    ).scalar() or Decimal('0.00')

    # Atualizar solicitação para nível 4
    solicitation.current_approval_level = 4
    solicitation.current_stage = "purchase_approval"
    solicitation.status = "em_analise"

    # Registrar histórico
    add_solicitation_history(
        db,
        solicitation_id,
        current_user.id,
        'quotation_submitted',
        f'Cotação enviada para aprovação da Gerência (Nível 4) com {quotation_count} cotação(ões)',
        4
    )

    # Notificar Nível 4 (Gerência)
    notify_level_4_for_approval(
        db,
        solicitation_id,
        solicitation.title,
        current_user.full_name,
        total_value,
        quotation_count
    )

    db.commit()

    return {
        "success": True,
        "message": f"Cotação enviada para aprovação da Gerência com {quotation_count} cotação(ões)",
        "solicitation_id": solicitation_id,
        "new_level": 4,
        "new_stage": "purchase_approval",
        "quotation_count": quotation_count,
        "total_value": float(total_value)
    }


@app.get("/api/solicitations/{solicitation_id}/quotations")
async def get_quotations(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    get_current_user(token, db)

    quotations = db.query(Quotation).filter(
        Quotation.solicitation_id == solicitation_id
    ).all()

    return [
        {
            "id": q.id,
            "supplier_id": q.supplier_id,
            "supplier_name": q.supplier.name,
            "supplier_cnpj": q.supplier.cnpj,
            "total_amount": float(q.total_amount),
            "validity_date": q.validity_date.isoformat() if q.validity_date else None,
            "notes": q.notes,
            "status": q.status,
            "created_at": q.created_at.isoformat()
        }
        for q in quotations
    ]

@app.delete("/api/quotations/{quotation_id}")
async def delete_quotation(
    quotation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if permissions.get("approval_level") != 3 and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 3 (Compras)")

    quotation = db.query(Quotation).filter(Quotation.id == quotation_id).first()
    if not quotation:
        raise HTTPException(status_code=404, detail="Cotação não encontrada")

    db.delete(quotation)
    db.commit()

    return {"message": "Cotação deletada com sucesso"}

@app.post("/api/solicitations/{solicitation_id}/create-purchase-order")
async def create_purchase_order(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Apenas Nível 3 (Compras) e Admin podem criar pedidos de compra
    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    is_compras = current_user.role == 'perfil3' or permissions.get("approval_level") == 3

    if not is_compras and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 3 (Compras)")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Gerar número do pedido
    import random
    import string
    request_number = f"PC-{datetime.now().year}-{''.join(random.choices(string.digits, k=6))}"

    # Criar pedido de compra
    purchase_request = PurchaseRequest(
        request_number=request_number,
        solicitation_id=solicitation_id,
        title=solicitation.title,
        description=solicitation.description,
        requester_id=solicitation.requester_id,
        department_id=solicitation.department_id,
        total_amount=solicitation.total_value,
        status="created",
        priority=solicitation.priority
    )

    db.add(purchase_request)

    # Atualizar status da solicitação para indicar que pedido foi criado
    solicitation.status = "pedido_criado"
    solicitation.current_approval_level = 4  # Enviar para Gerência

    # Registrar no histórico
    add_solicitation_history(
        db,
        solicitation_id,
        current_user.id,
        'purchase_order_created',
        f'Pedido de compra {request_number} criado pelo setor de Compras',
        4
    )

    # Notificar todos os stakeholders sobre pedido de compra
    notify_all_stakeholders(
        db,
        solicitation_id,
        'new_purchase_order',
        f'Pedido de Compra {request_number} Criado',
        f'O setor de Compras criou o pedido "{request_number}" para a solicitação "{solicitation.title}". Aguardando aprovação gerencial.',
        actor_id=current_user.id,
        include_next_level=True,
        next_level=4
    )

    db.commit()
    db.refresh(purchase_request)

    return {
        "message": "Pedido de compra criado com sucesso",
        "purchase_order_number": request_number,
        "purchase_order_id": purchase_request.id
    }

@app.get("/api/solicitations/manager-reviews")
async def get_manager_reviews(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    limit: int = 100,
    sort_by: str = "date",
    status_filter: str = "pending"
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificar se é admin de múltiplas formas
    is_admin = (
        current_user.role in ['admin', 'perfil0'] or
        permissions.get("is_admin", False) or
        permissions.get("approval_level") == 0
    )

    # Nível 2 (Gestores/Seleção) e Nível 4 (Gerencial) podem acessar
    user_level = permissions.get("approval_level")
    if user_level not in [2, 4] and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito aos Níveis 2 e 4")

    # Buscar solicitações baseado no nível do usuário
    if is_admin:
        # Admin vê todas
        query = db.query(Solicitation)
    elif user_level == 2:
        # Nível 2 vê apenas do seu departamento
        query = db.query(Solicitation).join(Department).filter(
            Department.name == current_user.department
        )
    else:
        # Nível 4 vê todas as solicitações
        query = db.query(Solicitation)

    # Filtrar por status se solicitado
    if status_filter == "pending":
        if user_level == 4:
            # Nível 4 vê solicitações pendentes nos níveis 4 E 5
            query = query.filter(
                Solicitation.current_approval_level.in_([4, 5]),
                Solicitation.status.in_(["pendente", "em_analise", "em_financeiro", "aprovada"])
            )
            # Excluir já aprovadas por este usuário no nível 4, APENAS se ainda estão no nível 4
            # Solicitações que já passaram para nível 5 devem permanecer visíveis
            approved_and_still_at_level4 = db.query(Approval.solicitation_id).join(
                Solicitation, Approval.solicitation_id == Solicitation.id
            ).filter(
                Approval.approval_level == 4,
                Approval.approver_id == current_user.id,
                Approval.action == "aprovada",
                Solicitation.current_approval_level == 4  # Ainda no nível 4
            ).all()
            approved_ids = [a[0] for a in approved_and_still_at_level4]
            if approved_ids:
                query = query.filter(~Solicitation.id.in_(approved_ids))
        else:
            query = query.filter(
                Solicitation.current_approval_level == user_level,
                Solicitation.status.in_(["pendente", "em_analise"])
            )
            # Excluir já aprovadas por este usuário
            approved_solicitations = db.query(Approval.solicitation_id).filter(
                Approval.approval_level == user_level,
                Approval.approver_id == current_user.id,
                Approval.action == "aprovada"
            ).all()
            approved_ids = [a[0] for a in approved_solicitations]
            if approved_ids:
                query = query.filter(~Solicitation.id.in_(approved_ids))
    elif status_filter == "approved":
        query = query.filter(Solicitation.status == "aprovada")
    elif status_filter == "rejected":
        query = query.filter(Solicitation.status == "rejeitada")
    # status_filter == "all" não adiciona filtro

    # Ordenação
    if sort_by == "priority":
        priority_order = {
            "urgente": 1,
            "alta": 2,
            "media": 3,
            "baixa": 4
        }
        solicitations = query.all()
        solicitations.sort(key=lambda x: priority_order.get(x.priority, 5))
        solicitations = solicitations[:limit]
    else:
        solicitations = query.order_by(Solicitation.created_at.desc()).limit(limit).all()

    return [
        {
            "id": sol.id,
            "title": sol.title,
            "description": sol.description,
            "category": sol.category,
            "priority": sol.priority,
            "total_value": float(sol.total_value),
            "expected_delivery": sol.expected_delivery.isoformat() if sol.expected_delivery else None,
            "justification": sol.justification,
            "status": sol.status,
            "current_approval_level": sol.current_approval_level,
            "current_approval_level_name": get_approval_level_name(sol.current_approval_level),
            "created_at": sol.created_at.isoformat(),
            "requester_name": sol.requester.full_name,
            "department_name": sol.department.name,
            "items_count": len(sol.items),
            "due_date": sol.expected_delivery.isoformat() if sol.expected_delivery else None
        }
        for sol in solicitations
    ]

@app.get("/api/solicitations/all")
async def get_all_solicitations(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    limit: int = 100,
    stage: str = None
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    approval_level = permissions.get("approval_level")
    
    query = db.query(Solicitation)
    
    if is_admin:
        # Admin vê todas as solicitações
        pass
    elif approval_level == 1:
        # Nível 1 (Solicitante) vê apenas suas próprias solicitações
        query = query.filter(Solicitation.requester_id == current_user.id)
    elif approval_level == 2:
        # Nível 2 (Gestor/Tecnologia) - Em "Todas as Solicitações" vê TODAS para visualização
        # A filtragem por departamento ocorre apenas em "Aguardando Confirmação"
        pass
    elif approval_level == 3:
        query = query.filter(
            Solicitation.current_stage == "quotation",
            Solicitation.status.in_(["pendente", "em_analise"])
        )
    elif approval_level == 4:
        # Nível 4 (Gerência) vê TODAS as solicitações em "Todas as Solicitações"
        pass
    elif approval_level == 5:
        query = query.filter(
            Solicitation.current_stage == "finance",
            Solicitation.status.in_(["pendente", "em_analise", "em_financeiro"])
        )
    else:
        can_view_all = permissions.get("can_view_all_solicitations", False)
        if not can_view_all:
            query = query.filter(Solicitation.requester_id == current_user.id)
    
    if stage:
        query = query.filter(Solicitation.current_stage == stage)
    
    solicitations = query.order_by(Solicitation.created_at.desc()).limit(limit).all()

    result = []
    for sol in solicitations:
        # Determinar se o usuário pode editar esta solicitação
        can_edit_level2 = False

        # Admin sempre pode editar
        if is_admin:
            can_edit_level2 = True
        # Nível 2 (Gestor) pode editar APENAS se:
        # 1. A solicitação pertence ao departamento que ele gerencia (responsible_department_id)
        # 2. A solicitação está no nível 2 OU nível 1
        # 3. Ainda não foi revisada (reviewed_by is None)
        # 4. Status é pendente ou em_analise
        elif permissions.get("approval_level") == 2:
            # Verificar se a solicitação pertence ao departamento gerenciado pelo usuário
            user_dept_id = current_user.managed_department_id
            if not user_dept_id:
                # Fallback: buscar departamento pelo nome
                user_department = db.query(Department).filter(
                    Department.name == current_user.department
                ).first()
                user_dept_id = user_department.id if user_department else None
            
            # Só pode editar se for do seu departamento
            is_from_user_department = (sol.responsible_department_id == user_dept_id) if user_dept_id else False
            
            can_edit_level2 = (
                is_from_user_department and
                sol.current_approval_level in [1, 2] and 
                sol.reviewed_by is None and
                sol.status in ["pendente", "em_analise"]
            )

        current_stage = sol.current_stage or "responsible"
        result.append({
            "id": sol.id,
            "title": sol.title,
            "description": sol.description,
            "category": sol.category,
            "priority": sol.priority,
            "total_value": float(sol.total_value) if sol.total_value else 0.0,
            "expected_delivery": sol.expected_delivery.isoformat() if sol.expected_delivery else None,
            "justification": sol.justification,
            "observations": sol.observations,
            "status": sol.status,
            "current_approval_level": sol.current_approval_level,
            "current_approval_level_name": get_approval_level_name(sol.current_approval_level),
            "current_stage": current_stage,
            "current_stage_name": get_stage_name(current_stage),
            "responsible_department_id": sol.responsible_department_id,
            "responsible_department_name": sol.responsible_department.name if sol.responsible_department else None,
            "created_at": sol.created_at.isoformat() if sol.created_at else datetime.now().isoformat(),
            "requester_name": sol.requester.full_name if sol.requester else "Desconhecido",
            "department_name": sol.department.name if sol.department else "Desconhecido",
            "items_count": len(sol.items) if sol.items else 0,
            "destination_id": sol.destination_id,
            "destination_name": sol.destination_obj.name if sol.destination_obj else None,
            "can_edit_level2": can_edit_level2
        })

    return result

@app.get("/api/financial/pending-approval")
async def get_financial_pending_approval(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Retorna solicitações aprovadas pelo nível 4 aguardando aprovação do nível 5 (Financeiro)"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Nível 5 (Financeiro) e Admin. Nível 3 opcional por configuração do sistema.
    if not can_access_financial_module(current_user, permissions, db):
        raise HTTPException(status_code=403, detail="Acesso restrito ao módulo financeiro")

    # Buscar solicitações que:
    # 1. Estão no estágio "finance" (aprovadas pelo nível 4)
    # 2. Ou estão no nível de aprovação 5
    # 3. E ainda não foram totalmente aprovadas pelo financeiro
    pending = db.query(Solicitation).filter(
        or_(
            Solicitation.current_stage == "finance",
            Solicitation.current_approval_level == 5
        ),
        Solicitation.status.in_(["pendente", "em_analise"]),
        Solicitation.scheduled_release_date.is_(None)
    ).order_by(Solicitation.created_at.asc()).all()

    result = []
    for sol in pending:
        # Buscar valor do orçamento aprovado no nível 4
        budget = db.query(Budget).filter(Budget.solicitation_id == sol.id).first()
        budget_value = 0.0
        if budget:
            budget_items = db.query(BudgetItem).filter(BudgetItem.budget_id == budget.id).all()
            for item in budget_items:
                # Buscar o menor preço dos fornecedores para este item
                best_price = db.query(BudgetItemSupplier).filter(
                    BudgetItemSupplier.budget_item_id == item.id
                ).order_by(BudgetItemSupplier.unit_price.asc()).first()
                
                unit_price = float(best_price.unit_price) if best_price else 0
                budget_value += unit_price * int(item.quantity or 1)
        
        result.append({
            "id": sol.id,
            "title": sol.title,
            "requester_name": sol.requester.full_name if sol.requester else "Desconhecido",
            "department_name": sol.department.name if sol.department else "Desconhecido",
            "total_value": float(sol.total_value) if sol.total_value else 0.0,
            "budget_value": budget_value,
            "priority": sol.priority,
            "created_at": sol.created_at.isoformat() if sol.created_at else None,
            "current_stage": sol.current_stage,
            "current_approval_level": sol.current_approval_level
        })
    
    return result

@app.get("/api/financial/pending-scheduling")
async def get_pending_scheduling(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Retorna solicitações aprovadas pelo nível 5 aguardando agendamento de liberação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Nível 5 (Financeiro) e Admin. Nível 3 opcional por configuração do sistema.
    if not can_access_financial_module(current_user, permissions, db):
        raise HTTPException(status_code=403, detail="Acesso restrito ao módulo financeiro")

    # Buscar solicitações aguardando agendamento (aprovadas no nível 5, mas sem data de liberação)
    pending = db.query(Solicitation).filter(
        Solicitation.status == "em_financeiro",
        Solicitation.scheduled_release_date.is_(None)
    ).order_by(Solicitation.created_at.asc()).all()

    result = []
    for sol in pending:
        level4_approval = db.query(Approval).filter(
            Approval.solicitation_id == sol.id,
            Approval.approval_level == 4,
            Approval.action == "aprovada"
        ).order_by(Approval.created_at.desc()).first()
        
        # Prioridade: approved_value do Nível 4 > final_approved_value > recalcular da menor cotação > total_value
        # Usar verificações explícitas 'is None' para diferenciar de valores zero
        approved_value = None
        if level4_approval and level4_approval.approved_value is not None:
            approved_value = float(level4_approval.approved_value)
        elif sol.final_approved_value is not None and float(sol.final_approved_value) > 0:
            approved_value = float(sol.final_approved_value)
        
        # Se ainda não tiver valor válido, recalcular da menor cotação (para registros antigos)
        if approved_value is None or approved_value == 0:
            # Tentar itens de cotação - QuotationItem está ligado à Quotation via quotation_id
            quotation_items = db.query(QuotationItem).join(Quotation).filter(
                Quotation.solicitation_id == sol.id
            ).all()
            
            if quotation_items:
                item_min_prices = {}
                for qi in quotation_items:
                    item_key = qi.item_name or f"item_{qi.id}"
                    # Verificação explícita de valores não nulos e maiores que zero
                    if qi.unit_price is not None and qi.quantity is not None:
                        price = float(qi.unit_price) if qi.unit_price else 0
                        qty = float(qi.quantity) if qi.quantity else 1
                        if price > 0:
                            total = price * qty
                            if item_key not in item_min_prices or total < item_min_prices[item_key]:
                                item_min_prices[item_key] = total
                
                if item_min_prices:
                    calculated_value = sum(item_min_prices.values())
                    if calculated_value > 0:
                        approved_value = calculated_value
            
            # Se ainda não tiver, tentar cotações formais
            if approved_value is None or approved_value == 0:
                lowest_quotation = db.query(Quotation).filter(
                    Quotation.solicitation_id == sol.id,
                    Quotation.total_amount > 0
                ).order_by(Quotation.total_amount.asc()).first()
                
                if lowest_quotation and lowest_quotation.total_amount:
                    approved_value = float(lowest_quotation.total_amount)
        
        # Fallback: tentar calcular a partir dos BudgetItems (orçamentos do Nível 3)
        if approved_value is None or approved_value == 0:
            budget = db.query(Budget).filter(Budget.solicitation_id == sol.id).first()
            if budget:
                budget_total = 0
                budget_items = db.query(BudgetItem).filter(BudgetItem.budget_id == budget.id).all()
                for item in budget_items:
                    best_supplier = db.query(BudgetItemSupplier).filter(
                        BudgetItemSupplier.budget_item_id == item.id
                    ).order_by(BudgetItemSupplier.unit_price.asc()).first()
                    if best_supplier and best_supplier.unit_price:
                        budget_total += float(best_supplier.unit_price) * int(item.quantity or 1)
                if budget_total > 0:
                    approved_value = budget_total
        
        # Fallback: tentar calcular a partir dos itens da solicitação
        if approved_value is None or approved_value == 0:
            # Tentar calcular a partir dos itens (SolicitationItem) da solicitação
            if hasattr(sol, 'items') and sol.items:
                items_total = 0
                for item in sol.items:
                    if item.quantity and item.unit_price:
                        items_total += float(item.quantity) * float(item.unit_price)
                if items_total > 0:
                    approved_value = items_total
        
        # Fallback final: usar total_value
        if approved_value is None or approved_value == 0:
            approved_value = float(sol.total_value) if sol.total_value else 0.0
        
        result.append({
            "id": sol.id,
            "title": sol.title,
            "requester_name": sol.requester.full_name if sol.requester else "Desconhecido",
            "department_name": sol.department.name if sol.department else "Desconhecido",
            "total_value": float(sol.total_value) if sol.total_value else 0.0,
            "approved_value": approved_value,
            "priority": sol.priority,
            "created_at": sol.created_at.isoformat() if sol.created_at else None
        })
    
    return result

@app.get("/api/financial/scheduled-releases")
async def get_scheduled_releases(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Nível 5 (Financeiro) e Admin. Nível 3 opcional por configuração do sistema.
    if not can_access_financial_module(current_user, permissions, db):
        raise HTTPException(status_code=403, detail="Acesso restrito ao módulo financeiro")

    # Buscar solicitações que foram agendadas para liberação
    scheduled = db.query(Solicitation).filter(
        Solicitation.scheduled_release_date.isnot(None),
        Solicitation.status == "aprovada"
    ).order_by(Solicitation.scheduled_release_date.asc()).all()

    result = []
    for sol in scheduled:
        # Buscar o valor aprovado pelo Nível 4 (Gerente de Compras)
        level4_approval = db.query(Approval).filter(
            Approval.solicitation_id == sol.id,
            Approval.approval_level == 4,
            Approval.action == "aprovada"
        ).order_by(Approval.created_at.desc()).first()
        
        # Prioridade: approved_value do Nível 4 > final_approved_value > recalcular da menor cotação > total_value
        # Usar verificações explícitas 'is None' para diferenciar de valores zero
        approved_value = None
        if level4_approval and level4_approval.approved_value is not None:
            approved_value = float(level4_approval.approved_value)
        elif sol.final_approved_value is not None and float(sol.final_approved_value) > 0:
            approved_value = float(sol.final_approved_value)
        
        # Se ainda não tiver valor válido, recalcular da menor cotação (para registros antigos)
        if approved_value is None or approved_value == 0:
            # Tentar itens de cotação - QuotationItem está ligado à Quotation via quotation_id
            quotation_items = db.query(QuotationItem).join(Quotation).filter(
                Quotation.solicitation_id == sol.id
            ).all()
            
            if quotation_items:
                item_min_prices = {}
                for qi in quotation_items:
                    item_key = qi.item_name or f"item_{qi.id}"
                    # Verificação explícita de valores não nulos e maiores que zero
                    if qi.unit_price is not None and qi.quantity is not None:
                        price = float(qi.unit_price) if qi.unit_price else 0
                        qty = float(qi.quantity) if qi.quantity else 1
                        if price > 0:
                            total = price * qty
                            if item_key not in item_min_prices or total < item_min_prices[item_key]:
                                item_min_prices[item_key] = total
                
                if item_min_prices:
                    calculated_value = sum(item_min_prices.values())
                    if calculated_value > 0:
                        approved_value = calculated_value
            
            # Se ainda não tiver, tentar cotações formais
            if approved_value is None or approved_value == 0:
                lowest_quotation = db.query(Quotation).filter(
                    Quotation.solicitation_id == sol.id,
                    Quotation.total_amount > 0
                ).order_by(Quotation.total_amount.asc()).first()
                
                if lowest_quotation and lowest_quotation.total_amount:
                    approved_value = float(lowest_quotation.total_amount)
        
        # Fallback: tentar calcular a partir dos BudgetItems (orçamentos do Nível 3)
        if approved_value is None or approved_value == 0:
            budget = db.query(Budget).filter(Budget.solicitation_id == sol.id).first()
            if budget:
                budget_total = 0
                budget_items = db.query(BudgetItem).filter(BudgetItem.budget_id == budget.id).all()
                for item in budget_items:
                    best_supplier = db.query(BudgetItemSupplier).filter(
                        BudgetItemSupplier.budget_item_id == item.id
                    ).order_by(BudgetItemSupplier.unit_price.asc()).first()
                    if best_supplier and best_supplier.unit_price:
                        budget_total += float(best_supplier.unit_price) * int(item.quantity or 1)
                if budget_total > 0:
                    approved_value = budget_total
        
        # Fallback: tentar calcular a partir dos itens da solicitação
        if approved_value is None or approved_value == 0:
            # Tentar calcular a partir dos itens (SolicitationItem) da solicitação
            if hasattr(sol, 'items') and sol.items:
                items_total = 0
                for item in sol.items:
                    if item.quantity and item.unit_price:
                        items_total += float(item.quantity) * float(item.unit_price)
                if items_total > 0:
                    approved_value = items_total
        
        # Fallback final: usar total_value
        if approved_value is None or approved_value == 0:
            approved_value = float(sol.total_value) if sol.total_value else 0.0
        
        result.append({
            "id": sol.id,
            "title": sol.title,
            "requester": sol.requester.full_name if sol.requester else "Desconhecido",
            "department": sol.department.name if sol.department else "Desconhecido",
            "total_value": float(sol.total_value) if sol.total_value else 0.0,
            "approved_value": approved_value,
            "final_approved_value": approved_value,  # Mantém compatibilidade
            "scheduled_release_date": sol.scheduled_release_date.isoformat() if sol.scheduled_release_date else None,
            "release_notes": sol.release_notes,
            "payment_type": sol.payment_type
        })
    
    return result

@app.get("/api/financial/stats")
async def get_financial_stats(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Retorna estatísticas financeiras e dados para o mapa de pagamentos"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Nível 5 (Financeiro) e Admin. Nível 3 opcional por configuração do sistema.
    if not can_access_financial_module(current_user, permissions, db):
        raise HTTPException(status_code=403, detail="Acesso restrito ao módulo financeiro")

    from datetime import date, timedelta
    from calendar import monthrange
    
    today = date.today()
    current_month_start = date(today.year, today.month, 1)
    current_month_end = date(today.year, today.month, monthrange(today.year, today.month)[1])
    
    if today.month == 12:
        next_month_start = date(today.year + 1, 1, 1)
        next_month_end = date(today.year + 1, 1, monthrange(today.year + 1, 1)[1])
    else:
        next_month_start = date(today.year, today.month + 1, 1)
        next_month_end = date(today.year, today.month + 1, monthrange(today.year, today.month + 1)[1])

    # Todas as liberações agendadas
    all_scheduled = db.query(Solicitation).filter(
        Solicitation.scheduled_release_date.isnot(None),
        Solicitation.status == "aprovada"
    ).all()

    total_scheduled = sum(float(s.final_approved_value or s.total_value or 0) for s in all_scheduled)
    count_scheduled = len(all_scheduled)

    # Próxima liberação
    next_release = db.query(Solicitation).filter(
        Solicitation.scheduled_release_date >= today,
        Solicitation.status == "aprovada"
    ).order_by(Solicitation.scheduled_release_date.asc()).first()

    # Este mês
    month_releases = [s for s in all_scheduled 
                      if s.scheduled_release_date and current_month_start <= s.scheduled_release_date <= current_month_end]
    month_total = sum(float(s.final_approved_value or s.total_value or 0) for s in month_releases)
    month_count = len(month_releases)

    # Próximo mês
    next_month_releases = [s for s in all_scheduled 
                           if s.scheduled_release_date and next_month_start <= s.scheduled_release_date <= next_month_end]
    next_month_total = sum(float(s.final_approved_value or s.total_value or 0) for s in next_month_releases)
    next_month_count = len(next_month_releases)

    # Dados para o calendário (todas as liberações dos próximos 12 meses)
    calendar_end = date(today.year + 1, today.month, today.day)
    releases_by_date = []
    
    for sol in all_scheduled:
        if sol.scheduled_release_date:
            releases_by_date.append({
                "date": sol.scheduled_release_date.isoformat(),
                "title": sol.title,
                "value": float(sol.final_approved_value or sol.total_value or 0),
                "status": "scheduled"  # Could be 'paid' if we track that
            })

    return {
        "total_scheduled": total_scheduled,
        "count_scheduled": count_scheduled,
        "next_release_date": next_release.scheduled_release_date.isoformat() if next_release and next_release.scheduled_release_date else None,
        "next_release_value": float(next_release.final_approved_value or next_release.total_value or 0) if next_release else None,
        "month_total": month_total,
        "month_count": month_count,
        "next_month_total": next_month_total,
        "next_month_count": next_month_count,
        "releases_by_date": releases_by_date
    }


# ===========================
# ENDPOINTS NÍVEL 4 - GERENTE DE COMPRAS
# ===========================

@app.get("/api/purchasing-manager/pending-quotations")
async def get_pending_quotations_for_level4(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Retorna solicitações com cotações prontas aguardando aprovação do Nível 4"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    user_level = permissions.get("approval_level", 0)

    if user_level != 4 and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 4 (Gerente de Compras)")

    solicitations = db.query(Solicitation).filter(
        Solicitation.current_stage == "purchase_approval",
        Solicitation.status.in_(["pendente", "em_analise"])
    ).order_by(Solicitation.created_at.desc()).all()

    result = []
    for sol in solicitations:
        quotations = db.query(Quotation).filter(
            Quotation.solicitation_id == sol.id,
            Quotation.status == "active"
        ).all()

        quotation_list = []
        for q in quotations:
            quotation_list.append({
                "id": q.id,
                "supplier_name": q.supplier.name if q.supplier else "Desconhecido",
                "supplier_cnpj": q.supplier.cnpj if q.supplier else None,
                "total_amount": float(q.total_amount),
                "validity_date": q.validity_date.isoformat() if q.validity_date else None,
                "notes": q.notes
            })

        # Buscar orçamento do Nível 3 (Budget)
        budget = db.query(Budget).filter(
            Budget.solicitation_id == sol.id
        ).first()
        
        budget_info = None
        budget_total = 0.0
        if budget:
            budget_items = db.query(BudgetItem).filter(BudgetItem.budget_id == budget.id).all()
            budget_items_list = []
            for item in budget_items:
                # Buscar o menor preço dos fornecedores para este item
                best_price = db.query(BudgetItemSupplier).filter(
                    BudgetItemSupplier.budget_item_id == item.id
                ).order_by(BudgetItemSupplier.unit_price.asc()).first()
                
                unit_price = float(best_price.unit_price) if best_price else 0
                item_total = unit_price * int(item.quantity or 1)
                budget_total += item_total
                
                supplier_name = None
                if best_price and best_price.supplier:
                    supplier_name = best_price.supplier.name
                
                budget_items_list.append({
                    "id": item.id,
                    "item_name": item.item_name,
                    "quantity": item.quantity,
                    "unit_price": unit_price,
                    "total": item_total,
                    "supplier_name": supplier_name
                })
            
            budget_info = {
                "id": budget.id,
                "notes": budget.notes,
                "attached_quotation": budget.attached_quotation,
                "status": budget.status,
                "total_value": budget_total,
                "items": budget_items_list,
                "created_at": budget.created_at.isoformat() if budget.created_at else None
            }

        result.append({
            "id": sol.id,
            "title": sol.title,
            "description": sol.description,
            "category": sol.category,
            "priority": sol.priority,
            "total_value": float(sol.total_value) if sol.total_value else 0.0,
            "budget_value": budget_total,
            "justification": sol.justification,
            "observations": sol.observations,
            "status": sol.status,
            "current_stage": sol.current_stage,
            "created_at": sol.created_at.isoformat(),
            "requester_name": sol.requester.full_name if sol.requester else "Desconhecido",
            "department_name": sol.department.name if sol.department else "Desconhecido",
            "quotations": quotation_list,
            "quotations_count": len(quotation_list),
            "lowest_quotation": min([q["total_amount"] for q in quotation_list]) if quotation_list else 0,
            "budget": budget_info
        })

    return result


@app.get("/api/purchasing-manager/stats")
async def get_purchasing_manager_stats(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    period: str = "month"
):
    """Retorna estatísticas para o dashboard do Nível 4 com filtros temporais"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    user_level = permissions.get("approval_level", 0)

    if user_level != 4 and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 4 (Gerente de Compras)")

    today = date.today()
    
    # Definir período de filtro
    if period == "today":
        start_date = today
        end_date = today
    elif period == "week":
        start_date = today - timedelta(days=today.weekday())
        end_date = start_date + timedelta(days=6)
    elif period == "month":
        start_date = today.replace(day=1)
        next_month = (today.replace(day=28) + timedelta(days=4)).replace(day=1)
        end_date = next_month - timedelta(days=1)
    elif period == "year":
        start_date = today.replace(month=1, day=1)
        end_date = today.replace(month=12, day=31)
    else:
        start_date = today.replace(day=1)
        next_month = (today.replace(day=28) + timedelta(days=4)).replace(day=1)
        end_date = next_month - timedelta(days=1)

    # Consultas com filtro de data
    pending_query = db.query(Solicitation).filter(
        Solicitation.current_stage == "purchase_approval",
        Solicitation.status.in_(["pendente", "em_analise"])
    )

    approved_query = db.query(Approval).filter(
        Approval.approval_level == 4,
        Approval.action == "aprovada"
    )

    rejected_query = db.query(Approval).filter(
        Approval.approval_level == 4,
        Approval.action == "rejeitada"
    )

    more_info_query = db.query(Approval).filter(
        Approval.approval_level == 4,
        Approval.action == "mais_informacoes"
    )

    # Aplicar filtro de período nas aprovações (usando created_at)
    approved_in_period = approved_query.filter(
        func.date(Approval.created_at) >= start_date,
        func.date(Approval.created_at) <= end_date
    ).count()

    rejected_in_period = rejected_query.filter(
        func.date(Approval.created_at) >= start_date,
        func.date(Approval.created_at) <= end_date
    ).count()

    more_info_in_period = more_info_query.filter(
        func.date(Approval.created_at) >= start_date,
        func.date(Approval.created_at) <= end_date
    ).count()

    pending_count = pending_query.count()
    total_approved = approved_query.count()
    total_rejected = rejected_query.count()
    total_more_info = more_info_query.count()

    # Dados para gráfico por dia/semana/mês
    chart_data = []
    if period == "today":
        chart_data = [{
            "label": today.strftime("%d/%m"),
            "approved": approved_in_period,
            "rejected": rejected_in_period,
            "more_info": more_info_in_period
        }]
    elif period == "week":
        for i in range(7):
            day = start_date + timedelta(days=i)
            day_approved = approved_query.filter(func.date(Approval.created_at) == day).count()
            day_rejected = rejected_query.filter(func.date(Approval.created_at) == day).count()
            day_more_info = more_info_query.filter(func.date(Approval.created_at) == day).count()
            chart_data.append({
                "label": day.strftime("%a %d"),
                "approved": day_approved,
                "rejected": day_rejected,
                "more_info": day_more_info
            })
    elif period == "month":
        for week in range(5):
            week_start = start_date + timedelta(weeks=week)
            week_end = min(week_start + timedelta(days=6), end_date)
            if week_start > end_date:
                break
            week_approved = approved_query.filter(
                func.date(Approval.created_at) >= week_start,
                func.date(Approval.created_at) <= week_end
            ).count()
            week_rejected = rejected_query.filter(
                func.date(Approval.created_at) >= week_start,
                func.date(Approval.created_at) <= week_end
            ).count()
            week_more_info = more_info_query.filter(
                func.date(Approval.created_at) >= week_start,
                func.date(Approval.created_at) <= week_end
            ).count()
            chart_data.append({
                "label": f"Sem {week + 1}",
                "approved": week_approved,
                "rejected": week_rejected,
                "more_info": week_more_info
            })
    elif period == "year":
        for month in range(1, 13):
            month_start = today.replace(month=month, day=1)
            if month == 12:
                month_end = month_start.replace(day=31)
            else:
                month_end = (month_start.replace(month=month + 1) - timedelta(days=1))
            month_approved = approved_query.filter(
                func.date(Approval.created_at) >= month_start,
                func.date(Approval.created_at) <= month_end
            ).count()
            month_rejected = rejected_query.filter(
                func.date(Approval.created_at) >= month_start,
                func.date(Approval.created_at) <= month_end
            ).count()
            month_more_info = more_info_query.filter(
                func.date(Approval.created_at) >= month_start,
                func.date(Approval.created_at) <= month_end
            ).count()
            chart_data.append({
                "label": month_start.strftime("%b"),
                "approved": month_approved,
                "rejected": month_rejected,
                "more_info": month_more_info
            })

    return {
        "pending": pending_count,
        "approved": total_approved,
        "approved_in_period": approved_in_period,
        "rejected": total_rejected,
        "rejected_in_period": rejected_in_period,
        "more_info": total_more_info,
        "more_info_in_period": more_info_in_period,
        "period": period,
        "chart_data": chart_data
    }


@app.post("/api/purchasing-manager/{solicitation_id}/evaluate")
async def evaluate_quotation_level4(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    action: str = None,
    comments: str = None,
    selected_quotation_id: int = None
):
    """Ação do Nível 4: Aprovar, Negar ou Solicitar mais informações"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    user_level = permissions.get("approval_level", 0)

    if user_level != 4 and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 4 (Gerente de Compras)")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    if solicitation.current_stage != "purchase_approval":
        raise HTTPException(status_code=400, detail="Solicitação não está no estágio de aprovação de compras")

    if action not in ["aprovada", "rejeitada", "mais_informacoes"]:
        raise HTTPException(status_code=400, detail="Ação inválida. Use: aprovada, rejeitada ou mais_informacoes")

    # Registrar a aprovação/rejeição
    approval = Approval(
        solicitation_id=solicitation_id,
        approver_id=current_user.id,
        action=action,
        comments=comments,
        approval_level=4
    )
    db.add(approval)

    if action == "aprovada":
        solicitation.current_stage = "finance"
        solicitation.current_approval_level = 5
        solicitation.status = "aprovada"  # Status "aprovada" após nível 4 - só falta agendamento financeiro
        
        if selected_quotation_id:
            selected_quotation = db.query(Quotation).filter(Quotation.id == selected_quotation_id).first()
            if selected_quotation:
                solicitation.selected_quotation_id = selected_quotation_id
                solicitation.final_approved_value = selected_quotation.total_amount

        add_solicitation_history(
            db, solicitation_id, current_user.id, 'approved',
            f'Aprovado pelo Gerente de Compras. Enviado para Financeiro.',
            4
        )

        notify_all_stakeholders(
            db, solicitation_id, 'escalation',
            f'Solicitação #{solicitation_id} Aprovada pela Gerência',
            f'{current_user.full_name} aprovou a solicitação "{solicitation.title}". Aguardando aprovação do Financeiro.',
            actor_id=current_user.id,
            include_next_level=True,
            next_level=5
        )

    elif action == "rejeitada":
        solicitation.status = "rejeitada"
        solicitation.current_stage = "rejected"

        add_solicitation_history(
            db, solicitation_id, current_user.id, 'rejected',
            f'Rejeitado pelo Gerente de Compras. Motivo: {comments or "Não especificado"}',
            4
        )

        notify_all_stakeholders(
            db, solicitation_id, 'rejection',
            f'Solicitação #{solicitation_id} Rejeitada',
            f'{current_user.full_name} rejeitou a solicitação "{solicitation.title}". Motivo: {comments or "Não especificado"}',
            actor_id=current_user.id
        )

    elif action == "mais_informacoes":
        solicitation.more_info_requested = True
        solicitation.more_info_notes = comments
        solicitation.current_stage = "quotation"
        solicitation.current_approval_level = 3
        solicitation.status = "pendente"
        
        # Adicionar ao pool de tarefas do nível 3
        priority = 2 if solicitation.priority == "urgent" else (1 if solicitation.priority == "high" else 0)
        add_to_task_pool(solicitation_id, 3, priority, db)

        add_solicitation_history(
            db, solicitation_id, current_user.id, 'more_info_requested',
            f'Gerente de Compras solicitou mais informações: {comments or "Detalhes adicionais necessários"}',
            4
        )

        notify_all_stakeholders(
            db, solicitation_id, 'more_info',
            f'Solicitação #{solicitation_id} - Mais Informações Necessárias',
            f'{current_user.full_name} solicitou mais informações sobre a solicitação "{solicitation.title}". Detalhes: {comments or "Verificar cotações"}',
            actor_id=current_user.id,
            include_next_level=True,
            next_level=3
        )

    db.commit()

    return {
        "success": True,
        "action": action,
        "message": f"Solicitação {action} com sucesso"
    }


class Level4EvaluationData(BaseModel):
    action: str
    comments: Optional[str] = None
    selected_quotation_id: Optional[int] = None


@app.post("/api/purchasing-manager/{solicitation_id}/action")
async def level4_action(
    solicitation_id: int,
    data: Level4EvaluationData,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Ação do Nível 4 via body JSON"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']
    user_level = permissions.get("approval_level", 0)

    if user_level != 4 and not is_admin:
        raise HTTPException(status_code=403, detail="Acesso restrito ao Nível 4 (Gerente de Compras)")

    solicitation = db.query(Solicitation).filter(
        Solicitation.id == solicitation_id
    ).with_for_update().first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    if solicitation.current_stage != "purchase_approval":
        raise HTTPException(status_code=400, detail="Solicitação não está no estágio de aprovação de compras")

    if data.action not in ["aprovada", "rejeitada", "mais_informacoes"]:
        raise HTTPException(status_code=400, detail="Ação inválida. Use: aprovada, rejeitada ou mais_informacoes")

    existing_approval = db.query(Approval).filter(
        Approval.solicitation_id == solicitation_id,
        Approval.approver_id == current_user.id,
        Approval.approval_level == 4,
        Approval.action == "aprovada"
    ).first()
    
    if existing_approval and data.action == "aprovada":
        raise HTTPException(status_code=400, detail="Você já aprovou esta solicitação")

    # Calcular o valor aprovado baseado na menor cotação ou cotação selecionada
    approved_value = None
    if data.action == "aprovada":
        if data.selected_quotation_id:
            selected_quotation = db.query(Quotation).filter(Quotation.id == data.selected_quotation_id).first()
            if selected_quotation:
                approved_value = selected_quotation.total_amount
                solicitation.selected_quotation_id = data.selected_quotation_id
                solicitation.final_approved_value = selected_quotation.total_amount
        else:
            # Se nenhuma cotação formal foi selecionada, buscar o menor preço dos itens de cotação
            # QuotationItem está ligado à Quotation, não diretamente à Solicitation
            quotation_items = db.query(QuotationItem).join(Quotation).filter(
                Quotation.solicitation_id == solicitation_id
            ).all()
            
            if quotation_items:
                # Agrupar por item e encontrar o menor preço por item
                item_min_prices = {}
                for qi in quotation_items:
                    item_key = qi.item_name or f"item_{qi.id}"
                    if qi.unit_price is not None and qi.quantity is not None:
                        price = float(qi.unit_price) if qi.unit_price else 0
                        qty = float(qi.quantity) if qi.quantity else 1
                        if price > 0:
                            total = price * qty
                            if item_key not in item_min_prices or total < item_min_prices[item_key]:
                                item_min_prices[item_key] = total
                
                if item_min_prices:
                    approved_value = sum(item_min_prices.values())
                    solicitation.final_approved_value = approved_value
            
            # Se não houver itens de cotação, tentar pegar das cotações formais
            if approved_value is None or approved_value == 0:
                lowest_quotation = db.query(Quotation).filter(
                    Quotation.solicitation_id == solicitation_id,
                    Quotation.total_amount > 0
                ).order_by(Quotation.total_amount.asc()).first()
                
                if lowest_quotation and lowest_quotation.total_amount:
                    approved_value = lowest_quotation.total_amount
                    solicitation.final_approved_value = lowest_quotation.total_amount

    approval = Approval(
        solicitation_id=solicitation_id,
        approver_id=current_user.id,
        action=data.action,
        comments=data.comments,
        approved_value=approved_value,
        approval_level=4
    )
    db.add(approval)
    db.flush()

    if data.action == "aprovada":
        
        requirements = get_required_approvers(solicitation, 4, db)
        
        if requirements["met"]:
            solicitation.current_stage = "finance"
            solicitation.current_approval_level = 5
            solicitation.status = "em_financeiro"

            add_solicitation_history(db, solicitation_id, current_user.id, 'approved',
                f'Aprovado pelo Gerente de Compras ({requirements["current"]}/{requirements["required"]} aprovadores). Enviado para Financeiro.', 4)

            notify_all_stakeholders(db, solicitation_id, 'escalation',
                f'Solicitação #{solicitation_id} Aprovada pela Gerência',
                f'{current_user.full_name} aprovou a solicitação "{solicitation.title}". Aguardando agendamento financeiro.',
                actor_id=current_user.id, include_next_level=True, next_level=5)
        else:
            add_solicitation_history(db, solicitation_id, current_user.id, 'partial_approval',
                f'Aprovação parcial pelo Gerente de Compras ({requirements["current"]}/{requirements["required"]} aprovadores necessários).', 4)
            
            notify_all_stakeholders(db, solicitation_id, 'info',
                f'Solicitação #{solicitation_id} - Aprovação Parcial',
                f'{current_user.full_name} aprovou a solicitação "{solicitation.title}". Aguardando mais aprovadores ({requirements["current"]}/{requirements["required"]}).',
                actor_id=current_user.id)

    elif data.action == "rejeitada":
        solicitation.status = "rejeitada"
        solicitation.current_stage = "rejected"

        add_solicitation_history(db, solicitation_id, current_user.id, 'rejected',
            f'Rejeitado pelo Gerente de Compras. Motivo: {data.comments or "Não especificado"}', 4)

        notify_all_stakeholders(db, solicitation_id, 'rejection',
            f'Solicitação #{solicitation_id} Rejeitada',
            f'{current_user.full_name} rejeitou a solicitação "{solicitation.title}". Motivo: {data.comments or "Não especificado"}',
            actor_id=current_user.id)

    elif data.action == "mais_informacoes":
        solicitation.more_info_requested = True
        solicitation.more_info_notes = data.comments
        solicitation.current_stage = "manager_review"
        solicitation.current_approval_level = 2
        solicitation.status = "pendente"
        
        priority = 2 if solicitation.priority == "urgent" else (1 if solicitation.priority == "high" else 0)
        add_to_task_pool(solicitation_id, 2, priority, db)

        add_solicitation_history(db, solicitation_id, current_user.id, 'more_info_requested',
            f'Gerente de Compras solicitou mais informações: {data.comments or "Detalhes adicionais necessários"}', 4)

        notify_all_stakeholders(db, solicitation_id, 'more_info',
            f'Solicitação #{solicitation_id} - Mais Informações Necessárias',
            f'{current_user.full_name} (Gerente de Compras) solicitou mais informações sobre a solicitação "{solicitation.title}". Detalhes: {data.comments or "Verificar informações"}',
            actor_id=current_user.id, include_next_level=True, next_level=2)

    db.commit()

    return {"success": True, "action": data.action, "message": f"Solicitação {data.action} com sucesso"}


@app.get("/api/solicitations/{solicitation_id}")
async def get_solicitation_details(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    solicitation = db.query(Solicitation).filter(
        Solicitation.id == solicitation_id
    ).first()

    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    permissions = get_user_permissions(current_user, db)

    can_view = (
        solicitation.requester_id == current_user.id or
        current_user.role == "admin" or
        permissions["can_view_all_solicitations"] or
        (current_user.role == "gestor" and solicitation.department.name == current_user.department)
    )

    if not can_view:
        raise HTTPException(status_code=403, detail="Acesso negado")

    items = db.query(SolicitationItem).filter(
        SolicitationItem.solicitation_id == solicitation_id
    ).all()

    approvals = db.query(Approval).filter(
        Approval.solicitation_id == solicitation_id
    ).all()

    current_stage = solicitation.current_stage or "responsible"
    return {
        "solicitation": {
            "id": solicitation.id,
            "title": solicitation.title,
            "description": solicitation.description,
            "category": solicitation.category,
            "priority": solicitation.priority,
            "total_value": float(solicitation.total_value),
            "expected_delivery": solicitation.expected_delivery.isoformat() if solicitation.expected_delivery else None,
            "justification": solicitation.justification,
            "observations": solicitation.observations,
            "status": solicitation.status,
            "current_approval_level": solicitation.current_approval_level,
            "current_approval_level_name": get_approval_level_name(solicitation.current_approval_level),
            "current_stage": current_stage,
            "current_stage_name": get_stage_name(current_stage),
            "created_at": solicitation.created_at.isoformat(),
            "additional_info": solicitation.additional_info,
            "product_link": solicitation.product_link,
            "technical_specs": solicitation.technical_specs,
            "required_quantity": solicitation.required_quantity,
            "desired_delivery_date": solicitation.desired_delivery_date.isoformat() if solicitation.desired_delivery_date else None,
            "more_info_requested": solicitation.more_info_requested,
            "more_info_notes": solicitation.more_info_notes,
            "requester": {
                "id": solicitation.requester.id,
                "name": solicitation.requester.full_name,
                "email": solicitation.requester.email
            },
            "department": {
                "id": solicitation.department.id,
                "name": solicitation.department.name
            },
            "responsible_department": {
                "id": solicitation.responsible_department.id,
                "name": solicitation.responsible_department.name
            } if solicitation.responsible_department else None,
            "destination_id": solicitation.destination_id,
            "destination": {
                "id": solicitation.destination_obj.id,
                "name": solicitation.destination_obj.name
            } if solicitation.destination_obj else None
        },
        "items": [
            {
                "id": item.id,
                "item_name": item.item_name,
                "description": item.description,
                "quantity": item.quantity,
                "unit_price": float(item.unit_price),
                "total_price": float(item.quantity * item.unit_price),
                "supplier": item.supplier
            }
            for item in items
        ],
        "approvals": [
            {
                "id": approval.id,
                "approver_name": approval.approver.full_name,
                "approver_role": get_approval_level_name(approval.approval_level),
                "action": approval.action,
                "comments": approval.comments,
                "approved_value": float(approval.approved_value) if approval.approved_value else None,
                "approval_level": approval.approval_level,
                "created_at": approval.created_at.isoformat()
            }
            for approval in approvals
        ]
    }

@app.put("/api/solicitations/{solicitation_id}")
async def update_solicitation(
    solicitation_id: int,
    solicitation_data: SolicitationCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    solicitation = db.query(Solicitation).filter(
        Solicitation.id == solicitation_id
    ).first()

    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Verificar se é admin
    is_admin = (
        current_user.role in ['admin', 'perfil0'] or
        permissions.get("is_admin", False) or
        permissions.get("approval_level") == 0
    )

    # Verificar se é gerente (Nível 2) do departamento destino
    is_manager_of_department = False
    if permissions.get("approval_level") == 2:
        # Verificar se a solicitação está direcionada ao departamento do gerente
        if current_user.managed_department_id:
            is_manager_of_department = (solicitation.responsible_department_id == current_user.managed_department_id)
        else:
            # Fallback pelo nome do departamento
            user_department = db.query(Department).filter(
                Department.name == current_user.department
            ).first()
            if user_department:
                is_manager_of_department = (solicitation.responsible_department_id == user_department.id)

    # Verificar permissão de edição
    has_edit_permission = permissions.get("can_edit_solicitations", False)
    
    # Gerentes podem editar se: a solicitação está no nível 2 (manager_review) E é do seu departamento
    manager_can_edit = (
        is_manager_of_department and 
        solicitation.current_approval_level == 2 and
        solicitation.status == "pendente"
    )
    
    if not has_edit_permission and not is_admin and not manager_can_edit:
        raise HTTPException(status_code=403, detail="Você não tem permissão para editar esta solicitação")

    # Bloquear edição em estágios avançados (somente leitura após aprovação gerencial)
    readonly_stages = ["purchase_approval", "finance", "completed", "purchasing_manager"]
    readonly_statuses = ["aprovada", "rejeitada", "em_financeiro"]
    
    if solicitation.current_stage in readonly_stages or solicitation.status in readonly_statuses:
        raise HTTPException(
            status_code=403, 
            detail="Esta solicitação está em estágio avançado de aprovação e não pode mais ser editada"
        )

    # Atualizar dados da solicitação
    solicitation.title = solicitation_data.title
    solicitation.description = solicitation_data.description
    solicitation.category = solicitation_data.category
    solicitation.priority = solicitation_data.priority
    solicitation.department_id = solicitation_data.department_id
    solicitation.expected_delivery = solicitation_data.expected_delivery
    solicitation.justification = solicitation_data.justification
    solicitation.observations = solicitation_data.observations

    # Remover itens antigos
    db.query(SolicitationItem).filter(
        SolicitationItem.solicitation_id == solicitation_id
    ).delete()

    # Adicionar novos itens
    items_list = solicitation_data.items if solicitation_data.items else []
    total_value = sum(item.quantity * item.unit_price for item in items_list) if items_list else 0

    for item_data in items_list:
        item = SolicitationItem(
            solicitation_id=solicitation.id,
            item_name=item_data.item_name,
            description=item_data.description,
            quantity=item_data.quantity,
            unit_price=item_data.unit_price,
            supplier=item_data.supplier
        )
        db.add(item)

    solicitation.total_value = total_value

    # Registrar no histórico
    add_solicitation_history(
        db,
        solicitation.id,
        current_user.id,
        'edited',
        f'Solicitação editada por {current_user.full_name}',
        solicitation.current_approval_level
    )

    db.commit()

    return {
        "message": "Solicitação atualizada com sucesso",
        "solicitation_id": solicitation.id,
        "total_value": float(total_value)
    }

@app.delete("/api/solicitations/{solicitation_id}")
async def delete_solicitation(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificar se é admin
    is_admin = (
        permissions.get("is_admin", False) or 
        current_user.role in ['admin', 'perfil0'] or 
        permissions.get("approval_level") == 0
    )
    
    # Admin pode deletar qualquer coisa, outros precisam da permissão
    if not is_admin and not permissions.get("can_delete_solicitations", False):
        raise HTTPException(status_code=403, detail="Você não tem permissão para deletar solicitações")

    solicitation = db.query(Solicitation).filter(
        Solicitation.id == solicitation_id
    ).first()

    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Admin pode deletar qualquer solicitação, outros são bloqueados em estágios avançados
    if not is_admin:
        readonly_stages = ["purchase_approval", "finance", "completed", "purchasing_manager"]
        readonly_statuses = ["aprovada", "rejeitada", "em_financeiro"]
        
        if solicitation.current_stage in readonly_stages or solicitation.status in readonly_statuses:
            raise HTTPException(
                status_code=403, 
                detail="Esta solicitação está em estágio avançado de aprovação e não pode ser deletada"
            )

    try:
        # Deletar alertas de SLA relacionados
        db.query(SLAAlert).filter(
            SLAAlert.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar recibos de pagamento relacionados
        db.query(PaymentReceipt).filter(
            PaymentReceipt.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar TaskPool relacionado
        db.query(TaskPool).filter(
            TaskPool.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar comentários relacionados
        db.query(SolicitationComment).filter(
            SolicitationComment.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar notificações relacionadas
        db.query(Notification).filter(
            Notification.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar histórico relacionado
        db.query(SolicitationHistory).filter(
            SolicitationHistory.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar anexos relacionados
        db.query(SolicitationAttachment).filter(
            SolicitationAttachment.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar itens de cotação relacionados (QuotationItem)
        quotation_ids = [q.id for q in db.query(Quotation).filter(Quotation.solicitation_id == solicitation_id).all()]
        if quotation_ids:
            db.query(QuotationItem).filter(
                QuotationItem.quotation_id.in_(quotation_ids)
            ).delete(synchronize_session=False)

        # Deletar cotações relacionadas
        db.query(Quotation).filter(
            Quotation.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar aprovações relacionadas
        db.query(Approval).filter(
            Approval.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar itens de orçamento (BudgetItemSupplier e BudgetItem)
        budget_ids = [b.id for b in db.query(Budget).filter(Budget.solicitation_id == solicitation_id).all()]
        if budget_ids:
            for budget_id in budget_ids:
                budget_item_ids = [bi.id for bi in db.query(BudgetItem).filter(BudgetItem.budget_id == budget_id).all()]
                if budget_item_ids:
                    db.query(BudgetItemSupplier).filter(
                        BudgetItemSupplier.budget_item_id.in_(budget_item_ids)
                    ).delete(synchronize_session=False)
                db.query(BudgetItem).filter(BudgetItem.budget_id == budget_id).delete(synchronize_session=False)

        # Deletar orçamentos relacionados
        db.query(Budget).filter(
            Budget.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Deletar itens da solicitação
        db.query(SolicitationItem).filter(
            SolicitationItem.solicitation_id == solicitation_id
        ).delete(synchronize_session=False)

        # Agora deletar a solicitação
        db.delete(solicitation)
        db.commit()

        return {"message": "Solicitação deletada com sucesso"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erro ao deletar solicitação: {str(e)}")

def get_approval_level_for_role(role: str, department: str = None, db: Session = None) -> int:
    """
    Retorna o nível de aprovação baseado na função do usuário.
    Busca do banco de dados o approval_level configurado para o role.
    """
    if role in ["admin", "perfil0"]:
        return 0

    if db:
        # Buscar pelo code ou pelo name
        role_data = db.query(Role).filter(
            (Role.code == role) | (Role.name == role)
        ).first()
        if role_data and role_data.approval_level is not None:
            return role_data.approval_level

    fallback_levels = {
        "admin": 0,
        "perfil0": 0,
        "perfil1": None,  # Solicitante - sem nível de aprovação
        "perfil2": 2,     # Gestor - nível 2
        "perfil3": 3,     # Gerente - nível 3
        "perfil4": 4,     # Gerência - nível 4
        "perfil5": 5,     # Financeiro - nível 5
        # Manter compatibilidade com códigos antigos
        "tecnologia": 1, "gestor": 1, "01": 1,
        "selecao": 2, "02": 2,
        "compras": 3, "03": 3,
        "gerencial": 4, "04": 4, "Gerente_Compras": 4, "Gerente de Compras": 4,
        "financeiro": 5, "05": 5
    }
    return fallback_levels.get(role, 0)

def get_approval_level_name(level: int) -> str:
    """Retorna o nome do nível de aprovação"""
    levels = {
        0: "Administrativo",
        1: "Solicitação/Departamento",
        2: "Gestor",
        3: "Compras",
        4: "Gerência",
        5: "Financeiro"
    }
    return levels.get(level, "Desconhecido")

def get_stage_name(stage: str) -> str:
    """Retorna o nome do estágio do fluxo"""
    stages = {
        "draft": "Rascunho",
        "manager_review": "Revisão do Gerente",
        "quotation": "Aguardando Cotação",
        "purchase_approval": "Aguardando Aprovação",
        "finance": "Financeiro",
        "completed": "Concluído",
        "responsible": "Departamento Responsável",
        "purchasing": "Compras",
        "purchasing_manager": "Gerente de Compras"
    }
    return stages.get(stage, "Desconhecido")

def get_next_stage(current_stage: str) -> str:
    """Retorna o próximo estágio do fluxo"""
    stage_flow = {
        "draft": "manager_review",
        "manager_review": "quotation",
        "quotation": "purchase_approval",
        "purchase_approval": "finance",
        "finance": "completed",
        "responsible": "quotation",
        "purchasing": "purchase_approval",
        "purchasing_manager": "finance"
    }
    return stage_flow.get(current_stage)

def get_stage_approval_level(stage: str) -> int:
    """Mapeia o estágio para o nível de aprovação correspondente"""
    stage_to_level = {
        "draft": 1,
        "manager_review": 2,
        "quotation": 3,
        "purchase_approval": 4,
        "finance": 5,
        "completed": 5,
        "responsible": 2,
        "purchasing": 3,
        "purchasing_manager": 4
    }
    return stage_to_level.get(stage, 2)

def can_user_approve_stage(user_approval_level: int, current_stage: str, is_admin: bool = False) -> bool:
    """Verifica se o usuário pode aprovar no estágio atual"""
    if is_admin:
        return True
    stage_level = get_stage_approval_level(current_stage)
    return user_approval_level == stage_level

def create_notification(db: Session, user_id: int, solicitation_id: int, notification_type: str, title: str, message: str):
    """Cria uma notificação para um usuário"""
    notification = Notification(
        user_id=user_id,
        solicitation_id=solicitation_id,
        notification_type=notification_type,
        title=title,
        message=message
    )
    db.add(notification)
    return notification

def add_solicitation_history(db: Session, solicitation_id: int, user_id: int, action: str, description: str, approval_level: int = None):
    """Registra uma ação no histórico da solicitação"""
    history = SolicitationHistory(
        solicitation_id=solicitation_id,
        user_id=user_id,
        action=action,
        description=description,
        approval_level=approval_level
    )
    db.add(history)
    return history

def notify_stakeholders(db: Session, solicitation_id: int, notification_type: str, title: str, message: str, exclude_user_id: int = None):
    """Notifica todos os stakeholders relevantes de uma solicitação"""
    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        return

    notified_users = set()

    # 1. Notificar administradores (sempre)
    admins = db.query(User).filter(
        User.role.in_(['admin', 'perfil0']),
        User.is_active == True
    ).all()
    for admin in admins:
        if admin.id != exclude_user_id:
            create_notification(db, admin.id, solicitation_id, notification_type, title, message)
            notified_users.add(admin.id)

    # 2. Notificar gestores do departamento DESTINO (responsible_department_id) da solicitação
    if notification_type in ['new_solicitation', 'escalation']:
        current_level = solicitation.current_approval_level
        
        # Obter nome do departamento destino
        responsible_dept_name = None
        if solicitation.responsible_department_id:
            responsible_dept = db.query(Department).filter(Department.id == solicitation.responsible_department_id).first()
            if responsible_dept:
                responsible_dept_name = responsible_dept.name
        
        # Buscar gerentes pelo managed_department_id (novo campo)
        if solicitation.responsible_department_id:
            dept_managers = db.query(User).join(Role, User.role == Role.code).filter(
                User.managed_department_id == solicitation.responsible_department_id,
                User.is_active == True,
                Role.approval_level == 2
            ).all()
            
            for manager in dept_managers:
                if manager.id != exclude_user_id and manager.id not in notified_users:
                    dept_title = f'Nova Solicitação para {responsible_dept_name or "seu departamento"} - #{solicitation_id}'
                    dept_message = f'{solicitation.requester.full_name} criou a solicitação "{solicitation.title}" direcionada ao departamento {responsible_dept_name or "seu departamento"}. Aguardando revisão e adição de informações complementares. Prioridade: {solicitation.priority.upper()}.'
                    create_notification(db, manager.id, solicitation_id, notification_type, dept_title, dept_message)
                    notified_users.add(manager.id)

        # Fallback: buscar pelo nome do departamento no campo department do usuário
        dept_approvers = db.query(User).join(Role, User.role == Role.code).filter(
            User.department == (responsible_dept_name or (solicitation.department.name if solicitation.department else "")),
            User.is_active == True,
            Role.can_approve == True,
            Role.approval_level == current_level
        ).all()

        for approver in dept_approvers:
            if approver.id != exclude_user_id and approver.id not in notified_users:
                level_name = get_approval_level_name(current_level)
                dept_title = f'Nova Solicitação para {responsible_dept_name or solicitation.department.name} - #{solicitation_id}'
                dept_message = f'{solicitation.requester.full_name} criou a solicitação "{solicitation.title}" para o departamento {responsible_dept_name or solicitation.department.name}. Aguardando aprovação de {level_name}. Prioridade: {solicitation.priority.upper()}.'
                create_notification(db, approver.id, solicitation_id, notification_type, dept_title, dept_message)
                notified_users.add(approver.id)

    # 3. Notificar aprovadores do nível atual (baseado em categoria para Nível 2)
    current_level = solicitation.current_approval_level
    if current_level > 0:
        approvers = db.query(User).join(Role, User.role == Role.code).filter(
            Role.approval_level == current_level,
            User.is_active == True
        ).all()

        for approver in approvers:
            if approver.id != exclude_user_id and approver.id not in notified_users:
                # Se for nível 2 (gestor), verificar se gerencia a categoria da solicitação
                if current_level == 2:
                    if approver.managed_category_id and solicitation.category_id:
                        if approver.managed_category_id != solicitation.category_id:
                            continue
                    elif approver.department != solicitation.department.name:
                        continue
                create_notification(db, approver.id, solicitation_id, notification_type, title, message)
                notified_users.add(approver.id)

    # 4. Sempre notificar o solicitante (exceto se ele for quem está fazendo a ação)
    if solicitation.requester_id != exclude_user_id and solicitation.requester_id not in notified_users:
        create_notification(db, solicitation.requester_id, solicitation_id, notification_type, title, message)
        notified_users.add(solicitation.requester_id)

    db.commit()

def notify_level_4_for_approval(db: Session, solicitation_id: int, solicitation_title: str, sender_name: str, total_value: Decimal = None, quotation_count: int = 0):
    """Notifica especificamente os usuários do Nível 4 (Gerência de Compras) sobre cotações prontas para aprovação."""
    level_4_users = db.query(User).join(Role, User.role == Role.code).filter(
        Role.approval_level == 4,
        User.is_active == True
    ).all()

    for user in level_4_users:
        notification_title = f"Cotação Pronta para Aprovação - Solicitação #{solicitation_id}"
        notification_message = f'{sender_name} enviou a solicitação "{solicitation_title}" para aprovação da Gerência.'
        if quotation_count > 0:
            notification_message += f" {quotation_count} cotação(ões) disponível(is) para análise."
        if total_value:
            notification_message += f" Valor estimado: R$ {float(total_value):,.2f}."

        create_notification(db, user.id, solicitation_id, "approval_required", notification_title, notification_message)

    db.commit()


def notify_level_5_for_scheduling(db: Session, solicitation_id: int, title: str, requesting_user_name: str, total_value: Decimal, comments: Optional[str] = None):
    """Notifica especificamente os usuários do Nível 5 (Financeiro) sobre a necessidade de agendamento de pagamento."""
    level_5_users = db.query(User).join(Role, User.role == Role.code).filter(
        Role.approval_level == 5,
        User.is_active == True
    ).all()

    for user in level_5_users:
        notification_title = f"Agendamento de Pagamento Necessário - Solicitação #{solicitation_id}"
        notification_message = (
            f"{requesting_user_name} aprovou a solicitação \"{title}\" no Nível 4. "
            f"Agora é necessário agendar o pagamento. Valor: R$ {float(total_value):,.2f}."
        )
        if comments:
            notification_message += f" Observações do aprovador: \"{comments}\""

        create_notification(db, user.id, solicitation_id, "payment_scheduling_required", notification_title, notification_message)

    db.commit()


def get_solicitation_stakeholders(db: Session, solicitation_id: int, exclude_user_id: int = None) -> set:
    """
    Identifica todos os stakeholders (participantes) de uma solicitação.
    Retorna um conjunto de user_ids que devem ser notificados sobre movimentações.
    """
    stakeholders = set()
    
    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        return stakeholders
    
    # 1. Solicitante original (sempre)
    if solicitation.requester_id:
        stakeholders.add(solicitation.requester_id)
    
    # 2. Aprovadores anteriores (que já aprovaram esta solicitação)
    previous_approvers = db.query(Approval.approver_id).filter(
        Approval.solicitation_id == solicitation_id,
        Approval.action == "aprovada"
    ).distinct().all()
    for approver in previous_approvers:
        stakeholders.add(approver[0])
    
    # 3. Gerente do departamento destino
    if solicitation.responsible_department_id:
        dept_managers = db.query(User).join(Role, User.role == Role.code).filter(
            User.managed_department_id == solicitation.responsible_department_id,
            User.is_active == True,
            Role.approval_level == 2
        ).all()
        for manager in dept_managers:
            stakeholders.add(manager.id)
    
    # 4. Usuários que comentaram na solicitação
    commenters = db.query(SolicitationComment.user_id).filter(
        SolicitationComment.solicitation_id == solicitation_id
    ).distinct().all()
    for commenter in commenters:
        stakeholders.add(commenter[0])
    
    # 5. Usuário atribuído na tarefa (task pool)
    task_assignment = db.query(TaskPool).filter(
        TaskPool.solicitation_id == solicitation_id,
        TaskPool.assigned_to.isnot(None)
    ).first()
    if task_assignment and task_assignment.assigned_to:
        stakeholders.add(task_assignment.assigned_to)
    
    # 6. Administradores
    admins = db.query(User).filter(
        User.role.in_(['admin', 'perfil0']),
        User.is_active == True
    ).all()
    for admin in admins:
        stakeholders.add(admin.id)
    
    # Remover o usuário que está fazendo a ação (se especificado)
    if exclude_user_id and exclude_user_id in stakeholders:
        stakeholders.discard(exclude_user_id)
    
    return stakeholders


def notify_all_stakeholders(
    db: Session, 
    solicitation_id: int, 
    notification_type: str, 
    title: str, 
    message: str, 
    actor_id: int = None,
    include_next_level: bool = False,
    next_level: int = None
):
    """
    Notifica TODOS os stakeholders de uma solicitação sobre uma movimentação.
    
    Args:
        db: Sessão do banco de dados
        solicitation_id: ID da solicitação
        notification_type: Tipo da notificação (approval, rejection, escalation, comment, quotation, etc.)
        title: Título da notificação
        message: Mensagem da notificação
        actor_id: ID do usuário que está fazendo a ação (será excluído das notificações)
        include_next_level: Se True, inclui aprovadores do próximo nível
        next_level: Nível de aprovação a ser notificado (se include_next_level=True)
    """
    # Obter todos os stakeholders
    stakeholders = get_solicitation_stakeholders(db, solicitation_id, exclude_user_id=actor_id)
    
    # Se deve incluir aprovadores do próximo nível
    if include_next_level and next_level:
        next_level_users = db.query(User).join(Role, User.role == Role.code).filter(
            Role.approval_level == next_level,
            User.is_active == True
        ).all()
        for user in next_level_users:
            if user.id != actor_id:
                stakeholders.add(user.id)
    
    # Criar notificações para todos os stakeholders
    for user_id in stakeholders:
        create_notification(db, user_id, solicitation_id, notification_type, title, message)
    
    db.commit()
    return len(stakeholders)


def notify_solicitation_event(
    db: Session,
    solicitation: Solicitation,
    event_type: str,
    actor: User,
    extra_message: str = None
):
    """
    Função centralizada para notificar sobre eventos de solicitação.
    
    event_type pode ser:
    - 'created': Solicitação criada
    - 'approved': Aprovada em um nível
    - 'rejected': Rejeitada
    - 'escalated': Escalada para próximo nível
    - 'quotation_added': Cotação adicionada
    - 'quotation_sent': Cotações enviadas para aprovação
    - 'comment_added': Comentário adicionado
    - 'finance_scheduled': Pagamento agendado
    - 'completed': Processo concluído
    """
    event_configs = {
        'created': {
            'type': 'new_solicitation',
            'title': f'Nova Solicitação #{solicitation.id} Criada',
            'message': f'{actor.full_name} criou a solicitação "{solicitation.title}". Prioridade: {solicitation.priority.upper()}.'
        },
        'approved': {
            'type': 'approval',
            'title': f'Solicitação #{solicitation.id} Aprovada',
            'message': f'{actor.full_name} aprovou a solicitação "{solicitation.title}" no nível {get_approval_level_name(solicitation.current_approval_level)}.'
        },
        'rejected': {
            'type': 'rejection',
            'title': f'Solicitação #{solicitation.id} Rejeitada',
            'message': f'{actor.full_name} rejeitou a solicitação "{solicitation.title}".'
        },
        'escalated': {
            'type': 'escalation',
            'title': f'Solicitação #{solicitation.id} Avançou de Nível',
            'message': f'A solicitação "{solicitation.title}" avançou para {get_approval_level_name(solicitation.current_approval_level)}.'
        },
        'quotation_added': {
            'type': 'quotation',
            'title': f'Cotação Adicionada - Solicitação #{solicitation.id}',
            'message': f'{actor.full_name} adicionou uma cotação à solicitação "{solicitation.title}".'
        },
        'quotation_sent': {
            'type': 'escalation',
            'title': f'Cotações Enviadas - Solicitação #{solicitation.id}',
            'message': f'{actor.full_name} enviou as cotações da solicitação "{solicitation.title}" para aprovação da gerência.'
        },
        'comment_added': {
            'type': 'comment',
            'title': f'Novo Comentário - Solicitação #{solicitation.id}',
            'message': f'{actor.full_name} comentou na solicitação "{solicitation.title}".'
        },
        'finance_scheduled': {
            'type': 'finance',
            'title': f'Pagamento Agendado - Solicitação #{solicitation.id}',
            'message': f'{actor.full_name} agendou o pagamento da solicitação "{solicitation.title}".'
        },
        'completed': {
            'type': 'completed',
            'title': f'Solicitação #{solicitation.id} Concluída',
            'message': f'A solicitação "{solicitation.title}" foi concluída com sucesso!'
        }
    }
    
    config = event_configs.get(event_type)
    if not config:
        return 0
    
    # Adicionar mensagem extra se fornecida
    message = config['message']
    if extra_message:
        message += f' {extra_message}'
    
    # Determinar se deve incluir próximo nível
    include_next = event_type in ['escalated', 'approved', 'quotation_sent']
    next_level = solicitation.current_approval_level if include_next else None
    
    return notify_all_stakeholders(
        db,
        solicitation.id,
        config['type'],
        config['title'],
        message,
        actor_id=actor.id,
        include_next_level=include_next,
        next_level=next_level
    )


@app.post("/api/solicitations/{solicitation_id}/approve")
async def approve_solicitation(
    solicitation_id: int,
    approval_data: ApprovalCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    permissions = get_user_permissions(current_user, db)
    if not permissions.get("can_approve") and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Você não tem permissão para aprovar ou rejeitar solicitações. Seu perfil permite apenas adicionar cotações.")

    solicitation = db.query(Solicitation).filter(
        Solicitation.id == solicitation_id
    ).with_for_update().first()

    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    if solicitation.status not in ["pendente", "em_analise"]:
        raise HTTPException(status_code=400, detail="Solicitação não pode ser aprovada")

    user_approval_level = get_approval_level_for_role(current_user.role, current_user.department, db)
    is_admin = user_approval_level == 0 or current_user.role == "admin"

    current_stage = solicitation.current_stage or "responsible"
    
    # Verificar se nível 2 (Gestor) pode aprovar esta solicitação específica
    # Nível 2 só pode aprovar solicitações do seu departamento
    if user_approval_level == 2 and not is_admin:
        is_manager_of_department = False
        if current_user.managed_department_id:
            is_manager_of_department = (solicitation.responsible_department_id == current_user.managed_department_id)
        else:
            user_department = db.query(Department).filter(
                Department.name == current_user.department
            ).first()
            if user_department:
                is_manager_of_department = (solicitation.responsible_department_id == user_department.id)
        
        if not is_manager_of_department:
            raise HTTPException(
                status_code=403, 
                detail="Você não pode aprovar solicitações de outros departamentos. Esta solicitação pertence a outro setor."
            )
    
    if is_admin:
        user_approval_level = get_stage_approval_level(current_stage)
    elif not can_user_approve_stage(user_approval_level, current_stage, is_admin):
        stage_name = get_stage_name(current_stage)
        raise HTTPException(
            status_code=403,
            detail=f"Esta solicitação está aguardando aprovação do estágio: {stage_name}"
        )

    if approval_data.action == "aprovada":
        existing_approval = db.query(Approval).filter(
            Approval.solicitation_id == solicitation_id,
            Approval.approver_id == current_user.id,
            Approval.approval_level == user_approval_level,
            Approval.action == "aprovada"
        ).first()
        
        if existing_approval:
            raise HTTPException(status_code=400, detail="Você já aprovou esta solicitação neste nível")

    approval = Approval(
        solicitation_id=solicitation_id,
        approver_id=current_user.id,
        action=approval_data.action,
        comments=approval_data.comments,
        approved_value=approval_data.approved_value,
        approval_level=user_approval_level
    )

    db.add(approval)
    db.flush()

    stage_name = get_stage_name(current_stage)
    action_description = ""
    notification_message = ""

    if approval_data.action == "aprovada":
        requirements = get_required_approvers(solicitation, user_approval_level, db)
        
        if requirements["met"]:
            next_stage = get_next_stage(current_stage)
            
            if next_stage:
                old_stage = current_stage
                solicitation.current_stage = next_stage
                solicitation.current_approval_level = get_stage_approval_level(next_stage)
                solicitation.status = "em_analise"
                next_stage_name = get_stage_name(next_stage)

                action_description = f'Aprovado no estágio {stage_name} ({requirements["current"]}/{requirements["required"]} aprovadores) - Escalado para {next_stage_name}'
                notification_message = f'{current_user.full_name} aprovou a solicitação "{solicitation.title}" no estágio {stage_name}. Agora aguardando aprovação de {next_stage_name}.'
                if approval_data.comments:
                    notification_message += f' Comentário: "{approval_data.comments}"'

                add_solicitation_history(
                    db,
                    solicitation_id,
                    current_user.id,
                    'approved',
                    action_description,
                    user_approval_level
                )

                add_solicitation_history(
                    db,
                    solicitation_id,
                    current_user.id,
                    'escalated',
                    f'Escalado para {next_stage_name}',
                    solicitation.current_approval_level
                )

                notify_all_stakeholders(
                    db,
                    solicitation_id,
                    'escalation',
                    f'Solicitação #{solicitation_id} Escalada para {next_stage_name}',
                    notification_message,
                    actor_id=current_user.id,
                    include_next_level=True,
                    next_level=solicitation.current_approval_level
                )

            else:
                solicitation.status = "em_financeiro"

                action_description = f'Aprovado no estágio {stage_name} ({requirements["current"]}/{requirements["required"]} aprovadores) - Aguardando agendamento de pagamento'
                notification_message = f'{current_user.full_name} aprovou a solicitação "{solicitation.title}" no estágio Financeiro. Agora é necessário agendar a data de liberação do pagamento.'
                if approval_data.comments:
                    notification_message += f' Comentário: "{approval_data.comments}"'

                add_solicitation_history(
                    db,
                    solicitation_id,
                    current_user.id,
                    'approved',
                    action_description,
                    user_approval_level
                )

                notify_all_stakeholders(
                    db,
                    solicitation_id,
                    'approval',
                    f'Solicitação #{solicitation_id} Aprovada Financeiramente',
                    notification_message,
                    actor_id=current_user.id,
                    include_next_level=True,
                    next_level=5
                )
        else:
            action_description = f'Aprovação parcial no estágio {stage_name} ({requirements["current"]}/{requirements["required"]} aprovadores necessários)'
            notification_message = f'{current_user.full_name} aprovou a solicitação "{solicitation.title}". Aguardando mais aprovadores ({requirements["current"]}/{requirements["required"]}).'
            
            add_solicitation_history(
                db,
                solicitation_id,
                current_user.id,
                'partial_approval',
                action_description,
                user_approval_level
            )
            
            notify_all_stakeholders(
                db,
                solicitation_id,
                'info',
                f'Solicitação #{solicitation_id} - Aprovação Parcial',
                notification_message,
                actor_id=current_user.id
            )

    elif approval_data.action == "rejeitada":
        solicitation.status = "rejeitada"

        action_description = f'Rejeitado no estágio {stage_name}'
        notification_message = f'{current_user.full_name} rejeitou a solicitação "{solicitation.title}" no estágio {stage_name}.'
        if approval_data.comments:
            notification_message += f' Motivo: "{approval_data.comments}"'

        add_solicitation_history(
            db,
            solicitation_id,
            current_user.id,
            'rejected',
            action_description,
            user_approval_level
        )

        notify_all_stakeholders(
            db,
            solicitation_id,
            'rejection',
            f'Solicitação #{solicitation_id} Rejeitada',
            notification_message,
            actor_id=current_user.id
        )

    else:
        solicitation.status = "em_analise"

        action_description = f'Solicitou alteração no estágio {stage_name}'
        notification_message = f'{current_user.full_name} solicitou alterações na solicitação "{solicitation.title}".'
        if approval_data.comments:
            notification_message += f' Comentário: "{approval_data.comments}"'

        add_solicitation_history(
            db,
            solicitation_id,
            current_user.id,
            'commented',
            action_description,
            user_approval_level
        )

        notify_all_stakeholders(
            db,
            solicitation_id,
            'rework',
            f'Alteração Solicitada - #{solicitation_id}',
            notification_message,
            actor_id=current_user.id
        )

    db.commit()

    if approval_data.action == "aprovada" and solicitation.status == "em_analise":
        next_stage_name = get_stage_name(solicitation.current_stage)
        return {"message": f"Aprovado no estágio {stage_name}. Aguardando aprovação de {next_stage_name}"}
    elif approval_data.action == "aprovada" and solicitation.status == "em_financeiro":
        return {"message": f"Aprovado no estágio {stage_name}. Agora é necessário agendar a data de liberação do pagamento."}

    return {"message": f"Solicitação {approval_data.action} no estágio {stage_name}"}

@app.post("/api/solicitations/{solicitation_id}/schedule-release")
async def schedule_financial_release(
    solicitation_id: int,
    schedule_data: FinancialScheduleCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificar acesso financeiro (Admin, Nível 5 e Nível 3 opcional por configuração)
    if not can_access_financial_module(current_user, permissions, db):
        raise HTTPException(status_code=403, detail="Acesso restrito ao módulo financeiro para agendamento")

    solicitation = db.query(Solicitation).filter(
        Solicitation.id == solicitation_id
    ).first()

    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Log para debug
    print(f"[SCHEDULE DEBUG] Solicitação #{solicitation_id}: status='{solicitation.status}', level={solicitation.current_approval_level}, stage='{solicitation.current_stage}'")

    # Solicitação deve estar no nível 5 (Financeiro) para agendamento
    # Aceita status: em_analise (chegou ao financeiro), aprovada, em_financeiro
    valid_statuses = ["em_analise", "em_financeiro", "aprovada"]
    if solicitation.current_approval_level != 5:
        print(f"[SCHEDULE DEBUG] Validação falhou: Solicitação não está no nível 5 (está no nível {solicitation.current_approval_level})")
        raise HTTPException(status_code=400, detail=f"Solicitação não está no nível financeiro. Nível atual: {solicitation.current_approval_level}")
    if solicitation.status not in valid_statuses:
        print(f"[SCHEDULE DEBUG] Validação falhou: status '{solicitation.status}' não está em {valid_statuses}")
        raise HTTPException(status_code=400, detail=f"Solicitação não está no status correto para agendamento de liberação. Status atual: {solicitation.status}")

    # Verificar a disponibilidade de fundos (implementação placeholder)
    # Usa o valor aprovado se existir, senão o valor da requisição de agendamento
    check_value = solicitation.final_approved_value or schedule_data.final_approved_value or 0
    budget_limit = solicitation.department.budget_limit if solicitation.department else 0
    if check_value > (budget_limit or 0):
        raise HTTPException(status_code=400, detail="Fundos insuficientes para agendar esta liberação.")

    solicitation.scheduled_release_date = schedule_data.scheduled_release_date
    solicitation.final_approved_value = schedule_data.final_approved_value
    solicitation.release_notes = schedule_data.release_notes
    solicitation.status = "aprovada" # Status final

    # Registrar no histórico que o agendamento foi feito
    add_solicitation_history(
        db,
        solicitation_id,
        current_user.id,
        'scheduled_release',
        f'Agendamento de liberação realizado para {schedule_data.scheduled_release_date.strftime("%d/%m/%Y")} no valor de R$ {float(schedule_data.final_approved_value):,.2f}',
        5 # Nível Financeiro
    )

    # Notificar todos os stakeholders sobre o agendamento de pagamento
    notify_all_stakeholders(
        db,
        solicitation_id,
        'payment_scheduled',
        f'Pagamento Agendado - #{solicitation_id}',
        f'O pagamento da solicitação "{solicitation.title}" foi agendado para {schedule_data.scheduled_release_date.strftime("%d/%m/%Y")} no valor de R$ {float(schedule_data.final_approved_value):,.2f}.',
        actor_id=current_user.id
    )

    db.commit()

    return {
        "message": "Liberação agendada com sucesso",
        "scheduled_date": schedule_data.scheduled_release_date.isoformat(),
        "approved_value": float(schedule_data.final_approved_value)
    }

@app.post("/api/solicitations/{solicitation_id}/confirm-payment")
async def confirm_payment(
    solicitation_id: int,
    payment_data: PaymentConfirmation,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Confirma o pagamento de uma solicitação agendada e a marca como concluída"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not can_access_financial_module(current_user, permissions, db):
        raise HTTPException(status_code=403, detail="Acesso restrito ao módulo financeiro para confirmação de pagamentos")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    if not solicitation.scheduled_release_date:
        raise HTTPException(status_code=400, detail="Esta solicitação não possui liberação agendada")

    valid_payment_types = ["dinheiro", "boleto", "pix", "faturado"]
    if payment_data.payment_type.lower() not in valid_payment_types:
        raise HTTPException(status_code=400, detail=f"Tipo de pagamento inválido. Use: {', '.join(valid_payment_types)}")

    from datetime import datetime
    solicitation.payment_type = payment_data.payment_type.lower()
    solicitation.payment_confirmed_at = datetime.now()
    solicitation.payment_confirmed_by = current_user.id
    solicitation.status = "concluida"
    solicitation.current_stage = "completed"

    if payment_data.document_data and payment_data.document_name:
        doc_attachment = SolicitationAttachment(
            solicitation_id=solicitation_id,
            uploaded_by=current_user.id,
            file_type='payment_document',
            file_name=payment_data.document_name,
            file_path=payment_data.document_data,
            description='Comprovante de pagamento / Nota fiscal'
        )
        db.add(doc_attachment)

    add_solicitation_history(
        db,
        solicitation_id,
        current_user.id,
        'payment_confirmed',
        f'Pagamento confirmado via {payment_data.payment_type.upper()}. {payment_data.notes or ""}',
        5
    )

    notify_all_stakeholders(
        db,
        solicitation_id,
        'payment_confirmed',
        f'Pagamento Confirmado - #{solicitation_id}',
        f'O pagamento da solicitação "{solicitation.title}" foi confirmado via {payment_data.payment_type.upper()}. Solicitação concluída.',
        actor_id=current_user.id
    )

    db.commit()

    return {
        "message": "Pagamento confirmado com sucesso",
        "payment_type": payment_data.payment_type,
        "confirmed_at": solicitation.payment_confirmed_at.isoformat(),
        "status": "concluida"
    }

@app.put("/api/solicitations/{solicitation_id}/payment-type")
async def update_payment_type(
    solicitation_id: int,
    payment_type: str,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Atualiza o tipo de pagamento - pode ser feito por Compras (Nível 3) ou Financeiro (Nível 5)"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    user_level = permissions.get("approval_level", 0)
    if user_level not in [3, 5] and not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas Compras ou Financeiro podem alterar o tipo de pagamento")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    valid_payment_types = ["dinheiro", "boleto", "pix", "faturado"]
    if payment_type.lower() not in valid_payment_types:
        raise HTTPException(status_code=400, detail=f"Tipo de pagamento inválido. Use: {', '.join(valid_payment_types)}")

    solicitation.payment_type = payment_type.lower()
    db.commit()

    return {"message": "Tipo de pagamento atualizado", "payment_type": payment_type.lower()}

@app.post("/api/solicitations/{solicitation_id}/request-more-info")
async def request_more_info(
    solicitation_id: int,
    info_request: RequestMoreInfo,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Perfil 4 (Gerência) pode solicitar mais informações sobre a solicitação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Apenas Perfil 4 (Gerência) ou Admin podem solicitar mais informações
    user_level = permissions.get("approval_level", 0)
    is_gerencia = current_user.role == 'perfil4' or user_level == 4
    is_admin = permissions.get("is_admin", False) or current_user.role in ['admin', 'perfil0']

    if not is_gerencia and not is_admin:
        raise HTTPException(status_code=403, detail="Apenas o Perfil 4 (Gerência) pode solicitar mais informações")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Marcar que foi solicitado mais informações
    solicitation.more_info_requested = True
    solicitation.more_info_notes = info_request.notes
    solicitation.status = "aguardando_informacoes"

    # Registrar no histórico
    add_solicitation_history(
        db,
        solicitation_id,
        current_user.id,
        'info_requested',
        f'Gerência solicitou mais informações: {info_request.notes}',
        4
    )

    # Notificar todos os stakeholders sobre pedido de mais informações
    notify_all_stakeholders(
        db,
        solicitation_id,
        'info_request',
        f'Mais Informações Solicitadas - #{solicitation_id}',
        f'{current_user.full_name} (Gerência) solicitou mais informações sobre a solicitação "{solicitation.title}". Observação: {info_request.notes}',
        actor_id=current_user.id
    )

    db.commit()

    return {"message": "Solicitação de informações enviada com sucesso"}

@app.post("/api/solicitations/{solicitation_id}/respond-info-request")
async def respond_info_request(
    solicitation_id: int,
    response_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Responder à solicitação de mais informações"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    # Verificar se o usuário é o solicitante ou admin
    if solicitation.requester_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Apenas o solicitante pode responder")

    response_text = response_data.get("response", "")
    if not response_text:
        raise HTTPException(status_code=400, detail="Resposta é obrigatória")

    # Adicionar resposta às informações adicionais
    existing_info = solicitation.additional_info or ""
    solicitation.additional_info = f"{existing_info}\n\n[Resposta do solicitante - {datetime.now().strftime('%d/%m/%Y %H:%M')}]\n{response_text}"
    solicitation.more_info_requested = False
    solicitation.status = "em_analise"

    # Registrar no histórico
    add_solicitation_history(
        db,
        solicitation_id,
        current_user.id,
        'info_responded',
        f'Solicitante respondeu com informações adicionais',
        solicitation.current_approval_level
    )

    # Notificar todos os stakeholders sobre a resposta
    notify_all_stakeholders(
        db,
        solicitation_id,
        'info_response',
        f'Resposta Recebida - #{solicitation_id}',
        f'{current_user.full_name} respondeu à solicitação de informações sobre "{solicitation.title}".',
        actor_id=current_user.id
    )

    db.commit()

    return {"message": "Resposta enviada com sucesso"}

@app.get("/api/suppliers/{supplier_id}")
async def get_supplier(
    supplier_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificar se tem permissão para visualizar fornecedores
    if not permissions.get("can_manage_items") and not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Você não tem permissão para acessar esta funcionalidade")

    supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()

    if not supplier:
        raise HTTPException(status_code=404, detail="Fornecedor não encontrado")

    return {
        "id": supplier.id,
        "name": supplier.name,
        "cnpj": supplier.cnpj,
        "email": supplier.email,
        "phone": supplier.phone,
        "address": supplier.address,
        "is_active": supplier.is_active
    }

@app.get("/api/notifications")
async def get_notifications(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
    limit: int = 50,
    unread_only: bool = False
):
    """Retorna as notificações do usuário atual"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    query = db.query(Notification).filter(
        Notification.user_id == current_user.id
    )

    if unread_only:
        query = query.filter(Notification.is_read == False)

    notifications = query.order_by(
        Notification.created_at.desc()
    ).limit(limit).all()

    return [
        {
            "id": n.id,
            "solicitation_id": n.solicitation_id,
            "notification_type": n.notification_type,
            "title": n.title,
            "message": n.message,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat()
        }
        for n in notifications
    ]

@app.get("/api/notifications/unread-count")
async def get_unread_count(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Retorna a contagem de notificações não lidas"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    count = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).count()

    return {"unread_count": count}

@app.put("/api/notifications/{notification_id}/read")
async def mark_notification_as_read(
    notification_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Marca uma notificação como lida"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id
    ).first()

    if not notification:
        raise HTTPException(status_code=404, detail="Notificação não encontrada")

    notification.is_read = True
    db.commit()

    return {"message": "Notificação marcada como lida"}

@app.put("/api/notifications/mark-all-read")
async def mark_all_notifications_as_read(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Marca todas as notificações do usuário como lidas"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).update({"is_read": True})

    db.commit()

    return {"message": "Todas as notificações marcadas como lidas"}

@app.delete("/api/notifications/{notification_id}")
async def delete_notification(
    notification_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Deleta uma notificação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id
    ).first()

    if not notification:
        raise HTTPException(status_code=404, detail="Notificação não encontrada")

    db.delete(notification)
    db.commit()

    return {"message": "Notificação deletada"}

@app.get("/api/departments")
async def get_departments(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    get_current_user(token, db)

    departments = db.query(Department).all()
    return [{"id": dept.id, "name": dept.name, "budget_limit": float(dept.budget_limit) if dept.budget_limit else 0, "is_active": dept.is_active if hasattr(dept, 'is_active') else True} for dept in departments]

@app.get("/api/departments/{dept_id}")
async def get_department(
    dept_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Acesso negado")

    dept = db.query(Department).filter(Department.id == dept_id).first()

    if not dept:
        raise HTTPException(status_code=404, detail="Departamento não encontrado")

    return {
        "id": dept.id,
        "name": dept.name,
        "budget_limit": float(dept.budget_limit) if dept.budget_limit else 0,
        "created_at": dept.created_at.isoformat() if dept.created_at else None
    }

@app.get("/api/users")
async def get_all_users(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificação múltipla de admin
    is_admin = (
        current_user.role in ['admin', 'perfil0'] or
        permissions.get("is_admin", False) or
        permissions.get("approval_level") == 0
    )

    if not is_admin:
        raise HTTPException(status_code=403, detail="Apenas administradores podem acessar esta funcionalidade")

    users = db.query(User).all()

    result = []
    for user in users:
        # Buscar o nome da função/role (pelo code ou pelo name)
        role_obj = db.query(Role).filter(
            (Role.code == user.role) | (Role.name == user.role)
        ).first()
        role_name = role_obj.name if role_obj else user.role

        # Buscar o nome do departamento
        department_name = user.department if user.department else '-'

        category_name = None
        if user.managed_category_id:
            cat = db.query(Category).filter(Category.id == user.managed_category_id).first()
            if cat:
                category_name = cat.name

        result.append({
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "full_name": user.full_name,
            "role": role_name,
            "role_code": user.role,
            "department": department_name,
            "is_active": user.is_active,
            "managed_category_id": user.managed_category_id,
            "managed_category_name": category_name
        })

    return result

@app.get("/api/users/{user_id}")
async def get_user(
    user_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Acesso negado")

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")

    # Buscar o nome da função/role (pelo code ou pelo name)
    role_obj = db.query(Role).filter(
        (Role.code == user.role) | (Role.name == user.role)
    ).first()

    category_name = None
    if user.managed_category_id:
        category = db.query(Category).filter(Category.id == user.managed_category_id).first()
        if category:
            category_name = category.name

    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "role_name": role_obj.name if role_obj else user.role,
        "department": user.department,
        "department_id": None,
        "is_active": user.is_active,
        "managed_category_id": user.managed_category_id,
        "managed_category_name": category_name
    }

@app.post("/api/users")
async def create_user(
    user_data: UserCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar usuários")

    existing_user = db.query(User).filter(User.username == user_data.username).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Nome de usuário já existe")

    if user_data.email:
        existing_email = db.query(User).filter(User.email == user_data.email).first()
        if existing_email:
            raise HTTPException(status_code=400, detail="Email já cadastrado")

    # Determinar o nome do departamento
    department_name = ""
    if user_data.department:
        # Se o departamento é um número (ID), buscar o nome
        if user_data.department.isdigit():
            dept = db.query(Department).filter(Department.id == int(user_data.department)).first()
            if dept:
                department_name = dept.name
        else:
            # Se já é um nome, usar diretamente
            department_name = user_data.department

    # Departamento é opcional no backend - validação é feita no frontend
    # Isso permite maior flexibilidade na configuração de usuários

    new_user = User(
        username=user_data.username,
        email=user_data.email,
        full_name=user_data.full_name,
        password_hash=get_password_hash(user_data.password),
        role=user_data.role,
        department=department_name,
        managed_category_id=user_data.managed_category_id
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {
        "id": new_user.id,
        "username": new_user.username,
        "email": new_user.email,
        "full_name": new_user.full_name,
        "role": new_user.role,
        "department": new_user.department
    }

@app.put("/api/users/{user_id}")
async def update_user(
    user_id: int,
    user_data: UserUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem atualizar usuários")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")

    if user_data.email:
        existing_email = db.query(User).filter(User.email == user_data.email, User.id != user_id).first()
        if existing_email:
            raise HTTPException(status_code=400, detail="Email já cadastrado")
        user.email = user_data.email

    if user_data.full_name:
        user.full_name = user_data.full_name
    if user_data.role:
        user.role = user_data.role
    if user_data.department is not None:
        # Se o departamento é um número (ID), buscar o nome
        if isinstance(user_data.department, str) and user_data.department.isdigit():
            dept = db.query(Department).filter(Department.id == int(user_data.department)).first()
            if dept:
                user.department = dept.name
            else:
                user.department = ""
        else:
            # Se já é um nome ou string vazia, usar diretamente
            user.department = user_data.department
    if user_data.is_active is not None:
        user.is_active = user_data.is_active
    if user_data.managed_category_id is not None:
        user.managed_category_id = user_data.managed_category_id

    db.commit()
    db.refresh(user)

    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "department": user.department,
        "is_active": user.is_active,
        "managed_category_id": user.managed_category_id
    }

@app.delete("/api/users/{user_id}")
async def delete_user(
    user_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem deletar usuários")

    if current_user.id == user_id:
        raise HTTPException(status_code=400, detail="Você não pode deletar seu próprio usuário")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Usuário não encontrado")

    # Não permitir deletar admins
    if user.role in ['admin', 'perfil0']:
        raise HTTPException(status_code=400, detail="Não é possível deletar usuários administradores")

    try:
        # Deletar todas as notificações relacionadas ao usuário
        db.query(Notification).filter(Notification.user_id == user_id).delete(synchronize_session=False)

        # Deletar todo o histórico de ações do usuário
        db.query(SolicitationHistory).filter(SolicitationHistory.user_id == user_id).delete(synchronize_session=False)

        # Deletar anexos enviados pelo usuário
        db.query(SolicitationAttachment).filter(SolicitationAttachment.uploaded_by == user_id).delete(synchronize_session=False)

        # Deletar comentários do usuário
        db.query(SolicitationComment).filter(SolicitationComment.user_id == user_id).delete(synchronize_session=False)

        # Deletar tarefas do pool atribuídas ao usuário
        db.query(TaskPool).filter(TaskPool.assigned_to == user_id).delete(synchronize_session=False)

        # Deletar aprovações feitas pelo usuário
        db.query(Approval).filter(Approval.user_id == user_id).delete(synchronize_session=False)

        # Atualizar solicitações criadas pelo usuário para NULL ou deletar
        # Opção: manter solicitações mas remover referência ao usuário
        db.query(Solicitation).filter(Solicitation.requester_id == user_id).update(
            {"requester_id": None}, synchronize_session=False
        )

        # Atualizar cotações criadas pelo usuário
        db.query(Quotation).filter(Quotation.created_by == user_id).update(
            {"created_by": None}, synchronize_session=False
        )

        # Atualizar orçamentos criados pelo usuário
        db.query(Budget).filter(Budget.created_by == user_id).update(
            {"created_by": None}, synchronize_session=False
        )

        # Agora deletar o usuário
        db.delete(user)
        db.commit()

        return {"message": "Usuário deletado com sucesso"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Erro ao deletar usuário: {str(e)}")

@app.get("/api/profile")
async def get_profile(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    try:
        current_user = get_current_user(token, db)

        return {
            "id": current_user.id,
            "username": current_user.username,
            "email": current_user.email,
            "full_name": current_user.full_name,
            "role": current_user.role,
            "department": current_user.department or "",
            "created_at": current_user.created_at.isoformat() if current_user.created_at else datetime.now().isoformat()
        }
    except Exception as e:
        print(f"Erro ao carregar perfil: {e}")
        raise HTTPException(status_code=500, detail=f"Erro ao carregar perfil: {str(e)}")

@app.get("/api/layout-settings")
async def get_layout_settings(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    settings = db.query(LayoutSettings).filter(
        LayoutSettings.user_id == current_user.id
    ).first()

    if not settings:
        return {
            "theme_color": "purple",
            "theme_mode": "light",
            "sidebar_color": "light",
            "font_size": "medium",
            "compact_mode": False
        }

    return {
        "theme_color": settings.theme_color,
        "theme_mode": settings.theme_mode or "light",
        "sidebar_color": settings.sidebar_color,
        "font_size": settings.font_size,
        "compact_mode": settings.compact_mode
    }

@app.put("/api/layout-settings")
async def update_layout_settings(
    settings_data: LayoutSettingsUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    settings = db.query(LayoutSettings).filter(
        LayoutSettings.user_id == current_user.id
    ).first()

    if not settings:
        settings = LayoutSettings(user_id=current_user.id)
        db.add(settings)

    if settings_data.theme_color is not None:
        settings.theme_color = settings_data.theme_color
    if settings_data.theme_mode is not None:
        settings.theme_mode = settings_data.theme_mode
    if settings_data.sidebar_color is not None:
        settings.sidebar_color = settings_data.sidebar_color
    if settings_data.font_size is not None:
        settings.font_size = settings_data.font_size
    if settings_data.compact_mode is not None:
        settings.compact_mode = settings_data.compact_mode

    db.commit()
    db.refresh(settings)

    return {
        "message": "Configurações de layout salvas com sucesso",
        "settings": {
            "theme_color": settings.theme_color,
            "theme_mode": settings.theme_mode or "light",
            "sidebar_color": settings.sidebar_color,
            "font_size": settings.font_size,
            "compact_mode": settings.compact_mode
        }
    }

@app.put("/api/profile")
async def update_profile(
    profile_data: ProfileUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    if profile_data.email:
        existing_email = db.query(User).filter(User.email == profile_data.email, User.id != current_user.id).first()
        if existing_email:
            raise HTTPException(status_code=400, detail="Email já cadastrado")
        current_user.email = profile_data.email

    if profile_data.full_name:
        current_user.full_name = profile_data.full_name

    db.commit()
    db.refresh(current_user)

    return {
        "id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role,
        "department": current_user.department
    }

@app.put("/api/profile/password")
async def change_password(
    password_data: PasswordChange,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    if not verify_password(password_data.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Senha atual incorreta")

    current_user.password_hash = get_password_hash(password_data.new_password)
    db.commit()

    return {"message": "Senha alterada com sucesso"}

@app.get("/api/role-functions")
async def get_role_functions(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem acessar esta funcionalidade")

    # Retornar dados da tabela Role (níveis de acesso), não RoleDefinition
    roles = db.query(Role).all()
    return [
        {
            "id": role.id,
            "code": role.code,
            "name": role.name,
            "display_name": role.name,  # Para compatibilidade com frontend
            "description": role.description,
            "approval_level": role.approval_level,
            "is_active": role.is_active,
            "can_approve": role.can_approve,
            "can_request": role.can_request,
            "can_view_items": role.can_view_items,
            "can_manage_items": role.can_manage_items,
            "can_edit_solicitation_data": role.can_edit_solicitation_data,
            "can_view_all_solicitations": role.can_view_all_solicitations,
            "can_view_values": role.can_view_values
        }
        for role in roles
    ]

@app.post("/api/role-functions")
async def create_role_function(
    role_data: RoleFunctionCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar funções")

    existing = db.query(Role).filter(Role.code == role_data.code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Código de função já existe")

    new_role = Role(
        code=role_data.code,
        name=role_data.name,
        description=role_data.description,
        approval_level=role_data.approval_level,
        can_approve=role_data.can_approve,
        can_request=role_data.can_request,
        can_view_items=role_data.can_view_items,
        can_manage_items=role_data.can_manage_items,
        can_edit_solicitation_data=role_data.can_edit_solicitation_data,
        can_view_all_solicitations=role_data.can_view_all_solicitations,
        can_view_values=role_data.can_view_values,
        is_active=role_data.is_active
    )

    db.add(new_role)
    db.commit()
    db.refresh(new_role)

    return {
        "message": "Nível de acesso criado com sucesso",
        "id": new_role.id,
        "code": new_role.code
    }

@app.put("/api/role-functions/{role_id}")
async def update_role_function(
    role_id: int,
    role_data: RoleFunctionUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Acesso negado")

    role = db.query(Role).filter(Role.id == role_id).first()

    if not role:
        raise HTTPException(status_code=404, detail="Nível de acesso não encontrado")

    update_data = role_data.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(role, key, value)

    role.updated_at = datetime.now()
    db.commit()
    db.refresh(role)

    return {
        "message": "Nível de acesso atualizado com sucesso",
        "id": role.id,
        "code": role.code
    }

@app.delete("/api/role-functions/{role_id}")
async def delete_role_function(
    role_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem deletar funções")

    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Função não encontrada")

    users_with_role = db.query(User).filter(User.role == role.code).count()
    if users_with_role > 0:
        raise HTTPException(status_code=400, detail=f"Não é possível deletar. {users_with_role} usuário(s) estão usando esta função")

    db.delete(role)
    db.commit()

    return {"message": "Função deletada com sucesso"}

@app.patch("/api/role-functions/{role_id}/toggle")
async def toggle_role_function(
    role_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem modificar funções")

    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Função não encontrada")

    role.is_active = not role.is_active
    db.commit()

    return {
        "id": role.id,
        "code": role.code,
        "name": role.name,
        "is_active": role.is_active
    }

@app.post("/api/departments")
async def create_department(
    dept_data: DepartmentCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar departamentos")

    existing = db.query(Department).filter(Department.name == dept_data.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Departamento já existe")

    new_dept = Department(name=dept_data.name, budget_limit=dept_data.budget_limit)
    db.add(new_dept)
    db.commit()
    db.refresh(new_dept)

    return {
        "id": new_dept.id,
        "name": new_dept.name,
        "budget_limit": float(new_dept.budget_limit)
    }

@app.put("/api/departments/{dept_id}")
async def update_department(
    dept_id: int,
    dept_data: DepartmentUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem atualizar departamentos")

    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Departamento não encontrado")

    if dept_data.name:
        existing = db.query(Department).filter(Department.name == dept_data.name, Department.id != dept_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Nome de departamento já existe")
        dept.name = dept_data.name

    if dept_data.budget_limit is not None:
        dept.budget_limit = dept_data.budget_limit

    db.commit()
    db.refresh(dept)

    return {
        "id": dept.id,
        "name": dept.name,
        "budget_limit": float(dept.budget_limit)
    }

@app.delete("/api/departments/{deptId}")
async def delete_department(
    deptId: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Acesso negado")

    dept = db.query(Department).filter(Department.id == deptId).first()

    if not dept:
        raise HTTPException(status_code=404, detail="Departamento não encontrado")

    users_count = db.query(User).filter(User.department == dept.name).count()
    if users_count > 0:
        raise HTTPException(status_code=400, detail="Não é possível deletar departamento com usuários associados")

    db.delete(dept)
    db.commit()

    return {"message": "Departamento deletado com sucesso"}

@app.get("/api/item-templates")
async def get_item_templates(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    get_current_user(token, db)

    templates = db.query(ItemTemplate).all()
    return [
        {
            "id": t.id,
            "item_name": t.name,
            "description": t.description,
            "category": t.category,
            "estimated_price": float(t.default_price) if t.default_price else None,
            "default_supplier": t.default_supplier,
            "is_active": t.is_active,
            "suppliers": [
                {
                    "id": s.id,
                    "supplier_id": s.supplier_id,
                    "supplier_name": s.supplier.name,
                    "price": float(s.price),
                    "is_preferred": s.is_preferred
                }
                for s in t.suppliers
            ]
        }
        for t in templates
    ]

@app.post("/api/item-templates")
async def create_item_template(
    template_data: ItemTemplateCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar itens padrão")

    new_template = ItemTemplate(
        name=template_data.item_name,
        description=template_data.description,
        category=template_data.category,
        default_price=template_data.estimated_price,
        default_supplier=template_data.default_supplier,
        is_active=template_data.is_active
    )

    db.add(new_template)
    db.flush()

    # Adicionar fornecedores associados
    for supplier_data in template_data.suppliers:
        item_supplier = ItemSupplier(
            item_id=new_template.id,
            supplier_id=supplier_data.supplier_id,
            price=supplier_data.price,
            is_preferred=supplier_data.is_preferred
        )
        db.add(item_supplier)

    db.commit()
    db.refresh(new_template)

    return {
        "id": new_template.id,
        "item_name": new_template.name,
        "description": new_template.description,
        "category": new_template.category,
        "estimated_price": float(new_template.default_price) if new_template.default_price else None,
        "default_supplier": new_template.default_supplier,
        "is_active": new_template.is_active,
        "suppliers": [
            {
                "id": s.id,
                "supplier_id": s.supplier_id,
                "supplier_name": s.supplier.name,
                "price": float(s.price),
                "is_preferred": s.is_preferred
            }
            for s in new_template.suppliers
        ]
    }

@app.put("/api/item-templates/{template_id}")
async def update_item_template(
    template_id: int,
    template_data: ItemTemplateUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem atualizar itens padrão")

    template = db.query(ItemTemplate).filter(ItemTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Item padrão não encontrado")

    if template_data.item_name:
        template.name = template_data.item_name
    if template_data.description is not None:
        template.description = template_data.description
    if template_data.category:
        template.category = template_data.category
    if template_data.estimated_price is not None:
        template.default_price = template_data.estimated_price
    if template_data.default_supplier is not None:
        template.default_supplier = template_data.default_supplier
    if template_data.is_active is not None:
        template.is_active = template_data.is_active

    # Atualizar fornecedores se fornecido
    if template_data.suppliers is not None:
        # Remover fornecedores existentes
        db.query(ItemSupplier).filter(ItemSupplier.item_id == template_id).delete()

        # Adicionar novos fornecedores
        for supplier_data in template_data.suppliers:
            item_supplier = ItemSupplier(
                item_id=template_id,
                supplier_id=supplier_data.supplier_id,
                price=supplier_data.price,
                is_preferred=supplier_data.is_preferred
            )
            db.add(item_supplier)

    db.commit()
    db.refresh(template)

    return {
        "id": template.id,
        "item_name": template.name,
        "description": template.description,
        "category": template.category,
        "estimated_price": float(template.default_price) if template.default_price else None,
        "default_supplier": template.default_supplier,
        "is_active": template.is_active,
        "suppliers": [
            {
                "id": s.id,
                "supplier_id": s.supplier_id,
                "supplier_name": s.supplier.name,
                "price": float(s.price),
                "is_preferred": s.is_preferred
            }
            for s in template.suppliers
        ]
    }

@app.delete("/api/item-templates/{template_id}")
async def delete_item_template(
    template_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem deletar itens padrão")

    template = db.query(ItemTemplate).filter(ItemTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Item padrão não encontrado")

    db.delete(template)
    db.commit()

    return {"message": "Item padrão deletado com sucesso"}

@app.get("/api/roles")
async def get_roles(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role not in ['admin', 'perfil0']:
        raise HTTPException(status_code=403, detail="Apenas administradores podem ver funções")

    # Retornar dados da tabela Role (níveis de acesso), não RoleDefinition
    roles = db.query(Role).all()
    return [
        {
            "id": role.id,
            "code": role.code,
            "name": role.name,
            "display_name": role.name,  # Para compatibilidade com frontend
            "description": role.description,
            "approval_level": role.approval_level,
            "is_active": role.is_active,
            "can_approve": role.can_approve,
            "can_request": role.can_request,
            "can_view_items": role.can_view_items,
            "can_manage_items": role.can_manage_items,
            "can_edit_solicitation_data": role.can_edit_solicitation_data,
            "can_view_all_solicitations": role.can_view_all_solicitations,
            "can_view_values": role.can_view_values
        }
        for role in roles
    ]

@app.post("/api/roles")
async def create_role(
    role_data: RoleCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar funções")

    existing = db.query(RoleDefinition).filter(RoleDefinition.role_key == role_data.role_name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Função já existe")

    permissions_str = json.dumps(role_data.permissions) if role_data.permissions else None

    new_role = RoleDefinition(
        role_key=role_data.role_name,
        role_name=role_data.display_name,
        description=role_data.description,
        permissions=permissions_str,
        is_active=role_data.is_active
    )

    db.add(new_role)
    db.commit()
    db.refresh(new_role)

    return {
        "id": new_role.id,
        "role_name": new_role.role_key,
        "display_name": new_role.role_name,
        "description": new_role.description,
        "permissions": json.loads(new_role.permissions) if new_role.permissions else {},
        "is_active": new_role.is_active
    }

@app.put("/api/roles/{role_id}")
async def update_role(
    role_id: int,
    role_data: RoleUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem atualizar funções")

    role = db.query(RoleDefinition).filter(RoleDefinition.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Função não encontrada")

    if role_data.role_name:
        role.role_key = role_data.role_name
    if role_data.display_name:
        role.role_name = role_data.display_name
    if role_data.description is not None:
        role.description = role_data.description
    if role_data.permissions is not None:
        role.permissions = json.dumps(role_data.permissions)
    if role_data.is_active is not None:
        role.is_active = role_data.is_active

    db.commit()
    db.refresh(role)

    return {
        "id": role.id,
        "role_name": role.role_key,
        "display_name": role.role_name,
        "description": role.description,
        "permissions": json.loads(role.permissions) if role.permissions else {},
        "is_active": role.is_active
    }

@app.delete("/api/roles/{role_id}")
async def delete_role(
    role_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem deletar funções")

    role = db.query(RoleDefinition).filter(RoleDefinition.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Função não encontrada")

    db.delete(role)
    db.commit()

    return {"message": "Função deletada com sucesso"}

@app.get("/api/layout-settings")
async def get_layout_settings(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    settings = db.query(LayoutSettings).filter(LayoutSettings.user_id == current_user.id).first()

    if not settings:
        settings = LayoutSettings(user_id=current_user.id)
        db.add(settings)
        db.commit()
        db.refresh(settings)

    return {
        "theme_color": settings.theme_color,
        "theme_mode": settings.theme_mode or "light",
        "sidebar_color": settings.sidebar_color,
        "font_size": settings.font_size,
        "compact_mode": settings.compact_mode
    }

@app.put("/api/layout-settings")
async def update_layout_settings(
    settings_data: LayoutSettingsUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    settings = db.query(LayoutSettings).filter(LayoutSettings.user_id == current_user.id).first()

    if not settings:
        settings = LayoutSettings(user_id=current_user.id)
        db.add(settings)

    if settings_data.theme_color:
        settings.theme_color = settings_data.theme_color
    if settings_data.theme_mode:
        settings.theme_mode = settings_data.theme_mode
    if settings_data.sidebar_color:
        settings.sidebar_color = settings_data.sidebar_color
    if settings_data.font_size:
        settings.font_size = settings_data.font_size
    if settings_data.compact_mode is not None:
        settings.compact_mode = settings_data.compact_mode

    db.commit()
    db.refresh(settings)

    return {
        "message": "Configurações de layout salvas com sucesso",
        "settings": {
            "theme_color": settings.theme_color,
            "theme_mode": settings.theme_mode or "light",
            "sidebar_color": settings.sidebar_color,
            "font_size": settings.font_size,
            "compact_mode": settings.compact_mode
        }
    }

@app.get("/api/categories")
async def get_categories(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    categories = db.query(Category).filter(Category.is_active == True).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "description": c.description,
            "is_active": c.is_active
        }
        for c in categories
    ]

@app.get("/api/categories/all")
async def get_all_categories(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem ver todas as categorias")

    categories = db.query(Category).all()
    result = []
    for c in categories:
        routing = db.query(CategoryRouting).filter(
            CategoryRouting.category_id == c.id,
            CategoryRouting.is_active == True
        ).first()
        
        department_name = None
        department_id = None
        if routing:
            dept = db.query(Department).filter(Department.id == routing.department_id).first()
            if dept:
                department_name = dept.name
                department_id = dept.id
        
        result.append({
            "id": c.id,
            "name": c.name,
            "description": c.description,
            "is_active": c.is_active,
            "department_id": department_id,
            "department_name": department_name
        })
    return result

@app.post("/api/categories")
async def create_category(
    category_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar categorias")

    existing = db.query(Category).filter(Category.name == category_data.get("name")).first()
    if existing:
        raise HTTPException(status_code=400, detail="Categoria já existe")

    new_category = Category(
        name=category_data.get("name"),
        description=category_data.get("description"),
        is_active=category_data.get("is_active", True)
    )

    db.add(new_category)
    db.commit()
    db.refresh(new_category)

    return {
        "id": new_category.id,
        "name": new_category.name,
        "description": new_category.description,
        "is_active": new_category.is_active
    }

@app.put("/api/categories/{category_id}")
async def update_category(
    category_id: int,
    category_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem editar categorias")

    category = db.query(Category).filter(Category.id == category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Categoria não encontrada")

    if "name" in category_data:
        existing = db.query(Category).filter(
            Category.name == category_data["name"],
            Category.id != category_id
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="Já existe outra categoria com esse nome")
        category.name = category_data["name"]

    if "description" in category_data:
        category.description = category_data["description"]

    if "is_active" in category_data:
        category.is_active = category_data["is_active"]

    db.commit()
    db.refresh(category)

    return {
        "id": category.id,
        "name": category.name,
        "description": category.description,
        "is_active": category.is_active
    }

@app.delete("/api/categories/{category_id}")
async def delete_category(
    category_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem excluir categorias")

    category = db.query(Category).filter(Category.id == category_id).first()
    if not category:
        raise HTTPException(status_code=404, detail="Categoria não encontrada")

    category.is_active = False
    db.commit()

    return {"message": "Categoria desativada com sucesso"}

@app.get("/api/destinations")
async def get_destinations(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    destinations = db.query(Destination).options(joinedload(Destination.city), joinedload(Destination.company)).filter(Destination.is_active == True).all()
    return [
        {
            "id": d.id,
            "name": d.name,
            "description": d.description,
            "city_id": d.city_id,
            "city_name": d.city.name if d.city else None,
            "city_uf": d.city.uf if d.city else None,
            "company_id": d.company_id,
            "company_name": d.company.name if d.company else None,
            "is_active": d.is_active
        }
        for d in destinations
    ]

@app.get("/api/destinations/all")
async def get_all_destinations(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem ver todos os destinos")

    destinations = db.query(Destination).options(joinedload(Destination.city), joinedload(Destination.company)).all()
    return [
        {
            "id": d.id,
            "name": d.name,
            "description": d.description,
            "city_id": d.city_id,
            "city_name": d.city.name if d.city else None,
            "city_uf": d.city.uf if d.city else None,
            "company_id": d.company_id,
            "company_name": d.company.name if d.company else None,
            "is_active": d.is_active
        }
        for d in destinations
    ]

@app.post("/api/destinations")
async def create_destination(
    destination_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar destinos")

    existing = db.query(Destination).filter(Destination.name == destination_data.get("name")).first()
    if existing:
        raise HTTPException(status_code=400, detail="Destino já existe")

    new_destination = Destination(
        name=destination_data.get("name"),
        description=destination_data.get("description"),
        city_id=destination_data.get("city_id"),
        company_id=destination_data.get("company_id"),
        is_active=destination_data.get("is_active", True)
    )

    db.add(new_destination)
    db.commit()
    db.refresh(new_destination)

    return {
        "id": new_destination.id,
        "name": new_destination.name,
        "description": new_destination.description,
        "city_id": new_destination.city_id,
        "company_id": new_destination.company_id,
        "is_active": new_destination.is_active
    }

@app.put("/api/destinations/{destination_id}")
async def update_destination(
    destination_id: int,
    destination_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem editar destinos")

    destination = db.query(Destination).filter(Destination.id == destination_id).first()
    if not destination:
        raise HTTPException(status_code=404, detail="Destino não encontrado")

    if "name" in destination_data:
        existing = db.query(Destination).filter(
            Destination.name == destination_data["name"],
            Destination.id != destination_id
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="Já existe outro destino com esse nome")
        destination.name = destination_data["name"]

    if "description" in destination_data:
        destination.description = destination_data["description"]

    if "city_id" in destination_data:
        destination.city_id = destination_data["city_id"]

    if "company_id" in destination_data:
        destination.company_id = destination_data["company_id"]

    if "is_active" in destination_data:
        destination.is_active = destination_data["is_active"]

    db.commit()
    db.refresh(destination)

    return {
        "id": destination.id,
        "name": destination.name,
        "description": destination.description,
        "city_id": destination.city_id,
        "company_id": destination.company_id,
        "is_active": destination.is_active
    }

@app.delete("/api/destinations/{destination_id}")
async def delete_destination(
    destination_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem excluir destinos")

    destination = db.query(Destination).filter(Destination.id == destination_id).first()
    if not destination:
        raise HTTPException(status_code=404, detail="Destino não encontrado")

    destination.is_active = False
    db.commit()

    return {"message": "Destino desativado com sucesso"}

@app.get("/api/cities")
async def get_cities(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    cities = db.query(City).filter(City.is_active == True).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "uf": c.uf,
            "is_active": c.is_active
        }
        for c in cities
    ]

@app.get("/api/cities/all")
async def get_all_cities(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem ver todas as cidades")

    cities = db.query(City).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "uf": c.uf,
            "is_active": c.is_active
        }
        for c in cities
    ]

@app.post("/api/cities")
async def create_city(
    city_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar cidades")

    new_city = City(
        name=city_data.get("name"),
        uf=city_data.get("uf"),
        is_active=city_data.get("is_active", True)
    )

    db.add(new_city)
    db.commit()
    db.refresh(new_city)

    return {
        "id": new_city.id,
        "name": new_city.name,
        "uf": new_city.uf,
        "is_active": new_city.is_active
    }

@app.put("/api/cities/{city_id}")
async def update_city(
    city_id: int,
    city_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem editar cidades")

    city = db.query(City).filter(City.id == city_id).first()
    if not city:
        raise HTTPException(status_code=404, detail="Cidade não encontrada")

    if "name" in city_data:
        city.name = city_data["name"]

    if "uf" in city_data:
        city.uf = city_data["uf"]

    if "is_active" in city_data:
        city.is_active = city_data["is_active"]

    db.commit()
    db.refresh(city)

    return {
        "id": city.id,
        "name": city.name,
        "uf": city.uf,
        "is_active": city.is_active
    }

@app.delete("/api/cities/{city_id}")
async def delete_city(
    city_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem excluir cidades")

    city = db.query(City).filter(City.id == city_id).first()
    if not city:
        raise HTTPException(status_code=404, detail="Cidade não encontrada")

    city.is_active = False
    db.commit()

    return {"message": "Cidade desativada com sucesso"}

@app.get("/api/companies")
async def get_companies(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    companies = db.query(Company).options(joinedload(Company.city)).filter(Company.is_active == True).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "cnpj": c.cnpj,
            "city_id": c.city_id,
            "city_name": c.city.name if c.city else None,
            "city_uf": c.city.uf if c.city else None,
            "is_active": c.is_active
        }
        for c in companies
    ]

@app.get("/api/companies/all")
async def get_all_companies(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem ver todas as empresas")

    companies = db.query(Company).options(joinedload(Company.city)).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "cnpj": c.cnpj,
            "city_id": c.city_id,
            "city_name": c.city.name if c.city else None,
            "city_uf": c.city.uf if c.city else None,
            "is_active": c.is_active
        }
        for c in companies
    ]

@app.post("/api/companies")
async def create_company(
    company_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar empresas")

    new_company = Company(
        name=company_data.get("name"),
        cnpj=company_data.get("cnpj"),
        city_id=company_data.get("city_id"),
        is_active=company_data.get("is_active", True)
    )

    db.add(new_company)
    db.commit()
    db.refresh(new_company)

    return {
        "id": new_company.id,
        "name": new_company.name,
        "cnpj": new_company.cnpj,
        "city_id": new_company.city_id,
        "is_active": new_company.is_active
    }

@app.put("/api/companies/{company_id}")
async def update_company(
    company_id: int,
    company_data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem editar empresas")

    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")

    if "name" in company_data:
        company.name = company_data["name"]

    if "cnpj" in company_data:
        company.cnpj = company_data["cnpj"]

    if "city_id" in company_data:
        company.city_id = company_data["city_id"]

    if "is_active" in company_data:
        company.is_active = company_data["is_active"]

    db.commit()
    db.refresh(company)

    return {
        "id": company.id,
        "name": company.name,
        "cnpj": company.cnpj,
        "city_id": company.city_id,
        "is_active": company.is_active
    }

@app.delete("/api/companies/{company_id}")
async def delete_company(
    company_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem excluir empresas")

    company = db.query(Company).filter(Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")

    company.is_active = False
    db.commit()

    return {"message": "Empresa desativada com sucesso"}

@app.get("/api/suppliers")
async def get_suppliers(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Verificar se tem permissão para gerenciar itens (inclui fornecedores)
    if not permissions.get("can_manage_items") and not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Você não tem permissão para acessar esta funcionalidade")

    suppliers = db.query(Supplier).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "cnpj": s.cnpj,
            "email": s.email,
            "phone": s.phone,
            "address": s.address,
            "is_active": s.is_active
        }
        for s in suppliers
    ]

@app.post("/api/suppliers")
async def create_supplier(
    supplier_data: SupplierCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Permitir para admin e Nível 3 (Compras)
    is_authorized = (
        permissions.get("is_admin", False) or
        current_user.role in ["admin", "perfil0", "compras"] or
        permissions.get("approval_level") in [0, 3]
    )

    if not is_authorized:
        raise HTTPException(status_code=403, detail="Apenas administradores e setor de Compras podem criar fornecedores")

    if supplier_data.cnpj:
        existing = db.query(Supplier).filter(Supplier.cnpj == supplier_data.cnpj).first()
        if existing:
            raise HTTPException(status_code=400, detail="CNPJ já cadastrado")

    new_supplier = Supplier(
        name=supplier_data.name,
        cnpj=supplier_data.cnpj,
        email=supplier_data.email,
        phone=supplier_data.phone,
        address=supplier_data.address,
        is_active=supplier_data.is_active
    )

    db.add(new_supplier)
    db.commit()
    db.refresh(new_supplier)

    return {
        "id": new_supplier.id,
        "name": new_supplier.name,
        "cnpj": new_supplier.cnpj,
        "email": new_supplier.email,
        "phone": new_supplier.phone,
        "is_active": new_supplier.is_active
    }

@app.put("/api/suppliers/{supplier_id}")
async def update_supplier(
    supplier_id: int,
    supplier_data: SupplierUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Permitir para admin e Nível 3 (Compras)
    is_authorized = (
        permissions.get("is_admin", False) or
        current_user.role in ["admin", "perfil0", "compras"] or
        permissions.get("approval_level") in [0, 3]
    )

    if not is_authorized:
        raise HTTPException(status_code=403, detail="Apenas administradores e setor de Compras podem atualizar fornecedores")

    supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Fornecedor não encontrado")

    if supplier_data.name:
        supplier.name = supplier_data.name
    if supplier_data.cnpj is not None:
        supplier.cnpj = supplier_data.cnpj
    if supplier_data.email is not None:
        supplier.email = supplier_data.email
    if supplier_data.phone is not None:
        supplier.phone = supplier_data.phone
    if supplier_data.address is not None:
        supplier.address = supplier_data.address
    if supplier_data.is_active is not None:
        supplier.is_active = supplier_data.is_active

    db.commit()
    db.refresh(supplier)

    return {
        "id": supplier.id,
        "name": supplier.name,
        "cnpj": supplier.cnpj,
        "is_active": supplier.is_active
    }

@app.delete("/api/suppliers/{supplier_id}")
async def delete_supplier(
    supplier_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem deletar fornecedores")

    supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Fornecedor não encontrado")

    db.delete(supplier)
    db.commit()

    return {"message": "Fornecedor deletado com sucesso"}

@app.post("/api/quotations")
async def create_quotation(
    quotation_data: QuotationCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin", False) and current_user.role != "compras":
        raise HTTPException(status_code=403, detail="Apenas compras pode criar cotações")

    new_quotation = Quotation(
        solicitation_id=quotation_data.solicitation_id,
        supplier_id=quotation_data.supplier_id,
        total_amount=quotation_data.total_amount,
        validity_date=quotation_data.validity_date,
        notes=quotation_data.notes
    )

    db.add(new_quotation)
    db.commit()
    db.refresh(new_quotation)

    return {
        "id": new_quotation.id,
        "solicitation_id": new_quotation.solicitation_id,
        "supplier_id": new_quotation.supplier_id,
        "total_amount": float(new_quotation.total_amount),
        "status": new_quotation.status
    }

@app.get("/api/solicitations/{solicitation_id}/history")
async def get_solicitation_history(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    permissions = get_user_permissions(current_user, db)
    can_view = (
        solicitation.requester_id == current_user.id or
        current_user.role == "admin" or
        permissions["can_view_all_solicitations"]
    )

    if not can_view:
        raise HTTPException(status_code=403, detail="Acesso negado")

    history = db.query(SolicitationHistory).filter(
        SolicitationHistory.solicitation_id == solicitation_id
    ).order_by(SolicitationHistory.created_at.asc()).all()

    return [
        {
            "id": h.id,
            "user_name": h.user.full_name,
            "action": h.action,
            "description": h.description,
            "approval_level": h.approval_level,
            "approval_level_name": get_approval_level_name(h.approval_level) if h.approval_level is not None else None,
            "created_at": h.created_at.isoformat()
        }
        for h in history
    ]

@app.post("/api/solicitations/{solicitation_id}/attachments")
async def add_attachment(
    solicitation_id: int,
    attachment_data: AttachmentCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    # Validar permissões - Apenas Nível 2 pode adicionar anexos neste ponto
    # Pode ser expandido para outros níveis se necessário
    if permissions.get("approval_level") != 2 and not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Sem permissão para adicionar anexos")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    new_attachment = SolicitationAttachment(
        solicitation_id=solicitation_id,
        uploaded_by=current_user.id,
        file_type=attachment_data.file_type,
        file_name=attachment_data.file_name,
        file_path=attachment_data.file_path,
        url=attachment_data.url,
        description=attachment_data.description
    )

    db.add(new_attachment)
    db.commit()
    db.refresh(new_attachment)

    return {
        "id": new_attachment.id,
        "file_type": new_attachment.file_type,
        "file_name": new_attachment.file_name,
        "file_path": new_attachment.file_path,
        "url": new_attachment.url,
        "uploaded_by": current_user.full_name,
        "created_at": new_attachment.created_at.isoformat()
    }

@app.delete("/api/solicitations/{solicitation_id}/attachments/{attachment_id}")
async def delete_attachment(
    solicitation_id: int,
    attachment_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    attachment = db.query(SolicitationAttachment).filter(
        SolicitationAttachment.id == attachment_id,
        SolicitationAttachment.solicitation_id == solicitation_id
    ).first()

    if not attachment:
        raise HTTPException(status_code=404, detail="Anexo não encontrado")

    # Apenas quem enviou ou admin pode deletar
    permissions = get_user_permissions(current_user, db)
    if attachment.uploaded_by != current_user.id and not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Sem permissão para deletar este anexo")

    db.delete(attachment)
    db.commit()

    return {"message": "Anexo deletado com sucesso"}

# ============================================
# FASE 1: Category Routing (Auto-Atribuição)
# ============================================

@app.get("/api/category-routing")
async def get_category_routings(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista todos os roteamentos de categoria para departamento"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem acessar")

    routings = db.query(CategoryRouting).all()
    result = []
    for r in routings:
        result.append({
            "id": r.id,
            "category_id": r.category_id,
            "category_name": r.category.name if r.category else None,
            "department_id": r.department_id,
            "department_name": r.department.name if r.department else None,
            "is_active": r.is_active,
            "created_at": r.created_at.isoformat() if r.created_at else None
        })
    return result

@app.post("/api/category-routing")
async def create_category_routing(
    data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Cria um novo roteamento de categoria para departamento"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar roteamentos")

    existing = db.query(CategoryRouting).filter(
        CategoryRouting.category_id == data.get("category_id")
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Já existe um roteamento para esta categoria")

    routing = CategoryRouting(
        category_id=data.get("category_id"),
        department_id=data.get("department_id"),
        is_active=data.get("is_active", True)
    )
    db.add(routing)
    db.commit()
    db.refresh(routing)

    return {"message": "Roteamento criado com sucesso", "id": routing.id}

@app.put("/api/category-routing/{routing_id}")
async def update_category_routing(
    routing_id: int,
    data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Atualiza um roteamento existente"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem editar")

    routing = db.query(CategoryRouting).filter(CategoryRouting.id == routing_id).first()
    if not routing:
        raise HTTPException(status_code=404, detail="Roteamento não encontrado")

    if "department_id" in data:
        routing.department_id = data["department_id"]
    if "is_active" in data:
        routing.is_active = data["is_active"]

    db.commit()
    return {"message": "Roteamento atualizado com sucesso"}

@app.delete("/api/category-routing/{routing_id}")
async def delete_category_routing(
    routing_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Remove um roteamento"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem deletar")

    routing = db.query(CategoryRouting).filter(CategoryRouting.id == routing_id).first()
    if not routing:
        raise HTTPException(status_code=404, detail="Roteamento não encontrado")

    db.delete(routing)
    db.commit()
    return {"message": "Roteamento deletado com sucesso"}

def get_auto_department_for_category(category_id: int, db: Session) -> int:
    """Retorna o departamento responsável automático para uma categoria"""
    if not category_id:
        return None
    routing = db.query(CategoryRouting).filter(
        CategoryRouting.category_id == category_id,
        CategoryRouting.is_active == True
    ).first()
    return routing.department_id if routing else None

# ============================================
# FASE 1: Payment Receipts (Comprovantes)
# ============================================

@app.get("/api/solicitations/{solicitation_id}/payment-receipts")
async def get_payment_receipts(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista comprovantes de pagamento de uma solicitação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    receipts = db.query(PaymentReceipt).filter(
        PaymentReceipt.solicitation_id == solicitation_id
    ).order_by(PaymentReceipt.created_at.desc()).all()

    result = []
    for r in receipts:
        result.append({
            "id": r.id,
            "file_name": r.file_name,
            "file_path": r.file_path,
            "file_type": r.file_type,
            "file_size": r.file_size,
            "payment_date": r.payment_date.isoformat() if r.payment_date else None,
            "payment_amount": float(r.payment_amount) if r.payment_amount else None,
            "transaction_number": r.transaction_number,
            "payment_method": r.payment_method,
            "notes": r.notes,
            "uploaded_by": r.uploader.full_name if r.uploader else None,
            "created_at": r.created_at.isoformat() if r.created_at else None
        })
    return result

@app.post("/api/solicitations/{solicitation_id}/payment-receipts")
async def upload_payment_receipt(
    solicitation_id: int,
    file: UploadFile = File(...),
    payment_date: str = Form(None),
    payment_amount: float = Form(None),
    transaction_number: str = Form(None),
    payment_method: str = Form(None),
    notes: str = Form(None),
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Upload de comprovante de pagamento (Nível 5)"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if permissions.get("approval_level") != 5 and not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas o nível 5 (Financeiro) pode anexar comprovantes")

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    allowed_types = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif']
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Tipo de arquivo não permitido. Use PDF ou imagens.")

    upload_dir = "uploads/payment_receipts"
    os.makedirs(upload_dir, exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_filename = f"{solicitation_id}_{timestamp}_{file.filename}"
    file_path = os.path.join(upload_dir, safe_filename)

    content = await file.read()
    with open(file_path, "wb") as f:
        f.write(content)

    receipt = PaymentReceipt(
        solicitation_id=solicitation_id,
        uploaded_by=current_user.id,
        file_name=file.filename,
        file_path=file_path,
        file_type=file.content_type,
        file_size=len(content),
        payment_date=datetime.strptime(payment_date, "%Y-%m-%d").date() if payment_date else None,
        payment_amount=payment_amount,
        transaction_number=transaction_number,
        payment_method=payment_method,
        notes=notes
    )
    db.add(receipt)
    db.commit()
    db.refresh(receipt)

    return {"message": "Comprovante anexado com sucesso", "id": receipt.id}

@app.delete("/api/solicitations/{solicitation_id}/payment-receipts/{receipt_id}")
async def delete_payment_receipt(
    solicitation_id: int,
    receipt_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Remove um comprovante de pagamento"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if permissions.get("approval_level") != 5 and not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Sem permissão para deletar comprovantes")

    receipt = db.query(PaymentReceipt).filter(
        PaymentReceipt.id == receipt_id,
        PaymentReceipt.solicitation_id == solicitation_id
    ).first()

    if not receipt:
        raise HTTPException(status_code=404, detail="Comprovante não encontrado")

    if os.path.exists(receipt.file_path):
        os.remove(receipt.file_path)

    db.delete(receipt)
    db.commit()
    return {"message": "Comprovante deletado com sucesso"}

# ============================================
# FASE 1: Solicitation Comments (Chat)
# ============================================

@app.get("/api/solicitations/{solicitation_id}/comments")
async def get_solicitation_comments(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista comentários de uma solicitação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    comments = db.query(SolicitationComment).filter(
        SolicitationComment.solicitation_id == solicitation_id,
        SolicitationComment.parent_id == None
    ).order_by(SolicitationComment.created_at.asc()).all()

    def format_comment(c):
        role_obj = db.query(Role).filter(
            (Role.code == c.user.role) | (Role.name == c.user.role)
        ).first()
        return {
            "id": c.id,
            "content": c.content,
            "user_id": c.user_id,
            "user_name": c.user.full_name if c.user else "Desconhecido",
            "user_role": role_obj.name if role_obj else c.user.role,
            "is_internal": c.is_internal,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "replies": [format_comment(r) for r in db.query(SolicitationComment).filter(
                SolicitationComment.parent_id == c.id
            ).order_by(SolicitationComment.created_at.asc()).all()]
        }

    return [format_comment(c) for c in comments]

@app.post("/api/solicitations/{solicitation_id}/comments")
async def create_solicitation_comment(
    solicitation_id: int,
    data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Cria um novo comentário em uma solicitação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    content = data.get("content", "").strip()
    if not content:
        raise HTTPException(status_code=400, detail="Conteúdo do comentário é obrigatório")

    comment = SolicitationComment(
        solicitation_id=solicitation_id,
        user_id=current_user.id,
        content=content,
        is_internal=data.get("is_internal", False),
        parent_id=data.get("parent_id")
    )
    db.add(comment)
    db.flush()

    # Notificar todos os stakeholders sobre o novo comentário
    # Comentários internos só notificam usuários com permissão
    if not data.get("is_internal", False):
        notify_all_stakeholders(
            db,
            solicitation_id,
            'comment',
            f'Novo Comentário - Solicitação #{solicitation_id}',
            f'{current_user.full_name} comentou na solicitação "{solicitation.title}": "{content[:100]}{"..." if len(content) > 100 else ""}"',
            actor_id=current_user.id
        )

    db.commit()
    db.refresh(comment)

    role_obj = db.query(Role).filter(
        (Role.code == current_user.role) | (Role.name == current_user.role)
    ).first()

    return {
        "message": "Comentário adicionado com sucesso",
        "comment": {
            "id": comment.id,
            "content": comment.content,
            "user_name": current_user.full_name,
            "user_role": role_obj.name if role_obj else current_user.role,
            "is_internal": comment.is_internal,
            "created_at": comment.created_at.isoformat() if comment.created_at else None
        }
    }

@app.put("/api/solicitations/{solicitation_id}/comments/{comment_id}")
async def update_solicitation_comment(
    solicitation_id: int,
    comment_id: int,
    data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Edita um comentário (apenas o autor ou admin)"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    comment = db.query(SolicitationComment).filter(
        SolicitationComment.id == comment_id,
        SolicitationComment.solicitation_id == solicitation_id
    ).first()

    if not comment:
        raise HTTPException(status_code=404, detail="Comentário não encontrado")

    if comment.user_id != current_user.id and not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Sem permissão para editar este comentário")

    content = data.get("content", "").strip()
    if content:
        comment.content = content

    db.commit()
    return {"message": "Comentário atualizado com sucesso"}

@app.delete("/api/solicitations/{solicitation_id}/comments/{comment_id}")
async def delete_solicitation_comment(
    solicitation_id: int,
    comment_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Remove um comentário (apenas o autor ou admin)"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    comment = db.query(SolicitationComment).filter(
        SolicitationComment.id == comment_id,
        SolicitationComment.solicitation_id == solicitation_id
    ).first()

    if not comment:
        raise HTTPException(status_code=404, detail="Comentário não encontrado")

    if comment.user_id != current_user.id and not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Sem permissão para deletar este comentário")

    db.query(SolicitationComment).filter(SolicitationComment.parent_id == comment_id).delete()
    db.delete(comment)
    db.commit()
    return {"message": "Comentário deletado com sucesso"}

# ============================================
# FASE 2: SLA Configuration e Alertas
# ============================================

def init_default_sla_configs(db: Session):
    """Inicializa configurações SLA padrão se não existirem"""
    existing = db.query(SLAConfiguration).count()
    if existing > 0:
        return
    
    default_configs = [
        {"stage": "pendente", "stage_name": "Pendente (Nível 2)", "max_hours": 48, "warning_hours": 24, "critical_hours": 40},
        {"stage": "em_cotacao", "stage_name": "Em Cotação (Nível 3)", "max_hours": 72, "warning_hours": 48, "critical_hours": 64},
        {"stage": "em_analise", "stage_name": "Em Análise", "max_hours": 48, "warning_hours": 24, "critical_hours": 40},
        {"stage": "pedido_criado", "stage_name": "Pedido Criado (Nível 4)", "max_hours": 48, "warning_hours": 24, "critical_hours": 40},
        {"stage": "em_financeiro", "stage_name": "Aguardando Agendamento (Nível 5)", "max_hours": 24, "warning_hours": 16, "critical_hours": 22},
    ]
    
    for cfg in default_configs:
        sla = SLAConfiguration(**cfg)
        db.add(sla)
    db.commit()

def calculate_sla_status(solicitation, db: Session) -> dict:
    """Calcula o status SLA de uma solicitação"""
    from datetime import datetime, timedelta
    
    stage = solicitation.status
    sla_config = db.query(SLAConfiguration).filter(
        SLAConfiguration.stage == stage,
        SLAConfiguration.is_active == True
    ).first()
    
    if not sla_config:
        return {"status": "unknown", "remaining_hours": None, "percentage": 0}
    
    stage_started = solicitation.updated_at or solicitation.created_at
    now = datetime.utcnow()
    elapsed = (now - stage_started).total_seconds() / 3600
    remaining = sla_config.max_hours - elapsed
    percentage = min(100, (elapsed / sla_config.max_hours) * 100)
    
    if elapsed >= sla_config.max_hours:
        status = "breached"
    elif elapsed >= sla_config.critical_hours:
        status = "critical"
    elif elapsed >= sla_config.warning_hours:
        status = "warning"
    else:
        status = "on_track"
    
    return {
        "status": status,
        "remaining_hours": max(0, remaining),
        "elapsed_hours": elapsed,
        "max_hours": sla_config.max_hours,
        "percentage": round(percentage, 1),
        "stage_name": sla_config.stage_name
    }

@app.get("/api/sla-config")
async def get_sla_configurations(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista todas as configurações de SLA"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    
    init_default_sla_configs(db)
    
    configs = db.query(SLAConfiguration).order_by(SLAConfiguration.id).all()
    
    return [{
        "id": c.id,
        "stage": c.stage,
        "stage_name": c.stage_name,
        "max_hours": c.max_hours,
        "warning_hours": c.warning_hours,
        "critical_hours": c.critical_hours,
        "is_active": c.is_active
    } for c in configs]

@app.put("/api/sla-config/{config_id}")
async def update_sla_configuration(
    config_id: int,
    data: dict,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Atualiza uma configuração de SLA (Admin apenas)"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem editar SLA")

    config = db.query(SLAConfiguration).filter(SLAConfiguration.id == config_id).first()
    if not config:
        raise HTTPException(status_code=404, detail="Configuração não encontrada")

    if "max_hours" in data:
        config.max_hours = data["max_hours"]
    if "warning_hours" in data:
        config.warning_hours = data["warning_hours"]
    if "critical_hours" in data:
        config.critical_hours = data["critical_hours"]
    if "is_active" in data:
        config.is_active = data["is_active"]

    db.commit()
    return {"message": "Configuração SLA atualizada com sucesso"}

@app.get("/api/solicitations/{solicitation_id}/sla-status")
async def get_solicitation_sla_status(
    solicitation_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Retorna o status SLA de uma solicitação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)

    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")

    sla_status = calculate_sla_status(solicitation, db)
    
    alerts = db.query(SLAAlert).filter(
        SLAAlert.solicitation_id == solicitation_id
    ).order_by(SLAAlert.triggered_at.desc()).limit(5).all()
    
    return {
        "sla_status": sla_status,
        "alerts": [{
            "id": a.id,
            "alert_type": a.alert_type,
            "triggered_at": a.triggered_at.isoformat() if a.triggered_at else None,
            "acknowledged": a.acknowledged
        } for a in alerts]
    }

@app.get("/api/sla-alerts")
async def get_pending_sla_alerts(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista alertas SLA pendentes para o usuário atual"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    query = db.query(SLAAlert, Solicitation).join(
        Solicitation, SLAAlert.solicitation_id == Solicitation.id
    ).filter(SLAAlert.acknowledged == False)
    
    if not permissions.get("is_admin"):
        approval_level = permissions.get("approval_level", -1)
        query = query.filter(Solicitation.current_approval_level == approval_level)
    
    alerts = query.order_by(SLAAlert.triggered_at.desc()).limit(50).all()
    
    result = []
    for alert, sol in alerts:
        result.append({
            "id": alert.id,
            "solicitation_id": sol.id,
            "solicitation_title": sol.title,
            "stage": alert.stage,
            "alert_type": alert.alert_type,
            "triggered_at": alert.triggered_at.isoformat() if alert.triggered_at else None
        })
    
    return result

@app.post("/api/sla-alerts/{alert_id}/acknowledge")
async def acknowledge_sla_alert(
    alert_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Reconhece um alerta SLA"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    
    from datetime import datetime
    
    alert = db.query(SLAAlert).filter(SLAAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alerta não encontrado")

    alert.acknowledged = True
    alert.acknowledged_by = current_user.id
    alert.acknowledged_at = datetime.utcnow()
    db.commit()
    
    return {"message": "Alerta reconhecido com sucesso"}

@app.post("/api/check-sla-alerts")
async def check_and_generate_sla_alerts(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Verifica e gera alertas SLA para solicitações pendentes (Admin apenas)"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)

    if not permissions.get("is_admin"):
        raise HTTPException(status_code=403, detail="Apenas administradores podem gerar alertas")

    pending_statuses = ["pendente", "em_cotacao", "em_analise", "pedido_criado", "em_financeiro"]
    solicitations = db.query(Solicitation).filter(
        Solicitation.status.in_(pending_statuses)
    ).all()
    
    alerts_generated = 0
    for sol in solicitations:
        sla_status = calculate_sla_status(sol, db)
        
        if sla_status["status"] in ["warning", "critical", "breached"]:
            existing = db.query(SLAAlert).filter(
                SLAAlert.solicitation_id == sol.id,
                SLAAlert.stage == sol.status,
                SLAAlert.alert_type == sla_status["status"]
            ).first()
            
            if not existing:
                alert = SLAAlert(
                    solicitation_id=sol.id,
                    stage=sol.status,
                    alert_type=sla_status["status"]
                )
                db.add(alert)
                alerts_generated += 1
    
    db.commit()
    return {"message": f"{alerts_generated} alertas gerados"}

# ============================================
# FASE 2: Task Pool (Pool de Tarefas)
# ============================================

def add_to_task_pool(solicitation_id: int, approval_level: int, priority: int, db: Session):
    """Adiciona uma solicitação ao pool de tarefas"""
    existing = db.query(TaskPool).filter(
        TaskPool.solicitation_id == solicitation_id,
        TaskPool.approval_level == approval_level,
        TaskPool.status.in_(["available", "assigned"])
    ).first()
    
    if existing:
        return existing
    
    task = TaskPool(
        solicitation_id=solicitation_id,
        approval_level=approval_level,
        priority=priority,
        status="available"
    )
    db.add(task)
    db.commit()
    return task

@app.get("/api/task-pool")
async def get_task_pool(
    level: int = None,
    status: str = None,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista tarefas no pool de trabalho"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    user_level = permissions.get("approval_level", -1)
    is_admin = permissions.get("is_admin", False)
    
    query = db.query(TaskPool, Solicitation).join(
        Solicitation, TaskPool.solicitation_id == Solicitation.id
    )
    
    if level:
        query = query.filter(TaskPool.approval_level == level)
    elif not is_admin:
        query = query.filter(TaskPool.approval_level == user_level)
    
    if status:
        query = query.filter(TaskPool.status == status)
    else:
        query = query.filter(TaskPool.status.in_(["available", "assigned"]))
    
    tasks = query.order_by(TaskPool.priority.desc(), TaskPool.created_at.asc()).all()
    
    result = []
    for task, sol in tasks:
        assignee_name = None
        if task.assignee:
            assignee_name = task.assignee.full_name
        
        result.append({
            "id": task.id,
            "solicitation_id": sol.id,
            "solicitation_title": sol.title,
            "solicitation_status": sol.status,
            "approval_level": task.approval_level,
            "status": task.status,
            "priority": task.priority,
            "priority_label": {0: "Normal", 1: "Alta", 2: "Urgente"}.get(task.priority, "Normal"),
            "assigned_to": task.assigned_to,
            "assigned_to_name": assignee_name,
            "assigned_at": task.assigned_at.isoformat() if task.assigned_at else None,
            "created_at": task.created_at.isoformat() if task.created_at else None
        })
    
    return result

@app.post("/api/task-pool/{task_id}/claim")
async def claim_task(
    task_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Usuário pega uma tarefa do pool"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    from datetime import datetime
    
    task = db.query(TaskPool).filter(TaskPool.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada")
    
    if task.status != "available":
        raise HTTPException(status_code=400, detail="Tarefa não está disponível")
    
    user_level = permissions.get("approval_level", -1)
    is_admin = permissions.get("is_admin", False)
    
    if not is_admin and task.approval_level != user_level:
        raise HTTPException(status_code=403, detail="Você não tem permissão para pegar esta tarefa")
    
    task.assigned_to = current_user.id
    task.assigned_at = datetime.utcnow()
    task.status = "assigned"
    db.commit()
    
    return {"message": "Tarefa atribuída com sucesso", "task_id": task.id}

@app.post("/api/task-pool/{task_id}/release")
async def release_task(
    task_id: int,
    data: dict = None,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Devolve uma tarefa ao pool"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    task = db.query(TaskPool).filter(TaskPool.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada")
    
    is_admin = permissions.get("is_admin", False)
    if not is_admin and task.assigned_to != current_user.id:
        raise HTTPException(status_code=403, detail="Você não pode devolver esta tarefa")
    
    task.assigned_to = None
    task.assigned_at = None
    task.status = "available"
    if data and data.get("notes"):
        task.notes = data.get("notes")
    db.commit()
    
    return {"message": "Tarefa devolvida ao pool"}

@app.post("/api/task-pool/{task_id}/complete")
async def complete_task(
    task_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Marca uma tarefa como concluída"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    task = db.query(TaskPool).filter(TaskPool.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Tarefa não encontrada")
    
    is_admin = permissions.get("is_admin", False)
    if not is_admin and task.assigned_to != current_user.id:
        raise HTTPException(status_code=403, detail="Você não pode completar esta tarefa")
    
    task.status = "completed"
    db.commit()
    
    return {"message": "Tarefa concluída com sucesso"}

@app.get("/api/task-pool/my-tasks")
async def get_my_tasks(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista tarefas atribuídas ao usuário atual"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    
    tasks = db.query(TaskPool, Solicitation).join(
        Solicitation, TaskPool.solicitation_id == Solicitation.id
    ).filter(
        TaskPool.assigned_to == current_user.id,
        TaskPool.status == "assigned"
    ).order_by(TaskPool.priority.desc(), TaskPool.assigned_at.asc()).all()
    
    result = []
    for task, sol in tasks:
        result.append({
            "id": task.id,
            "solicitation_id": sol.id,
            "solicitation_title": sol.title,
            "solicitation_status": sol.status,
            "approval_level": task.approval_level,
            "priority": task.priority,
            "priority_label": {0: "Normal", 1: "Alta", 2: "Urgente"}.get(task.priority, "Normal"),
            "assigned_at": task.assigned_at.isoformat() if task.assigned_at else None
        })
    
    return result

@app.get("/api/task-pool/stats")
async def get_task_pool_stats(
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Estatísticas do pool de tarefas"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")

    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    user_level = permissions.get("approval_level", -1)
    is_admin = permissions.get("is_admin", False)
    
    base_query = db.query(TaskPool)
    if not is_admin:
        base_query = base_query.filter(TaskPool.approval_level == user_level)
    
    available = base_query.filter(TaskPool.status == "available").count()
    assigned = base_query.filter(TaskPool.status == "assigned").count()
    my_tasks = db.query(TaskPool).filter(
        TaskPool.assigned_to == current_user.id,
        TaskPool.status == "assigned"
    ).count()
    
    urgent = base_query.filter(TaskPool.status == "available", TaskPool.priority == 2).count()
    
    return {
        "available": available,
        "assigned": assigned,
        "my_tasks": my_tasks,
        "urgent": urgent
    }


# ============================================
# FASE 3.1: Regras de Aprovação Dinâmicas
# ============================================

def get_required_approvers(solicitation: Solicitation, approval_level: int, db: Session) -> dict:
    """
    Determina quantos aprovadores são necessários para uma solicitação
    com base no valor, categoria e departamento.
    
    Prioridade de matching:
    1. Regra específica (categoria + departamento + valor)
    2. Regra por categoria + valor
    3. Regra por departamento + valor
    4. Regra global por valor (sem categoria/departamento)
    5. Fallback: 1 aprovador
    """
    value = float(solicitation.final_approved_value or solicitation.total_value or 0)
    
    current_approvals = db.query(Approval).filter(
        Approval.solicitation_id == solicitation.id,
        Approval.approval_level == approval_level,
        Approval.action == "aprovada"
    ).count()
    
    rules = db.query(ApprovalRule).filter(
        ApprovalRule.approval_level == approval_level,
        ApprovalRule.is_active == True,
        ApprovalRule.min_value <= value
    ).order_by(ApprovalRule.priority_order.desc()).all()
    
    matched_rule = None
    fallback_global_rule = None
    
    for rule in rules:
        if rule.max_value and value > float(rule.max_value):
            continue
        
        is_global = rule.category_id is None and rule.department_id is None
        
        if is_global and fallback_global_rule is None:
            fallback_global_rule = rule
            continue
        
        if rule.category_id and solicitation.category_id != rule.category_id:
            continue
            
        if rule.department_id and solicitation.responsible_department_id != rule.department_id:
            continue
        
        matched_rule = rule
        break
    
    if matched_rule is None:
        matched_rule = fallback_global_rule
    
    if matched_rule:
        return {
            "rule_id": matched_rule.id,
            "rule_name": matched_rule.name,
            "required": matched_rule.required_approvers,
            "current": current_approvals,
            "met": current_approvals >= matched_rule.required_approvers
        }
    
    default_rule = db.query(ApprovalRule).filter(
        ApprovalRule.approval_level == approval_level,
        ApprovalRule.is_active == True,
        ApprovalRule.name == "Regra Padrão",
        ApprovalRule.category_id == None,
        ApprovalRule.department_id == None,
        ApprovalRule.min_value == 0
    ).first()
    
    if default_rule:
        return {
            "rule_id": default_rule.id,
            "rule_name": default_rule.name,
            "required": default_rule.required_approvers,
            "current": current_approvals,
            "met": current_approvals >= default_rule.required_approvers
        }
    
    return {"rule_id": None, "rule_name": "Padrão do Sistema", "required": 1, "current": current_approvals, "met": current_approvals >= 1}


class ApprovalRuleCreate(BaseModel):
    name: str
    description: Optional[str] = None
    approval_level: int
    min_value: float = 0
    max_value: Optional[float] = None
    required_approvers: int = 1
    category_id: Optional[int] = None
    department_id: Optional[int] = None
    priority_order: int = 0
    is_active: bool = True


class ApprovalRuleUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    min_value: Optional[float] = None
    max_value: Optional[float] = None
    required_approvers: Optional[int] = None
    category_id: Optional[int] = None
    department_id: Optional[int] = None
    priority_order: Optional[int] = None
    is_active: Optional[bool] = None


@app.get("/api/approval-rules")
async def list_approval_rules(
    level: int = None,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista todas as regras de aprovação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if not permissions.get("is_admin", False) and permissions.get("approval_level", -1) < 4:
        raise HTTPException(status_code=403, detail="Acesso negado")
    
    query = db.query(ApprovalRule)
    if level:
        query = query.filter(ApprovalRule.approval_level == level)
    
    rules = query.order_by(ApprovalRule.approval_level, ApprovalRule.priority_order.desc()).all()
    
    result = []
    for rule in rules:
        category_name = rule.category.name if rule.category else None
        department_name = rule.department.name if rule.department else None
        
        result.append({
            "id": rule.id,
            "name": rule.name,
            "description": rule.description,
            "approval_level": rule.approval_level,
            "min_value": float(rule.min_value) if rule.min_value else 0,
            "max_value": float(rule.max_value) if rule.max_value else None,
            "required_approvers": rule.required_approvers,
            "category_id": rule.category_id,
            "category_name": category_name,
            "department_id": rule.department_id,
            "department_name": department_name,
            "priority_order": rule.priority_order,
            "is_active": rule.is_active,
            "created_at": rule.created_at.isoformat() if rule.created_at else None
        })
    
    return result


@app.post("/api/approval-rules")
async def create_approval_rule(
    data: ApprovalRuleCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Cria uma nova regra de aprovação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem criar regras")
    
    if data.approval_level not in [4, 5]:
        raise HTTPException(status_code=400, detail="Regras só podem ser definidas para níveis 4 (Gerência) ou 5 (Financeiro)")
    
    if data.required_approvers < 1:
        raise HTTPException(status_code=400, detail="Número de aprovadores deve ser pelo menos 1")
    
    rule = ApprovalRule(
        name=data.name,
        description=data.description,
        approval_level=data.approval_level,
        min_value=data.min_value,
        max_value=data.max_value,
        required_approvers=data.required_approvers,
        category_id=data.category_id,
        department_id=data.department_id,
        priority_order=data.priority_order,
        is_active=data.is_active
    )
    
    db.add(rule)
    db.commit()
    db.refresh(rule)
    
    return {
        "success": True,
        "message": "Regra de aprovação criada com sucesso",
        "rule_id": rule.id
    }


@app.put("/api/approval-rules/{rule_id}")
async def update_approval_rule(
    rule_id: int,
    data: ApprovalRuleUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Atualiza uma regra de aprovação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem editar regras")
    
    rule = db.query(ApprovalRule).filter(ApprovalRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Regra não encontrada")
    
    if data.name is not None:
        rule.name = data.name
    if data.description is not None:
        rule.description = data.description
    if data.min_value is not None:
        rule.min_value = data.min_value
    if data.max_value is not None:
        rule.max_value = data.max_value
    if data.required_approvers is not None:
        if data.required_approvers < 1:
            raise HTTPException(status_code=400, detail="Número de aprovadores deve ser pelo menos 1")
        rule.required_approvers = data.required_approvers
    if data.category_id is not None:
        rule.category_id = data.category_id
    if data.department_id is not None:
        rule.department_id = data.department_id
    if data.priority_order is not None:
        rule.priority_order = data.priority_order
    if data.is_active is not None:
        rule.is_active = data.is_active
    
    db.commit()
    
    return {"success": True, "message": "Regra atualizada com sucesso"}


@app.delete("/api/approval-rules/{rule_id}")
async def delete_approval_rule(
    rule_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Remove uma regra de aprovação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem remover regras")
    
    rule = db.query(ApprovalRule).filter(ApprovalRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Regra não encontrada")
    
    db.delete(rule)
    db.commit()
    
    return {"success": True, "message": "Regra removida com sucesso"}


@app.get("/api/solicitations/{solicitation_id}/approval-requirements")
async def get_solicitation_approval_requirements(
    solicitation_id: int,
    level: int = 4,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Retorna os requisitos de aprovação para uma solicitação específica"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    
    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    
    requirements = get_required_approvers(solicitation, level, db)
    
    approvals = db.query(Approval).filter(
        Approval.solicitation_id == solicitation_id,
        Approval.approval_level == level,
        Approval.action == "aprovada"
    ).all()
    
    approvers = []
    for approval in approvals:
        approvers.append({
            "id": approval.id,
            "approver_id": approval.approver_id,
            "approver_name": approval.approver.full_name if approval.approver else "Desconhecido",
            "approved_at": approval.created_at.isoformat() if approval.created_at else None
        })
    
    return {
        "solicitation_id": solicitation_id,
        "approval_level": level,
        "total_value": float(solicitation.final_approved_value or solicitation.total_value or 0),
        "rule": {
            "id": requirements["rule_id"],
            "name": requirements["rule_name"],
            "required_approvers": requirements["required"],
            "current_approvals": requirements["current"],
            "requirements_met": requirements["met"]
        },
        "approvers": approvers
    }


# ============================================
# FASE 3.2: Templates de Cotação
# ============================================

class QuotationTemplateItemCreate(BaseModel):
    item_name: str
    description: Optional[str] = None
    default_quantity: int = 1
    default_unit_price: float = 0
    unit: str = "unidade"
    order_index: int = 0


class QuotationTemplateCreate(BaseModel):
    name: str
    description: Optional[str] = None
    category_id: Optional[int] = None
    default_supplier_id: Optional[int] = None
    default_validity_days: int = 30
    items: List[QuotationTemplateItemCreate] = []


class QuotationTemplateUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    category_id: Optional[int] = None
    default_supplier_id: Optional[int] = None
    default_validity_days: Optional[int] = None
    is_active: Optional[bool] = None


@app.get("/api/quotation-templates")
async def list_quotation_templates(
    category_id: int = None,
    active_only: bool = True,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Lista templates de cotação disponíveis"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if permissions.get("approval_level", -1) not in [3, 4, 5] and not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Acesso restrito aos níveis de compras e superiores")
    
    query = db.query(QuotationTemplate)
    
    if active_only:
        query = query.filter(QuotationTemplate.is_active == True)
    
    if category_id:
        query = query.filter(QuotationTemplate.category_id == category_id)
    
    templates = query.order_by(QuotationTemplate.name).all()
    
    result = []
    for template in templates:
        items = []
        for item in sorted(template.items, key=lambda x: x.order_index):
            items.append({
                "id": item.id,
                "item_name": item.item_name,
                "description": item.description,
                "default_quantity": item.default_quantity,
                "default_unit_price": float(item.default_unit_price) if item.default_unit_price else 0,
                "unit": item.unit,
                "order_index": item.order_index
            })
        
        result.append({
            "id": template.id,
            "name": template.name,
            "description": template.description,
            "category_id": template.category_id,
            "category_name": template.category.name if template.category else None,
            "default_supplier_id": template.default_supplier_id,
            "default_supplier_name": template.default_supplier.name if template.default_supplier else None,
            "default_validity_days": template.default_validity_days,
            "is_active": template.is_active,
            "items_count": len(template.items),
            "items": items,
            "created_at": template.created_at.isoformat() if template.created_at else None
        })
    
    return result


@app.get("/api/quotation-templates/{template_id}")
async def get_quotation_template(
    template_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Retorna detalhes de um template específico"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    
    template = db.query(QuotationTemplate).filter(QuotationTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    
    items = []
    for item in sorted(template.items, key=lambda x: x.order_index):
        items.append({
            "id": item.id,
            "item_name": item.item_name,
            "description": item.description,
            "default_quantity": item.default_quantity,
            "default_unit_price": float(item.default_unit_price) if item.default_unit_price else 0,
            "unit": item.unit,
            "order_index": item.order_index
        })
    
    return {
        "id": template.id,
        "name": template.name,
        "description": template.description,
        "category_id": template.category_id,
        "category_name": template.category.name if template.category else None,
        "default_supplier_id": template.default_supplier_id,
        "default_supplier_name": template.default_supplier.name if template.default_supplier else None,
        "default_validity_days": template.default_validity_days,
        "is_active": template.is_active,
        "items": items,
        "created_by": template.creator.full_name if template.creator else None,
        "created_at": template.created_at.isoformat() if template.created_at else None,
        "updated_at": template.updated_at.isoformat() if template.updated_at else None
    }


@app.post("/api/quotation-templates")
async def create_quotation_template(
    data: QuotationTemplateCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Cria um novo template de cotação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if permissions.get("approval_level", -1) not in [3, 4, 5] and not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Acesso restrito aos níveis de compras e superiores")
    
    template = QuotationTemplate(
        name=data.name,
        description=data.description,
        category_id=data.category_id,
        default_supplier_id=data.default_supplier_id,
        default_validity_days=data.default_validity_days,
        created_by=current_user.id
    )
    
    db.add(template)
    db.flush()
    
    for idx, item_data in enumerate(data.items):
        item = QuotationTemplateItem(
            template_id=template.id,
            item_name=item_data.item_name,
            description=item_data.description,
            default_quantity=item_data.default_quantity,
            default_unit_price=item_data.default_unit_price,
            unit=item_data.unit,
            order_index=item_data.order_index if item_data.order_index else idx
        )
        db.add(item)
    
    db.commit()
    db.refresh(template)
    
    return {
        "success": True,
        "message": "Template de cotação criado com sucesso",
        "template_id": template.id
    }


@app.put("/api/quotation-templates/{template_id}")
async def update_quotation_template(
    template_id: int,
    data: QuotationTemplateUpdate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Atualiza um template de cotação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if permissions.get("approval_level", -1) not in [3, 4, 5] and not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Acesso restrito aos níveis de compras e superiores")
    
    template = db.query(QuotationTemplate).filter(QuotationTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    
    if data.name is not None:
        template.name = data.name
    if data.description is not None:
        template.description = data.description
    if data.category_id is not None:
        template.category_id = data.category_id
    if data.default_supplier_id is not None:
        template.default_supplier_id = data.default_supplier_id
    if data.default_validity_days is not None:
        template.default_validity_days = data.default_validity_days
    if data.is_active is not None:
        template.is_active = data.is_active
    
    db.commit()
    
    return {"success": True, "message": "Template atualizado com sucesso"}


@app.delete("/api/quotation-templates/{template_id}")
async def delete_quotation_template(
    template_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Remove um template de cotação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Apenas administradores podem remover templates")
    
    template = db.query(QuotationTemplate).filter(QuotationTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    
    db.delete(template)
    db.commit()
    
    return {"success": True, "message": "Template removido com sucesso"}


@app.post("/api/quotation-templates/{template_id}/items")
async def add_template_item(
    template_id: int,
    data: QuotationTemplateItemCreate,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Adiciona um item a um template"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if permissions.get("approval_level", -1) not in [3, 4, 5] and not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Acesso restrito aos níveis de compras e superiores")
    
    template = db.query(QuotationTemplate).filter(QuotationTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    
    max_order = db.query(func.max(QuotationTemplateItem.order_index)).filter(
        QuotationTemplateItem.template_id == template_id
    ).scalar() or 0
    
    item = QuotationTemplateItem(
        template_id=template_id,
        item_name=data.item_name,
        description=data.description,
        default_quantity=data.default_quantity,
        default_unit_price=data.default_unit_price,
        unit=data.unit,
        order_index=data.order_index if data.order_index else max_order + 1
    )
    
    db.add(item)
    db.commit()
    db.refresh(item)
    
    return {
        "success": True,
        "message": "Item adicionado ao template",
        "item_id": item.id
    }


@app.delete("/api/quotation-templates/{template_id}/items/{item_id}")
async def remove_template_item(
    template_id: int,
    item_id: int,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Remove um item de um template"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if permissions.get("approval_level", -1) not in [3, 4, 5] and not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Acesso restrito aos níveis de compras e superiores")
    
    item = db.query(QuotationTemplateItem).filter(
        QuotationTemplateItem.id == item_id,
        QuotationTemplateItem.template_id == template_id
    ).first()
    
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    
    db.delete(item)
    db.commit()
    
    return {"success": True, "message": "Item removido do template"}


@app.post("/api/quotation-templates/{template_id}/apply/{solicitation_id}")
async def apply_template_to_solicitation(
    template_id: int,
    solicitation_id: int,
    supplier_id: int = None,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Aplica um template a uma solicitação, criando uma cotação"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    permissions = get_user_permissions(current_user, db)
    
    if permissions.get("approval_level", -1) not in [3, 4, 5] and not permissions.get("is_admin", False):
        raise HTTPException(status_code=403, detail="Acesso restrito aos níveis de compras e superiores")
    
    template = db.query(QuotationTemplate).filter(QuotationTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="Template não encontrado")
    
    solicitation = db.query(Solicitation).filter(Solicitation.id == solicitation_id).first()
    if not solicitation:
        raise HTTPException(status_code=404, detail="Solicitação não encontrada")
    
    final_supplier_id = supplier_id or template.default_supplier_id
    if not final_supplier_id:
        raise HTTPException(status_code=400, detail="Fornecedor é obrigatório")
    
    supplier = db.query(Supplier).filter(Supplier.id == final_supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Fornecedor não encontrado")
    
    validity_date = datetime.now().date() + timedelta(days=template.default_validity_days)
    
    quotation = Quotation(
        solicitation_id=solicitation_id,
        supplier_id=final_supplier_id,
        total_amount=0,
        validity_date=validity_date,
        status="active",
        notes=f"Criado a partir do template: {template.name}"
    )
    
    db.add(quotation)
    db.flush()
    
    total_amount = 0
    created_items = []
    
    for idx, template_item in enumerate(sorted(template.items, key=lambda x: x.order_index)):
        subtotal = template_item.default_quantity * float(template_item.default_unit_price or 0)
        total_amount += subtotal
        
        quotation_item = QuotationItem(
            quotation_id=quotation.id,
            item_name=template_item.item_name,
            description=template_item.description,
            quantity=template_item.default_quantity,
            unit_price=template_item.default_unit_price or 0,
            unit=template_item.unit,
            subtotal=subtotal,
            order_index=idx
        )
        db.add(quotation_item)
        created_items.append({
            "item_name": template_item.item_name,
            "quantity": template_item.default_quantity,
            "unit_price": float(template_item.default_unit_price or 0),
            "subtotal": subtotal
        })
    
    quotation.total_amount = total_amount
    
    db.commit()
    db.refresh(quotation)
    
    return {
        "success": True,
        "message": f"Cotação criada a partir do template '{template.name}'",
        "quotation_id": quotation.id,
        "total_amount": float(total_amount),
        "items_count": len(created_items),
        "items": created_items,
        "supplier": supplier.name,
        "validity_date": validity_date.isoformat()
    }


# ===========================
# RELATÓRIOS
# ===========================
@app.get("/api/reports/preview")
async def get_report_preview(
    report_type: str = "solicitations",
    status: str = None,
    date_start: str = None,
    date_end: str = None,
    department_id: int = None,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Gera preview de relatório baseado nos filtros"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    try:
        if report_type == "solicitations":
            query = db.query(Solicitation).options(
                joinedload(Solicitation.requester),
                joinedload(Solicitation.responsible_department),
                joinedload(Solicitation.items)
            )
            
            if status:
                query = query.filter(Solicitation.status == status)
            if department_id:
                query = query.filter(Solicitation.responsible_department_id == department_id)
            if date_start:
                query = query.filter(Solicitation.created_at >= datetime.strptime(date_start, '%Y-%m-%d'))
            if date_end:
                end_date = datetime.strptime(date_end, '%Y-%m-%d') + timedelta(days=1)
                query = query.filter(Solicitation.created_at < end_date)
            
            solicitations = query.order_by(Solicitation.created_at.desc()).limit(500).all()
            
            result = []
            for s in solicitations:
                # Usar final_approved_value se disponível, senão total_value da solicitação, senão calcular dos itens
                if s.final_approved_value:
                    valor = float(s.final_approved_value)
                elif s.total_value:
                    valor = float(s.total_value)
                else:
                    valor = sum(float(item.unit_price or 0) * int(item.quantity or 1) for item in s.items) if s.items else 0
                result.append({
                    "id": s.id,
                    "title": s.title,
                    "requester_name": s.requester.full_name if s.requester else "-",
                    "department_name": s.responsible_department.name if s.responsible_department else "-",
                    "status": s.status,
                    "total_value": valor,
                    "created_at": s.created_at.isoformat() if s.created_at else None
                })
            return result
            
        elif report_type == "approvals":
            query = db.query(Approval).options(
                joinedload(Approval.approver),
                joinedload(Approval.solicitation)
            )
            
            if date_start:
                query = query.filter(Approval.created_at >= datetime.strptime(date_start, '%Y-%m-%d'))
            if date_end:
                end_date = datetime.strptime(date_end, '%Y-%m-%d') + timedelta(days=1)
                query = query.filter(Approval.created_at < end_date)
            
            approvals = query.order_by(Approval.created_at.desc()).limit(500).all()
            
            result = []
            for a in approvals:
                # Usar approved_value se disponível, senão buscar da solicitação
                if a.approved_value:
                    valor = float(a.approved_value)
                elif a.solicitation:
                    valor = float(a.solicitation.final_approved_value or a.solicitation.total_value or 0)
                else:
                    valor = 0
                result.append({
                    "id": a.id,
                    "solicitation_id": a.solicitation_id,
                    "solicitation_title": a.solicitation.title if a.solicitation else "-",
                    "approver_name": a.approver.full_name if a.approver else "-",
                    "approval_level": a.approval_level,
                    "action": a.action,
                    "approved_value": valor,
                    "created_at": a.created_at.isoformat() if a.created_at else None
                })
            return result
            
        elif report_type == "financial":
            query = db.query(Solicitation).options(
                joinedload(Solicitation.requester),
                joinedload(Solicitation.responsible_department)
            ).filter(Solicitation.status.in_(['aprovada', 'em_financeiro', 'concluida']))
            
            if department_id:
                query = query.filter(Solicitation.responsible_department_id == department_id)
            if date_start:
                query = query.filter(Solicitation.created_at >= datetime.strptime(date_start, '%Y-%m-%d'))
            if date_end:
                end_date = datetime.strptime(date_end, '%Y-%m-%d') + timedelta(days=1)
                query = query.filter(Solicitation.created_at < end_date)
            
            solicitations = query.order_by(Solicitation.created_at.desc()).limit(500).all()
            
            result = []
            for s in solicitations:
                # Usar final_approved_value se disponível, senão total_value
                valor = float(s.final_approved_value or s.total_value or 0)
                result.append({
                    "id": s.id,
                    "title": s.title,
                    "requester_name": s.requester.full_name if s.requester else "-",
                    "department_name": s.responsible_department.name if s.responsible_department else "-",
                    "scheduled_release_date": s.scheduled_release_date.isoformat() if s.scheduled_release_date else None,
                    "final_approved_value": valor,
                    "created_at": s.created_at.isoformat() if s.created_at else None
                })
            return result
            
        elif report_type == "suppliers":
            query = db.query(Supplier)
            suppliers = query.order_by(Supplier.name).limit(500).all()
            
            result = []
            for s in suppliers:
                quotations_count = db.query(Quotation).filter(Quotation.supplier_id == s.id).count()
                result.append({
                    "id": s.id,
                    "name": s.name,
                    "cnpj": s.cnpj,
                    "email": s.email,
                    "phone": s.phone,
                    "quotations_count": quotations_count,
                    "is_active": s.is_active
                })
            return result
        
        return []
        
    except Exception as e:
        print(f"Erro ao gerar preview de relatório: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/reports/export")
async def export_report(
    report_type: str = "solicitations",
    format: str = "excel",
    status: str = None,
    date_start: str = None,
    date_end: str = None,
    department_id: int = None,
    authorization: str = Header(None),
    db: Session = Depends(get_db)
):
    """Exporta relatório em Excel ou PDF"""
    from io import BytesIO
    
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token não fornecido")
    token = authorization.replace("Bearer ", "")
    current_user = get_current_user(token, db)
    
    try:
        # Obter dados usando a mesma lógica do preview
        if report_type == "solicitations":
            query = db.query(Solicitation).options(
                joinedload(Solicitation.requester),
                joinedload(Solicitation.responsible_department),
                joinedload(Solicitation.items)
            )
            
            if status:
                query = query.filter(Solicitation.status == status)
            if department_id:
                query = query.filter(Solicitation.responsible_department_id == department_id)
            if date_start:
                query = query.filter(Solicitation.created_at >= datetime.strptime(date_start, '%Y-%m-%d'))
            if date_end:
                end_date = datetime.strptime(date_end, '%Y-%m-%d') + timedelta(days=1)
                query = query.filter(Solicitation.created_at < end_date)
            
            solicitations = query.order_by(Solicitation.created_at.desc()).limit(500).all()
            
            data = []
            for s in solicitations:
                # Usar final_approved_value se disponível, senão total_value da solicitação, senão calcular dos itens
                if s.final_approved_value:
                    valor = float(s.final_approved_value)
                elif s.total_value:
                    valor = float(s.total_value)
                else:
                    valor = sum(float(item.unit_price or 0) * int(item.quantity or 1) for item in s.items) if s.items else 0
                data.append({
                    "ID": s.id,
                    "Título": s.title,
                    "Solicitante": s.requester.full_name if s.requester else "-",
                    "Departamento": s.responsible_department.name if s.responsible_department else "-",
                    "Status": s.status,
                    "Valor Total": valor,
                    "Data": s.created_at.strftime('%d/%m/%Y') if s.created_at else "-"
                })
            columns = ["ID", "Título", "Solicitante", "Departamento", "Status", "Valor Total", "Data"]
            title = "Relatório de Solicitações"
            
        elif report_type == "approvals":
            query = db.query(Approval).options(
                joinedload(Approval.approver),
                joinedload(Approval.solicitation)
            )
            
            if date_start:
                query = query.filter(Approval.created_at >= datetime.strptime(date_start, '%Y-%m-%d'))
            if date_end:
                end_date = datetime.strptime(date_end, '%Y-%m-%d') + timedelta(days=1)
                query = query.filter(Approval.created_at < end_date)
            
            approvals = query.order_by(Approval.created_at.desc()).limit(500).all()
            
            data = []
            for a in approvals:
                # Usar approved_value se disponível, senão buscar da solicitação
                if a.approved_value:
                    valor = float(a.approved_value)
                elif a.solicitation:
                    valor = float(a.solicitation.final_approved_value or a.solicitation.total_value or 0)
                else:
                    valor = 0
                data.append({
                    "ID": a.id,
                    "Solicitação": f"#{a.solicitation_id} - {a.solicitation.title if a.solicitation else '-'}",
                    "Aprovador": a.approver.full_name if a.approver else "-",
                    "Nível": f"Nível {a.approval_level}",
                    "Ação": a.action,
                    "Valor": valor,
                    "Data": a.created_at.strftime('%d/%m/%Y') if a.created_at else "-"
                })
            columns = ["ID", "Solicitação", "Aprovador", "Nível", "Ação", "Valor", "Data"]
            title = "Relatório de Aprovações"
            
        elif report_type == "financial":
            query = db.query(Solicitation).options(
                joinedload(Solicitation.requester),
                joinedload(Solicitation.responsible_department)
            ).filter(Solicitation.status.in_(['aprovada', 'em_financeiro', 'concluida']))
            
            if department_id:
                query = query.filter(Solicitation.responsible_department_id == department_id)
            if date_start:
                query = query.filter(Solicitation.created_at >= datetime.strptime(date_start, '%Y-%m-%d'))
            if date_end:
                end_date = datetime.strptime(date_end, '%Y-%m-%d') + timedelta(days=1)
                query = query.filter(Solicitation.created_at < end_date)
            
            solicitations = query.order_by(Solicitation.created_at.desc()).limit(500).all()
            
            data = []
            for s in solicitations:
                # Usar final_approved_value se disponível, senão total_value
                valor = float(s.final_approved_value or s.total_value or 0)
                data.append({
                    "ID": s.id,
                    "Título": s.title,
                    "Solicitante": s.requester.full_name if s.requester else "-",
                    "Departamento": s.responsible_department.name if s.responsible_department else "-",
                    "Data Agendamento": s.scheduled_release_date.strftime('%d/%m/%Y') if s.scheduled_release_date else "Não agendado",
                    "Valor Aprovado": valor,
                    "Data Criação": s.created_at.strftime('%d/%m/%Y') if s.created_at else "-"
                })
            columns = ["ID", "Título", "Solicitante", "Departamento", "Data Agendamento", "Valor Aprovado", "Data Criação"]
            title = "Relatório Financeiro"
            
        elif report_type == "suppliers":
            query = db.query(Supplier)
            suppliers = query.order_by(Supplier.name).limit(500).all()
            
            data = []
            for s in suppliers:
                quotations_count = db.query(Quotation).filter(Quotation.supplier_id == s.id).count()
                data.append({
                    "ID": s.id,
                    "Nome": s.name,
                    "CNPJ": s.cnpj or "-",
                    "Email": s.email or "-",
                    "Telefone": s.phone or "-",
                    "Cotações": quotations_count,
                    "Status": "Ativo" if s.is_active else "Inativo"
                })
            columns = ["ID", "Nome", "CNPJ", "Email", "Telefone", "Cotações", "Status"]
            title = "Relatório de Fornecedores"
        else:
            data = []
            columns = []
            title = "Relatório"
        
        # Gerar arquivo
        if format == "excel":
            from openpyxl import Workbook
            from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
            
            wb = Workbook()
            ws = wb.active
            ws.title = "Relatório"
            
            # Estilo do cabeçalho
            header_font = Font(bold=True, color="FFFFFF")
            header_fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
            thin_border = Border(
                left=Side(style='thin'),
                right=Side(style='thin'),
                top=Side(style='thin'),
                bottom=Side(style='thin')
            )
            
            # Título
            ws.merge_cells('A1:G1')
            ws['A1'] = title
            ws['A1'].font = Font(bold=True, size=14)
            ws['A1'].alignment = Alignment(horizontal='center')
            
            # Data de geração
            ws.merge_cells('A2:G2')
            ws['A2'] = f"Gerado em: {datetime.now().strftime('%d/%m/%Y %H:%M')}"
            ws['A2'].alignment = Alignment(horizontal='center')
            
            # Cabeçalhos
            for col, header in enumerate(columns, 1):
                cell = ws.cell(row=4, column=col, value=header)
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = Alignment(horizontal='center')
                cell.border = thin_border
            
            # Dados
            for row_idx, row_data in enumerate(data, 5):
                for col_idx, col_name in enumerate(columns, 1):
                    cell = ws.cell(row=row_idx, column=col_idx, value=row_data.get(col_name, ""))
                    cell.border = thin_border
                    if col_name in ["Valor Total", "Valor", "Valor Aprovado"]:
                        cell.number_format = 'R$ #,##0.00'
            
            # Ajustar largura das colunas
            for col in ws.columns:
                max_length = 0
                column = col[0].column_letter
                for cell in col:
                    try:
                        if len(str(cell.value)) > max_length:
                            max_length = len(str(cell.value))
                    except:
                        pass
                adjusted_width = min(max_length + 2, 50)
                ws.column_dimensions[column].width = adjusted_width
            
            output = BytesIO()
            wb.save(output)
            output.seek(0)
            
            return StreamingResponse(
                output,
                media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                headers={"Content-Disposition": f"attachment; filename=relatorio.xlsx"}
            )
            
        elif format == "pdf":
            from reportlab.lib import colors
            from reportlab.lib.pagesizes import letter, landscape
            from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
            from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
            from reportlab.lib.units import inch
            
            output = BytesIO()
            doc = SimpleDocTemplate(output, pagesize=landscape(letter), rightMargin=30, leftMargin=30, topMargin=30, bottomMargin=30)
            
            elements = []
            styles = getSampleStyleSheet()
            
            # Título
            title_style = ParagraphStyle('title', parent=styles['Heading1'], alignment=1, spaceAfter=20)
            elements.append(Paragraph(title, title_style))
            
            # Data de geração
            date_style = ParagraphStyle('date', parent=styles['Normal'], alignment=1, spaceAfter=30)
            elements.append(Paragraph(f"Gerado em: {datetime.now().strftime('%d/%m/%Y %H:%M')}", date_style))
            
            # Tabela
            table_data = [columns]
            for row_data in data:
                row = []
                for col_name in columns:
                    value = row_data.get(col_name, "")
                    if col_name in ["Valor Total", "Valor", "Valor Aprovado"] and isinstance(value, (int, float)):
                        value = f"R$ {value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
                    row.append(str(value)[:50])  # Limitar tamanho
                table_data.append(row)
            
            if len(table_data) > 1:
                table = Table(table_data, repeatRows=1)
                table.setStyle(TableStyle([
                    ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4472C4')),
                    ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
                    ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                    ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                    ('FONTSIZE', (0, 0), (-1, 0), 10),
                    ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
                    ('BACKGROUND', (0, 1), (-1, -1), colors.white),
                    ('TEXTCOLOR', (0, 1), (-1, -1), colors.black),
                    ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
                    ('FONTSIZE', (0, 1), (-1, -1), 8),
                    ('GRID', (0, 0), (-1, -1), 1, colors.black),
                    ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f0f0f0')]),
                ]))
                elements.append(table)
            else:
                elements.append(Paragraph("Nenhum registro encontrado.", styles['Normal']))
            
            doc.build(elements)
            output.seek(0)
            
            return StreamingResponse(
                output,
                media_type="application/pdf",
                headers={"Content-Disposition": f"attachment; filename=relatorio.pdf"}
            )
        
        raise HTTPException(status_code=400, detail="Formato inválido. Use 'excel' ou 'pdf'.")
        
    except Exception as e:
        print(f"Erro ao exportar relatório: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=5000, reload=True)