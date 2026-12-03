# Customers and Users management API

from flask import Blueprint, jsonify, request, session
from werkzeug.security import generate_password_hash

from auth import login_required, role_required
from db.db import get_conn

customers_bp = Blueprint("customers", __name__, url_prefix="/api/customers")
users_bp = Blueprint("users", __name__, url_prefix="/api/users")


# Customers (manager, admin) 

@customers_bp.route("", methods=["GET"])
@role_required("manager", "admin")
def list_customers():
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT c.*, u.username, u.role, u.is_active AS user_active
                     FROM Customers c
                     LEFT JOIN Users u ON u.customer_id = c.id
                    ORDER BY c.last_name, c.first_name"""
            )
            rows = cur.fetchall()
    return jsonify([dict(r) for r in rows])


@customers_bp.route("/<int:cid>", methods=["GET"])
@role_required("manager", "admin")
def get_customer(cid):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT c.*, u.username, u.role
                     FROM Customers c
                     LEFT JOIN Users u ON u.customer_id = c.id
                    WHERE c.id = %s""",
                (cid,),
            )
            row = cur.fetchone()
    if not row:
        return jsonify({"error": "Клієнта не знайдено"}), 404
    return jsonify(dict(row))


@customers_bp.route("", methods=["POST"])
@role_required("manager", "admin")
def create_customer():
    data = request.get_json(silent=True) or {}
    first_name = (data.get("first_name") or "").strip()
    last_name = (data.get("last_name") or "").strip()
    phone = (data.get("phone") or "").strip()
    if not first_name or not last_name or not phone:
        return jsonify({"error": "Ім'я, прізвище та телефон обов'язкові"}), 400

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """INSERT INTO Customers (first_name, last_name, phone, email,
                              date_of_birth, passport_number)
                       VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
                    (first_name, last_name, phone, data.get("email"),
                     data.get("date_of_birth"), data.get("passport_number")),
                )
                row = cur.fetchone()
                conn.commit()
        return jsonify({"id": row["id"], "message": "Клієнта створено"}), 201
    except Exception as exc:
        if "unique" in str(exc).lower():
            return jsonify({"error": "Клієнт з таким email вже існує"}), 409
        return jsonify({"error": "Помилка збереження"}), 500


@customers_bp.route("/<int:cid>", methods=["PUT"])
@role_required("manager", "admin")
def update_customer(cid):
    data = request.get_json(silent=True) or {}
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """UPDATE Customers SET first_name=%s, last_name=%s, phone=%s,
                              email=%s, date_of_birth=%s, passport_number=%s
                       WHERE id=%s RETURNING id""",
                    (data["first_name"], data["last_name"], data["phone"],
                     data.get("email"), data.get("date_of_birth"),
                     data.get("passport_number"), cid),
                )
                if not cur.fetchone():
                    return jsonify({"error": "Клієнта не знайдено"}), 404
                conn.commit()
        return jsonify({"message": "Клієнта оновлено"})
    except Exception as exc:
        if "unique" in str(exc).lower():
            return jsonify({"error": "Клієнт з таким email вже існує"}), 409
        return jsonify({"error": "Помилка збереження"}), 500


# Users (admin)

@users_bp.route("", methods=["GET"])
@role_required("admin")
def list_users():
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT u.id, u.username, u.role, u.is_active, u.created_at,
                          u.customer_id,
                          c.first_name, c.last_name
                     FROM Users u
                     LEFT JOIN Customers c ON c.id = u.customer_id
                    ORDER BY u.id"""
            )
            rows = cur.fetchall()
    return jsonify([dict(r) for r in rows])


@users_bp.route("/<int:uid>", methods=["PUT"])
@role_required("admin")
def update_user(uid):
    data = request.get_json(silent=True) or {}
    role = data.get("role")
    is_active = data.get("is_active")

    if role and role not in ("customer", "manager", "admin"):
        return jsonify({"error": "Невірна роль"}), 400

    if uid == session["user_id"] and is_active is False:
        return jsonify({"error": "Неможливо деактивувати свій акаунт"}), 400

    fields = []
    params = []
    if role is not None:
        fields.append("role = %s")
        params.append(role)
    if is_active is not None:
        fields.append("is_active = %s")
        params.append(is_active)

    if not fields:
        return jsonify({"error": "Немає даних для оновлення"}), 400

    params.append(uid)
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    f"UPDATE Users SET {', '.join(fields)} WHERE id = %s RETURNING id",
                    params,
                )
                if not cur.fetchone():
                    return jsonify({"error": "Користувача не знайдено"}), 404
                conn.commit()
        return jsonify({"message": "Користувача оновлено"})
    except Exception as exc:
        msg = str(exc)
        if "check" in msg.lower():
            return jsonify({"error": "Роль customer потребує прив'язаного клієнта"}), 400
        return jsonify({"error": "Помилка збереження"}), 500
