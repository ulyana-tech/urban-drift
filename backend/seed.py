import json
import os

from auth import hash_password
from database import BASE_DIR, connect, init_db


def seed_products(db):
    count = db.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    if count > 0:
        return
    products = json.loads((BASE_DIR / "products.json").read_text(encoding="utf-8"))
    for p in products:
        db.execute(
            """
            INSERT INTO products (slug, name, category, tag, color, price, old_price, image,
                                  description, care, specs, size_chart, gallery, is_hit)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                p["slug"],
                p["name"],
                p["category"],
                p["tag"],
                p["color"],
                p["price"],
                p["old_price"],
                p["image"],
                p["description"],
                p["care"],
                json.dumps(p["specs"], ensure_ascii=False),
                json.dumps(p["size_chart"], ensure_ascii=False),
                json.dumps(p["gallery"], ensure_ascii=False),
                int(p["is_hit"]),
            ),
        )


def seed_demo_user(db):
    email = os.getenv("DEMO_EMAIL", "").strip().lower()
    password = os.getenv("DEMO_PASSWORD", "")
    if not email or not password:
        return
    if db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
        return
    db.execute(
        "INSERT INTO users (first_name, last_name, email, password_hash) VALUES (?, ?, ?, ?)",
        ("Демо", "Пользователь", email, hash_password(password)),
    )


def seed():
    db = connect()
    try:
        seed_products(db)
        # Начальный учебный остаток. При перезапуске не меняем существующие значения.
        for product in db.execute("SELECT id, size_chart FROM products"):
            for size, *_ in json.loads(product["size_chart"])["rows"]:
                db.execute("INSERT OR IGNORE INTO stock VALUES (?, ?, ?)", (product["id"], size, 10))
        seed_demo_user(db)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
    seed()
    print("База готова")
