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
from models import CartIn, LoginIn, OrderIn, RegisterIn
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


def product_card(row, db):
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
        "stock": dict(db.execute("SELECT size, available FROM stock WHERE product_id=?", (row["id"],))),
        "sizes": [size[0] for size in json.loads(row["size_chart"])["rows"]],
    }


@app.get("/api/products")
def list_products(db=Depends(get_db)):
    rows = db.execute("SELECT * FROM products ORDER BY id").fetchall()
    return [product_card(row, db) for row in rows]


@app.get("/api/products/{slug}")
def get_product(slug: str, db=Depends(get_db)):
    row = db.execute("SELECT * FROM products WHERE slug = ?", (slug,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Товар не найден")
    product = product_card(row, db)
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
        SELECT id, status, recipient, address, payment, total, created_at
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


def merge_items(items):
    quantities = {}
    for item in items:
        key = (item.product_id, item.size)
        quantities[key] = quantities.get(key, 0) + item.quantity
        if quantities[key] > 10:
            raise HTTPException(400, "Не более 10 единиц одного товара и размера")
    return quantities


def checked_rows(db, items):
    rows = []
    for (product_id, size), quantity in merge_items(items).items():
        product = db.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if product is None:
            raise HTTPException(404, "Товар не найден")
        if product["price"] is None:
            raise HTTPException(400, f"{product['name']}: цена по запросу, товар нельзя заказать")
        if size not in [row[0] for row in json.loads(product["size_chart"])["rows"]]:
            raise HTTPException(400, f"{product['name']}: нет размера {size}")
        stock = db.execute("SELECT available FROM stock WHERE product_id=? AND size=?", (product_id, size)).fetchone()
        available = stock["available"] if stock else 0
        if quantity > available:
            raise HTTPException(409, f"{product['name']} ({size}): в наличии {available} шт.")
        rows.append((product_id, size, quantity, product["price"]))
    return rows


@app.get("/api/cart")
def get_cart(user=Depends(current_user), db=Depends(get_db)):
    rows = db.execute(
        "SELECT product_id, size, quantity FROM cart_items WHERE user_id=? ORDER BY rowid",
        (user["id"],),
    )
    return {"owner": user["id"], "items": [dict(row) for row in rows]}


@app.put("/api/cart")
def replace_cart(data: CartIn, user=Depends(current_user), db=Depends(get_db)):
    with db:
        db.execute("BEGIN IMMEDIATE")
        current = get_cart(user, db)
        if data.owner != user["id"] or current["items"] != [item.model_dump() for item in data.previous]:
            raise HTTPException(409, "Корзина изменилась. Обновите страницу.")
        rows = checked_rows(db, data.items)
        db.execute("DELETE FROM cart_items WHERE user_id=?", (user["id"],))
        db.executemany(
            "INSERT INTO cart_items VALUES (?, ?, ?, ?)",
            [(user["id"], pid, size, qty) for pid, size, qty, _ in rows],
        )
        return get_cart(user, db)


@app.get("/api/orders/{order_id}")
def own_order(order_id: int, user=Depends(current_user), db=Depends(get_db)):
    if not 0 < order_id < 2**63:
        raise HTTPException(404, "Заказ не найден")
    order = db.execute(
        "SELECT id, status FROM orders WHERE id=? AND user_id=?", (order_id, user["id"])
    ).fetchone()
    if not order:
        raise HTTPException(404, "Заказ не найден")
    return dict(order)


@app.post("/api/orders/{order_id}/cancel")
def cancel_order(order_id: int, user=Depends(current_user), db=Depends(get_db)):
    with db:
        db.execute("BEGIN IMMEDIATE")
        order = own_order(order_id, user, db)
        if order["status"] != "new":
            raise HTTPException(409, "Отменить можно только новый заказ")
        db.execute("UPDATE orders SET status='cancelled' WHERE id=?", (order_id,))
        for item in db.execute("SELECT * FROM order_items WHERE order_id=?", (order_id,)):
            db.execute(
                "UPDATE stock SET available=available+? WHERE product_id=? AND size=?",
                (item["quantity"], item["product_id"], item["size"]),
            )
    return {"id": order_id, "status": "cancelled"}


@app.post("/api/orders", status_code=201)
def create_order(data: OrderIn, user=Depends(current_user), db=Depends(get_db)):
    with db:
        if data.cart_owner is not None and data.cart_owner != user["id"]:
            raise HTTPException(409, "Аккаунт изменился. Обновите страницу.")
        # Блокируем запись до проверки остатков, чтобы два заказа не списали одну вещь.
        db.execute("BEGIN IMMEDIATE")
        rows = checked_rows(db, data.items)
        total = sum(quantity * price for _, _, quantity, price in rows)
        cursor = db.execute(
            """
            INSERT INTO orders (user_id, recipient, phone, email, address, payment, total, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'new')
            """,
            (user["id"], data.recipient.strip(), data.phone, user["email"], data.address.strip(), data.payment, total),
        )
        order_id = cursor.lastrowid
        for pid, size, quantity, price in rows:
            db.execute(
                "INSERT INTO order_items (order_id, product_id, size, quantity, price) VALUES (?, ?, ?, ?, ?)",
                (order_id, pid, size, quantity, price),
            )
            db.execute("UPDATE stock SET available=available-? WHERE product_id=? AND size=?", (quantity, pid, size))
            db.execute(
                "DELETE FROM cart_items WHERE user_id=? AND product_id=? AND size=? AND quantity=?",
                (user["id"], pid, size, quantity),
            )
    return {"id": order_id, "total": total}


@app.api_route("/api/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
def api_not_found(path: str):
    raise HTTPException(status_code=404, detail="Такого адреса нет")


if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
