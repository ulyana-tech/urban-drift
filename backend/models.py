import unicodedata
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)

    @field_validator("password")
    @classmethod
    def password_size(cls, value):
        if not value.strip():
            raise ValueError("Введите пароль")
        if len(value.encode()) > 72:
            raise ValueError("Пароль слишком длинный")
        return value


class RegisterIn(LoginIn):
    first_name: str = Field(max_length=50)
    last_name: str = Field(max_length=50)
    password: str = Field(min_length=8, max_length=72)

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_name(cls, value):
        if not isinstance(value, str):
            raise ValueError("Введите текст")
        value = value.strip()
        need_letter = True
        for char in value:
            if char.isalpha():
                need_letter = False
            elif not need_letter and unicodedata.category(char).startswith("M"):
                continue
            elif not need_letter and char in " -'’":
                need_letter = True
            else:
                raise ValueError("Проверьте написание имени или фамилии")
        if need_letter:
            raise ValueError("Ожидается буква")
        return value


class OrderItemIn(BaseModel):
    product_id: int = Field(ge=1)
    size: str = Field(min_length=1, max_length=10)
    quantity: int = Field(strict=True, ge=1, le=10)


class OrderIn(BaseModel):
    recipient: str = Field(min_length=3, max_length=100)
    phone: str = Field(pattern=r"^\+7 \([0-9]{3}\) [0-9]{3}-[0-9]{2}-[0-9]{2}$")
    cart_owner: int | None = None
    address: str = Field(min_length=8, max_length=200)
    payment: Literal["card", "sbp", "later"]
    items: list[OrderItemIn] = Field(min_length=1, max_length=20)


class CartIn(BaseModel):
    owner: int
    previous: list[OrderItemIn] = Field(max_length=100)
    items: list[OrderItemIn] = Field(max_length=100)
