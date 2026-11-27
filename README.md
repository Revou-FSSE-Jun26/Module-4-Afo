# RevoTask

RevoTask is a Trello-like task management application: users create boards,
organize work into columns, move cards across columns via drag-and-drop,
collaborate through comments, labels and attachments, and track the cards
assigned to them. The backend is a Flask REST API; the frontend is a Next.js
application that consumes it. The project was built end-to-end through a
spec-driven, AI-assisted workflow using [Kiro](https://kiro.dev).

> **Deployment status:** the Flask API and Next.js frontend are not yet
> deployed to a public URL. Everything below currently runs locally. The
> "Live deployment" section will be filled in with the production URLs,
> Postman verification, and screenshots once deployment is done.

## Live deployment

| Service | URL | Status |
|---|---|---|
| Flask API | _pending_ | Not yet deployed (target: Railway) |
| Next.js app | _pending_ | Not yet deployed (target: Vercel) |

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
   model — were written as steering documents
   (`.kiro/specs/steering/backend.md`, `frontend.md`, `data-model.md`,
   `core.md`) and loaded as standing context for every subsequent
   generation, so Kiro's output followed the same conventions (response
   envelope shape, ordering/position strategy, component structure, etc.)
   across the whole codebase instead of drifting spec to spec.
4. **Code generation and review against guidelines.** Implementation tasks
   were executed one at a time against the relevant spec + steering
   documents. Generated code was reviewed against the steering rules before
   being accepted; deviations were corrected either by refining the prompt
   or editing the generated code directly, and the spec's `CHANGELOG.md` was
   updated whenever the fix changed a requirement, design decision, or task.
5. **Testing and documentation via Kiro CLI.** The Playwright E2E suite has
   its own spec (`.kiro/specs/playwright-test/`) covering 18 user journeys;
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
- A Playwright E2E suite covering 18 journeys across auth, boards, columns,
  cards (including drag-and-drop position persistence), labels, comments,
  attachments, membership, search, notifications, and profile/my-tasks —
  with zero `waitForTimeout` calls

## Technologies used

**Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS,
`@dnd-kit` (drag-and-drop), Playwright (E2E)

**Backend:** Flask, SQLAlchemy, Flask-Migrate, PyJWT (JWT issuing/verification),
Marshmallow (serialization/validation), apispec (OpenAPI generation),
PostgreSQL, psycopg2, python-dotenv, pytest + Hypothesis (property-based tests)

**AI tooling:** Kiro (spec and steering document generation), Kiro CLI
(test and documentation generation/refinement)

> Note: the project uses PyJWT directly rather than Flask-JWT-Extended, and
> does not currently use `react-hot-toast` or Gunicorn — see
> [`app/extensions.py`](app/extensions.py) and
> [`frontend/components/shared/BaseToast.tsx`](frontend/components/shared/BaseToast.tsx)
> for the actual implementations in place of those.

## How to run the project locally

### Backend (Flask API)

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

cp .env.example .env.local   # see note below
# edit .env.local: set NEXT_PUBLIC_API_BASE_URL to the Flask API URL above

npm run dev
```

The app runs on `http://localhost:3000` by default.

> **Known gap:** `frontend/.env.example` does not exist in this repository
> yet, and `frontend/.gitignore` currently ignores all `.env*` files without
> an exception for it. Until that's added, create `frontend/.env.local`
> directly with:
> ```
> NEXT_PUBLIC_API_BASE_URL=http://localhost:5000
> ```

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

# point at whichever stack you're testing (defaults to localhost if unset)
export E2E_BASE_URL=http://localhost:3100
export E2E_API_BASE_URL=http://localhost:5055

npx playwright test
npx playwright show-report
```

> **Known gap:** the E2E suite currently runs against locally-started
> instances (`E2E_BASE_URL` / `E2E_API_BASE_URL` default to `localhost`).
> It has not yet been run against a deployed production URL — that will
> happen once the Flask API and Next.js app are deployed.

> **Known gap:** there is no frontend unit test setup (React Testing
> Library) in `frontend/package.json` yet — `npm test` is not currently a
> valid command in `frontend/`.

## Screenshots

_Pending deployment._ This section will include a Postman screenshot
confirming all Blueprints are reachable on the public API URL, a browser
screenshot of each major page, a drag-and-drop screenshot, a notification
bell screenshot, and the Playwright HTML report screenshot, once the app is
deployed.
