"""Reports API (manager, admin)."""

from flask import Blueprint, jsonify, request

from auth import role_required
from db.db import get_conn

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


@reports_bp.route("/summary", methods=["GET"])
@role_required("manager", "admin")
def summary():
    date_from = request.args.get("date_from")
    date_to = request.args.get("date_to")

    date_clause = ""
    params_dates = []
    if date_from:
        date_clause += " AND b.created_at >= %s"
        params_dates.append(date_from)
    if date_to:
        date_clause += " AND b.created_at <= %s::date + 1"
        params_dates.append(date_to)

    with get_conn() as conn:
        with conn.cursor() as cur:
            # Bookings by status
            cur.execute(
                f"""SELECT b.status, COUNT(*) AS count
                      FROM Bookings b
                     WHERE 1=1 {date_clause}
                     GROUP BY b.status ORDER BY b.status""",
                params_dates,
            )
            by_status = cur.fetchall()

            # Total revenue
            cur.execute(
                f"""SELECT COALESCE(SUM(p.amount), 0) AS total_revenue
                      FROM Payments p
                      JOIN Bookings b ON b.id = p.booking_id
                     WHERE 1=1 {date_clause}""",
                params_dates,
            )
            revenue = cur.fetchone()

            # Top destinations
            cur.execute(
                f"""SELECT d.country || ', ' || d.city AS destination, COUNT(DISTINCT b.id) AS bookings_count
                      FROM Bookings b
                      JOIN BookingItems bi ON bi.booking_id = b.id
                      JOIN Services s ON s.id = bi.service_id
                      JOIN Destinations d ON d.id = s.destination_id
                     WHERE 1=1 {date_clause}
                     GROUP BY d.id, d.country, d.city
                     ORDER BY bookings_count DESC LIMIT 5""",
                params_dates,
            )
            top_dest = cur.fetchall()

            # Top services
            cur.execute(
                f"""SELECT s.name, s.service_type, COUNT(bi.id) AS bookings_count,
                           SUM(bi.item_price) AS total_amount
                      FROM BookingItems bi
                      JOIN Services s ON s.id = bi.service_id
                      JOIN Bookings b ON b.id = bi.booking_id
                     WHERE 1=1 {date_clause}
                     GROUP BY s.id, s.name, s.service_type
                     ORDER BY bookings_count DESC LIMIT 5""",
                params_dates,
            )
            top_services = cur.fetchall()

    return jsonify({
        "by_status": [dict(r) for r in by_status],
        "total_revenue": float(revenue["total_revenue"]),
        "top_destinations": [dict(r) for r in top_dest],
        "top_services": [dict(r) for r in top_services],
    })
