"""Reviews API."""

from flask import Blueprint, jsonify, request, session

from auth import login_required
from db.db import get_conn

reviews_bp = Blueprint("reviews", __name__, url_prefix="/api/services")


@reviews_bp.route("/<int:service_id>/reviews", methods=["GET"])
def list_reviews(service_id):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """SELECT r.id, r.rating, r.comment, r.created_at,
                          c.first_name || ' ' || c.last_name AS author
                     FROM Reviews r
                     JOIN Customers c ON c.id = r.customer_id
                    WHERE r.service_id = %s
                    ORDER BY r.created_at DESC""",
                (service_id,),
            )
            rows = cur.fetchall()
    return jsonify([dict(r) for r in rows])


@reviews_bp.route("/<int:service_id>/reviews", methods=["POST"])
@login_required
def create_review(service_id):
    customer_id = session.get("customer_id")
    if not customer_id:
        return jsonify({"error": "Лише клієнти можуть залишати відгуки"}), 403

    data = request.get_json(silent=True) or {}
    rating = data.get("rating")
    comment = data.get("comment", "")

    if not rating or int(rating) < 1 or int(rating) > 5:
        return jsonify({"error": "Оцінка має бути від 1 до 5"}), 400

    try:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """INSERT INTO Reviews (customer_id, service_id, rating, comment)
                       VALUES (%s, %s, %s, %s) RETURNING id""",
                    (customer_id, service_id, int(rating), comment),
                )
                row = cur.fetchone()
                conn.commit()
        return jsonify({"message": "Відгук додано", "id": row["id"]}), 201
    except Exception as exc:
        msg = str(exc)
        if "відгук можливий" in msg.lower():
            return jsonify({"error": msg}), 400
        if "unique" in msg.lower():
            return jsonify({"error": "Ви вже залишали відгук для цієї послуги"}), 409
        return jsonify({"error": "Помилка збереження відгуку"}), 500
