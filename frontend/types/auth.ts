/**
 * Mirrors `UserResponseSchema` (app/blueprints/users/schema.py). Never
 * includes `password`/`password_hash` — the backend's schema excludes them
 * from every response.
 */

export interface User {
  id: string;
  email: string;
  name: string;
}
