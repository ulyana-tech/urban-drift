# Urban Drift

Интернет-магазин уличной одежды. Сайт (HTML, CSS, JS) лежит в `frontend/`, сервер на FastAPI и база SQLite — в `backend/`.

Макет дизайна : https://www.figma.com/design/UJd23uyelUoOeR9xZC24HN/main?t=MhNXpREB3kuPQHdQ-0

Адрес сайта: https://urban-drift.onrender.com

Тестовый аккаунт:

- почта: `demo@urbandrift.ru`
- пароль: `DriftDemo-2026`

Аккаунт не хранится в репозитории: сервер создаёт его при запуске из переменных `DEMO_EMAIL` и `DEMO_PASSWORD`.

## Структура проекта

```
frontend/   страницы сайта, стили, скрипты, картинки
backend/    сервер FastAPI
  main.py          обработчики запросов
  database.py      подключение к SQLite
  schema.sql       таблицы базы
  auth.py          хеширование паролей и сессии
  models.py        проверка входных данных
  seed.py          заполнение базы товарами
  products.json    15 товаров каталога
nginx/      конфиги nginx для docker-compose
Dockerfile
docker-compose.yml
```

## База данных

SQLite, файл создаётся при первом запуске по пути из `DB_PATH`. Файл базы в репозиторий не попадает (`.gitignore`).

**users** — пользователи

| поле | тип | описание |
|---|---|---|
| id | INTEGER, PK | |
| first_name | TEXT | имя |
| last_name | TEXT | фамилия |
| email | TEXT, UNIQUE | почта, она же логин |
| password_hash | TEXT | хеш пароля bcrypt |
| created_at | TEXT | дата регистрации |

**sessions** — вход пользователя

| поле | тип | описание |
|---|---|---|
| token_hash | TEXT, PK | sha256 от токена из cookie |
| user_id | INTEGER, FK → users.id | |
| expires_at | INTEGER | когда сессия истекает (unix time) |

**products** — товары каталога (15 записей)

| поле | тип | описание |
|---|---|---|
| id | INTEGER, PK | |
| slug | TEXT, UNIQUE | адрес товара, `product.html?id=slug` |
| name | TEXT | название |
| category | TEXT | hoodies, pants, outerwear, shirts |
| tag | TEXT | метка на карточке |
| color | TEXT | цвет |
| price | INTEGER, может быть NULL | цена в рублях, NULL — цена по запросу |
| old_price | INTEGER | старая цена |
| image | TEXT | картинка карточки |
| description, care | TEXT | описание и уход |
| specs, size_chart, gallery | TEXT (JSON) | характеристики, таблица размеров, фото |
| is_hit | INTEGER 0/1 | показывать в хитах на главной |

**orders** — заказы

| поле | тип | описание |
|---|---|---|
| id | INTEGER, PK | |
| user_id | INTEGER, FK → users.id | кто оформил |
| status | TEXT | new, processing, cancelled |
| recipient, phone, email, address | TEXT | данные доставки |
| payment | TEXT | card, sbp, later |
| total | INTEGER | сумма, считает сервер |
| created_at | TEXT | дата заказа |

**stock** хранит остаток available для каждой пары product_id и size. При первом запуске каждой паре назначается по 10 штук. Существующие остатки сохраняются. Ранее оформленные заказы получают статус processing, поскольку при их создании склад ещё не учитывался.

**cart_items** хранит количество по ключу user_id, product_id и size. После входа гостевая корзина из localStorage объединяется с серверной. Корзина не резервирует товар. Один заказ может включать до 20 позиций, по 10 штук каждого размера одного товара.

**order_items** — товары в заказе

| поле | тип | описание |
|---|---|---|
| id | INTEGER, PK | |
| order_id | INTEGER, FK → orders.id | |
| product_id | INTEGER, FK → products.id | |
| size | TEXT | размер |
| quantity | INTEGER | 1–10 |
| price | INTEGER | цена на момент заказа |

Связи: у пользователя много заказов и сессий (один ко многим), заказ состоит из строк `order_items`, каждая строка ссылается на товар. Через `order_items` заказы и товары связаны многие ко многим.

## API

| метод | адрес | что делает | нужен вход |
|---|---|---|---|
| GET | /api/products | список товаров | нет |
| GET | /api/products/{slug} | один товар | нет |
| POST | /api/register | регистрация | нет |
| POST | /api/login | вход | нет |
| POST | /api/logout | выход | да |
| GET | /api/me | профиль | да |
| GET | /api/cart | корзина текущего пользователя | да |
| PUT | /api/cart | сохранить корзину с проверкой предыдущих значений | да |
| GET | /api/orders/{id} | номер и статус своего заказа | да |
| POST | /api/orders/{id}/cancel | отменить свой новый заказ и вернуть остатки | да |
| GET | /api/orders | мои заказы | да |
| POST | /api/orders | оформить заказ | да |

