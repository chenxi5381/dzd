from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class Token(BaseModel):
    access_token: str
    token_type: str


class UserResponse(BaseModel):
    id: int
    username: str
    realname: str
    role: str
    is_active: bool
    phone: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class UserCreate(BaseModel):
    username: str
    password: str
    realname: str
    role: str = "user"
    phone: str = ""


class UserUpdate(BaseModel):
    username: Optional[str] = None
    password: Optional[str] = None
    realname: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None
    phone: Optional[str] = None


class CustomerResponse(BaseModel):
    id: int
    name: str
    contact: str = ""
    phone: str = ""
    address: str = ""
    payment_days: int = 30
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class CustomerCreate(BaseModel):
    name: str
    contact: str = ""
    phone: str = ""
    address: str = ""
    payment_days: int = 30


class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    contact: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    payment_days: Optional[int] = None


class CompanyResponse(BaseModel):
    id: int
    system_name: str = ""
    company_name: str = ""
    company_pinyin: str = ""
    logo_path: str = ""
    stamp_path: str = ""

    class Config:
        from_attributes = True


class CompanyUpdate(BaseModel):
    system_name: Optional[str] = None
    company_name: Optional[str] = None
    company_pinyin: Optional[str] = None
    logo_path: Optional[str] = None
    stamp_path: Optional[str] = None


class QuotationItemCreate(BaseModel):
    line_no: int = 1
    product_name: str = ""
    spec: str = ""
    unit_price: float = 0.0


class QuotationItemResponse(BaseModel):
    id: int
    quotation_id: int
    line_no: int
    product_name: str
    spec: str
    unit_price: float

    class Config:
        from_attributes = True


class QuotationCreate(BaseModel):
    customer_id: int
    customer_name: str = ""
    contact: str = ""
    quotation_date: str = ""
    remark: str = ""
    items: List[QuotationItemCreate] = []


class QuotationResponse(BaseModel):
    id: int
    quotation_no: str
    customer_id: int
    customer_name: str
    contact: str
    quotation_date: str
    remark: str = ""
    total_amount: float
    status: str
    created_by: int
    created_at: Optional[datetime] = None
    items: List[QuotationItemResponse] = []

    class Config:
        from_attributes = True


class QuotationListResponse(BaseModel):
    id: int
    quotation_no: str
    customer_name: str
    quotation_date: str = ""
    total_amount: float
    status: str
    created_by: int
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class QuotationUpdate(BaseModel):
    customer_id: Optional[int] = None
    customer_name: Optional[str] = None
    contact: Optional[str] = None
    quotation_date: Optional[str] = None
    remark: Optional[str] = None
    items: Optional[List[QuotationItemCreate]] = None


class DeliveryItemCreate(BaseModel):
    line_no: int = 1
    order_no: str = ""
    instruction_no: str = ""
    delivery_date: str = ""
    delivery_note_no: str = ""
    product_name: str = ""
    spec: str = ""
    color: str = ""
    unit: str = ""
    quantity: float = 0.0
    unit_price: float = 0.0
    dyeing_fee: float = 0.0


class DeliveryItemResponse(BaseModel):
    id: int
    delivery_id: int
    line_no: int
    order_no: str
    instruction_no: str
    delivery_date: str
    delivery_note_no: str
    product_name: str
    spec: str
    color: str
    unit: str
    quantity: float
    unit_price: float
    dyeing_fee: float
    amount: float

    class Config:
        from_attributes = True


class DeliveryCreate(BaseModel):
    customer_id: int
    customer_name: str = ""
    contact: str = ""
    delivery_date: str = ""
    remark: str = ""
    items: List[DeliveryItemCreate] = []


class DeliveryResponse(BaseModel):
    id: int
    delivery_no: str
    customer_id: int
    customer_name: str
    contact: str
    delivery_date: str
    remark: str = ""
    total_amount: float
    status: str
    created_by: int
    created_at: Optional[datetime] = None
    items: List[DeliveryItemResponse] = []

    class Config:
        from_attributes = True


class DeliveryListResponse(BaseModel):
    id: int
    delivery_no: str
    customer_name: str
    delivery_date: str
    total_amount: float
    status: str
    created_by: int
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class DeliveryUpdate(BaseModel):
    customer_id: Optional[int] = None
    customer_name: Optional[str] = None
    contact: Optional[str] = None
    delivery_date: Optional[str] = None
    remark: Optional[str] = None
    items: Optional[List[DeliveryItemCreate]] = None


class DeliveryItemUpdate(BaseModel):
    id: int
    order_no: Optional[str] = None
    instruction_no: Optional[str] = None
    delivery_date: Optional[str] = None
    delivery_note_no: Optional[str] = None
    product_name: Optional[str] = None
    spec: Optional[str] = None
    color: Optional[str] = None
    unit: Optional[str] = None
    quantity: Optional[float] = None
    unit_price: Optional[float] = None
    dyeing_fee: Optional[float] = None


class DeliveryItemBatchUpdate(BaseModel):
    items: List[DeliveryItemUpdate] = []


class PaymentUpdate(BaseModel):
    paid_amount: Optional[float] = None
    status: Optional[str] = None
