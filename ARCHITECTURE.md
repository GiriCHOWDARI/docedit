# Architecture Note

## Priorities, in order

1. **A genuinely usable editing experience** — this is the thing a reviewer will actually click around in, so it got the most polish: a real toolbar, autosave with visible status, a clean owned/shared distinction.
2. **Correct access logic** — sharing is simple but the enforcement is real: access checks happen server-side on every document read/write, not just hidden in the UI. This is covered by an automated test (see below).
3. **File upload that's genuinely useful**, not a token checkbox — uploaded Markdown is parsed into real formatting (headings, lists), not dumped as one plain-text blob.
4. **One stretch feature done properly** (Markdown export) over several done shallowly.

## Stack choices and why

- **FastAPI + SQLAlchemy + SQLite**: fast to stand up, zero paid dependencies, and SQLite is explicitly endorsed by the brief for this scope. SQLAlchemy models are simple enough that swapping to Postgres later is a one-line connection-string change.
- **React + Tiptap**: Tiptap is a maintained wrapper around ProseMirror and gives bold/italic/underline/headings/lists out of the box, rather than hand-rolling `contenteditable` and formatting state. Document content is stored as Tiptap's own JSON schema, which keeps formatting structure intact (as opposed to storing raw HTML and re-parsing it).
- **Tailwind**: fastest way to get a clean, cohesive UI in the time available.
- **Mock auth via a header (`X-User-Email`)**: the brief explicitly allows seeded accounts or mocked auth "if that keeps the scope reasonable." A real login flow would have eaten 1–2 hours that went into the editing experience and access logic instead. Despite being mocked, the server still *enforces* access per-user — it isn't just a frontend label.

## The sharing/access model

- Every document has exactly one owner.
- The owner can grant read/write access to another seeded user by email.
- Anyone with access (owner or shared-with) can edit content — this mirrors how most lightweight shared-doc tools actually behave (Google Docs' default "editor" permission, not "viewer").
- Only the owner can rename, delete, or manage who has access — this prevents a shared editor from locking out the owner or renaming things other people depend on.
- Access is enforced in the backend on every request (`get_accessible_doc` checks owner-or-shared before returning anything), not just hidden in the frontend — a user who isn't shared a document gets a real 403 from the API even if they guess the document ID.

## What I deliberately cut, and why

| Cut | Reasoning |
|---|---|
| Real password auth | Explicitly allowed to mock; the time was worth more spent on editing UX and access logic, which are the things actually being evaluated. |
| Real-time collaboration | Listed as optional stretch. It's a genuinely hard problem (conflict resolution, presence, websockets) that would have consumed the entire remaining time budget for one feature, at the cost of core editing/sharing polish. Skipped entirely rather than built half-working. |
| Comments / suggestion mode, version history, granular roles beyond owner/shared | Same reasoning — these are each their own substantial feature (version history alone needs a storage/diffing model), and the brief is explicit that spreading effort thin across several stretch items is worse than doing one well. Instead, the single "export" stretch area was built out properly: Markdown *and* PDF, both carrying over headings, inline formatting, and both list types, rather than left as two separate half-considered asks. |
| Bullet-style glyphs (circle/square) in PDF export | The live editor supports disc/circle/square bullets (CSS `list-style-type`). reportlab's base-14 fonts don't include the Unicode glyphs for circle/square, so rather than ship a PDF with tofu boxes, every bullet style renders as the standard bullet in the PDF specifically — a narrow, stated cut, not a silent gap. |

`.docx` upload parsing, listed as a cut in an earlier revision of this document, was added in a later round once the user clarified it was the file format real users actually have, not `.md` — see `AI_WORKFLOW.md`.

## Deployment-specific persistence note

The local/dev backend (this repo, `backend/`) uses SQLite as documented above and in the README. The live Zoho Catalyst deployment uses a separate copy of the backend that persists to **Catalyst Data Store** instead: AppSail's managed-runtime containers don't guarantee a persistent local disk, so a local SQLite file there gets silently wiped on redeploy, autoscale, or an idle-instance recycle. This was confirmed empirically against the running deployment, not assumed. The API contract and all access-control logic are identical between the two; only the storage layer differs by environment, which is a normal, deliberate split rather than scope creep.

## `.docx` import and PDF export (added in a later round)

- **`.docx` import**: parsed with `python-docx`. Headings are detected by Word's own style name (`Heading 1`–`3`). Bold/italic/underline are carried per text run, not per paragraph, so a paragraph that mixes styled and plain text round-trips correctly. Lists are detected primarily by Word's named list styles (`List Bullet`, `List Number`), with a fallback to checking the paragraph's raw XML for a direct `w:numPr` element (for ribbon-typed lists under a generic style) — needed because python-docx's own named list styles don't set that XML element directly; the numbering is inherited from the style definition instead, not inline, which was a real bug this round (see below). Tables and images are not carried over — out of scope for this app's document model, same limitation the Markdown importer already had.
- **PDF export**: rendered with reportlab, reusing the same Tiptap JSON the editor already produces (no separate "document model" to keep in sync). Ordered-list style (decimal/alpha/roman) passes straight through to reportlab's own `bulletType`, because Tiptap's `orderedList` node already uses the same `type` vocabulary (`"1"/"a"/"A"/"i"/"I"`) as the standard HTML `<ol type="...">` attribute — no translation layer needed between the two.
- **List-style picker**: added a small caret next to the bullet/numbered list toolbar buttons. Ordered lists use Tiptap's built-in `type` attribute (free — no custom extension). Bullet lists needed a small custom extension (`bulletStyle`, rendered as inline `list-style-type` CSS) since Tiptap's bulletList node has no built-in style variant.

## What I'd build next with another 2–4 hours

1. Debounced conflict detection — if the same doc is open in two tabs, warn before an autosave overwrites the other tab's unseen changes (currently last-write-wins).
2. A simple "last edited by" attribution line, since multiple people can now edit one document.
3. Embed a Unicode-capable font in the PDF exporter so bullet-style variants (circle/square) render correctly there too, not just in the live editor.
4. Replacing the mock-auth header with real sessions/JWT if this were to go further than a demo.
