# Architecture Overview — DraftSync

DraftSync is a lightweight collaborative document editor built with **Next.js 16 (App Router, TypeScript)**, **Tailwind CSS**, **Prisma (PostgreSQL / Supabase)**, and **Tiptap**.

---

## System Architecture

```
Browser (Next.js App Router + React 19 + Tiptap)
  ├── / (Dashboard: Workspace sidebar, Templates, Drag-and-Drop Import, Search)
  └── /docs/[id] (Editor: Tiptap + Auto-Correct + BubbleMenu + Presence + Comments + TL;DR)
        │
        ├── POST /api/auth/switch                (Switch active user via httpOnly cookie)
        ├── GET, POST /api/users                 (List & create team members dynamically)
        ├── GET, POST /api/documents             (List owned/shared/trashed, create from template)
        ├── GET, PATCH, DELETE /api/documents/[id]
        │     ├── Strict server-side RBAC (OWNER, EDITOR, VIEWER)
        │     ├── Optimistic concurrency check (expectedUpdatedAt -> 409 Conflict)
        │     └── Soft-delete (deletedAt) + Restore + Permanent Delete
        ├── POST, DELETE /api/documents/[id]/share   (Share by userId or inline email invite)
        ├── GET, POST /api/documents/[id]/versions   (Version snapshots & 1-click restore)
        ├── GET, POST /api/documents/[id]/comments   (Text-anchored review threads)
        ├── PATCH, DELETE /api/documents/[id]/comments/[commentId]
        ├── POST /api/documents/[id]/presence        (10s TTL active viewer heartbeat)
        ├── GET /api/documents/[id]/live             (2s live content & attribution sync)
        ├── POST /api/documents/[id]/summarize       (Keyless TL;DR & Action Items extraction)
        ├── POST /api/documents/import               (.txt, .md, .docx, .pdf, image OCR <= 5 MB)
        └── POST /api/ai/assist                      (Concise rewrite & checklist conversion)
              │
              ▼
        Prisma Client (lib/prisma.ts) ──► PostgreSQL (Supabase)
```

---

## Key Design Decisions

1. **Server-Side Authorization (`lib/permissions.ts`):** Every `/api/documents/**` route resolves `getActiveUser()` from the `ajaia_user_id` `httpOnly` cookie and enforces `OWNER` / `EDITOR` / `VIEWER` permissions on the server before reading or mutating any record.
2. **Optimistic Concurrency & Live Sync:** Auto-saves (900ms debounce) send `expectedUpdatedAt`; if another collaborator saved a newer revision, the server returns `409 Conflict` with non-destructive `Reload Latest` / `Overwrite Anyway` options. While viewing, a 2s polling loop (`GET /api/documents/[id]/live`) syncs remote edits when no local keystrokes occurred in the last 1.5s.
3. **Non-Destructive As-You-Type Auto-Correct (`lib/tiptap-autocorrect.ts`, `lib/autocorrect.ts`):** A ProseMirror `appendTransaction` plugin triggers on word boundaries (`Space`, `Enter`, `.`, `,`, `!`, `?`, `;`, `:`), using a high-confidence typo/contraction map, contextual grammar rules (`go at`→`go to`, `should of`→`should have`, `a`/`an` agreement, duplicate word removal), and `Typo("en_US")` dictionary fallback—preserving all block nodes and inline marks.
4. **Multi-Format Import & Export (`lib/file-import.ts`, `lib/export-doc.ts`):**
   - **Import (up to 5 MB):** `.txt`, `.md` (`marked` + sanitization), `.docx` (`mammoth`), `.pdf` (`unpdf`), and images `.png`/`.jpg`/`.jpeg`/`.webp` (`tesseract.js` OCR).
   - **Export:** Markdown (`.md` via `turndown`), Word (`.docx` via `docx`), and print-ready PDF (`@media print` + `window.print()`).
5. **Auto-Seed Fallback (`lib/seed-data.ts`):** On first request when the `User` table is empty, `ensureSeeded()` idempotently seeds the 3 starter team accounts, 3 starter documents, initial version snapshots, and a sample review comment.
