"""Shared Flask extension instances, plus token auth (Auth_Service, R2).

Extensions are instantiated here (unbound) and initialized against the app
in the factory (app/__init__.py), per the standard Flask application-factory
pattern. This avoids circular imports between app/__init__.py and the
blueprint/model modules that need to import `db`.

Token issuance/validation and the `@token_required` decorator live here too
(rather than in a separate `app/auth.py`) since they are only a few small
functions built directly on top of `db`/the app's `SECRET_KEY` config, and
every blueprint module that needs `@token_required` already imports this
module for `db`.

Authentication tokens are JSON Web Tokens (JWT, RFC 7519), issued and
verified with PyJWT using the HS256 algorithm and the app's `SECRET_KEY` as
the signing secret, per `backend.md` Section 4. Each token's payload carries
the registered `sub` claim (the user id) and the registered `iat`/`exp`
claims; `exp` is set to `TOKEN_MAX_AGE_SECONDS` (24 hours) after issuance,
per Requirement 2.2. Using the registered `exp` claim lets PyJWT reject an
expired token inside `jwt.decode()` itself, and lets any JWT-aware client
(e.g. the frontend) read the token's own expiry without a server round
trip, instead of requiring a second, hand-rolled expiry check or a
client-side-only expiry estimate.
"""

from datetime import datetime, timedelta, timezone
from functools import wraps

import jwt
from flask import current_app, g, request
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

from app.exceptions import AuthenticationRequiredException

db = SQLAlchemy()
migrate = Migrate()

# Token validity period, per Requirement 2.2: 24 hours (86400 seconds) from
# issuance, after which the token is treated as expired.
TOKEN_MAX_AGE_SECONDS = 86400

# JWT signing algorithm, per backend.md Section 4. HS256 (symmetric) is
# sufficient since the same backend both issues and verifies every token;
# there is no third party that needs to verify tokens with a public key.
JWT_ALGORITHM = "HS256"


def generate_token(user_id):
    """Issue a JWT encoding `user_id` as the `sub` claim, with `iat`/`exp`
    set from the current time (R2.1, R2.2).

    The returned token is a standard three-segment JWT
    (`header.payload.signature`); its payload is base64url-encoded, not
    encrypted, so it must never carry anything beyond the user id.
    """
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(seconds=TOKEN_MAX_AGE_SECONDS),
    }
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm=JWT_ALGORITHM)


def verify_token(token):
    """Decode and validate `token`, returning the encoded user id.

    Raises `AuthenticationRequiredException` if `token` is missing,
    malformed, signed with the wrong key/algorithm, or expired — i.e. its
    `exp` claim is in the past (R2.6). PyJWT enforces the `exp` check
    itself during `jwt.decode()`.
    """
    if not token:
        raise AuthenticationRequiredException()

    try:
        payload = jwt.decode(
            token, current_app.config["SECRET_KEY"], algorithms=[JWT_ALGORITHM]
        )
    except jwt.PyJWTError:
        raise AuthenticationRequiredException()

    user_id = payload.get("sub")
    if not user_id:
        raise AuthenticationRequiredException()
    return user_id


def token_required(view_func):
    """Require a valid `Authorization: Bearer <token>` header (R2.5, R2.6).

    Rejects a request with `AuthenticationRequiredException` — without
    calling `view_func` — when the header is absent, does not use the
    `Bearer` scheme, carries a missing/malformed/expired token (via
    `verify_token`), or encodes a user id with no matching User. On
    success, the authenticated `User` is loaded and exposed as
    `flask.g.current_user` before `view_func` runs.
    """

    @wraps(view_func)
    def wrapper(*args, **kwargs):
        # Imported lazily to avoid a circular import: app.models.user
        # imports `db` from this module at module load time.
        from app.models.user import User

        auth_header = request.headers.get("Authorization", "")
        scheme, _, token = auth_header.partition(" ")
        if scheme.lower() != "bearer" or not token:
            raise AuthenticationRequiredException()

        user_id = verify_token(token)

        user = db.session.get(User, user_id)
        if user is None:
            raise AuthenticationRequiredException()

        g.current_user = user
        return view_func(*args, **kwargs)

    return wrapper
