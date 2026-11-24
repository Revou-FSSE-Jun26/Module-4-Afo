"""Shared pytest fixtures for the test suite.

Provides the Flask application, built via the app factory's "testing"
config (`app/config.py`'s `TestingConfig`, which reads `TEST_DATABASE_URL`),
and a per-test database session wrapped in a transaction that is rolled
back once the test finishes.

This keeps tests "fast and isolated from the web layer" per design.md's
Testing Strategy -> Property-based tests: property-based and unit tests
call service functions directly against the `session` fixture below
instead of going through HTTP, and nothing a test writes is ever persisted
beyond that single test.
"""

from dotenv import load_dotenv

load_dotenv()

import pytest
from sqlalchemy import event

from app import create_app
from app.extensions import db


@pytest.fixture(scope="session")
def app():
    """The Flask app for the whole test session, built with the testing config."""
    flask_app = create_app("testing")

    ctx = flask_app.app_context()
    ctx.push()

    db.create_all()

    yield flask_app

    db.drop_all()
    ctx.pop()


@pytest.fixture
def session(app):
    """A SQLAlchemy session scoped to a single test, rolled back afterward.

    Each of the app's engines is swapped for a connection with a
    transaction already open, so every query made through `db.session`
    (directly, or indirectly via a service function called by the test)
    runs against that connection. A SAVEPOINT is opened on top of it and
    restarted whenever application code calls `db.session.commit()`, so
    nothing survives past the outer `transaction.rollback()` below.
    """
    original_engines = dict(db.engines)
    connections = {}
    transactions = {}

    for bind_key, engine in original_engines.items():
        connection = engine.connect()
        transactions[bind_key] = connection.begin()
        connections[bind_key] = connection
        db.engines[bind_key] = connection

    db.session.remove()
    db.session.begin_nested()

    def _restart_savepoint(sess, trans):
        if trans.nested and not trans._parent.nested:
            sess.expire_all()
            sess.begin_nested()

    event.listen(db.session, "after_transaction_end", _restart_savepoint)

    yield db.session

    event.remove(db.session, "after_transaction_end", _restart_savepoint)
    db.session.remove()

    for transaction in transactions.values():
        transaction.rollback()
    for connection in connections.values():
        connection.close()
    for bind_key, engine in original_engines.items():
        db.engines[bind_key] = engine
