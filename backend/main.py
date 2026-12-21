import json
import os
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Cookie, Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from auth import check_password, create_session, current_user, delete_session, hash_password
from database import BASE_DIR, get_db, init_db
from models import LoginIn, OrderIn, RegisterIn
from seed import seed

FRONTEND_DIR = Path(os.getenv("FRONTEND_DIR", BASE_DIR.parent / "frontend"))

FIELD_NAMES = {
    "first_name": "Имя",
    "last_name": "Фамилия",
    "email": "Электронная почта",
    "password": "Пароль",
    "recipient": "Имя и фамилия",
    "phone": "Телефон",
    "address": "Адрес доставки",
    "payment": "Способ оплаты",
    "items": "Товары",
    "product_id": "Товар",
    "size": "Размер",
    "quantity": "Количество",
}


@asynccontextmanager
async def lifespan(app):
    init_db()
    seed()
    yield


app = FastAPI(title="Urban Drift API", lifespan=lifespan)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    else:
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    error = exc.errors()[0]
    fields = [str(part) for part in error["loc"] if isinstance(part, str) and part != "body"]
    if not fields:
        return JSONResponse(status_code=400, content={"detail": "Неверный формат запроса"})
    name = FIELD_NAMES.get(fields[-1], fields[-1])
    return JSONResponse(status_code=422, content={"detail": f"Проверьте поле «{name}»", "field": fields[-1]})


def product_card(row):
    return {
        "id": row["id"],
        "slug": row["slug"],
        "name": row["name"],
        "category": row["category"],
        "tag": row["tag"],
        "color": row["color"],
        "price": row["price"],
        "image": row["image"],
        "is_hit": bool(row["is_hit"]),
        "sizes": [size[0] for size in json.loads(row["size_chart"])["rows"]],
    }


@app.get("/api/products")
def list_products(db=Depends(get_db)):
    rows = db.execute("SELECT * FROM products ORDER BY id").fetchall()
    return [product_card(row) for row in rows]


@app.get("/api/products/{slug}")
def get_product(slug: str, db=Depends(get_db)):
    row = db.execute("SELECT * FROM products WHERE slug = ?", (slug,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Товар не найден")
    product = product_card(row)
    product.update(
        {
            "old_price": row["old_price"],
            "description": row["description"],
            "care": row["care"],
            "specs": json.loads(row["specs"]),
            "size_chart": json.loads(row["size_chart"]),
            "gallery": json.loads(row["gallery"]),
        }
    )
    return product


@app.post("/api/register", status_code=201)
def register(data: RegisterIn, response: Response, db=Depends(get_db)):
    email = data.email.lower()
    try:
        cursor = db.execute(
            "INSERT INTO users (first_name, last_name, email, password_hash) VALUES (?, ?, ?, ?)",
            (data.first_name, data.last_name, email, hash_password(data.password)),
        )
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=409, detail="Эта почта уже зарегистрирована")
    db.commit()
    create_session(db, cursor.lastrowid, response)
    return {"id": cursor.lastrowid, "email": email}


@app.post("/api/login")
def login(data: LoginIn, response: Response, db=Depends(get_db)):
    user = db.execute(
        "SELECT id, password_hash FROM users WHERE email = ?", (data.email.lower(),)
    ).fetchone()
    if user is None or not check_password(data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Неверная почта или пароль")
    create_session(db, user["id"], response)
    return {"id": user["id"]}


@app.post("/api/logout")
def logout(response: Response, session: str | None = Cookie(default=None), db=Depends(get_db)):
    delete_session(db, session, response)
    return {"ok": True}


@app.get("/api/me")
def me(user=Depends(current_user)):
    return user


@app.get("/api/orders")
def my_orders(user=Depends(current_user), db=Depends(get_db)):
    orders = db.execute(
        """
        SELECT id, recipient, address, payment, total, created_at
        FROM orders WHERE user_id = ? ORDER BY id DESC
        """,
        (user["id"],),
    ).fetchall()
    result = []
    for order in orders:
        items = db.execute(
            """
            SELECT products.slug, products.name, products.color, products.image,
                   order_items.size, order_items.quantity, order_items.price
            FROM order_items
            JOIN products ON products.id = order_items.product_id
            WHERE order_items.order_id = ?
            ORDER BY order_items.id
            """,
            (order["id"],),
        ).fetchall()
        result.append({**dict(order), "items": [dict(item) for item in items]})
    return result


@app.post("/api/orders", status_code=201)
def create_order(data: OrderIn, user=Depends(current_user), db=Depends(get_db)):
    rows = []
    total = 0
    for item in data.items:
        product = db.execute(
            "SELECT id, name, price, size_chart FROM products WHERE id = ?", (item.product_id,)
        ).fetchone()
        if product is None:
            raise HTTPException(status_code=404, detail="Товар не найден")
        if product["price"] is None:
            raise HTTPException(status_code=400, detail=f"{product['name']}: цена по запросу, товар нельзя заказать")
        sizes = [size[0] for size in json.loads(product["size_chart"])["rows"]]
        if item.size not in sizes:
            raise HTTPException(status_code=400, detail=f"{product['name']}: нет размера {item.size}")
        total += product["price"] * item.quantity
        rows.append((product["id"], item.size, item.quantity, product["price"]))

    cursor = db.execute(
        """
        INSERT INTO orders (user_id, recipient, phone, email, address, payment, total)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (user["id"], data.recipient.strip(), data.phone, data.email.lower(), data.address.strip(), data.payment, total),
    )
    order_id = cursor.lastrowid
    db.executemany(
        "INSERT INTO order_items (order_id, product_id, size, quantity, price) VALUES (?, ?, ?, ?, ?)",
        [(order_id, *row) for row in rows],
    )
    db.commit()
    return {"id": order_id, "total": total}


@app.api_route("/api/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
def api_not_found(path: str):
    raise HTTPException(status_code=404, detail="Такого адреса нет")


if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
