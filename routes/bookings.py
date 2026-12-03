"""Bookings, BookingItems, Payments API."""

from flask import Blueprint, jsonify, request, session

from auth import login_required, role_required
from db.db import get_conn

bookings_bp = Blueprint("bookings", __name__, url_prefix="/api/bookings")


def _is_manager_or_admin():
    return session.get("user_role") in ("manager", "admin")


@bookings_bp.route("", methods=["GET"])
@login_required
def list_bookings():
    role = session["user_role"]
    customer_id = session.get("customer_id")
    status_filter = request.args.get("status")
    cust_filter = request.args.get("customer_id", type=int)

    sql = """
        SELECT b.id, b.status, b.total_price, b.comment, b.created_at, b.updated_at,
               c.first_name || ' ' || c.last_name AS customer_name,
               b.customer_id
          FROM Bookings b
          JOIN Customers c ON c.id = b.customer_id
         WHERE 1=1
    """
    params = []

    if role == "customer":
        sql += " AND b.customer_id = %s"
        params.append(customer_id)
    elif cust_filter:
        sql += " AND b.customer_id = %s"
        params.append(cust_filter)

    if status_filter:
        sql += " AND b.status = %s"
        params.append(status_filter)

    sql += " ORDER BY b.created_at DESC"

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()
    return jsonify([dict(r) for r in rows])


