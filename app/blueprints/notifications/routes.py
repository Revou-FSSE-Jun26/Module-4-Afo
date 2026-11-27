"""Routes for the `notifications` blueprint (Notification_Service).

All four routes are protected (`@token_required`), per backend.md Section
4: only `POST /api/auth/register` and `POST /api/auth/login` are exempt.
See design.md "Notifications (Requirement 17)" and requirements.md
Requirement 17 (Notifications).

Registered on the app factory under the `/api` prefix (not `/api/boards`,
unlike every other blueprint since `cards`): a Notification is scoped to
its recipient User, not to a Board path segment, so these routes resolve
to `/api/notifications...` directly.
"""

from math import ceil

from flask import Blueprint, g, request

from app.blueprints.notifications import service as notification_service
from app.blueprints.notifications.schema import (
    NotificationListQuerySchema,
    NotificationResponseSchema,
)
from app.extensions import token_required
from app.responses import success_response

notifications_bp = Blueprint("notifications", __name__)

notification_response_schema = NotificationResponseSchema()
notification_list_response_schema = NotificationResponseSchema(many=True)
notification_list_query_schema = NotificationListQuerySchema()


@notifications_bp.get("/notifications")
@token_required
def list_notifications():
    """List the requesting User's own Notifications, newest first, paginated.
    ---
    get:
      summary: List my Notifications
      tags: [Notifications]
      security:
        - bearerAuth: []
      parameters:
        - name: page
          in: query
          required: false
          schema:
            type: integer
            minimum: 1
            default: 1
        - name: per_page
          in: query
          required: false
          schema:
            type: integer
            minimum: 1
            maximum: 100
            default: 20
      responses:
        200:
          description: A page of Notifications, as an object with an "items" array and a "pagination" object (page, per_page, total, total_pages)
        400:
          description: Validation error (page/per_page not a positive integer, or per_page over 100)
        401:
          description: Authentication required
    """
    query = notification_list_query_schema.load(request.args)
    items, total = notification_service.list_notifications(
        g.current_user, query["page"], query["per_page"]
    )
    total_pages = ceil(total / query["per_page"]) if total else 0
    return success_response(
        {
            "items": notification_list_response_schema.dump(items),
            "pagination": {
                "page": query["page"],
                "per_page": query["per_page"],
                "total": total,
                "total_pages": total_pages,
            },
        }
    )


@notifications_bp.get("/notifications/unread-count")
@token_required
def unread_count():
    """Get the requesting User's unread Notification count.
    ---
    get:
      summary: Get my unread Notification count
      tags: [Notifications]
      security:
        - bearerAuth: []
      responses:
        200:
          description: Unread count
        401:
          description: Authentication required
    """
    count = notification_service.unread_count(g.current_user)
    return success_response({"unread_count": count})


@notifications_bp.patch("/notifications/<uuid:notification_id>/read")
@token_required
def mark_read(notification_id):
    """Mark one of my own Notifications as read.
    ---
    patch:
      summary: Mark a Notification as read
      tags: [Notifications]
      security:
        - bearerAuth: []
      parameters:
        - name: notification_id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        200:
          description: Notification marked read
          content:
            application/json:
              schema: NotificationResponseSchema
        401:
          description: Authentication required
        404:
          description: Notification not found
    """
    notification = notification_service.mark_read(g.current_user, notification_id)
    return success_response(notification_response_schema.dump(notification))


@notifications_bp.patch("/notifications/read-all")
@token_required
def mark_all_read():
    """Mark all of my own Notifications as read.
    ---
    patch:
      summary: Mark all of my Notifications as read
      tags: [Notifications]
      security:
        - bearerAuth: []
      responses:
        204:
          description: All Notifications marked read
        401:
          description: Authentication required
    """
    notification_service.mark_all_read(g.current_user)
    return "", 204
