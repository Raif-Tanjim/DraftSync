# DraftSync

A fast, Linear/Outline-inspired collaborative rich-text document workspace built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Tiptap**, and **Prisma (PostgreSQL)**.

---

## Key Features

### Rich-Text Editing & Writing Assistance
- **Tiptap Editor:** Supports Headings (`H1`, `H2`), Bold, Italic, Underline, Bullet & Numbered Lists, Interactive Task Checklists (`[ ]`), Code Blocks, Blockquotes, and a **`/` Slash Command** menu.
- **Floating BubbleMenu:** Highlight any passage to convert it into a checklist, make it concise, or attach an inline comment.
- **Non-Destructive Auto-Correct (`Auto-Correct: ON / OFF`):** A ProseMirror `appendTransaction` plugin powered by `typo-js` (`en_US`) and contextual grammar rules (`go at` → `go to`, `should of` → `should have`, `a`/`an` agreement, duplicate word removal, sentence capitalization, and double-space collapse) that fixes typos in place without flattening headings, lists, or inline formatting. Persisted in `localStorage`.
- **TL;DR & Key Takeaways:** One-click deterministic summary and action-item extraction in the right sidebar, with **"Insert TL;DR Banner into Doc"** for owners and editors.

### Multi-Format Import & Export
- **Import (up to 5 MB):** Upload or drag-and-drop directly on the Dashboard or insert at cursor inside the editor:
  - `.txt` & `.md` (`marked` with HTML sanitization)
  - `.docx` (Word documents via `mammoth`)
  - `.pdf` (embedded text extraction via `unpdf`)
  - `.png`, `.jpg`, `.jpeg`, `.webp` (local image OCR via `tesseract.js`)
- **Save As / Export:** Download any document from the editor header as **Markdown (`.md`)**, **Word (`.docx`)**, or print-ready **PDF (`.pdf`)**.

### Collaboration, Permissions & Version Control
- **Live Presence & 2s Sync:** Overlapping viewer avatar pills with green online indicators and automatic 2-second remote content/attribution polling when idle.
- **Optimistic Concurrency Guard:** Debounced auto-save (`900ms`) checks `expectedUpdatedAt` and surfaces a non-destructive `409 Conflict` banner (*Reload Latest* / *Overwrite Anyway*) if another user edited concurrently.
- **Text-Anchored Review Comments:** Select text to highlight (`<mark>`) and anchor a comment thread; resolve, reopen, or delete threads directly from the right sidebar.
- **Version History:** Save manual snapshots and restore any previous version with 1 click.
- **Server-Side RBAC:** Every `/api/documents/**` route enforces `OWNER`, `EDITOR`, and `VIEWER` permissions (`403 Forbidden` for unauthorized reads/writes).

### Workspace & Dynamic Team Accounts
- **Workspace Views:** Collapsible sidebar with **All Documents**, **Starred**, **Shared with Me**, **Templates** (*Blank Document*, *Meeting Notes*, *Project Spec*), and **Trash** (soft-delete, restore, and permanent delete).
- **Dynamic User Switcher & Sharing:** Pre-seeded with **Alice Chen** (`alice@ajaia.internal`), **Bob Rivera** (`bob@ajaia.internal`), and **Priya Nair** (`charlie@ajaia.internal`). Add new team members anytime via **+ Add Team Member** in the Top Navbar or invite brand-new emails inline inside the **Share Modal**.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router, TypeScript) |
| **Styling** | Tailwind CSS v4, Lucide React |
| **Editor** | Tiptap (`@tiptap/react`, `StarterKit`, `TaskList`, `TaskItem`, `Highlight`, `BubbleMenu`) |
| **Spellcheck & Grammar** | `typo-js` (`en_US` dictionary) + ProseMirror `appendTransaction` |
| **Database & ORM** | Prisma + PostgreSQL (Supabase-ready; `supabase_schema.sql` included) |
| **File Import** | `marked`, `mammoth` (`.docx`), `unpdf` (`.pdf`), `tesseract.js` (OCR) |
| **File Export** | `turndown` (`.md`), `docx` (`.docx`), `@media print` (`.pdf`) |
| **Validation & Tests** | Zod, Vitest |

---

## Getting Started Locally

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Raif-Tanjim/draftsync.git
   cd draftsync
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL connection string (e.g., Supabase or local Postgres):
   ```bash
   DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public"
   ```

4. **Generate Prisma Client & push the schema:**
   ```bash
   npx prisma generate
   npx prisma db push
   ```
   *(If deploying to Supabase, you can alternatively paste `supabase_schema.sql` into the Supabase SQL Editor. The app automatically seeds the 3 starter accounts and 3 starter documents on first load if the `User` table is empty.)*

5. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

6. **Run automated tests:**
   ```bash
   npm test
   ```

---

## Project Structure

```text
├── app/
│   ├── api/
│   │   ├── ai/assist/               # Concise rewrite & checklist conversion
│   │   ├── auth/switch/             # httpOnly cookie account switcher
│   │   ├── documents/               # CRUD, import, share, versions, comments, presence, live, summarize
│   │   └── users/                   # Dynamic team member listing & creation
│   ├── docs/[id]/page.tsx           # Document editor route
│   ├── layout.tsx                   # Persistent TopNavbar & root layout
│   └── page.tsx                     # Dashboard route
├── components/
│   ├── DashboardClient.tsx          # Sidebar navigation, templates, search, import, trash
│   ├── DocumentEditorClient.tsx     # Tiptap editor, BubbleMenu, Auto-Correct toggle, Export menu
│   ├── HistoryDrawer.tsx            # Version history & 1-click restore
│   ├── IconPickerPopover.tsx        # Quick emoji icon selector
│   ├── RelativeTime.tsx             # Live 5s relative attribution timestamps
│   ├── ShareModal.tsx               # Existing member & inline email sharing
│   ├── TopNavbar.tsx                # App bar & User Switcher (+ Add Team Member)
│   └── UserAvatar.tsx               # Initials avatar badge
├── lib/
│   ├── auth.ts                      # Cookie-based active user resolution
│   ├── autocorrect.ts               # typo-js en_US dictionary & contextual grammar rules
│   ├── export-doc.ts                # .md & .docx export builders
│   ├── file-import.ts               # .txt, .md, .docx, .pdf & OCR image extractors
│   ├── permissions.ts               # Server-side OWNER / EDITOR / VIEWER RBAC
│   ├── presence.ts                  # In-memory 10s TTL active viewer tracking
│   ├── prisma.ts                    # PrismaClient singleton
│   ├── seed-data.ts                 # Idempotent starter users, docs & comments
│   ├── summarize.ts                 # Keyless TL;DR & action-item extraction
│   ├── tiptap-autocorrect.ts        # ProseMirror appendTransaction plugin
│   └── validation.ts                # Zod request schemas
├── prisma/
│   ├── schema.prisma                # PostgreSQL data model
│   └── seed.ts                      # CLI seed entrypoint
└── tests/
    └── documents.test.ts            # Vitest suite (11 tests)
```
