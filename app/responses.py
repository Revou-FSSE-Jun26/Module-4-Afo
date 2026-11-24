"""Response envelope helpers.

Every successful API response with a body must use `{"data": ...}` as its
envelope, per `backend.md` Section 3. Error envelopes are produced
separately by the global error handler in `app/error_handlers.py`.
"""


def success_response(data=None, status=200):
    """Wraps `data` in the standard success envelope.

    Returns a `(body, status)` tuple suitable for returning directly from
    a Flask route handler, e.g. `return success_response(card, status=201)`.
    """
    return {"data": data}, status
