"""Routes serving the generated OpenAPI document and a Swagger UI page.

Both routes are public (no `@token_required`), per requirements.md
Requirement 14.5: they must respond regardless of whether an
authentication token is present, missing, malformed, or expired. See
design.md "Components and Interfaces -> API documentation
(OpenAPI/Swagger)".

`app.openapi`'s module-level `spec` is built by inspecting
`current_app.view_functions`/`url_map` (via
`apispec_webframeworks.flask.FlaskPlugin`), which only contains every
route once `create_app()` has registered all blueprints. Both of these
view functions are only ever invoked while handling a request -- i.e.
with an app context already pushed, after the app factory that handled
that request finished registering every blueprint -- so `app.openapi` is
imported lazily inside each view body rather than at module load time
(when `app/__init__.py` imports this module, before any blueprint,
including this one, has been registered). Python caches the module after
its first import, so `spec` is only actually built once per process.
"""

from flask import Blueprint, jsonify

from app.responses import success_response

docs_bp = Blueprint("docs", __name__)

_SWAGGER_UI_PAGE = """<!DOCTYPE html>
<html>
  <head>
    <title>Task Management Backend API Docs</title>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      window.onload = function () {
        SwaggerUIBundle({
          url: "/api/openapi.json",
          dom_id: "#swagger-ui",
        });
      };
    </script>
  </body>
</html>
"""


@docs_bp.get("/health")
def health():
    """Public liveness check for uptime monitors and deployment verification."""
    return success_response({"status": "ok"})


@docs_bp.get("/openapi.json")
def openapi_json():
    """Return the generated OpenAPI document.

    Requirements: 14.1, 14.5
    """
    from app.openapi import spec

    return jsonify(spec.to_dict())


@docs_bp.get("/docs")
def docs_page():
    """Return a Swagger UI page rendering the OpenAPI document.

    Requirements: 14.2, 14.5
    """
    return _SWAGGER_UI_PAGE
