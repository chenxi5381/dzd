from sqlalchemy import create_engine, text, Column, Integer, String, Float, DateTime, Boolean, ForeignKey, Text, Index
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship
from datetime import datetime
import os, sys

if getattr(sys, 'frozen', False):
    DATA_DIR = os.path.join(os.environ.get('APPDATA', os.path.expanduser('~')), '账单管理系统')
else:
    DATA_DIR = os.path.dirname(os.path.abspath(__file__))
os.makedirs(DATA_DIR, exist_ok=True)
DATABASE_URL = f"sqlite:///{os.path.join(DATA_DIR, 'data.db')}"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
# WAL 模式 — 大幅提升并发读写性能
with engine.connect() as conn:
    conn.execute(text("PRAGMA journal_mode=WAL"))
    conn.execute(text("PRAGMA synchronous=NORMAL"))
    conn.commit()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# 用户表
class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    realname = Column(String, nullable=False)
    role = Column(String, default="user")  # admin 或 user
    is_active = Column(Boolean, default=True)
    phone = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

# 客户表
class Customer(Base):
    __tablename__ = "customers"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    contact = Column(String, default="")
    phone = Column(String, default="")
    address = Column(String, default="")
    payment_days = Column(Integer, default=30)  # 账期天数
    created_at = Column(DateTime, default=datetime.utcnow)

# 公司信息表
class Company(Base):
    __tablename__ = "company"
    id = Column(Integer, primary_key=True, index=True)
    system_name = Column(String, default="账单管理系统")
    company_name = Column(String, default="")
    company_pinyin = Column(String, default="")
    logo_path = Column(String, default="")
    stamp_path = Column(String, default="")

# 报价单主表
class Quotation(Base):
    __tablename__ = "quotations"
    id = Column(Integer, primary_key=True, index=True)
    quotation_no = Column(String, unique=True, index=True, nullable=False)  # B年月日001
    customer_id = Column(Integer, ForeignKey("customers.id"))
    customer_name = Column(String, default="")
    contact = Column(String, default="")
    quotation_date = Column(String, default="")
    remark = Column(Text, default="")
    total_amount = Column(Float, default=0.0)
    status = Column(String, default="submitted")  # submitted
    created_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    items = relationship("QuotationItem", back_populates="quotation", lazy="selectin")
    __table_args__ = (
        Index('idx_quotation_date', 'quotation_date'),
        Index('idx_quotation_customer', 'customer_name'),
        Index('idx_quotation_created_by', 'created_by'),
    )

# 报价单明细表
class QuotationItem(Base):
    __tablename__ = "quotation_items"
    id = Column(Integer, primary_key=True, index=True)
    quotation_id = Column(Integer, ForeignKey("quotations.id"))
    line_no = Column(Integer, default=1)
    product_name = Column(String, default="")
    spec = Column(String, default="")
    unit_price = Column(Float, default=0.0)
    quotation = relationship("Quotation", back_populates="items")
    __table_args__ = (
        Index('idx_quotation_item_quotation_id', 'quotation_id'),
    )

# 送货单主表
class Delivery(Base):
    __tablename__ = "deliveries"
    id = Column(Integer, primary_key=True, index=True)
    delivery_no = Column(String, unique=True, index=True, nullable=False)  # S年月日001
    customer_id = Column(Integer, ForeignKey("customers.id"))
    customer_name = Column(String, default="")
    contact = Column(String, default="")
    delivery_date = Column(String, default="")
    remark = Column(Text, default="")
    total_amount = Column(Float, default=0.0)
    status = Column(String, default="submitted")
    created_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)
    items = relationship("DeliveryItem", back_populates="delivery", lazy="selectin")
    __table_args__ = (
        Index('idx_delivery_date', 'delivery_date'),
        Index('idx_delivery_customer', 'customer_name'),
        Index('idx_delivery_created_by', 'created_by'),
    )

# 送货单明细表
class DeliveryItem(Base):
    __tablename__ = "delivery_items"
    id = Column(Integer, primary_key=True, index=True)
    delivery_id = Column(Integer, ForeignKey("deliveries.id"))
    line_no = Column(Integer, default=1)
    order_no = Column(String, default="")
    instruction_no = Column(String, default="")
    delivery_date = Column(String, default="")
    delivery_note_no = Column(String, default="")
    product_name = Column(String, default="")
    spec = Column(String, default="")
    color = Column(String, default="")
    unit = Column(String, default="")
    quantity = Column(Float, default=0.0)
    unit_price = Column(Float, default=0.0)
    dyeing_fee = Column(Float, default=0.0)
    amount = Column(Float, default=0.0)
    delivery = relationship("Delivery", back_populates="items")
    __table_args__ = (
        Index('idx_delivery_item_delivery_id', 'delivery_id'),
        Index('idx_delivery_item_product', 'product_name'),
    )

# 收款记录表
class Payment(Base):
    __tablename__ = "payments"
    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"))
    customer_name = Column(String, default="")
    year = Column(Integer, default=2026)
    month = Column(Integer, default=1)
    total_amount = Column(Float, default=0.0)  # 应收总额
    paid_amount = Column(Float, default=0.0)   # 已收金额
    status = Column(String, default="unpaid")  # unpaid / partial / paid
    created_by = Column(Integer, ForeignKey("users.id"))
    __table_args__ = (
        Index('idx_payment_year_month', 'year', 'month'),
        Index('idx_payment_customer', 'customer_id'),
        Index('idx_payment_customer_year_month', 'customer_id', 'year', 'month'),
    )

# 模板/模型表
class Template(Base):
    __tablename__ = "templates"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)  # 模型名称
    content1 = Column(Text, default="")   # 内容1
    content2 = Column(Text, default="")   # 内容2
    content3 = Column(Text, default="")   # 内容3
    content4 = Column(Text, default="")   # 内容4
    created_by = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)

def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    # 创建默认管理员
    from passlib.context import CryptContext
    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
    
    if not db.query(User).filter(User.username == "admin").first():
        admin = User(
            username="admin",
            password_hash=pwd_context.hash("admin"),
            realname="管理员",
            role="admin",
            phone=""
        )
        db.add(admin)
    
    # 创建默认公司信息
    if not db.query(Company).first():
        company = Company(
            system_name="账单管理系统",
            company_name="",
            company_pinyin="",
            logo_path="",
            stamp_path=""
        )
        db.add(company)
    
    # 创建示例客户
    if not db.query(Customer).first():
        customers = [
            Customer(name="联科", contact="王平", payment_days=30),
            Customer(name="名犬", contact="宋仔", payment_days=15),
            Customer(name="北斗星", contact="朱仔", payment_days=60),
        ]
        db.add_all(customers)
    
    # 创建示例普通用户
    if not db.query(User).filter(User.username == "wangping").first():
        user = User(
            username="wangping",
            password_hash=pwd_context.hash("123456"),
            realname="王平",
            role="user"
        )
        db.add(user)
    
    # 清理无效收款记录（总额<=0 或 客户已删除）
    db.query(Payment).filter(Payment.total_amount <= 0).delete()
    # 清理已删除客户的收款记录
    valid_customer_ids = [c.id for c in db.query(Customer.id).all()]
    if valid_customer_ids:
        db.query(Payment).filter(~Payment.customer_id.in_(valid_customer_ids)).delete()
    db.commit()
    db.close()

if __name__ == "__main__":
    init_db()
    print("数据库初始化完成")