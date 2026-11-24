"""Routes for the `search` blueprint (Search_Service).

Protected (`@token_required`), per backend.md Section 4. See design.md
"`search` blueprint — Search_Service (Requirement 18)" and
requirements.md Requirement 18 (Global Search).

Registered on the app factory under the `/api` prefix (not `/api/boards`,
same reasoning as `notifications`): a search spans every Board the
requesting User belongs to, so it has no single Board path segment to
nest under, resolving to `/api/search` directly.
"""

from flask import Blueprint, g, request

from app.blueprints.search import service as search_service
from app.blueprints.search.schema import SearchQuerySchema, SearchResultSchema
from app.extensions import token_required
from app.responses import success_response

search_bp = Blueprint("search", __name__)

search_query_schema = SearchQuerySchema()
search_result_schema = SearchResultSchema()


@search_bp.get("/search")
@token_required
def search():
    """Search my Boards, Columns, Cards, and Comments.
    ---
    get:
      summary: Search my Boards, Columns, Cards, and Comments
      tags: [Search]
      security:
        - bearerAuth: []
      parameters:
        - name: q
          in: query
          required: true
          schema:
            type: string
            minLength: 1
            maxLength: 100
          description: Case-insensitive substring to match against Board/Column names, Card titles, and Comment text.
      responses:
        200:
          description: Matching Boards, Columns, Cards, and Comments, each with its containing Board (and Column/Card) context
          content:
            application/json:
              schema: SearchResultSchema
        400:
          description: Validation error (missing, empty/whitespace-only, or over-length query)
        401:
          description: Authentication required
    """
    data = search_query_schema.load(request.args)
    results = search_service.search(g.current_user, data["q"])
    return success_response(search_result_schema.dump(results))
