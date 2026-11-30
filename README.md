# RevoTask

RevoTask is a Kanban-style task management application: users create boards,
organize work into columns, move cards across columns via drag-and-drop,
collaborate through comments, labels and attachments, and track the cards
assigned to them. The backend is a Flask REST API; the frontend is a Next.js
application that consumes it. The project was built end-to-end through a
spec-driven, AI-assisted workflow using [Kiro](https://kiro.dev).

## Project brief

### User roles

Every Board has its own membership roles, stored as a `board_role` enum on
`BoardMembership` (`app/models/board_membership.py`: `owner`, `member`,
`viewer`) and enforced by the shared `require_role` hierarchy helper
(`app/authorization.py`, ranked `owner > member > viewer`):

- **Owner** — granted automatically to the User who creates a Board. Can
  rename or delete the Board, invite/remove members and change their Roles,
  and do everything a Member can. A Board always keeps at least one Owner:
  removing or demoting the sole remaining Owner is rejected.
- **Member** — can create, edit, move, and delete Columns, Cards, Labels,
  Comments, and Attachments on Boards they belong to, and view the member
  list.
- **Viewer** — read-only access to a Board's Columns, Cards, Labels,
  Comments, and Attachments; any create/update/delete request is rejected
  with a forbidden error.

### Non-functional requirements

**Security**
- Passwords are never stored in plaintext — `generate_password_hash` /
  `check_password_hash` (Werkzeug) hash and verify credentials
  (`app/blueprints/auth/service.py`).
- Authentication uses a signed JWT with a 24-hour expiry
  (`TOKEN_MAX_AGE_SECONDS = 86400`, `app/extensions.py`); PyJWT rejects the
  token once its `exp` claim has passed.
- Cross-origin requests are restricted to an explicit allow-list via the
  `CORS_ORIGINS` environment variable (`app/config.py`, `app/__init__.py`),
  not a wildcard.

**Usability**
- The frontend is mobile-first: Tailwind base classes target the mobile
  layout first, with `md:`/`lg:` prefixes layering on tablet/desktop
  adjustments (`guidelines/frontend.md` § Styling Standards > 4). The
  Dashboard and Board Detail pages stay usable down to a 390px mobile
  viewport (see Screenshots below), including a header fix so the Search
  Bar wraps to its own full-width row below `md` instead of being squeezed
  into an unusably narrow box.

## Live deployment

| Service | URL | Notes |
|---|---|---|
| Flask API | [module-4-afo.vercel.app](https://module-4-afo.vercel.app) | Deployed on Vercel (Python/Flask runtime), Singapore region |
| Next.js app | [module-4-afo-r191.vercel.app](https://module-4-afo-r191.vercel.app) | Deployed on Vercel |
| Database | Supabase (PostgreSQL) | Singapore region, migrated via `flask db upgrade` |

Quick liveness check:
```bash
curl https://module-4-afo.vercel.app/api/health
# {"data":{"status":"ok"}}
```

## AI workflow summary

RevoTask was developed using a disciplined, spec-first AI workflow built
around Kiro and the Kiro CLI rather than ad-hoc prompting:

1. **Project brief → specs.** Each major area of the system (backend API,
   frontend, and later the Playwright E2E suite and a board-detail bugfix)
   started as a written brief, which Kiro turned into a `requirements.md`
   using EARS-style acceptance criteria. Requirements were iterated with
   Kiro over several rounds — each round recorded in that spec's
   `CHANGELOG.md` with a **Changes / Reason / Impact** entry, so every
   addition (e.g. card staleness indicators, OpenAPI docs) is traceable back
   to why it was requested and what it touched downstream.
2. **Requirements → design → tasks.** From the approved requirements, Kiro
   generated a `design.md` mapping every acceptance criterion to concrete
   Flask routes or Next.js pages/components, then a `tasks.md` breaking that
   design into incremental implementation tasks, each tagged back to the
   requirement(s) it satisfies.
3. **Steering guidelines.** Cross-cutting rules that don't belong in any
   single spec — backend conventions, frontend conventions, and the data
   model — were written as steering documents, now published at the root
   (`guidelines/backend.md`, `frontend.md`, `database.md`; the remaining
   cross-cutting `core.md` stays at `.kiro/specs/steering/core.md`) and
   loaded as standing context for every subsequent generation, so Kiro's
   output followed the same conventions (response envelope shape,
   ordering/position strategy, component structure, etc.) across the whole
   codebase instead of drifting spec to spec.
4. **Code generation and review against guidelines.** Implementation tasks
   were executed one at a time against the relevant spec + steering
   documents. Generated code was reviewed against the steering rules before
   being accepted; deviations were corrected either by refining the prompt
   or editing the generated code directly, and the spec's `CHANGELOG.md` was
   updated whenever the fix changed a requirement, design decision, or task.
   A consolidated list of real violations found this way, each with the
   guideline it broke and the fix applied, is in
   [VIOLATIONS.md](VIOLATIONS.md).
5. **Testing and documentation via Kiro CLI.** The Playwright E2E suite has
   its own spec (`.kiro/specs/playwright-test/`) covering 16 user journeys;
   Kiro CLI was used to generate the initial test scaffolding per journey,
   which was then refined to remove flaky patterns (notably: no
   `waitForTimeout` anywhere in the suite, relying on Playwright's built-in
   web-first assertions instead) and to add the `data-testid` hooks the
   tests needed on the frontend. Kiro CLI was also used to draft and refine
   this README and other project documentation from the underlying specs
   and code.

## Features implemented

- JWT-based authentication (register/login) with protected routes on both
  the API (decorator-enforced) and the frontend (redirect-on-401)
- Full board and column management, including board membership roles
  (`owner` / `member` / `viewer`)
- Card creation, editing, and drag-and-drop reordering within and across
  columns, using a fractional numeric `position` column so moving a card
  never requires rewriting every other row's position
- Label management and assignment, comment creation and editing, and file
  attachments on cards
- Notification polling with an unread-count badge in the header
- Card search with a 300ms debounce (`useGlobalSearch`)
- User profile management and a "My Tasks" view of cards assigned to the
  current user
- Per-board analytics endpoint
- A Playwright E2E suite covering 16 journeys across auth, boards, columns,
  cards (including drag-and-drop position persistence), labels, comments,
  attachments, membership, search, notifications, and profile/my-tasks —
  with zero `waitForTimeout` calls, all passing against the live production
  deployment

## Technologies used

**Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS,
`@dnd-kit` (drag-and-drop), Playwright (E2E)

**Backend:** Flask, SQLAlchemy, Flask-Migrate, PyJWT (JWT issuing/verification),
Marshmallow (serialization/validation), apispec (OpenAPI generation),
PostgreSQL (hosted on Supabase), psycopg2, python-dotenv, pytest + Hypothesis
(property-based tests)

**Deployment:** Vercel (both the Flask API and the Next.js frontend, as two
separate projects from this same repo), Supabase (managed PostgreSQL)

**AI tooling:** Kiro (spec and steering document generation), Kiro CLI
(test and documentation generation/refinement)

> Note: the project uses PyJWT directly rather than Flask-JWT-Extended, and
> does not currently use `react-hot-toast` or Gunicorn — see
> [`app/extensions.py`](app/extensions.py) and
> [`frontend/components/shared/BaseToast.tsx`](frontend/components/shared/BaseToast.tsx)
> for the actual implementations in place of those. `Procfile` and the
> `gunicorn` dependency are leftovers from an earlier Railway deployment
> attempt and are unused by the current Vercel deployment.

## How to run the project locally

### Backend (Flask API)

**Prerequisite:** PostgreSQL 18+ (the schema uses `uuidv7()` as the
primary-key default).

```bash
git clone <this-repo-url>
cd RevoTask

python3 -m venv .venv
source .venv/bin/activate

pip install -r requirements.txt

cp .env.example .env
# edit .env: set SECRET_KEY, DATABASE_URL (a local Postgres database), CORS_ORIGINS

export FLASK_APP=app:create_app
flask db upgrade

flask run
```

The API listens on `http://localhost:5000` by default (adjust `CORS_ORIGINS`
in `.env` to match whatever port the frontend runs on).

### Frontend (Next.js app)

```bash
cd frontend
npm install

cp .env.example .env.local
# edit .env.local: set NEXT_PUBLIC_API_BASE_URL to the Flask API URL above

npm run dev
```

The app runs on `http://localhost:3000` by default.

## How to run the test suite

**Backend unit/integration tests (pytest):**

```bash
source .venv/bin/activate
pytest -v
```

**Playwright E2E suite:**

```bash
cd e2e
npm install
npx playwright install

# Against local dev servers (default if these are unset):
export E2E_BASE_URL=http://localhost:3100
export E2E_API_BASE_URL=http://localhost:5055

# Or against the live production deployment (playwright.config.ts detects
# a non-localhost E2E_BASE_URL and skips starting local dev servers):
export E2E_BASE_URL=https://module-4-afo-r191.vercel.app
export E2E_API_BASE_URL=https://module-4-afo.vercel.app

npx playwright test
npx playwright show-report
```

All 16 journeys currently pass against the live production URLs above; the
generated report is committed at [`e2e/playwright-report/`](e2e/playwright-report/)
(open `index.html` directly, or `npx playwright show-report e2e/playwright-report`).

> **Known gap:** there is no frontend unit test setup (React Testing
> Library) in `frontend/package.json` yet — `npm test` is not currently a
> valid command in `frontend/`.

## Screenshots

All captured live against the production URLs above (owner account
`e2e-test@example.com`), via a one-off Playwright script — not a
manually-curated demo environment.

**API liveness** (`GET /api/health` on the live Flask API):

![API health check](docs/screenshots/api-health.png)

**Auth** — Register and Login pages:

| Register | Login |
|---|---|
| ![Register page](docs/screenshots/register.png) | ![Login page](docs/screenshots/login.png) |

**Dashboard** (`/`) — a User's Boards:

![Dashboard](docs/screenshots/dashboard.png)

**Board Detail** (`/boards/[boardId]`) — columns, cards, labels, due dates, assignees:

![Board detail](docs/screenshots/board-detail.png)

**Drag-and-drop** — a Card mid-drag from "To Do" toward "In Progress":

![Drag and drop](docs/screenshots/drag-and-drop.png)

**Card detail & comments** — opening a Card and its comment thread:

![Card detail with comments](docs/screenshots/card-detail-comments.png)

**Global search** — searching across Boards/Columns/Cards/Comments:

![Search results](docs/screenshots/search-results.png)

**Notifications** — the bell's unread-count badge, and the notification panel after a Board member commented on the owner's Card:

| Bell (unread badge) | Panel |
|---|---|
| ![Notification bell](docs/screenshots/notification-bell.png) | ![Notification panel](docs/screenshots/notification-panel.png) |

**My Tasks** (`/my-tasks`) — Cards assigned to the current User, grouped by Board:

![My Tasks](docs/screenshots/my-tasks.png)

**Profile** (`/profile`) — viewing/editing the current User's name and email:

![Profile page](docs/screenshots/profile.png)

**Mobile (390px viewport)** — Dashboard and Board Detail. The header's
Search Bar now wraps to its own full-width row below `md` instead of
being squeezed into an unusably narrow box, a mobile-layout bug this
round of screenshots caught and fixed (see `AppShell.tsx`'s header).

| Mobile dashboard | Mobile board detail |
|---|---|
| ![Mobile dashboard](docs/screenshots/mobile-dashboard.png) | ![Mobile board detail](docs/screenshots/mobile-board-detail.png) |

**Playwright report** — all 16 E2E journeys passing against the live production URLs:

![Playwright HTML report](docs/screenshots/playwright-report.png)
