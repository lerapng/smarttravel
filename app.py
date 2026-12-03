"""SmartTravel Flask application."""

import os
from datetime import date, datetime

from dotenv import load_dotenv
from flask import Flask, jsonify, send_from_directory
from flask.json.provider import DefaultJSONProvider

load_dotenv()


class ISOJSONProvider(DefaultJSONProvider):
    """Serialize dates as ISO 8601 for frontend date formatting."""

    def default(self, obj):
        if isinstance(obj, datetime):
            return obj.isoformat()
        if isinstance(obj, date):
            return obj.isoformat()
        return super().default(obj)


def create_app():
    app = Flask(__name__, static_folder="static", static_url_path="/static")
    app.json_provider_class = ISOJSONProvider
    app.json = app.json_provider_class(app)
    app.config["SECRET_KEY"] = os.environ["SECRET_KEY"]
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

    from db.db import init_pool, close_pool
    with app.app_context():
        init_pool()

    import atexit
    atexit.register(close_pool)

    from auth import auth_bp
    from routes.services import services_bp
    from routes.directories import destinations_bp, providers_bp
    from routes.bookings import bookings_bp
    from routes.reviews import reviews_bp
    from routes.reports import reports_bp
    from routes.admin import customers_bp, users_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(services_bp)
    app.register_blueprint(destinations_bp)
    app.register_blueprint(providers_bp)
    app.register_blueprint(bookings_bp)
    app.register_blueprint(reviews_bp)
    app.register_blueprint(reports_bp)
    app.register_blueprint(customers_bp)
    app.register_blueprint(users_bp)

    @app.route("/")
    def index():
        return send_from_directory("static", "index.html")

    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "Ресурс не знайдено"}), 404

    @app.errorhandler(500)
    def internal_error(e):
        return jsonify({"error": "Внутрішня помилка сервера"}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
