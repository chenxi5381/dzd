from fastapi import FastAPI, Depends, HTTPException, status, UploadFile, File, Request
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.responses import HTMLResponse, FileResponse, Response
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from sqlalchemy import func, and_
from datetime import datetime, timedelta
from typing import List
import os
import urllib.parse
from io import BytesIO
async def generate_pdf(html: str, width: str = None, height: str = None) -> bytes:
    """使用 Microsoft Edge/Chrome 浏览器引擎生成 PDF，确保与浏览器打印效果一致"""
    import tempfile, subprocess, os, shutil

    # 查找已安装的 Edge 或 Chrome
    edge_exe = None
    for p in [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]:
        if os.path.exists(p):
            edge_exe = p
            break
    if not edge_exe:
        edge_exe = shutil.which("msedge") or shutil.which("chrome")
    if not edge_exe:
        raise RuntimeError("未找到 Edge 或 Chrome 浏览器，无法生成 PDF")

    # 写 HTML 到临时文件
    tmp = tempfile.NamedTemporaryFile(suffix=".html", delete=False, mode="w", encoding="utf-8")
    try:
        tmp.write(html)
        html_path = tmp.name
    finally:
        tmp.close()

    pdf_path = tmp.name + ".pdf"
    try:
        subprocess.run(
            [
                edge_exe,
                "--headless",
                "--disable-gpu",
                "--no-sandbox",
                f"--print-to-pdf={pdf_path}",
                f"file:///{html_path.replace(os.sep, '/')}",
            ],
            capture_output=True,
            timeout=30,
            check=True,
        )
        if not os.path.exists(pdf_path):
            raise RuntimeError("PDF 生成失败")
        with open(pdf_path, "rb") as f:
            return f.read()
    finally:
        for f in (html_path, pdf_path):
            try:
                os.unlink(f)
            except:
                pass


def _img_to_data_uri(url_path: str) -> str:
    """将静态文件URL路径转换为 base64 data URI，避免 xhtml2pdf 加载外部图片"""
    if not url_path:
        return ""
    relative = url_path.lstrip("/")
    # 优先到 static_dir (用户数据目录) 查找，再到 BUNDLE_DIR 查找
    for base in (static_dir, os.path.join(BUNDLE_DIR, 'static')):
        stripped = relative
        if stripped.startswith('static/'):
            stripped = stripped[7:]
        abs_path = os.path.join(base, stripped)
        if os.path.exists(abs_path):
            import base64, mimetypes
            mime_type, _ = mimetypes.guess_type(abs_path)
            if not mime_type:
                mime_type = "image/png"
            with open(abs_path, "rb") as f:
                data = base64.b64encode(f.read()).decode()
            return f"data:{mime_type};base64,{data}"
    return url_path


from database import *
from models import *
from auth import *

import sys

# PyInstaller frozen mode support — 使用持久化用户数据目录
if getattr(sys, 'frozen', False):
    BUNDLE_DIR = sys._MEIPASS
    DATA_DIR = os.path.join(os.environ.get('APPDATA', os.path.expanduser('~')), '账单管理系统')
else:
    BUNDLE_DIR = os.path.dirname(os.path.abspath(__file__))
    DATA_DIR = BUNDLE_DIR

app = FastAPI(title="账单管理系统")

# 静态文件 — 将打包的静态资源复制到用户数据目录（可写），保证上传持久化
static_dir = os.path.join(DATA_DIR, 'static')
bundled_static = os.path.join(BUNDLE_DIR, 'static')
if getattr(sys, 'frozen', False) and os.path.isdir(bundled_static):
    if not os.path.exists(static_dir):
        import shutil
        shutil.copytree(bundled_static, static_dir)
    else:
        for item in os.listdir(bundled_static):
            src = os.path.join(bundled_static, item)
            dst = os.path.join(static_dir, item)
            if os.path.isdir(src):
                os.makedirs(dst, exist_ok=True)
                for f in os.listdir(src):
                    sf = os.path.join(src, f)
                    df = os.path.join(dst, f)
                    if not os.path.exists(df):
                        shutil.copy2(sf, df)
            elif not os.path.exists(dst):
                shutil.copy2(src, dst)
elif not os.path.exists(static_dir):
    static_dir = bundled_static

templates_dir = os.path.join(BUNDLE_DIR, 'templates')
app.mount("/static", StaticFiles(directory=static_dir), name="static")
templates = Jinja2Templates(directory=templates_dir)

# 上传目录（用户数据目录，可写、持久化）
UPLOAD_DIR = os.path.join(static_dir, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

# ========== 页面路由 ==========
@app.get("/", response_class=HTMLResponse)
async def root():
    return FileResponse(os.path.join(templates_dir, "index.html"))

@app.get("/login", response_class=HTMLResponse)
async def login_page():
    return FileResponse(os.path.join(templates_dir, "login.html"))

# ========== 认证接口 ==========
@app.post("/api/login", response_model=Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == form_data.username).first()
    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="用户名或密码错误")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="账户已被禁用")

    access_token = create_access_token(data={
        "sub": user.username,
        "role": user.role,
        "user_id": user.id
    })
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/api/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user

