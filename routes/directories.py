"""Destinations & Providers API (CRUD for admin, GET for authorized)."""

from flask import Blueprint, jsonify, request

from auth import login_required, role_required
from db.db import get_conn

destinations_bp = Blueprint("destinations", __name__, url_prefix="/api/destinations")
providers_bp = Blueprint("providers", __name__, url_prefix="/api/providers")


# ============ Destinations ============

@destinations_bp.route("", methods=["GET"])
@login_required
def list_destinations():
    rows = []
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM Destinations ORDER BY country, city")
            rows = cur.fetchall()
    return jsonify([dict(r) for r in rows])


@destinations_bp.route("/<int:did>", methods=["GET"])
@login_required
def get_destination(did):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM Destinations WHERE id = %s", (did,))
            row = cur.fetchone()
    if not row:
        return jsonify({"error": "Напрямок не знайдено"}), 404
    return jsonify(dict(row))


@destinations_bp.route("", methods=["POST"])
@role_required("admin")
def create_destination():
    data = request.get_json(silent=True) or {}
    country = (data.get("country") or "").strip()
    city = (data.get("city") or "").strip()
    if not country or not city:
        return jsonify({"error": "Країна і місто обов'язкові"}), 400
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO Destinations (country, city, description) VALUES (%s,%s,%s) RETURNING id",
                    (country, city, data.get("description")),
                )
                row = cur.fetchone()
                conn.commit()
        return jsonify({"id": row["id"], "message": "Напрямок створено"}), 201
    except Exception as exc:
        if "unique" in str(exc).lower():
            return jsonify({"error": "Такий напрямок вже існує"}), 409
        return jsonify({"error": "Помилка збереження"}), 500


@destinations_bp.route("/<int:did>", methods=["PUT"])
@role_required("admin")
def update_destination(did):
    data = request.get_json(silent=True) or {}
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """UPDATE Destinations SET country=%s, city=%s, description=%s
                       WHERE id=%s RETURNING id""",
                    (data["country"], data["city"], data.get("description"), did),
                )
                if not cur.fetchone():
                    return jsonify({"error": "Напрямок не знайдено"}), 404
                conn.commit()
        return jsonify({"message": "Напрямок оновлено"})
    except Exception as exc:
        if "unique" in str(exc).lower():
            return jsonify({"error": "Такий напрямок вже існує"}), 409
        return jsonify({"error": "Помилка збереження"}), 500


@destinations_bp.route("/<int:did>", methods=["DELETE"])
@role_required("admin")
def delete_destination(did):
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM Destinations WHERE id=%s RETURNING id", (did,))
                if not cur.fetchone():
                    return jsonify({"error": "Напрямок не знайдено"}), 404
                conn.commit()
        return jsonify({"message": "Напрямок видалено"})
    except Exception as exc:
        if "restrict" in str(exc).lower() or "foreign" in str(exc).lower():
            return jsonify({"error": "Неможливо видалити: є пов'язані послуги"}), 409
        return jsonify({"error": "Помилка видалення"}), 500


# ============ Providers ============

@providers_bp.route("", methods=["GET"])
@login_required
def list_providers():
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM Providers ORDER BY name")
            rows = cur.fetchall()
    return jsonify([dict(r) for r in rows])


@providers_bp.route("/<int:pid>", methods=["GET"])
@login_required
def get_provider(pid):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM Providers WHERE id = %s", (pid,))
            row = cur.fetchone()
    if not row:
        return jsonify({"error": "Постачальника не знайдено"}), 404
    return jsonify(dict(row))


@providers_bp.route("", methods=["POST"])
@role_required("admin")
def create_provider():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify({"error": "Назва обов'язкова"}), 400
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """INSERT INTO Providers (name, contact_person, phone, email, is_active)
                       VALUES (%s,%s,%s,%s,%s) RETURNING id""",
                    (name, data.get("contact_person"), data.get("phone"),
                     data.get("email"), data.get("is_active", True)),
                )
                row = cur.fetchone()
                conn.commit()
        return jsonify({"id": row["id"], "message": "Постачальника створено"}), 201
    except Exception as exc:
        if "unique" in str(exc).lower():
            return jsonify({"error": "Постачальник з такою назвою вже існує"}), 409
        return jsonify({"error": "Помилка збереження"}), 500


@providers_bp.route("/<int:pid>", methods=["PUT"])
@role_required("admin")
def update_provider(pid):
    data = request.get_json(silent=True) or {}
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """UPDATE Providers SET name=%s, contact_person=%s, phone=%s,
                              email=%s, is_active=%s
                       WHERE id=%s RETURNING id""",
                    (data["name"], data.get("contact_person"), data.get("phone"),
                     data.get("email"), data.get("is_active", True), pid),
                )
                if not cur.fetchone():
                    return jsonify({"error": "Постачальника не знайдено"}), 404
                conn.commit()
        return jsonify({"message": "Постачальника оновлено"})
    except Exception as exc:
        if "unique" in str(exc).lower():
            return jsonify({"error": "Постачальник з такою назвою вже існує"}), 409
        return jsonify({"error": "Помилка збереження"}), 500


@providers_bp.route("/<int:pid>", methods=["DELETE"])
@role_required("admin")
def delete_provider(pid):
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM Providers WHERE id=%s RETURNING id", (pid,))
                if not cur.fetchone():
                    return jsonify({"error": "Постачальника не знайдено"}), 404
                conn.commit()
        return jsonify({"message": "Постачальника видалено"})
    except Exception as exc:
        if "restrict" in str(exc).lower() or "foreign" in str(exc).lower():
            return jsonify({"error": "Неможливо видалити: є пов'язані послуги"}), 409
        return jsonify({"error": "Помилка видалення"}), 500
