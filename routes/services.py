"""Services API blueprint."""

from flask import Blueprint, jsonify, request

from auth import login_required, role_required
from db.db import get_conn

services_bp = Blueprint("services", __name__, url_prefix="/api/services")


@services_bp.route("", methods=["GET"])
def list_services():
    """Public: list active services with optional filters."""
    q = request.args.get("q", "").strip()
    destination_id = request.args.get("destination_id", type=int)
    service_type = request.args.get("service_type")
    price_min = request.args.get("price_min", type=float)
    price_max = request.args.get("price_max", type=float)
    date_from = request.args.get("date_from")
    date_to = request.args.get("date_to")
    sort = request.args.get("sort")  # price_asc, price_desc, date_asc, date_desc

    sql = """
        SELECT s.id, s.name, s.service_type, s.description, s.price,
               s.start_date, s.end_date, s.total_seats, s.available_seats,
               s.is_active, s.destination_id, s.provider_id,
               d.country || ', ' || d.city AS destination,
               p.name AS provider_name
          FROM Services s
          JOIN Destinations d ON d.id = s.destination_id
          JOIN Providers p ON p.id = s.provider_id
         WHERE s.is_active = TRUE AND s.available_seats > 0
    """
    params = []

    if q:
        sql += " AND (s.name ILIKE %s OR s.description ILIKE %s OR d.city ILIKE %s)"
        like = f"%{q}%"
        params.extend([like, like, like])
    if destination_id:
        sql += " AND s.destination_id = %s"
        params.append(destination_id)
    if service_type:
        sql += " AND s.service_type = %s"
        params.append(service_type)
    if price_min is not None:
        sql += " AND s.price >= %s"
        params.append(price_min)
    if price_max is not None:
        sql += " AND s.price <= %s"
        params.append(price_max)
    if date_from:
        sql += " AND s.start_date >= %s"
        params.append(date_from)
    if date_to:
        sql += " AND s.end_date <= %s"
        params.append(date_to)

    order = "s.price ASC"
    if sort == "price_desc":
        order = "s.price DESC"
    elif sort == "date_asc":
        order = "s.start_date ASC NULLS LAST"
    elif sort == "date_desc":
        order = "s.start_date DESC NULLS LAST"
    sql += f" ORDER BY {order}"

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()

    return jsonify([dict(r) for r in rows])


@services_bp.route("/<int:service_id>", methods=["GET"])
def get_service(service_id):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT s.*, d.country || ', ' || d.city AS destination,
                          p.name AS provider_name
                     FROM Services s
                     JOIN Destinations d ON d.id = s.destination_id
                     JOIN Providers p ON p.id = s.provider_id
                    WHERE s.id = %s""",
                (service_id,),
            )
            row = cur.fetchone()
    if not row:
        return jsonify({"error": "Послугу не знайдено"}), 404
    return jsonify(dict(row))


@services_bp.route("", methods=["POST"])
@role_required("admin")
def create_service():
    data = request.get_json(silent=True) or {}
    required = ["name", "service_type", "price", "total_seats", "destination_id", "provider_id"]
    for f in required:
        if not data.get(f) and data.get(f) != 0:
            return jsonify({"error": f"Поле {f} обов'язкове"}), 400

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """INSERT INTO Services (destination_id, provider_id, name, service_type,
                              description, price, start_date, end_date, total_seats, available_seats)
                       VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
                    (data["destination_id"], data["provider_id"], data["name"],
                     data["service_type"], data.get("description"),
                     data["price"], data.get("start_date"), data.get("end_date"),
                     data["total_seats"], data.get("available_seats", data["total_seats"])),
                )
                row = cur.fetchone()
                conn.commit()
        return jsonify({"id": row["id"], "message": "Послугу створено"}), 201
    except Exception as exc:
        return _handle_db_error(exc)


@services_bp.route("/<int:service_id>", methods=["PUT"])
@role_required("admin")
def update_service(service_id):
    data = request.get_json(silent=True) or {}
    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """UPDATE Services SET
                        name=%s, service_type=%s, description=%s, price=%s,
                        start_date=%s, end_date=%s, total_seats=%s,
                        available_seats=%s, destination_id=%s, provider_id=%s,
                        is_active=%s
                       WHERE id=%s RETURNING id""",
                    (data["name"], data["service_type"], data.get("description"),
                     data["price"], data.get("start_date"), data.get("end_date"),
                     data["total_seats"], data.get("available_seats", data["total_seats"]),
                     data["destination_id"], data["provider_id"],
                     data.get("is_active", True), service_id),
                )
                if not cur.fetchone():
                    return jsonify({"error": "Послугу не знайдено"}), 404
                conn.commit()
        return jsonify({"message": "Послугу оновлено"})
    except Exception as exc:
        return _handle_db_error(exc)


@services_bp.route("/<int:service_id>", methods=["DELETE"])
@role_required("admin")
def delete_service(service_id):
    with get_conn() as conn:
        with conn.cursor() as cur:
            # Check if service has bookings
            cur.execute(
                "SELECT COUNT(*) AS cnt FROM BookingItems WHERE service_id = %s",
                (service_id,),
            )
            if cur.fetchone()["cnt"] > 0:
                cur.execute(
                    "UPDATE Services SET is_active = FALSE WHERE id = %s RETURNING id",
                    (service_id,),
                )
                if not cur.fetchone():
                    return jsonify({"error": "Послугу не знайдено"}), 404
                conn.commit()
                return jsonify({"message": "Послугу деактивовано (є бронювання)"})
            else:
                cur.execute("DELETE FROM Services WHERE id = %s RETURNING id", (service_id,))
                if not cur.fetchone():
                    return jsonify({"error": "Послугу не знайдено"}), 404
                conn.commit()
                return jsonify({"message": "Послугу видалено"})


def _handle_db_error(exc):
    import psycopg.errors
    msg = str(exc)
    if isinstance(exc, (psycopg.errors.RaiseException, psycopg.errors.CheckViolation)):
        return jsonify({"error": msg}), 400
    if isinstance(exc, psycopg.errors.UniqueViolation):
        return jsonify({"error": "Запис з такими даними вже існує"}), 409
    if isinstance(exc, psycopg.errors.ForeignKeyViolation):
        return jsonify({"error": "Пов'язаний запис не знайдено"}), 400
    return jsonify({"error": "Помилка збереження даних"}), 500