# ========== 客户管理 ==========
@app.get("/api/customers", response_model=List[CustomerResponse])
def get_customers(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    customers = db.query(Customer).order_by(Customer.id).all()
    return customers

@app.post("/api/customers", response_model=CustomerResponse)
def create_customer(customer: CustomerCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    db_customer = Customer(**customer.model_dump())
    db.add(db_customer)
    db.commit()
    db.refresh(db_customer)
    return db_customer

@app.put("/api/customers/{customer_id}", response_model=CustomerResponse)
def update_customer(customer_id: int, customer: CustomerUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    db_customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not db_customer:
        raise HTTPException(status_code=404, detail="客户不存在")
    for key, value in customer.model_dump(exclude_unset=True).items():
        setattr(db_customer, key, value)
    db.commit()
    db.refresh(db_customer)
    return db_customer

@app.delete("/api/customers/{customer_id}")
def delete_customer(customer_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    db_customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not db_customer:
        raise HTTPException(status_code=404, detail="客户不存在")
    db.delete(db_customer)
    db.commit()
    return {"message": "删除成功"}

@app.post("/api/customers/batch-save")
def batch_save_customers(customers: List[CustomerCreate], db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    for c in customers:
        existing = db.query(Customer).filter(Customer.name == c.name).first()
        if existing:
            for key, value in c.model_dump().items():
                setattr(existing, key, value)
        else:
            db.add(Customer(**c.model_dump()))
    db.commit()
    return {"message": "保存成功"}

# ========== 公司信息 ==========
@app.get("/api/company", response_model=CompanyResponse)
def get_company(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    company = db.query(Company).first()
    if not company:
        company = Company()
        db.add(company)
        db.commit()
        db.refresh(company)
    return company

@app.put("/api/company", response_model=CompanyResponse)
def update_company(company_data: CompanyUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_admin_user)):
    company = db.query(Company).first()
    if not company:
        company = Company()
        db.add(company)
    for key, value in company_data.model_dump(exclude_unset=True).items():
        setattr(company, key, value)
    db.commit()
    db.refresh(company)
    return company

@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...), current_user: User = Depends(get_admin_user)):
    filename = f"{datetime.now().strftime('%Y%m%d%H%M%S')}_{file.filename}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    with open(filepath, "wb") as f:
        content = await file.read()
        f.write(content)
    return {"path": f"/static/uploads/{filename}"}

# ========== 报价单 ==========
def generate_quotation_no(db: Session) -> str:
    today = datetime.now().strftime("%Y%m%d")
    prefix = f"B{today}"
    count = db.query(Quotation).filter(Quotation.quotation_no.like(f"{prefix}%")).count()
    return f"{prefix}{count+1:03d}"

@app.post("/api/quotations", response_model=QuotationResponse)
def create_quotation(q: QuotationCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    quotation_no = generate_quotation_no(db)
    total = sum(item.unit_price for item in q.items)

    db_q = Quotation(
        quotation_no=quotation_no,
        customer_id=q.customer_id,
        customer_name=q.customer_name,
        contact=q.contact,
        quotation_date=q.quotation_date or datetime.now().strftime("%Y-%m-%d"),
        remark=q.remark,
        total_amount=total,
        status="submitted",
        created_by=current_user.id
    )
    db.add(db_q)
    db.flush()

    for item in q.items:
        db_item = QuotationItem(
            quotation_id=db_q.id,
            line_no=item.line_no,
            product_name=item.product_name,
            spec=item.spec,
            unit_price=item.unit_price
        )
        db.add(db_item)

    db.commit()
    db.refresh(db_q)
    return db_q

@app.get("/api/quotations", response_model=List[QuotationListResponse])
def get_quotations(
    customer_name: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Quotation)
    query = filter_by_user(query, current_user, Quotation)
    if customer_name:
        query = query.filter(Quotation.customer_name == customer_name)
    quotations = query.order_by(Quotation.created_at.desc()).all()
    return quotations

@app.get("/api/quotations/{quotation_id}", response_model=QuotationResponse)
def get_quotation_detail(quotation_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    q = db.query(Quotation).filter(Quotation.id == quotation_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="报价单不存在")
    if current_user.role != "admin" and q.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="无权查看")
    return q

@app.put("/api/quotations/{quotation_id}", response_model=QuotationResponse)
def update_quotation(
    quotation_id: int,
    q: QuotationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    db_q = db.query(Quotation).filter(Quotation.id == quotation_id).first()
    if not db_q:
        raise HTTPException(status_code=404, detail="报价单不存在")
    if current_user.role != "admin" and db_q.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="无权修改")

    update_data = q.model_dump(exclude_unset=True)
    items_data = update_data.pop("items", None)

    for key, value in update_data.items():
        setattr(db_q, key, value)

    if items_data is not None:
        db.query(QuotationItem).filter(QuotationItem.quotation_id == quotation_id).delete()
        total = 0
        for item in items_data:
            db_item = QuotationItem(
                quotation_id=quotation_id,
                line_no=item.line_no,
                product_name=item.product_name,
                spec=item.spec,
                unit_price=item.unit_price
            )
            total += item.unit_price
            db.add(db_item)
        db_q.total_amount = total

    db.commit()
    db.refresh(db_q)
    return db_q

@app.delete("/api/quotations/{quotation_id}")
def delete_quotation(quotation_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    db_q = db.query(Quotation).filter(Quotation.id == quotation_id).first()
    if not db_q:
        raise HTTPException(status_code=404, detail="报价单不存在")
    if current_user.role != "admin" and db_q.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="无权删除")
    db.query(QuotationItem).filter(QuotationItem.quotation_id == quotation_id).delete()
    db.delete(db_q)
    db.commit()
    return {"message": "删除成功"}

# ========== 送货单 ==========
def generate_delivery_no(db: Session) -> str:
    today = datetime.now().strftime("%Y%m%d")
    prefix = f"S{today}"
    count = db.query(Delivery).filter(Delivery.delivery_no.like(f"{prefix}%")).count()
    return f"{prefix}{count+1:03d}"

@app.post("/api/deliveries", response_model=DeliveryResponse)
def create_delivery(d: DeliveryCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    delivery_no = generate_delivery_no(db)
    total = sum(item.quantity * item.unit_price + item.dyeing_fee for item in d.items)

    db_d = Delivery(
        delivery_no=delivery_no,
        customer_id=d.customer_id,
        customer_name=d.customer_name,
        contact=d.contact,
        delivery_date=d.delivery_date or datetime.now().strftime("%Y-%m-%d"),
        remark=d.remark,
        total_amount=total,
        status="submitted",
        created_by=current_user.id
    )
    db.add(db_d)
    db.flush()

    for item in d.items:
        db_item = DeliveryItem(
            delivery_id=db_d.id,
            line_no=item.line_no,
            order_no=item.order_no,
            instruction_no=item.instruction_no,
            delivery_date=item.delivery_date,
            delivery_note_no=item.delivery_note_no,
            product_name=item.product_name,
            spec=item.spec,
            color=item.color,
            unit=item.unit,
            quantity=item.quantity,
            unit_price=item.unit_price,
            dyeing_fee=item.dyeing_fee,
            amount=item.quantity * item.unit_price + item.dyeing_fee
        )
        db.add(db_item)

    # 自动更新收款表
    if d.delivery_date:
        try:
            delivery_dt = datetime.strptime(d.delivery_date, "%Y-%m-%d")
            year = delivery_dt.year
            month = delivery_dt.month
        except:
            now = datetime.now()
            year = now.year
            month = now.month
    else:
        now = datetime.now()
        year = now.year
        month = now.month

    update_payment_record(db, d.customer_id, d.customer_name, year, month, total)

    db.commit()
    db.refresh(db_d)
    return db_d

def update_payment_record(db: Session, customer_id: int, customer_name: str, year: int, month: int, amount: float):
    payment = db.query(Payment).filter(
        and_(
            Payment.customer_id == customer_id,
            Payment.year == year,
            Payment.month == month
        )
    ).first()
    if payment:
        payment.total_amount += amount
        if payment.total_amount <= 0:
            db.delete(payment)
    elif amount > 0:
        payment = Payment(
            customer_id=customer_id,
            customer_name=customer_name,
            year=year,
            month=month,
            total_amount=amount,
            paid_amount=0,
            status="unpaid"
        )
        db.add(payment)

@app.get("/api/deliveries", response_model=List[DeliveryListResponse])
def get_deliveries(
    customer_name: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Delivery)
    query = filter_by_user(query, current_user, Delivery)
    if customer_name:
        query = query.filter(Delivery.customer_name == customer_name)
    deliveries = query.order_by(Delivery.created_at.desc()).all()
    return deliveries

@app.get("/api/deliveries/{delivery_id}", response_model=DeliveryResponse)
def get_delivery_detail(delivery_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not d:
        raise HTTPException(status_code=404, detail="送货单不存在")
    if current_user.role != "admin" and d.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="无权查看")
    return d

@app.get("/api/delivery-product-search")
def delivery_product_search(q: str, db: Session = Depends(get_db)):
    """按关键字模糊匹配已保存的品名"""
    products = db.query(DeliveryItem.product_name).filter(
        DeliveryItem.product_name.like(f"%{q}%")
    ).distinct().order_by(DeliveryItem.product_name).all()
    return [p[0] for p in products]

@app.get("/api/delivery-item-lookup/{product_name}")
def delivery_item_lookup(product_name: str, db: Session = Depends(get_db)):
    """按品名查找最近一次送货记录，返回除数量/单号/染费外的字段"""
    item = db.query(DeliveryItem).filter(
        DeliveryItem.product_name == product_name
    ).order_by(DeliveryItem.id.desc()).first()
    if not item:
        return {"found": False}
    return {
        "found": True,
        "spec": item.spec,
        "color": item.color,
        "unit": item.unit,
        "unit_price": item.unit_price,
    }

@app.put("/api/deliveries/{delivery_id}", response_model=DeliveryResponse)
def update_delivery(
    delivery_id: int,
    d: DeliveryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    db_d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not db_d:
        raise HTTPException(status_code=404, detail="送货单不存在")
    if current_user.role != "admin" and db_d.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="无权修改")

    old_total = db_d.total_amount
    old_customer_id = db_d.customer_id
    old_customer_name = db_d.customer_name
    old_date = db_d.delivery_date

    update_data = d.model_dump(exclude_unset=True)
    items_data = update_data.pop("items", None)

    for key, value in update_data.items():
        setattr(db_d, key, value)

    if items_data is not None:
        db.query(DeliveryItem).filter(DeliveryItem.delivery_id == delivery_id).delete()
        total = 0
        for item in items_data:
            amount = item.quantity * item.unit_price + item.dyeing_fee
            db_item = DeliveryItem(
                delivery_id=delivery_id,
                line_no=item.line_no,
                order_no=item.order_no,
                instruction_no=item.instruction_no,
                delivery_date=item.delivery_date,
                delivery_note_no=item.delivery_note_no,
                product_name=item.product_name,
                spec=item.spec,
                color=item.color,
                unit=item.unit,
                quantity=item.quantity,
                unit_price=item.unit_price,
                dyeing_fee=item.dyeing_fee,
                amount=amount
            )
            total += amount
            db.add(db_item)
        db_d.total_amount = total

    if old_date and old_total > 0:
        od = datetime.strptime(old_date, "%Y-%m-%d")
        update_payment_record(db, old_customer_id, old_customer_name, od.year, od.month, -old_total)

    new_date = db_d.delivery_date
    if new_date and db_d.total_amount > 0:
        nd = datetime.strptime(new_date, "%Y-%m-%d")
        update_payment_record(db, db_d.customer_id, db_d.customer_name, nd.year, nd.month, db_d.total_amount)

    db.commit()
    db.refresh(db_d)
    return db_d

@app.delete("/api/deliveries/{delivery_id}")
def delete_delivery(delivery_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    db_d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not db_d:
        raise HTTPException(status_code=404, detail="送货单不存在")
    if current_user.role != "admin" and db_d.created_by != current_user.id:
        raise HTTPException(status_code=403, detail="无权删除")
    total = db_d.total_amount
    customer_id = db_d.customer_id
    customer_name = db_d.customer_name
    delivery_date = db_d.delivery_date
    db.query(DeliveryItem).filter(DeliveryItem.delivery_id == delivery_id).delete()
    db.delete(db_d)
    db.commit()
    if delivery_date and total > 0:
        d = datetime.strptime(delivery_date, "%Y-%m-%d")
        update_payment_record(db, customer_id, customer_name, d.year, d.month, -total)
    return {"message": "删除成功"}

@app.put("/api/delivery-items/batch")
def batch_update_delivery_items(
    batch: DeliveryItemBatchUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    affected_delivery_ids = set()
    for item_data in batch.items:
        db_item = db.query(DeliveryItem).filter(DeliveryItem.id == item_data.id).first()
        if db_item:
            if item_data.order_no is not None:
                db_item.order_no = item_data.order_no
            if item_data.instruction_no is not None:
                db_item.instruction_no = item_data.instruction_no
            if item_data.delivery_date is not None:
                db_item.delivery_date = item_data.delivery_date
            if item_data.delivery_note_no is not None:
                db_item.delivery_note_no = item_data.delivery_note_no
            if item_data.product_name is not None:
                db_item.product_name = item_data.product_name
            if item_data.spec is not None:
                db_item.spec = item_data.spec
            if item_data.color is not None:
                db_item.color = item_data.color
            if item_data.unit is not None:
                db_item.unit = item_data.unit
            if item_data.quantity is not None:
                db_item.quantity = item_data.quantity
            if item_data.unit_price is not None:
                db_item.unit_price = item_data.unit_price
            if item_data.dyeing_fee is not None:
                db_item.dyeing_fee = item_data.dyeing_fee
            db_item.amount = db_item.quantity * db_item.unit_price + db_item.dyeing_fee
            affected_delivery_ids.add(db_item.delivery_id)

    for delivery_id in affected_delivery_ids:
        delivery = db.query(Delivery).filter(Delivery.id == delivery_id).first()
        if delivery:
            old_total = delivery.total_amount
            new_total = db.query(DeliveryItem).filter(
                DeliveryItem.delivery_id == delivery_id
            ).with_entities(
                func.sum(DeliveryItem.amount)
            ).scalar() or 0
            delivery.total_amount = new_total
            if delivery.delivery_date:
                d = datetime.strptime(delivery.delivery_date, "%Y-%m-%d")
                diff = new_total - old_total
                if diff != 0:
                    update_payment_record(db, delivery.customer_id, delivery.customer_name, d.year, d.month, diff)

    db.commit()
    return {"message": "更新成功"}

@app.delete("/api/delivery-items/{item_id}")
def delete_delivery_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    db_item = db.query(DeliveryItem).filter(DeliveryItem.id == item_id).first()
    if not db_item:
        raise HTTPException(status_code=404, detail="明细不存在")
    amount = db_item.amount
    delivery = db.query(Delivery).filter(Delivery.id == db_item.delivery_id).first()
    db.delete(db_item)
    if delivery:
        delivery.total_amount -= amount
        delivery_date = delivery.delivery_date
        if delivery_date and amount > 0:
            d = datetime.strptime(delivery_date, "%Y-%m-%d")
            update_payment_record(db, delivery.customer_id, delivery.customer_name, d.year, d.month, -amount)
    db.commit()
    return {"message": "删除成功"}

# ========== 对账单 ==========
@app.get("/api/reconciliations")
def get_reconciliations(
    customer_name: str = "",
    year: int = None,
    month: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(
        Delivery.customer_name,
        func.strftime('%Y年%m月', Delivery.delivery_date).label('bill_month'),
        func.strftime('%Y', Delivery.delivery_date).label('bill_year'),
        func.strftime('%m', Delivery.delivery_date).label('bill_month_num'),
        func.group_concat(func.distinct(DeliveryItem.product_name)).label('products'),
        func.sum(Delivery.total_amount).label('total_amount')
    ).join(DeliveryItem, Delivery.id == DeliveryItem.delivery_id)

    query = filter_by_user(query, current_user, Delivery)

    if customer_name:
        query = query.filter(Delivery.customer_name == customer_name)
    if year:
        query = query.filter(func.strftime('%Y', Delivery.delivery_date) == str(year))
    if month:
        query = query.filter(func.strftime('%m', Delivery.delivery_date) == f"{month:02d}")

    query = query.group_by(Delivery.customer_name, 'bill_month')
    query = query.order_by('bill_year', 'bill_month_num', Delivery.customer_name)

    results = query.all()
    return [
        {
            "customer_name": r[0],
            "bill_month": r[1],
            "products": r[4].split(",") if r[4] else "",
            "total_amount": round(r[5], 2) if r[5] else 0
        }
        for r in results
    ]

@app.get("/api/reconciliations/summary")
def get_reconciliation_summary(
    year: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """按年月汇总所有客户的欠款情况"""
    query = db.query(
        func.strftime('%Y', Delivery.delivery_date).label('bill_year'),
        func.strftime('%m', Delivery.delivery_date).label('bill_month'),
        func.sum(Delivery.total_amount).label('total_amount')
    ).join(DeliveryItem, Delivery.id == DeliveryItem.delivery_id)

    query = filter_by_user(query, current_user, Delivery)

    if year:
        query = query.filter(func.strftime('%Y', Delivery.delivery_date) == str(year))

    query = query.group_by('bill_year', 'bill_month')
    query = query.order_by('bill_year', 'bill_month')

    results = query.all()
    return [
        {
            "year": int(r[0]) if r[0] else 0,
            "month": int(r[1]) if r[1] else 0,
            "period": f"{r[0]}年{int(r[1]):02d}月" if r[0] and r[1] else "",
            "total_amount": round(r[2], 2) if r[2] else 0
        }
        for r in results
    ]

@app.get("/api/reconciliations/detail")
def get_reconciliation_detail(
    customer_name: str,
    year: int,
    month: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Delivery).filter(
        and_(
            Delivery.customer_name == customer_name,
            func.strftime('%Y', Delivery.delivery_date) == str(year),
            func.strftime('%m', Delivery.delivery_date) == f"{month:02d}"
        )
    )
    query = filter_by_user(query, current_user, Delivery)
    deliveries = query.all()

    items = []
    total = 0
    delivery_list = []
    for d in deliveries:
        delivery_info = {
            "id": d.id,
            "delivery_no": d.delivery_no,
            "delivery_date": d.delivery_date,
            "total_amount": d.total_amount,
            "items": []
        }
        for item in d.items:
            if not item.delivery_date:
                item.delivery_date = d.delivery_date
            items.append(item)
            total += item.amount
            delivery_info["items"].append(item)
        delivery_list.append(delivery_info)

    # 获取收款信息
    payment = db.query(Payment).filter(
        and_(
            Payment.customer_name == customer_name,
            Payment.year == year,
            Payment.month == month
        )
    ).first()

    return {
        "customer_name": customer_name,
        "year": year,
        "month": month,
        "items": items,
        "total_amount": round(total, 2),
        "paid_amount": payment.paid_amount if payment else 0,
        "unpaid_amount": round(total - (payment.paid_amount if payment else 0), 2),
        "deliveries": delivery_list
    }

# ========== 收款管理 ==========
@app.get("/api/payments")
def get_payments(
    year: int = 2026,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Payment).filter(Payment.year == year, Payment.total_amount > 0)
    if current_user.role != "admin":
        customer_ids = [c.id for c in db.query(Customer.id).all()]
        query = query.filter(Payment.customer_id.in_(customer_ids))
    payments = query.order_by(Payment.customer_name, Payment.month).all()
    return payments

@app.get("/api/payments/computed")
def get_payments_computed(
    year: int = 2026,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    now = datetime.now()
    query = db.query(Payment).filter(Payment.year == year, Payment.total_amount > 0)
    if current_user.role != "admin":
        customer_ids = [c.id for c in db.query(Customer.id).all()]
        query = query.filter(Payment.customer_id.in_(customer_ids))
    payments = query.order_by(Payment.customer_name, Payment.month).all()

    result = []
    for p in payments:
        customer = db.query(Customer).filter(Customer.id == p.customer_id).first()
        payment_days = customer.payment_days if customer else 30

        if p.month == 12:
            next_month = datetime(p.year + 1, 1, 1)
        else:
            next_month = datetime(p.year, p.month + 1, 1)
        last_day = next_month - timedelta(days=1)
        overdue_start = last_day + timedelta(days=payment_days + 1)

        unpaid = p.total_amount - p.paid_amount
        if unpaid <= 0:
            computed_status = "paid"
        elif now > overdue_start:
            computed_status = "overdue"
        elif (overdue_start - now).days <= 7:
            computed_status = "soon"
        else:
            computed_status = "pending"

        result.append({
            "id": p.id,
            "customer_id": p.customer_id,
            "customer_name": p.customer_name,
            "year": p.year,
            "month": p.month,
            "total_amount": p.total_amount,
            "paid_amount": p.paid_amount,
            "status": p.status,
            "computed_status": computed_status,
            "payment_days": payment_days
        })
    return result

@app.put("/api/payments/{payment_id}")
def update_payment(
    payment_id: int,
    p: PaymentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    db_p = db.query(Payment).filter(Payment.id == payment_id).first()
    if not db_p:
        raise HTTPException(status_code=404, detail="记录不存在")

    if p.paid_amount is not None:
        db_p.paid_amount = p.paid_amount
        if p.paid_amount >= db_p.total_amount:
            db_p.status = "paid"
        elif p.paid_amount > 0:
            db_p.status = "partial"
        else:
            db_p.status = "unpaid"
    elif p.status is not None:
        db_p.status = p.status
        if p.status == "paid":
            db_p.paid_amount = db_p.total_amount

    db.commit()
    db.refresh(db_p)
    return db_p

# ========== 主页统计 ==========
@app.get("/api/stats/overdue")
def get_overdue_stats(
    customer_name: str = "",
    month: str = "",
    status_filter: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    now = datetime.now()
    results = []

    query = db.query(Payment).filter(Payment.total_amount > 0)
    if current_user.role != "admin":
        customer_ids = [c.id for c in db.query(Customer.id).all()]
        query = query.filter(Payment.customer_id.in_(customer_ids))
    if customer_name:
        query = query.filter(Payment.customer_name == customer_name)
    if month:
        m = int(month)
        query = query.filter(Payment.month == m)

    payments = query.all()

    for p in payments:
        customer = db.query(Customer).filter(Customer.id == p.customer_id).first()
        payment_days = customer.payment_days if customer else 30

        if p.month == 12:
            next_month = datetime(p.year + 1, 1, 1)
        else:
            next_month = datetime(p.year, p.month + 1, 1)
        last_day = next_month - timedelta(days=1)
        overdue_start = last_day + timedelta(days=payment_days + 1)

        unpaid = p.total_amount - p.paid_amount
        if unpaid <= 0:
            continue

        if now > overdue_start:
            status = "overdue"
        elif (overdue_start - now).days <= 7:
            status = "soon"
        else:
            status = "normal"

        if status_filter and status_filter != status:
            continue

        results.append({
            "customer_name": p.customer_name,
            "year": p.year,
            "month": p.month,
            "total_amount": p.total_amount,
            "paid_amount": p.paid_amount,
            "overdue_amount": round(unpaid, 2),
            "payment_days": payment_days,
            "status": status
        })

    results.sort(key=lambda x: (x["status"] != "overdue", x["status"] != "soon", -x["month"]))
    return results

# ========== 用户管理 ==========
@app.get("/api/users", response_model=List[UserResponse])
def get_users(db: Session = Depends(get_db), current_user: User = Depends(get_admin_user)):
    return db.query(User).all()

@app.post("/api/users", response_model=UserResponse)
def create_user(u: UserCreate, db: Session = Depends(get_db), current_user: User = Depends(get_admin_user)):
    existing = db.query(User).filter(User.username == u.username).first()
    if existing:
        raise HTTPException(status_code=400, detail="用户名已存在")
    db_user = User(
        username=u.username,
        password_hash=get_password_hash(u.password),
        realname=u.realname,
        role=u.role,
        phone=u.phone
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

@app.put("/api/users/{user_id}", response_model=UserResponse)
def update_user(user_id: int, u: UserUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_admin_user)):
    db_user = db.query(User).filter(User.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="用户不存在")
    update_data = u.model_dump(exclude_unset=True)
    if "username" in update_data:
        existing = db.query(User).filter(User.username == update_data["username"], User.id != user_id).first()
        if existing:
            raise HTTPException(status_code=400, detail="登录名已存在")
    if "password" in update_data and update_data["password"]:
        update_data["password_hash"] = get_password_hash(update_data.pop("password"))
        update_data.pop("password", None)
    for key, value in update_data.items():
        if key != "password":
            setattr(db_user, key, value)
    db.commit()
    db.refresh(db_user)
    return db_user

@app.delete("/api/users/{user_id}")
def delete_user(user_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_admin_user)):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="不能删除自己")
    db_user = db.query(User).filter(User.id == user_id).first()
    if not db_user:
        raise HTTPException(status_code=404, detail="用户不存在")
    db.delete(db_user)
    db.commit()
    return {"message": "删除成功"}

# ========== 数字转中文 ==========
def number_to_chinese(num):
    if num is None:
        return "零元整"
    num = round(float(num), 2)
    if num == 0:
        return "零元整"

    digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
    units = ['', '拾', '佰', '仟']
    big_units = ['', '万', '亿']

    yuan = int(num)
    jiao = int(round((num - yuan) * 10, 0))
    fen = int(round((num - yuan - jiao/10) * 100, 0))

    def convert_int(n):
        if n == 0:
            return '零'
        result = ''
        s = str(n)[::-1]
        for i in range(len(s)):
            digit = int(s[i])
            if digit != 0:
                result = digits[digit] + units[i % 4] + result
            elif result and result[0] != '零':
                result = '零' + result
            if i % 4 == 3:
                result = big_units[i // 4] + result
        return result.rstrip('零')

    result = convert_int(yuan) + '元'
    if jiao > 0:
        result += digits[jiao] + '角'
    if fen > 0:
        result += digits[fen] + '分'
    if jiao == 0 and fen == 0:
        result += '整'

    return result

# ========== 打印导出 ==========
@app.get("/print/quotation/{quotation_id}", response_class=HTMLResponse)
async def print_quotation(request: Request, quotation_id: int, export_mode: bool = False, token: str = None, db: Session = Depends(get_db)):
    q = db.query(Quotation).filter(Quotation.id == quotation_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="报价单不存在")

    current_user = None
    if token:
        try:
            from auth import get_current_user_from_token
            current_user = get_current_user_from_token(token, db)
        except:
            pass

    company = db.query(Company).first()
    quoted_by = current_user.realname if current_user else ""

    return templates.TemplateResponse("print_quotation.html", {
        "request": {"type": "http"},
        "company": company,
        "quotation": q,
        "quoted_by": quoted_by,
        "export_mode": export_mode,
        "base_url": str(request.base_url).rstrip("/")
    })

@app.get("/export/quotation/{quotation_id}")
async def export_quotation(request: Request, quotation_id: int, token: str = None, db: Session = Depends(get_db)):
    q = db.query(Quotation).filter(Quotation.id == quotation_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="报价单不存在")

    current_user = None
    if token:
        try:
            from auth import get_current_user_from_token
            current_user = get_current_user_from_token(token, db)
        except:
            pass

    company = db.query(Company).first()
    quoted_by = current_user.realname if current_user else ""

    company_data = {
        "company_name": company.company_name,
        "company_pinyin": company.company_pinyin,
        "logo_path": _img_to_data_uri(company.logo_path) if company.logo_path else None,
        "stamp_path": _img_to_data_uri(company.stamp_path) if company.stamp_path else None,
    }

    html = templates.get_template("print_quotation.html").render({
        "company": company_data,
        "quotation": q,
        "quoted_by": quoted_by,
        "export_mode": True,
        "base_url": ""
    })

    pdf_bytes = await generate_pdf(html, width="210mm", height="297mm")
    return Response(content=pdf_bytes, media_type="application/pdf",
                   headers={"Content-Disposition": f"attachment; filename=quotation_{quotation_id}.pdf"})

@app.get("/print/delivery/{delivery_id}", response_class=HTMLResponse)
async def print_delivery(request: Request, delivery_id: int, export_mode: bool = False, token: str = None, db: Session = Depends(get_db)):
    d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not d:
        raise HTTPException(status_code=404, detail="送货单不存在")

    current_user = None
    if token:
        try:
            from auth import get_current_user_from_token
            current_user = get_current_user_from_token(token, db)
        except:
            pass

    company = db.query(Company).first()
    delivered_by = current_user.realname if current_user else ""

    return templates.TemplateResponse("print_delivery.html", {
        "request": {"type": "http"},
        "company": company,
        "delivery": d,
        "delivered_by": delivered_by,
        "export_mode": export_mode,
        "base_url": str(request.base_url).rstrip("/")
    })

@app.get("/export/delivery/{delivery_id}")
async def export_delivery(request: Request, delivery_id: int, token: str = None, db: Session = Depends(get_db)):
    d = db.query(Delivery).filter(Delivery.id == delivery_id).first()
    if not d:
        raise HTTPException(status_code=404, detail="送货单不存在")

    current_user = None
    if token:
        try:
            from auth import get_current_user_from_token
            current_user = get_current_user_from_token(token, db)
        except:
            pass

    company = db.query(Company).first()
    delivered_by = current_user.realname if current_user else ""

    company_data = {
        "company_name": company.company_name,
        "company_pinyin": company.company_pinyin,
        "logo_path": _img_to_data_uri(company.logo_path) if company.logo_path else None,
        "stamp_path": _img_to_data_uri(company.stamp_path) if company.stamp_path else None,
    }

    html = templates.get_template("print_delivery.html").render({
        "company": company_data,
        "delivery": d,
        "delivered_by": delivered_by,
        "export_mode": True,
        "base_url": ""
    })

    pdf_bytes = await generate_pdf(html, width="241mm", height="139mm")
    return Response(content=pdf_bytes, media_type="application/pdf",
                   headers={"Content-Disposition": f"attachment; filename=delivery_{delivery_id}.pdf"})

@app.get("/print/reconciliation", response_class=HTMLResponse)
async def print_reconciliation(request: Request, customer: str, year: int, month: int, export_mode: bool = False, token: str = None, db: Session = Depends(get_db)):
    deliveries = db.query(Delivery).filter(and_(Delivery.customer_name == customer,
        func.strftime('%Y', Delivery.delivery_date) == str(year),
        func.strftime('%m', Delivery.delivery_date) == f"{month:02d}")).all()
    company = db.query(Company).first()

    current_user = None
    if token:
        try:
            from auth import get_current_user_from_token
            current_user = get_current_user_from_token(token, db)
        except:
            pass

    items = []
    for d in deliveries:
        for item in d.items:
            items.append(item)

    total = sum(item.amount for item in items) if items else 0
    total_cn = number_to_chinese(total)
    now = datetime.now().strftime("%Y/%m/%d")

    return templates.TemplateResponse("print_reconciliation.html", {
        "request": {"type": "http"},
        "company": company,
        "customer_name": customer,
        "period": f"{year}年{month}月",
        "today": now,
        "items": items,
        "total_amount": total,
        "total_cn": total_cn,
        "prepared_by": current_user.realname if current_user else "",
        "phone": current_user.phone if current_user and current_user.phone else '',
        "export_mode": export_mode,
        "base_url": str(request.base_url).rstrip("/")
    })

@app.get("/export/reconciliation")
async def export_reconciliation(request: Request, customer: str, year: int, month: int, token: str = None, db: Session = Depends(get_db)):
    deliveries = db.query(Delivery).filter(and_(Delivery.customer_name == customer,
        func.strftime('%Y', Delivery.delivery_date) == str(year),
        func.strftime('%m', Delivery.delivery_date) == f"{month:02d}")).all()
    company = db.query(Company).first()

    current_user = None
    if token:
        try:
            from auth import get_current_user_from_token
            current_user = get_current_user_from_token(token, db)
        except:
            pass

    items = []
    for d in deliveries:
        for item in d.items:
            items.append(item)

    total = sum(item.amount for item in items) if items else 0
    total_cn = number_to_chinese(total)
    now = datetime.now().strftime("%Y/%m/%d")

    company_data = {
        "company_name": company.company_name,
        "company_pinyin": company.company_pinyin,
        "logo_path": _img_to_data_uri(company.logo_path) if company.logo_path else None,
        "stamp_path": _img_to_data_uri(company.stamp_path) if company.stamp_path else None,
    }

    html = templates.get_template("print_reconciliation.html").render({
        "company": company_data,
        "customer_name": customer,
        "period": f"{year}年{month}月",
        "today": now,
        "items": items,
        "total_amount": total,
        "total_cn": total_cn,
        "prepared_by": current_user.realname if current_user else "",
        "phone": current_user.phone if current_user and current_user.phone else '',
        "export_mode": True,
        "base_url": ""
    })

    pdf_bytes = await generate_pdf(html, width="297mm", height="210mm")
    safe_name = urllib.parse.quote(f"reconciliation_{customer}_{year}{month:02d}.pdf")
    return Response(content=pdf_bytes, media_type="application/pdf",
                   headers={"Content-Disposition": f"attachment; filename*=UTF-8''{safe_name}"})

# ========== Excel 导出 ==========
def set_cell(ws, row, col, value, bold=False, align='left'):
    from openpyxl.styles import Font, Alignment
    cell = ws.cell(row=row, column=col, value=value)
    cell.font = Font(bold=bold)
    cell.alignment = Alignment(horizontal=align)
    return cell

def set_border(ws, max_row, max_col):
    from openpyxl.styles import Side, Border
    thin = Side(style='thin')
    for row in range(1, max_row + 1):
        for col in range(1, max_col + 1):
            ws.cell(row=row, column=col).border = Border(
                left=thin, right=thin, top=thin, bottom=thin
            )

@app.get("/export/quotations/excel")
def export_quotations_excel(
    customer_name: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Quotation)
    query = filter_by_user(query, current_user, Quotation)
    if customer_name:
        query = query.filter(Quotation.customer_name == customer_name)
    quotations = query.order_by(Quotation.created_at.desc()).all()

    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = "报价单"

    headers = ["单号", "客户名称", "联系人", "日期", "总金额", "状态", "创建人", "创建时间"]
    for col, h in enumerate(headers, 1):
        set_cell(ws, 1, col, h, bold=True, align='center')

    for row, q in enumerate(quotations, 2):
        creator = db.query(User).filter(User.id == q.created_by).first()
        set_cell(ws, row, 1, q.quotation_no)
        set_cell(ws, row, 2, q.customer_name)
        set_cell(ws, row, 3, q.contact)
        set_cell(ws, row, 4, q.quotation_date)
        set_cell(ws, row, 5, q.total_amount, align='right')
        set_cell(ws, row, 6, q.status)
        set_cell(ws, row, 7, creator.realname if creator else "")
        set_cell(ws, row, 8, str(q.created_at)[:19] if q.created_at else "")

    set_border(ws, len(quotations) + 1, len(headers))
    for col in range(1, len(headers) + 1):
        ws.column_dimensions[ws.cell(row=1, column=col).column_letter].width = 18

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    return Response(
        content=stream.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=quotations.xlsx"}
    )

@app.get("/export/deliveries/excel")
def export_deliveries_excel(
    customer_name: str = "",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Delivery)
    query = filter_by_user(query, current_user, Delivery)
    if customer_name:
        query = query.filter(Delivery.customer_name == customer_name)
    deliveries = query.order_by(Delivery.created_at.desc()).all()

    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = "送货单"

    headers = ["单号", "客户名称", "联系人", "送货日期", "总金额", "状态", "创建人", "创建时间"]
    for col, h in enumerate(headers, 1):
        set_cell(ws, 1, col, h, bold=True, align='center')

    for row, d in enumerate(deliveries, 2):
        creator = db.query(User).filter(User.id == d.created_by).first()
        set_cell(ws, row, 1, d.delivery_no)
        set_cell(ws, row, 2, d.customer_name)
        set_cell(ws, row, 3, d.contact)
        set_cell(ws, row, 4, d.delivery_date)
        set_cell(ws, row, 5, d.total_amount, align='right')
        set_cell(ws, row, 6, d.status)
        set_cell(ws, row, 7, creator.realname if creator else "")
        set_cell(ws, row, 8, str(d.created_at)[:19] if d.created_at else "")

    set_border(ws, len(deliveries) + 1, len(headers))
    for col in range(1, len(headers) + 1):
        ws.column_dimensions[ws.cell(row=1, column=col).column_letter].width = 18

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    return Response(
        content=stream.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=deliveries.xlsx"}
    )

@app.get("/export/payments/excel")
def export_payments_excel(
    year: int = 2026,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Payment).filter(Payment.year == year, Payment.total_amount > 0)
    if current_user.role != "admin":
        customer_ids = [c.id for c in db.query(Customer.id).all()]
        query = query.filter(Payment.customer_id.in_(customer_ids))
    payments = query.order_by(Payment.customer_name, Payment.month).all()

    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = "收款记录"

    headers = ["客户名称", "年份", "月份", "应收总额", "已收金额", "未收金额", "账期(天)", "状态"]
    for col, h in enumerate(headers, 1):
        set_cell(ws, 1, col, h, bold=True, align='center')

    for row, p in enumerate(payments, 2):
        customer = db.query(Customer).filter(Customer.id == p.customer_id).first()
        payment_days = customer.payment_days if customer else 30
        unpaid = p.total_amount - p.paid_amount
        set_cell(ws, row, 1, p.customer_name)
        set_cell(ws, row, 2, p.year)
        set_cell(ws, row, 3, f"{p.month}月")
        set_cell(ws, row, 4, p.total_amount, align='right')
        set_cell(ws, row, 5, p.paid_amount, align='right')
        set_cell(ws, row, 6, unpaid, align='right')
        set_cell(ws, row, 7, payment_days, align='center')
        set_cell(ws, row, 8, p.status)

    set_border(ws, len(payments) + 1, len(headers))
    for col in range(1, len(headers) + 1):
        ws.column_dimensions[ws.cell(row=1, column=col).column_letter].width = 15

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    return Response(
        content=stream.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=payments.xlsx"}
    )

@app.get("/export/reconciliation/excel")
def export_reconciliation_excel(
    customer_name: str,
    year: int,
    month: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Delivery).filter(
        and_(
            Delivery.customer_name == customer_name,
            func.strftime('%Y', Delivery.delivery_date) == str(year),
            func.strftime('%m', Delivery.delivery_date) == f"{month:02d}"
        )
    )
    query = filter_by_user(query, current_user, Delivery)
    deliveries = query.all()

    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = f"{customer_name}{month}月对账"

    headers = ["送货单号", "日期", "订单号", "送货单号", "品名", "规格", "颜色", "单位", "数量", "单价", "染色费", "金额"]
    for col, h in enumerate(headers, 1):
        set_cell(ws, 1, col, h, bold=True, align='center')

    row = 2
    total = 0
    for d in deliveries:
        for item in d.items:
            set_cell(ws, row, 1, d.delivery_no)
            set_cell(ws, row, 2, item.delivery_date or d.delivery_date)
            set_cell(ws, row, 3, item.order_no)
            set_cell(ws, row, 4, item.delivery_note_no)
            set_cell(ws, row, 5, item.product_name)
            set_cell(ws, row, 6, item.spec)
            set_cell(ws, row, 7, item.color)
            set_cell(ws, row, 8, item.unit)
            set_cell(ws, row, 9, item.quantity, align='right')
            set_cell(ws, row, 10, item.unit_price, align='right')
            set_cell(ws, row, 11, item.dyeing_fee, align='right')
            set_cell(ws, row, 12, item.amount, align='right')
            total += item.amount
            row += 1

    set_cell(ws, row, 11, "合计", bold=True, align='right')
    set_cell(ws, row, 12, total, bold=True, align='right')

    set_border(ws, row, len(headers))
    for col in range(1, len(headers) + 1):
        ws.column_dimensions[ws.cell(row=1, column=col).column_letter].width = 14

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    return Response(
        content=stream.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=reconciliation_{customer_name}_{year}{month:02d}.xlsx"}
    )

# ========== 仪表盘统计增强 ==========
@app.get("/api/stats/dashboard")
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    now = datetime.now()
    current_year = now.year
    current_month = now.month

    # 本月送货总额
    month_deliveries = db.query(func.sum(Delivery.total_amount)).filter(
        func.strftime('%Y', Delivery.delivery_date) == str(current_year),
        func.strftime('%m', Delivery.delivery_date) == f"{current_month:02d}"
    ).scalar() or 0

    # 本月收款总额
    month_payments = db.query(func.sum(Payment.paid_amount)).filter(
        Payment.year == current_year,
        Payment.month == current_month
    ).scalar() or 0

    # 客户总数
    customer_count = db.query(func.count(Customer.id)).scalar() or 0

    # 未收款总额
    unpaid_total = db.query(func.sum(Payment.total_amount - Payment.paid_amount)).filter(
        Payment.total_amount > Payment.paid_amount
    ).scalar() or 0

    # 逾期统计
    overdue_count = 0
    payments = db.query(Payment).filter(Payment.total_amount > 0).all()
    for p in payments:
        customer = db.query(Customer).filter(Customer.id == p.customer_id).first()
        payment_days = customer.payment_days if customer else 30
        if p.month == 12:
            next_month = datetime(p.year + 1, 1, 1)
        else:
            next_month = datetime(p.year, p.month + 1, 1)
        last_day = next_month - timedelta(days=1)
        overdue_start = last_day + timedelta(days=payment_days + 1)
        if now > overdue_start and p.paid_amount < p.total_amount:
            overdue_count += 1

    # 近6个月趋势
    trend = []
    for i in range(5, -1, -1):
        m = current_month - i
        y = current_year
        while m <= 0:
            m += 12
            y -= 1
        month_total = db.query(func.sum(Delivery.total_amount)).filter(
            func.strftime('%Y', Delivery.delivery_date) == str(y),
            func.strftime('%m', Delivery.delivery_date) == f"{m:02d}"
        ).scalar() or 0
        trend.append({"month": f"{y}年{m}月", "amount": round(month_total, 2)})

    # 客户欠款排名
    customer_debts = db.query(
        Payment.customer_name,
        func.sum(Payment.total_amount - Payment.paid_amount).label('debt')
    ).filter(Payment.total_amount > Payment.paid_amount).group_by(
        Payment.customer_name
    ).order_by(func.sum(Payment.total_amount - Payment.paid_amount).desc()).limit(10).all()

    return {
        "month_deliveries": round(month_deliveries, 2),
        "month_payments": round(month_payments, 2),
        "customer_count": customer_count,
        "unpaid_total": round(unpaid_total, 2),
        "overdue_count": overdue_count,
        "trend": trend,
        "customer_debts": [{"name": c[0], "debt": round(c[1], 2)} for c in customer_debts]
    }

# ========== 启动 ==========
if __name__ == "__main__":
    import uvicorn
    init_db()
    uvicorn.run(app, host="0.0.0.0", port=8000)
