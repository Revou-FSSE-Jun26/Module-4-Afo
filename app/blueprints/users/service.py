"""Auth_Service: password change and profile view/update (Requirements
15, 21).

See design.md "`users` blueprint — Auth_Service" and requirements.md
Requirement 15 (Password Change) and Requirement 21 (User Profile
Management). `register_user`/`login_user` live in
`app/blueprints/auth/service.py`.

`User.email` is a Postgres `CITEXT` column (see
`migrations/versions/8e1c8f0c683f_create_users_table.py`), so a plain
equality comparison on `email` is already case-insensitive at the
database level — no `func.lower()`/`ilike` needed for R21.3.
"""

from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from app.exceptions import EmailAlreadyRegisteredException, IncorrectPasswordException
from app.extensions import db
from app.models.user import User


def change_password(user, data):
    """Changes `user`'s password to a `ChangePasswordSchema`-validated
    dict's `new_password`, after verifying `data["current_password"]`
    against the stored hash (R15.1, R15.2).

    Raises `IncorrectPasswordException` if `current_password` doesn't
    match, leaving the stored hash unchanged. Otherwise hashes and
    persists `new_password` (never stored/returned in plaintext, R15.5)
    and returns the updated `user`.
    """
    if not check_password_hash(user.password_hash, data["current_password"]):
        raise IncorrectPasswordException()

    user.password_hash = generate_password_hash(data["new_password"])
    db.session.commit()
    return user


def get_profile(user):
    """Returns `user`'s own profile (R21.1).

    A pass-through: `g.current_user` (set by `@token_required`) is
    already the full `User` row, so no query is needed.
    """
    return user


def update_profile(user, data):
    """Updates `user`'s `name` and `email` to an `UpdateProfileSchema`-
    validated dict (R21.2).

    Raises `EmailAlreadyRegisteredException` if `data["email"]` matches a
    *different* existing User's email under case-insensitive comparison
    (R21.3) — excluding `user`'s own current email, so resubmitting it
    unchanged alongside a new `name` is never a conflict. Never reads or
    writes `password_hash` (R21.5).

    The upfront check is racy the same way `auth_service.register_user`'s is: the
    unique index on `email` catches a concurrent duplicate at commit time
    as an `IntegrityError`, mapped to the same exception rather than a 500.
    """
    existing = (
        db.session.query(User)
        .filter(User.email == data["email"], User.id != user.id)
        .first()
    )
    if existing is not None:
        raise EmailAlreadyRegisteredException()

    user.name = data["name"]
    user.email = data["email"]
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise EmailAlreadyRegisteredException()
    return user
