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

from flask import Blueprint, g

from app.blueprints.notifications import service as notification_service
from app.blueprints.notifications.schema import NotificationResponseSchema
from app.extensions import token_required
from app.responses import success_response

notifications_bp = Blueprint("notifications", __name__)

notification_response_schema = NotificationResponseSchema()
notification_list_response_schema = NotificationResponseSchema(many=True)


@notifications_bp.get("/notifications")
@token_required
def list_notifications():
    """List the requesting User's own Notifications, newest first.
    ---
    get:
      summary: List my Notifications
      tags: [Notifications]
      security:
        - bearerAuth: []
      responses:
        200:
          description: List of Notifications
          content:
            application/json:
              schema:
                type: array
                items: NotificationResponseSchema
        401:
          description: Authentication required
    """
    notifications = notification_service.list_notifications(g.current_user)
    return success_response(notification_list_response_schema.dump(notifications))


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
