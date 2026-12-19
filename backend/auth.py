import hashlib
import os
import secrets
import time

import bcrypt
from fastapi import Cookie, Depends, HTTPException

from database import get_db

SESSION_COOKIE = "session"
SESSION_SECONDS = 7 * 24 * 60 * 60
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "0") == "1"


def hash_password(password):
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def check_password(password, password_hash):
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def hash_token(token):
    return hashlib.sha256(token.encode()).hexdigest()


def create_session(db, user_id, response):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE expires_at < ?", (now,))
    db.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
        (hash_token(token), user_id, now + SESSION_SECONDS),
    )
    db.commit()
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_SECONDS,
        httponly=True,
        samesite="lax",
        secure=COOKIE_SECURE,
    )


def delete_session(db, token, response):
    if token:
        db.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(token),))
        db.commit()
    response.delete_cookie(SESSION_COOKIE, httponly=True, samesite="lax", secure=COOKIE_SECURE)


def current_user(session: str | None = Cookie(default=None), db=Depends(get_db)):
    if not session:
        raise HTTPException(status_code=401, detail="Нужно войти в аккаунт")
    user = db.execute(
        """
        SELECT users.id, users.first_name, users.last_name, users.email, users.created_at
        FROM sessions
        JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ? AND sessions.expires_at > ?
        """,
        (hash_token(session), int(time.time())),
    ).fetchone()
    if user is None:
        raise HTTPException(status_code=401, detail="Сессия истекла, войдите снова")
    return dict(user)