Документация FastAPI открывается по адресу `/docs`.

## Безопасность

- пароли хранятся только как хеш bcrypt, в браузер не уходят;
- все SQL-запросы с параметрами `?`, строки в запрос не склеиваются;
- после входа браузер получает cookie `session` с флагами HttpOnly и SameSite=Lax, в базе лежит только sha256 от токена;
- права проверяет сервер: без входа `/api/me` и `/api/orders` отвечают 401, заказы выбираются только по `user_id` текущего пользователя;
- сумму заказа считает сервер по ценам из базы, цена из браузера не принимается;
- входные данные проверяет pydantic (почта, длина пароля, телефон, размер, количество);
- при неверной почте или пароле ответ одинаковый — «Неверная почта или пароль»;
- в docker-compose бэкенд не публикует порты, к нему ходит только nginx; на вход и регистрацию стоит ограничение частоты запросов;
- база и `.env` не попадают в git, тестовый аккаунт задаётся переменными окружения.

## Переменные окружения

| переменная | зачем | пример |
|---|---|---|
| DB_PATH | путь к файлу базы | /data/shop.db |
| COOKIE_SECURE | 1 — cookie только по HTTPS | 1 |
| DEMO_EMAIL | почта тестового аккаунта | demo@urbandrift.ru |
| DEMO_PASSWORD | пароль тестового аккаунта | |
| DOMAIN | домен для nginx и certbot | urbandrift.duckdns.org |
| NGINX_CONF | http или https | http |

## Запуск без Docker

Нужен Python 3.12.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
DEMO_EMAIL=demo@urbandrift.ru DEMO_PASSWORD=DriftDemo-2026 uvicorn main:app --reload
```

Сайт откроется на http://127.0.0.1:8000.

## Запуск в Docker

Только сервер (он же отдаёт сайт):

```bash
docker build -t urban-drift .
docker run -p 8000:8000 -e DEMO_EMAIL=demo@urbandrift.ru -e DEMO_PASSWORD=DriftDemo-2026 -v urban-drift-db:/data urban-drift
```

Сервер и nginx:

```bash
cp .env.example .env
docker compose up -d --build
```

Сайт откроется на http://localhost. Наружу открыт только nginx (порты 80 и 443 на 0.0.0.0), бэкенд доступен только внутри сети compose.

## Деплой на Render

1. Зайти на https://render.com через GitHub и выбрать New → Web Service → этот репозиторий.
2. Runtime: Docker, тариф Free.
3. В Environment добавить `COOKIE_SECURE=1`, `DEMO_EMAIL`, `DEMO_PASSWORD`.
4. Нажать Deploy. Render сам выдаёт адрес `*.onrender.com` с HTTPS-сертификатом.

На бесплатном тарифе сервис засыпает без запросов, первый запуск после сна занимает около минуты. Диск не сохраняется: после перезапуска база создаётся заново, товары и тестовый аккаунт заполняются снова.

## Свой сервер, домен и сертификат certbot

1. Бесплатный домен: зарегистрироваться на https://www.duckdns.org, создать имя (например `urbandrift.duckdns.org`) и указать IP сервера.
2. На сервере поставить Docker, склонировать репозиторий, открыть порты 80 и 443.
3. Заполнить `.env`:

   ```
   DOMAIN=urbandrift.duckdns.org
   NGINX_CONF=http
   COOKIE_SECURE=0
   ```

4. Запустить сайт по HTTP, это нужно чтобы certbot прошёл проверку домена:

   ```bash
   docker compose up -d --build
   ```

5. Получить сертификат Let's Encrypt:

   ```bash
   docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d urbandrift.duckdns.org --email почта@mail.ru --agree-tos --no-eff-email
   ```

6. Переключить nginx на HTTPS: в `.env` поставить `NGINX_CONF=https` и `COOKIE_SECURE=1`, потом

   ```bash
   docker compose up -d
   ```

7. Сертификат живёт 90 дней. Продление раз в день через cron (`crontab -e`):

   ```
   0 3 * * * cd /путь/к/urban-drift && docker compose run --rm certbot renew && docker compose exec nginx nginx -s reload
   ```

Порядок важен: с `NGINX_CONF=https` nginx не запустится, пока сертификата ещё нет.
