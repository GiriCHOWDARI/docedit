# AI Workflow Note

## Which AI tools I used

Claude (Anthropic), used conversationally through this build — scaffolding, writing code, running the test/dev servers, and driving an automated browser check of the actual UI.

## Where AI materially sped things up

- **Boilerplate and scaffolding**: SQLAlchemy models, Pydantic schemas, FastAPI CRUD routes, and the Vite/React/Tiptap/Tailwind project setup were generated in minutes rather than assembled by hand from docs. This is mechanical work with a well-known shape, and it's where AI assistance has the highest leverage with the lowest risk.
- **The Markdown→Tiptap-JSON and Tiptap-JSON→Markdown converters**: writing a small, correct recursive serializer for a JSON tree is fiddly and easy to get subtly wrong by hand; having a first draft to review and test against was faster than writing it from scratch.
- **End-to-end verification**: rather than manually clicking through the app, I had Claude drive a headless browser (Playwright) through the real user flows — create a doc, format text, upload a file, share it, switch users, confirm the shared doc appears with correct permissions — and take screenshots at each step.

## What AI-generated output I changed or rejected

Two real bugs were caught *because* of the automated browser run, not by reading the code:

1. **Duplicate document in the sidebar.** The first version of "create document" reloaded the document list from the server *and* manually prepended the new document to local state — so a newly created doc appeared twice. This only showed up visually in a screenshot after actually creating a document in the running app. Fixed by making the server reload the single source of truth and dropping the manual prepend.
2. **Silent title-loss on autosave.** The first autosave implementation used one shared debounce timer per edit, with each new edit's payload replacing the previous pending one. Renaming a document and then immediately typing into the body silently discarded the rename — the title never reached the server, even though the UI looked fine. This only surfaced by checking the actual database content after the UI *looked* correct. Fixed by merging pending changes into one object instead of replacing them.

Both are examples of why I don't trust "the code looks right" — generated code was checked against actual runtime behavior and backend state, not just read for plausibility, and both fixes were my own debugging decisions.

## How I verified correctness, UX quality, and implementation reliability

- Backend: `pytest` covers the real access-control claim in the brief — a non-owner gets a 403 and doesn't see a document in their list until shared, and does afterward; plus upload rejecting unsupported file types.
- Full stack: a scripted browser session exercised the actual running app (not just unit tests) — created a doc, applied bold/bullet formatting, uploaded a `.md` file, shared a document, switched the logged-in user, and asserted on both UI state (owned/shared sections, disabled title for non-owners) and visual screenshots.
- I re-ran the full suite and the browser script after each bug fix to confirm the fix held rather than assuming it from the diff.

## Post-submission: fixes found while reviewing the live Catalyst deployment

After the initial build, I deployed the app to Zoho Catalyst AppSail for live review and found three more real issues this way, each confirmed against actual runtime behavior rather than by inspection:

1. **Export button gave an auth error instead of downloading.** It was a plain `<a href>` pointing straight at the API, so a raw browser navigation never carried the app's `X-User-Email` auth header. Caught by literally clicking the button and screenshotting the result. Fixed by fetching the file through the authenticated API client and triggering the download as a blob.
2. **Documents were disappearing.** AppSail's managed-runtime containers don't guarantee a persistent local disk — a redeploy, autoscale event, or idle-instance recycle starts from a fresh filesystem. I proved this empirically (created a document, confirmed it was gone minutes later with no code change), rather than assuming it from the platform's docs. Fixed by migrating the deployed backend's persistence from local SQLite to Zoho Catalyst Data Store (a managed, durable store), confirmed by creating a document, redeploying, and verifying it survived. The local/dev backend still uses SQLite as documented below — this is an environment-specific storage choice, not a rewrite of the submitted architecture.
3. **UI polish**: replaced the native `confirm()` dialog (visually inconsistent, blocks all JS while open) with a styled in-app modal; reworked the editor canvas into a centered, paper-like page instead of a full-width text box; added a per-document hover menu in the sidebar (rename/export/delete) instead of requiring a document to be open first.

All three were verified live against the deployed app with the same scripted-browser approach, not just read for plausibility.

## Round 3: `.docx` import, PDF export, list style variants

Based on further feedback that real users have `.docx` files far more often than `.md`, and that most people expect PDF as the default export format, I added `.docx` upload and PDF export (as an extension of the existing single "export" stretch feature, not a new one), plus numbered/bulleted list style variants. I also evaluated and explicitly declined further stretch additions (real-time collaboration indicators, comment/suggestion mode, version history, expanded role-based sharing) — these are each substantial features in their own right, and the brief is explicit that depth on one stretch area beats shallow coverage across several.

Three real bugs were found and fixed during this round, each caught by actually running the code rather than by inspection:

1. **`.docx` list detection silently failed at first.** The first version of the `.docx`-to-Tiptap converter checked only for a direct `w:numPr` XML element to detect bullet/numbered lists. python-docx's own named list styles (`List Bullet`, `List Number`) don't set that element directly — the numbering is inherited from the style definition, not inline — so every list paragraph came out as a plain paragraph in a local smoke test. Fixed by checking the paragraph's style name first, with the XML check kept only as a fallback for ribbon-typed lists under a generic style.
2. **PDF bullet lists rendered as "1" instead of a bullet glyph.** The first version of the PDF list renderer passed `start="1"` to reportlab's `ListFlowable` unconditionally, intending it as the ordered-list start number — but reportlab also uses `start` to override the bullet *glyph itself* for `bulletType="bullet"` lists, so every bullet list showed a literal "1" instead of "•". Caught by rendering a real test PDF and looking at it (page raster, not just "it built without an error"), not just by checking the function returned bytes. Fixed by only passing `start` for ordered lists.
3. **Roman-numeral/alpha list styles showed as plain decimal numbers in the live editor**, even though the underlying data was correct (`type: "I"` was correctly stored and even present in the live DOM as `<ol type="I">`). The project's own CSS had an explicit `.ProseMirror ol { list-style: decimal }` rule — needed because Tailwind's preflight reset strips list markers by default — which was unconditionally overriding the browser's native handling of the `type` attribute. Caught by inspecting the live DOM directly (`<ol type="I">` was correct) after the screenshot showed plain numbers, which narrowed it to a CSS issue rather than a data or attribute-naming issue. Fixed by adding explicit `ol[type="a"/"A"/"i"/"I"]` CSS rules mapping each type value to its `list-style-type`, rather than relying on the browser's unreliable-with-this-CSS default.

One scope cut made explicit rather than silently shipped: bullet-style variants (circle/square) render correctly in the live editor (plain CSS), but render as a standard bullet in the PDF export specifically, because reportlab's base-14 fonts don't include the Unicode glyphs for those markers and a tofu box would be worse than a plain bullet. Documented in `README.md` and `ARCHITECTURE.md` rather than left as a silent gap.

Verification for this round: a Playwright script against the live Catalyst deployment uploaded a real `.docx` file, applied a bullet-style change and a roman-numeral list-style change through the actual toolbar UI (not by injecting JSON), reloaded the page to confirm the changes persisted through Data Store, then exported both Markdown and PDF and inspected both outputs (the PDF was rasterized to an image and viewed, not just checked for a PDF file signature). The full backend test suite (5 tests, including two new ones covering `.docx` upload and both export formats end-to-end through the real API) was re-run and passing before this round's deploy.
