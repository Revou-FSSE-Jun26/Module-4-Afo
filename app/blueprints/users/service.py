"""Auth_Service: registration, login, and password change
(Requirements 1, 2, 15).

See design.md "`users` blueprint — Auth_Service" and requirements.md
Requirement 1 (User Registration), Requirement 2 (User Authentication),
and Requirement 15 (Password Change).

`User.email` is a Postgres `CITEXT` column (see
`migrations/versions/8e1c8f0c683f_create_users_table.py`), so a plain
equality comparison on `email` is already case-insensitive at the
database level — no `func.lower()`/`ilike` needed for R1.2/R2.1.
"""

from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from app.exceptions import (
    AuthenticationFailedException,
    EmailAlreadyRegisteredException,
    IncorrectPasswordException,
)
from app.extensions import db, generate_token
from app.models.user import User


def register_user(data):
    """Create a User from a `RegisterSchema`-validated dict.

    Raises `EmailAlreadyRegisteredException` if `data["email"]` matches
    an existing User under case-insensitive comparison (R1.2). Otherwise
    hashes `data["password"]` (never persisted/returned in plaintext)
    and creates the User (R1.1, R1.4).

    The upfront check is racy: two concurrent registrations for the same
    address can both pass it before either commits. The unique index on
    `email` catches that at commit time as an `IntegrityError`, which is
    mapped to the same exception instead of surfacing as a 500.
    """
    existing = db.session.query(User).filter(User.email == data["email"]).first()
    if existing is not None:
        raise EmailAlreadyRegisteredException()

    user = User(
        email=data["email"],
        password_hash=generate_password_hash(data["password"]),
        name=data["name"],
    )
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise EmailAlreadyRegisteredException()
    return user


def login_user(data):
    """Authenticate a `LoginSchema`-validated dict and issue a token.

    Raises `AuthenticationFailedException` uniformly whether `data["email"]`
    matches no User or `data["password"]` is wrong for the matched User,
    never revealing which (R2.4). On success returns a `(user, token)` pair
    where `token` is issued by `generate_token` (R2.1, R2.2).
    """
    user = db.session.query(User).filter(User.email == data["email"]).first()
    if user is None or not check_password_hash(user.password_hash, data["password"]):
        raise AuthenticationFailedException()

    token = generate_token(user.id)
    return user, token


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
