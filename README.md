# DocEdit — Lightweight Collaborative Document Editor

A small full-stack Google-Docs-style editor: rich-text editing, file import, and document sharing between users, built with FastAPI + React.

## Stack

- **Backend:** FastAPI, SQLAlchemy, SQLite
- **Frontend:** React (Vite), Tiptap (rich-text editor), Tailwind CSS
- **Auth:** mocked — pick a seeded user from a dropdown in the top-right (no passwords; this is intentionally out of scope, see `ARCHITECTURE.md`)

## Local setup

### 1. Backend

```bash
cd backend
python -m venv venv && source venv/bin/activate   # or just use your system Python
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

This creates `backend/docedit.db` (SQLite) on first run and seeds three demo users:

| Name        | Email                   |
|-------------|-------------------------|
| Alice Chen  | alice@docedit.test      |
| Bob Martin  | bob@docedit.test        |
| Priya Nair  | priya@docedit.test      |

No passwords needed — the frontend's user switcher picks which seeded user you're "logged in" as.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env   # points the frontend at http://localhost:8000 by default
npm run dev
```

Open the printed local URL (default `http://localhost:5173`).

### 3. Run backend tests

```bash
cd backend
pytest
```

## Features

- **Create / rename / edit documents** with rich text: bold, italic, underline, headings (H1–H3), bullet lists (disc/circle/square) and numbered lists (decimal/lower-alpha/upper-alpha/lower-roman/upper-roman — pick the style from the small caret next to each list button). Autosaves ~600ms after you stop typing, with a visible "Saving… / All changes saved" indicator.
- **File upload:** import a `.txt`, `.md`, or `.docx` file as a new editable document. `.md` and `.docx` files have their headings, bold/italic/underline runs, and bullet/numbered lists parsed into real formatting, not dumped as plain text. Other file types are rejected with a clear error message (also stated here: **only `.txt`, `.md`, and `.docx` are supported**, 2MB max).
- **Sharing:** the owner can grant another seeded user access by email from the Share dialog. The sidebar clearly separates **Owned by you** from **Shared with you**, and a shared document shows who it was shared by. Only the owner can rename, delete, or manage sharing; anyone with access can edit the content.
- **Persistence:** everything is stored in SQLite locally (and in Zoho Catalyst Data Store on the live deployment — see `ARCHITECTURE.md`) and survives a refresh.
- **Export to Markdown or PDF** (stretch feature): any document you can access can be exported via the "Export ▾" menu, to either a clean Markdown file or a formatted PDF (headings, bold/italic/underline, and both list types all carry over; bullet-style variants render as a plain bullet in PDF — see note below).

## What's intentionally out of scope

- Real authentication (passwords, sessions) — mocked via a user-switcher, as the assignment explicitly allows.
- Bullet-style variants (circle/square) in the **PDF export** specifically render as a plain bullet — reportlab's base-14 fonts don't include those Unicode glyphs, and shipping a tofu box in place of a bullet would be worse than a plain one. The style still shows correctly in the live editor itself.
- Real-time collaborative editing, comments, version history, granular roles — all explicitly optional stretch goals in the brief. One stretch feature area (export) was built out — Markdown and PDF — instead of spreading effort thin across several unrelated ones.

See `ARCHITECTURE.md` for the reasoning behind these cuts.
