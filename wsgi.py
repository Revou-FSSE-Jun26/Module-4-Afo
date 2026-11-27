"""Production WSGI entry point (Railway/Render start command: `gunicorn wsgi:app`).

Also picked up automatically by the `flask` CLI (e.g. `flask db upgrade`)
since Flask looks for `app.py`/`wsgi.py` in the working directory without
needing FLASK_APP set.
"""

from app import create_app

app = create_app()
