# System Architecture — DraftSync

## Overview
**DraftSync** is a full-stack collaborative document editor built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Tiptap**, **Prisma ORM**, and **PostgreSQL (Supabase)**. Within the 4–6 hour scope, the architecture prioritizes core editing reliability, multi-format document ingestion, role-based sharing, and safe concurrency over heavy operational infrastructure.

## High-Level Data Flow
- **Client (React + Tiptap):** Runs real-time spell/grammar auto-correct (`typo-js`), extractive TL;DR summarization, and `.md`/`.docx`/`.pdf` exports directly in the browser for zero-latency editing.
- **API Routes (`/app/api/*`):** Enforces `OWNER`/`EDITOR`/`VIEWER` roles, parses uploaded `.txt`, `.md`, `.docx`, `.pdf`, and OCR images (`mammoth`, `unpdf`, `tesseract.js`), and checks optimistic document version numbers on save.
- **Database (Supabase PostgreSQL via Prisma + PgBouncer):** Stores `User`, `Document` (with monotonic `version` integer), `DocumentCollaborator`, `Comment`, `DocumentVersion`, and `ActivePresence`.

## What Was Prioritized vs. Intentionally Deprioritized
- **Prioritized:** Rich-text fidelity, multi-format file upload (including OCR) + export, explicit role enforcement (`OWNER`/`EDITOR`/`VIEWER`), and optimistic concurrency (`409 Conflict` detection).
- **Intentionally Deprioritized:** WebSocket/Yjs CRDT infrastructure (replaced with HTTP auto-save + optimistic version conflict detection) and OAuth sign-up flows (replaced with pre-seeded demo users + instant Team Switcher so reviewers can test sharing in one click).
- **Next Steps (2–4 Hours):** Add WebSocket/Yjs live cursors, NextAuth/Supabase Auth login, and per-document audit logs.
