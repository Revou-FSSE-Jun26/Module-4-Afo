"""Application configuration classes.

Config is selected via the FLASK_ENV environment variable and loaded by the
app factory in app/__init__.py. Secrets and environment-specific values are
read from environment variables (see .env.example), never hardcoded here.
"""

import os


class Config:
    """Base configuration shared by every environment."""

    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-secret-key")
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "").split(",") if os.environ.get(
        "CORS_ORIGINS"
    ) else []


class DevelopmentConfig(Config):
    DEBUG = True
    CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(",")


class TestingConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "TEST_DATABASE_URL", Config.SQLALCHEMY_DATABASE_URI
    )


class ProductionConfig(Config):
    DEBUG = False
    # Serverless invocations open fresh connections constantly; pre-ping
    # avoids handing out one that Supabase's pooler has since recycled,
    # and a small pool size keeps us well under the pooler's own limit.
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True, "pool_size": 5, "max_overflow": 0}


config_by_name = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}
