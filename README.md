# DraftSync

A lightweight, Linear/Outline-inspired collaborative document editor built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Prisma (SQLite locally / PostgreSQL-ready)**, and **Tiptap**.

---

## Architecture Overview

- **Frontend (`app/`, `components/`):**
  - **Persistent Top Navbar (`components/TopNavbar.tsx`):** Displays the app brand and an interactive **User Switcher** backed by an `httpOnly` cookie (`ajaia_user_id`).
  - **Dashboard (`app/page.tsx`, `components/DashboardClient.tsx`):** Provides one-click templates (*Blank Document*, *Meeting Notes*, *Project Spec*), drag-and-drop & button file import, instant client-side search, and clear separation between **Owned by Me** and **Shared with Me**.
  - **Rich-Text Editor (`app/docs/[id]/page.tsx`, `components/DocumentEditorClient.tsx`):** Tiptap-powered editor with formatting toolbar, `/` slash command popup, inline `.txt`/`.md` insertion at cursor, 900ms debounced auto-save with optimistic concurrency (`409 Conflict` resolution), Markdown export (`turndown`), version history drawer (`components/HistoryDrawer.tsx`), sharing modal (`components/ShareModal.tsx`), and a live Outline & Stats sidebar.
- **Backend (`app/api/`, `lib/`):**
  - **Strict Server-Side Authorization (`lib/permissions.ts`):** Every `/api/documents` route verifies ownership or `DocumentShare` role (`OWNER`, `EDITOR`, `VIEWER`) on the server before reading or mutating data.
  - **Validation (`lib/validation.ts`):** Zod schemas validate all JSON payloads.
  - **Database (`prisma/schema.prisma`, `prisma/seed.ts`, `lib/seed-data.ts`):** SQLite (`file:./dev.db`) for zero-setup local development (with PostgreSQL compatibility for cloud deployments), `User`, `Document`, `DocumentShare`, and `DocumentVersion` models, plus an idempotent seed script and automatic fallback seeding when `User` is empty.

---

## Supported File Formats & Auto-Correct

- **Supported file types: `.txt`, `.md`, `.docx`, `.pdf` & images with text (`.png`, `.jpg`, `.jpeg`, `.webp` via OCR) — Max size: 5 MB**
- **Markdown (`.md`)**: Parsed via `marked` with raw `<script>` tags escaped and unsafe inline handlers stripped.
- **Plain Text (`.txt`)**: Wraps each line in `<p>` tags with HTML entities escaped.
- **Word (`.docx`)**: Converted via `mammoth` into sanitized HTML preserving headings, lists, bold, and italic formatting.
- **PDF (`.pdf`)**: Text extracted via `unpdf` into structured headings and paragraphs (returns a helpful `400` if the PDF has no embedded text, suggesting image OCR).
- **Images (`.png`, `.jpg`, `.jpeg`, `.webp`)**: Scanned locally via `tesseract.js` (`eng`) OCR into an editable document with a `🖼️` icon (returns `400` if no readable text is detected).
- **Export (`.md`, `.docx`, `.pdf`):** The **Save As / Export** menu in the editor header exports to GitHub-flavored Markdown (`turndown`), formatted Microsoft Word (`.docx` via `docx`), or clean print-ready PDF (`@media print` + `window.print()`).
- **Dynamic Team Members:** Add new team accounts directly from the Top Navbar **User Switcher** (`+ Add Team Member`) or invite brand-new emails inline from the **Share Modal** (`POST /api/users`, `POST /api/documents/[id]/share`).
- **Non-Destructive Auto-Correct (`Auto-Correct: ON / OFF`):** A ProseMirror `handleTextInput` plugin (`lib/tiptap-autocorrect.ts`) fixes common typos/contractions (`teh`→`the`, `recieve`→`receive`, `dont`→`don't`, `i`→`I`, etc.), capitalizes new sentences, and collapses double spaces in place—preserving all headings, lists, and inline marks—persisted in `localStorage`.

---

## Seeded Team Accounts

| Name | Email | Role / Title |
| :--- | :--- | :--- |
| **Alice Chen** | `alice@ajaia.internal` | Product Lead (Default active user) |
| **Bob Rivera** | `bob@ajaia.internal` | AI Engineer |
| **Priya Nair** | `charlie@ajaia.internal` | Solutions Architect |

Starter documents seeded on an empty database:
1. **Q4 Enterprise AI Roadmap** (Owned by Alice, shared with Bob as `EDITOR`)
2. **HIPAA Deployment Checklist** (Owned by Alice, shared with Bob as `VIEWER`)
3. **Agent Evaluation Notes** (Owned by Bob, unshared)

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install --legacy-peer-deps
   ```

2. **Configure environment variables (zero-setup SQLite):**
   Copy `.env.example` to `.env` (already pre-configured for local SQLite):
   ```bash
   DATABASE_URL="file:./dev.db"
   ```

3. **Push schema & seed the SQLite database:**
   ```bash
   npx prisma generate
   npx prisma db push
   npx prisma db seed
   ```
   *(Note: If the `User` table is empty on first request, the app also auto-seeds on initial load.)*

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

### Switching Back to PostgreSQL for Cloud Deployments
1. In `prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`.
2. Set `DATABASE_URL` to your cloud PostgreSQL connection string.
3. Run `npx prisma generate && npx prisma db push && npx prisma db seed`.

---

## Running Tests

Automated tests are written with **Vitest** in [`tests/documents.test.ts`](tests/documents.test.ts), covering document persistence & version history, server-side authorization & sharing (`403` enforcement), and file import validation & Markdown-to-HTML conversion.

```bash
npm test
```
