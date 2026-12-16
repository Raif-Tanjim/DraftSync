# AI-Native Development Workflow — DraftSync

## Tools Used
- **Primary AI Engineering Partner:** Gemini (schema/API planning, edge-case debugging, deployment troubleshooting, documentation)
- **Verification & Runtime Tooling:** Vitest (`npm test`), TypeScript compiler (`tsc`), Prisma CLI, Vercel Build & Runtime Logs

## Where AI Materially Sped Up Work
- **Database & API Scaffolding:** Generated initial Prisma schema and REST API route structures in minutes.
- **File Parsers & Exporters:** Accelerated wiring `mammoth`, `unpdf`, `tesseract.js`, and `.docx`/`.md`/`.pdf` export helpers.
- **Deployment Debugging:** Diagnosed a production `PrismaClientInitializationError` caused by an unencoded `@` character in the database password (`%40`) and cross-region latency (`iad1` vs. `eu-west-1`).

## What AI-Generated Output I Changed or Rejected
- **Rejected Full-Document Auto-Correct:** Initial AI spellcheck mutated the entire HTML string and broke code blocks and headings; I rewrote it to traverse only plain text nodes inside standard paragraph blocks.
- **Replaced Local SQLite with Hosted Supabase PostgreSQL:** Switched from AI-defaulted `file:./dev.db` (which breaks on serverless hosts) to pooled PostgreSQL (`?pgbouncer=true`).
- **Replaced OAuth Boilerplate with Seeded Team Switcher:** Cut sign-up walls so reviewers can immediately switch between Alice Chen, Bob Rivera, and Priya Nair.
- **Fixed `@types/node` Version Conflict:** Upgraded `@types/node` from `^20` to `^22` to satisfy `vitest@5.1.2`.

## How I Verified Correctness & UX Quality
- Ran the automated Vitest test suite (`npm test`).
- Tested multi-user collaboration side-by-side in two browser windows (**Alice Chen** and **Bob Rivera**) to verify `VIEWER` restrictions, inline comments, version history restore, and `409` conflict alerts.
- Verified `https://draft-sync-mu.vercel.app` in a clean Incognito window.
