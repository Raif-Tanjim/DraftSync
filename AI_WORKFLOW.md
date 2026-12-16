# AI & Engineering Workflow — DraftSync

This document outlines the iterative engineering workflow used to build, test, and harden DraftSync.

---

## 1. Incremental Vertical Slices
1. **Core Schema & Auth Foundation:** Defined the normalized Prisma schema (`User`, `Document`, `DocumentShare`, `DocumentVersion`, `DocumentComment`), idempotent seeding (`lib/seed-data.ts`), and `httpOnly` cookie-based account switching (`lib/auth.ts`).
2. **Strict API Layer & Validation:** Implemented Zod request schemas (`lib/validation.ts`) and server-side RBAC (`lib/permissions.ts`) across all document, sharing, versioning, comment, and import endpoints.
3. **Interactive Surfaces:** Built the Linear/Outline-inspired Dashboard (`components/DashboardClient.tsx`) with collapsible workspace navigation, templates, search, and Trash/Restore, paired with the Tiptap editor (`components/DocumentEditorClient.tsx`) featuring slash commands, floating `BubbleMenu`, live presence, and a tabbed right sidebar.
4. **Non-Destructive Writing Assistance:** Replaced destructive whole-document rewrites with a ProseMirror `appendTransaction` plugin (`lib/tiptap-autocorrect.ts`) backed by `Typo("en_US")` (`public/dictionaries/en_US/`) and contextual grammar rules (`lib/autocorrect.ts`).
5. **Multi-Format Document Pipeline:** Extended import (`mammoth`, `unpdf`, `tesseract.js`) and export (`turndown`, `docx`, `@media print`) to handle `.txt`, `.md`, `.docx`, `.pdf`, and OCR images cleanly.
6. **Production Deployment Prep:** Configured PostgreSQL (`prisma/schema.prisma`), `postinstall` Prisma generation (`package.json`), and generated `supabase_schema.sql` for zero-friction Supabase provisioning.

---

## 2. Verification Discipline
- **Automated Unit & API Tests (`tests/documents.test.ts`):** Every feature addition was paired with deterministic Vitest tests covering persistence, RBAC (`403`), optimistic concurrency, dynamic user creation (`409`), inline email sharing, file import validation (`400`), `.docx` generation, and grammar/typo correction.
- **Static & Build Gates:** Verified `npx prisma generate`, `npm test`, `npm run lint`, and `npm run build` after each milestone.
