"""Authentication blueprint: register, login, logout, me."""

from functools import wraps

from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from db.db import get_conn

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def current_user():
    """Return basic user info from session or None."""
    uid = session.get("user_id")
    if uid is None:
        return None
    return {
        "id": uid,
        "username": session.get("username"),
        "role": session.get("user_role"),
        "customer_id": session.get("customer_id"),
    }


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if session.get("user_id") is None:
            return jsonify({"error": "Необхідно увійти в систему"}), 401
        return fn(*args, **kwargs)
    return wrapper


def role_required(*roles):
    def decorator(fn):
        @wraps(fn)
        @login_required
        def wrapper(*args, **kwargs):
            if session.get("user_role") not in roles:
                return jsonify({"error": "Недостатньо прав"}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""
    first_name = (data.get("first_name") or "").strip()
    last_name = (data.get("last_name") or "").strip()
    phone = (data.get("phone") or "").strip()
    email = (data.get("email") or "").strip() or None
    date_of_birth = data.get("date_of_birth") or None
    passport_number = (data.get("passport_number") or "").strip() or None

    if not username:
        return jsonify({"error": "Логін обов'язковий"}), 400
    if len(password) < 8:
        return jsonify({"error": "Пароль має містити щонайменше 8 символів"}), 400
    if not first_name:
        return jsonify({"error": "Ім'я обов'язкове"}), 400
    if not last_name:
        return jsonify({"error": "Прізвище обов'язкове"}), 400
    if not phone:
        return jsonify({"error": "Телефон обов'язковий"}), 400

    pw_hash = generate_password_hash(password)

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """INSERT INTO Customers (first_name, last_name, phone, email,
                              date_of_birth, passport_number)
                       VALUES (%s, %s, %s, %s, %s, %s) RETURNING id""",
                    (first_name, last_name, phone, email, date_of_birth, passport_number),
                )
                customer_id = cur.fetchone()["id"]

                cur.execute(
                    """INSERT INTO Users (customer_id, username, password_hash, role)
                       VALUES (%s, %s, %s, 'customer') RETURNING id""",
                    (customer_id, username, pw_hash),
                )
                user_id = cur.fetchone()["id"]
                conn.commit()

        session["user_id"] = user_id
        session["username"] = username
        session["user_role"] = "customer"
        session["customer_id"] = customer_id

        return jsonify({"message": "Реєстрація успішна", "user_id": user_id}), 201

    except Exception as exc:
        msg = str(exc)
        if "users_username_key" in msg.lower() or "unique" in msg.lower():
            return jsonify({"error": "Користувач з таким логіном вже існує"}), 409
        return jsonify({"error": "Помилка реєстрації"}), 500


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if not username or not password:
        return jsonify({"error": "Введіть логін і пароль"}), 400

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT u.id, u.username, u.password_hash, u.role,
                          u.customer_id, u.is_active
                     FROM Users u WHERE u.username = %s""",
                (username,),
            )
            user = cur.fetchone()

    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Невірний логін або пароль"}), 401

    if not user["is_active"]:
        return jsonify({"error": "Акаунт заблоковано"}), 403

    session["user_id"] = user["id"]
    session["username"] = user["username"]
    session["user_role"] = user["role"]
    session["customer_id"] = user["customer_id"]

    return jsonify({
        "message": "Вхід успішний",
        "user": {
            "id": user["id"],
            "username": user["username"],
            "role": user["role"],
            "customer_id": user["customer_id"],
        },
    })


@auth_bp.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Вихід виконано"})


@auth_bp.route("/me", methods=["GET"])
@login_required
def me():
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT u.id, u.username, u.role, u.customer_id, u.is_active,
                          c.first_name, c.last_name, c.phone, c.email
                     FROM Users u
                     LEFT JOIN Customers c ON c.id = u.customer_id
                    WHERE u.id = %s""",
                (session["user_id"],),
            )
            user = cur.fetchone()

    if user is None:
        session.clear()
        return jsonify({"error": "Користувача не знайдено"}), 401

    return jsonify({"user": dict(user)})
