from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


class RegisterIn(BaseModel):
    first_name: str = Field(max_length=50)
    last_name: str = Field(max_length=50)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)

    @field_validator("first_name", "last_name")
    @classmethod
    def not_empty(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Поле не заполнено")
        return value

    @field_validator("password")
    @classmethod
    def password_size(cls, value):
        if len(value.encode()) > 72:
            raise ValueError("Пароль слишком длинный")
        return value


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class OrderItemIn(BaseModel):
    product_id: int = Field(ge=1)
    size: str = Field(min_length=1, max_length=10)
    quantity: int = Field(ge=1, le=10)


class OrderIn(BaseModel):
    recipient: str = Field(min_length=3, max_length=100)
    phone: str = Field(pattern=r"^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$")
    email: EmailStr
    address: str = Field(min_length=8, max_length=200)
    payment: Literal["card", "sbp", "later"]
    items: list[OrderItemIn] = Field(min_length=1, max_length=20)
