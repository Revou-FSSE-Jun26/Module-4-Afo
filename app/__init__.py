"""Flask application factory.

Further blueprint registration is added in later tasks as each blueprint
is implemented.
"""

import os

from flask import Flask
from flask_cors import CORS

from app.blueprints.analytics.routes import analytics_bp
from app.blueprints.attachments.routes import attachments_bp
from app.blueprints.auth.routes import auth_bp
from app.blueprints.boards.routes import boards_bp
from app.blueprints.cards.routes import cards_bp, my_cards_bp
from app.blueprints.columns.routes import columns_bp
from app.blueprints.comments.routes import comments_bp
from app.blueprints.docs.routes import docs_bp
from app.blueprints.labels.routes import labels_bp
from app.blueprints.memberships.routes import memberships_bp
from app.blueprints.notifications.routes import notifications_bp
from app.blueprints.search.routes import search_bp
from app.blueprints.users.routes import profile_bp, users_bp
from app.config import config_by_name
from app.error_handlers import register_error_handlers
from app.extensions import db, migrate


def create_app(config_name=None):
    config_name = config_name or os.environ.get("FLASK_ENV", "development")

    app = Flask(__name__)
    app.config.from_object(config_by_name[config_name])

    db.init_app(app)
    migrate.init_app(app, db)
    CORS(app, origins=app.config["CORS_ORIGINS"], supports_credentials=True)
    register_error_handlers(app)
    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(users_bp, url_prefix="/api/users")
    app.register_blueprint(profile_bp, url_prefix="/api/users")
    app.register_blueprint(boards_bp, url_prefix="/api/boards")
    app.register_blueprint(memberships_bp, url_prefix="/api/boards")
    app.register_blueprint(columns_bp, url_prefix="/api/boards")
    app.register_blueprint(cards_bp, url_prefix="/api/boards")
    app.register_blueprint(my_cards_bp, url_prefix="/api/cards")
    app.register_blueprint(labels_bp, url_prefix="/api/boards")
    app.register_blueprint(comments_bp, url_prefix="/api/boards")
    app.register_blueprint(attachments_bp, url_prefix="/api/boards")
    app.register_blueprint(notifications_bp, url_prefix="/api")
    app.register_blueprint(search_bp, url_prefix="/api")
    app.register_blueprint(analytics_bp, url_prefix="/api/boards")
    app.register_blueprint(docs_bp, url_prefix="/api")

    # Import models so they register on db.metadata, which both normal app
    # usage (ORM queries) and Flask-Migrate's autogenerate depend on.
    with app.app_context():
        from app import models  # noqa: F401

    @app.cli.command("scan-notifications")
    def scan_notifications_command():
        """Create due/Stale Card Notifications (Requirement 17.4, 17.5).

        Intended for an external scheduler (OS cron, a platform's
        scheduled-job feature) to invoke periodically; see
        app/jobs/notification_scan.py.
        """
        from app.jobs.notification_scan import scan_due_and_stale_cards

        scan_due_and_stale_cards()

    return app
