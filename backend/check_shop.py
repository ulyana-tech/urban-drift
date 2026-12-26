"""Запуск из backend командой python check_shop.py после установки httpx."""
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi.testclient import TestClient


def check():
    from main import app
    from database import connect
    from seed import seed

    with TestClient(app) as a, TestClient(app) as b:
        for client, email in [(a, "a@example.com"), (b, "b@example.com")]:
            data = dict(first_name="Анна", last_name="Иванова", email=email, password="OnlyForTest1")
            assert client.post("/api/register", json=data).status_code == 201
        product = a.get("/api/products").json()[0]
        item = dict(product_id=product["id"], size="M", quantity=2)
        data = dict(recipient="Анна Иванова", address="Москва, Арбат 1", phone="+7 (999) 123-45-67",
                    email="other@example.com", payment="later", items=[item, item])
        url = "/api/orders"
        assert a.post(url, json=dict(data, phone="123")).status_code == 422
        for items in [[dict(item, size="XXXL")], [dict(item, product_id=13)], [item, dict(item, quantity=9)]]:
            assert a.post(url, json=dict(data, items=items)).status_code == 400
        cart = dict(owner=a.get("/api/me").json()["id"], previous=[], items=[item, item])
        assert a.put("/api/cart", json=cart).json()["items"] == [dict(item, quantity=4)]
        assert a.put("/api/cart", json=cart).status_code == 409
        assert b.get("/api/cart").json()["items"] == []
        order = a.post(url, json=data).json()
        assert order["total"] == product["price"] * 4
        assert a.get("/api/cart").json()["items"] == []
        assert len(a.get(url).json()[0]["items"]) == 1
        db = connect()
        assert db.execute("SELECT email FROM orders").fetchone()[0] == "a@example.com"
        db.close()
        path = url + "/" + str(order["id"])
        assert b.get(path).status_code == 404
        assert a.get(path).status_code == 200
        assert b.post(path + "/cancel").status_code == 404
        seed()
        stock = lambda: a.get("/api/products").json()[0]["stock"]
        assert stock()["M"] == 6 and stock()["L"] == 10
        assert a.post(url, json=dict(data, items=[dict(item, quantity=7)])).status_code == 409
        assert a.post(path + "/cancel").status_code == 200
        assert a.post(path + "/cancel").status_code == 409
        assert stock()["M"] == 10
        with ThreadPoolExecutor(2) as pool:
            codes = pool.map(lambda client: client.post(url, json=dict(data, items=[dict(item, quantity=6)])).status_code, [a, b])
            assert sorted(codes) == [201, 409]
        assert stock()["M"] == 4
        print("OK")


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        os.environ.update(DB_PATH=str(Path(folder) / "test.db"), COOKIE_SECURE="0", DEMO_EMAIL="")
        check()
