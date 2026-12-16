# Submission — DraftSync

- **Live Vercel URL:** [PASTE_LIVE_VERCEL_URL_HERE]
- **Loom Walkthrough Video:** [PASTE_LOOM_VIDEO_URL_HERE]

---

## Implemented Highlights

- **Collaborative Workspace & RBAC:** Multi-user team switcher (`httpOnly` cookie) with dynamic team member creation (`POST /api/users`), inline email invites (`POST /api/documents/[id]/share`), and strict `OWNER` / `EDITOR` / `VIEWER` server-side authorization.
- **Rich-Text Tiptap Editor:** Formatting toolbar, `/` slash commands, floating `BubbleMenu`, task checklists, code blocks, live collaborator presence pills, 2s live sync polling, `409 Conflict` resolution, version history with 1-click restore, and text-anchored review comments.
- **Non-Destructive Auto-Correct & Grammar (`Auto-Correct: ON / OFF`):** ProseMirror `appendTransaction` plugin with `Typo("en_US")` dictionary fallback, contextual grammar rules (`go at`→`go to`, `should of`→`should have`, `a`/`an` agreement), and sentence capitalization.
- **Multi-Format Import & Export:**
  - **Import (up to 5 MB):** `.txt`, `.md`, `.docx` (`mammoth`), `.pdf` (`unpdf`), and image OCR (`.png`, `.jpg`, `.jpeg`, `.webp` via `tesseract.js`).
  - **Export:** Markdown (`.md`), Word (`.docx`), and print-ready PDF (`.pdf`).
- **Keyless TL;DR & Key Takeaways:** Deterministic server-side extraction of summary sentences and action items with 1-click insertion into the document.

---

## Database & Deployment Setup (Supabase + Vercel)

1. Paste `supabase_schema.sql` into the **Supabase SQL Editor** and run it to create all tables, indexes, and foreign keys.
2. Set `DATABASE_URL` in **Vercel Project Environment Variables** to your Supabase PostgreSQL connection string.
3. Deploy to Vercel — `postinstall` and `build` automatically run `prisma generate`, and the app auto-seeds starter accounts and documents on first load.
