/**
 * Mirrors `AttachmentResponseSchema` (app/blueprints/attachments/schema.py).
 *
 * `storage_key` is intentionally never serialized by the backend, so it
 * has no place here either.
 */

export interface Attachment {
  id: string;
  card_id: string;
  uploaded_by: string;
  filename: string;
  file_size_bytes: number;
  created_at: string;
}