@bookings_bp.route("/<int:booking_id>", methods=["GET"])
@login_required
def get_booking(booking_id):
    role = session["user_role"]
    customer_id = session.get("customer_id")

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT b.*, c.first_name || ' ' || c.last_name AS customer_name
                     FROM Bookings b
                     JOIN Customers c ON c.id = b.customer_id
                    WHERE b.id = %s""",
                (booking_id,),
            )
            booking = cur.fetchone()
            if not booking:
                return jsonify({"error": "Бронювання не знайдено"}), 404

            if role == "customer" and booking["customer_id"] != customer_id:
                return jsonify({"error": "Доступ заборонено"}), 403

            # Items
            cur.execute(
                """SELECT bi.*, s.name AS service_name, s.service_type,
                          d.country || ', ' || d.city AS destination
                     FROM BookingItems bi
                     JOIN Services s ON s.id = bi.service_id
                     JOIN Destinations d ON d.id = s.destination_id
                    WHERE bi.booking_id = %s""",
                (booking_id,),
            )
            items = cur.fetchall()

            # Payments
            cur.execute(
                "SELECT * FROM Payments WHERE booking_id = %s ORDER BY payment_date",
                (booking_id,),
            )
            payments = cur.fetchall()

    result = dict(booking)
    result["items"] = [dict(i) for i in items]
    result["payments"] = [dict(p) for p in payments]
    return jsonify(result)


@bookings_bp.route("", methods=["POST"])
@login_required
def create_booking():
    data = request.get_json(silent=True) or {}
    role = session["user_role"]
    user_customer_id = session.get("customer_id")

    # Customer can only book for themselves
    if role == "customer":
        customer_id = user_customer_id
    else:
        customer_id = data.get("customer_id")
        if not customer_id:
            return jsonify({"error": "Вкажіть клієнта"}), 400

    items = data.get("items", [])
    if not items:
        return jsonify({"error": "Додайте хоча б одну послугу"}), 400

    manager_id = session["user_id"] if _is_manager_or_admin() else None
    comment = data.get("comment")

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """INSERT INTO Bookings (customer_id, manager_id, comment)
                       VALUES (%s, %s, %s) RETURNING id""",
                    (customer_id, manager_id, comment),
                )
                booking_id = cur.fetchone()["id"]

                for item in items:
                    service_id = item.get("service_id")
                    persons = item.get("persons_count", 1)
                    if not service_id or persons < 1:
                        raise ValueError("Некоректні дані позиції")
                    cur.execute(
                        """INSERT INTO BookingItems (booking_id, service_id, persons_count,
                                  unit_price, item_price)
                           VALUES (%s, %s, %s, 0, 0)""",
                        (booking_id, service_id, persons),
                    )

                conn.commit()

                # Fetch created booking with total_price
                cur.execute("SELECT id, total_price, status FROM Bookings WHERE id = %s", (booking_id,))
                booking = cur.fetchone()

        return jsonify({
            "message": "Бронювання створено",
            "booking": dict(booking),
        }), 201

    except Exception as exc:
        msg = str(exc)
        # Trigger messages are already in Ukrainian
        if "недостатньо" in msg.lower() or "недоступна" in msg.lower():
            return jsonify({"error": msg}), 400
        if "некоректні" in msg.lower():
            return jsonify({"error": msg}), 400
        return jsonify({"error": "Помилка створення бронювання"}), 500


@bookings_bp.route("/<int:booking_id>", methods=["PATCH"])
@login_required
def update_booking_status(booking_id):
    data = request.get_json(silent=True) or {}
    new_status = data.get("status")
    role = session["user_role"]
    customer_id = session.get("customer_id")

    if not new_status:
        return jsonify({"error": "Вкажіть новий статус"}), 400

    if new_status == "paid":
        return jsonify({"error": "Статус 'оплачене' встановлюється автоматично"}), 400

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM Bookings WHERE id = %s", (booking_id,))
            booking = cur.fetchone()

    if not booking:
        return jsonify({"error": "Бронювання не знайдено"}), 404

    # Customer can only cancel their own bookings in certain statuses
    if role == "customer":
        if booking["customer_id"] != customer_id:
            return jsonify({"error": "Доступ заборонено"}), 403
        if new_status != "cancelled":
            return jsonify({"error": "Клієнт може лише скасувати бронювання"}), 403
        if booking["status"] not in ("new", "confirmed", "paid"):
            return jsonify({"error": f"Неможливо скасувати бронювання зі статусом '{booking['status']}'"}), 400
    elif role not in ("manager", "admin"):
        return jsonify({"error": "Недостатньо прав"}), 403

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE Bookings SET status = %s WHERE id = %s RETURNING id, status",
                    (new_status, booking_id),
                )
                updated = cur.fetchone()
                conn.commit()
        return jsonify({"message": "Статус оновлено", "booking": dict(updated)})
    except Exception as exc:
        msg = str(exc)
        if "змінити статус" in msg.lower() or "неможливо" in msg.lower():
            return jsonify({"error": msg}), 400
        return jsonify({"error": "Помилка оновлення статусу"}), 500


# ============ Payments ============

@bookings_bp.route("/<int:booking_id>/payments", methods=["GET"])
@login_required
def list_payments(booking_id):
    role = session["user_role"]
    customer_id = session.get("customer_id")

    with get_conn() as conn:
        with conn.cursor() as cur:
            # Check access
            cur.execute("SELECT customer_id FROM Bookings WHERE id = %s", (booking_id,))
            booking = cur.fetchone()
            if not booking:
                return jsonify({"error": "Бронювання не знайдено"}), 404
            if role == "customer" and booking["customer_id"] != customer_id:
                return jsonify({"error": "Доступ заборонено"}), 403

            cur.execute(
                "SELECT * FROM Payments WHERE booking_id = %s ORDER BY payment_date",
                (booking_id,),
            )
            rows = cur.fetchall()
    return jsonify([dict(r) for r in rows])


@bookings_bp.route("/<int:booking_id>/payments", methods=["POST"])
@role_required("manager", "admin")
def create_payment(booking_id):
    data = request.get_json(silent=True) or {}
    amount = data.get("amount")
    method = data.get("payment_method", "card")

    if not amount or float(amount) <= 0:
        return jsonify({"error": "Вкажіть коректну суму"}), 400
    if method not in ("card", "cash", "bank_transfer"):
        return jsonify({"error": "Невірний метод оплати"}), 400

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """INSERT INTO Payments (booking_id, amount, payment_method)
                       VALUES (%s, %s, %s) RETURNING id, amount, payment_date""",
                    (booking_id, amount, method),
                )
                payment = cur.fetchone()
                conn.commit()
        return jsonify({"message": "Платіж зараховано", "payment": dict(payment)}), 201
    except Exception as exc:
        msg = str(exc)
        if "перевищує" in msg.lower() or "не приймає" in msg.lower():
            return jsonify({"error": msg}), 400
        return jsonify({"error": "Помилка створення платежу"}), 500


# ============ Balance ============

@bookings_bp.route("/<int:booking_id>/balance", methods=["GET"])
@login_required
def booking_balance(booking_id):
    role = session["user_role"]
    customer_id = session.get("customer_id")

    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM v_booking_balance WHERE booking_id = %s",
                (booking_id,),
            )
            row = cur.fetchone()

    if not row:
        return jsonify({"error": "Бронювання не знайдено"}), 404

    # Check access for customers
    if role == "customer":
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT customer_id FROM Bookings WHERE id = %s", (booking_id,))
                b = cur.fetchone()
        if not b or b["customer_id"] != customer_id:
            return jsonify({"error": "Доступ заборонено"}), 403

    return jsonify(dict(row))
