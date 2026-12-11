# Submission Contents

- `backend/` — FastAPI + SQLAlchemy + SQLite backend
  - `app/main.py` — routes, mock auth, access control
  - `app/models.py`, `app/schemas.py` — data model and API contracts
  - `app/content_utils.py` — text/Markdown/.docx → Tiptap JSON conversion (upload), and Tiptap JSON → Markdown/PDF (export)
  - `tests/test_sharing.py` — automated tests for access control and upload validation
  - `tests/test_import_export.py` — automated tests for `.docx` upload and Markdown/PDF export, through the real API
- `frontend/` — React + Vite + Tiptap + Tailwind frontend
  - `src/App.jsx` — top-level state and data flow
  - `src/components/` — Sidebar, Editor, Toolbar, ShareModal, UserSwitcher
  - `src/components/listExtensions.js` — bullet-style Tiptap extension (numbered-list styles use Tiptap's own built-in attribute)
  - `src/api.js` — typed API client
- `README.md` — setup and run instructions
- `ARCHITECTURE.md` — priorities, stack reasoning, access model, scope cuts
- `AI_WORKFLOW.md` — AI usage, what was changed/rejected, how it was verified
- `SUBMISSION.md` — this file

## What is working

- Document creation, rename, rich-text editing (bold/italic/underline/H1-H3, bullet lists with disc/circle/square styles, numbered lists with decimal/alpha/roman styles), autosave with status indicator
- `.txt`/`.md`/`.docx` file upload, parsed into real formatting (not plain-text dump)
- Sharing: owner grants access by email, clear owned-vs-shared UI, server-enforced access control
- Persistence via SQLite locally, Zoho Catalyst Data Store on the live deployment; survives refresh
- Markdown and PDF export (stretch feature)
- 5 automated backend tests; full-flow browser verification performed manually during the build, including against the live deployment after each round of changes

## What is incomplete

- No real authentication (mocked via seeded users — see ARCHITECTURE.md for why)
- No conflict handling if two people edit the same document in different tabs simultaneously (last write wins)
- Bullet-style variants (circle/square) render correctly in the live editor but as a plain bullet in PDF export specifically — see ARCHITECTURE.md for why

## What I'd build next with another 2-4 hours

See the final section of `ARCHITECTURE.md`.

## Live deployment

**Live URL:** https://docedit-app-50048821584.development.catalystappsail.in
Deployed on Zoho Catalyst AppSail (Python 3.13 managed runtime), backend + built frontend served same-origin from one service.

**Seeded test accounts** (no password — pick one from the switcher in the top-right of the app):
- `alice@docedit.test`
- `bob@docedit.test`
- `priya@docedit.test`

Note: the deployed version persists to Zoho Catalyst Data Store rather than a local SQLite file (AppSail's managed containers don't guarantee persistent local disk across restarts/redeploys — confirmed live, then fixed). The local/dev setup in README.md is unaffected and still uses SQLite. See `ARCHITECTURE.md` → "Deployment-specific persistence note".

## Video

Walkthrough video recorded, covering the main flow, what works end to end, what was deprioritized, key decisions, and how AI supported the work. Link in `VIDEO_LINK.txt` in this submission folder.
