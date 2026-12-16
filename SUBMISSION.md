# Assignment Submission — DraftSync

- **Project Name:** DraftSync (Collaborative Document Editor)
- **Candidate:** Raif Tanjim (`raief.tanjim@gmail.com`)
- **Live Product URL:** https://draft-sync-mu.vercel.app
- **GitHub Repository:** https://github.com/Raif-Tanjim/draftsync

## Included Deliverables
1. `source-code/` — Complete Next.js + TypeScript + Prisma codebase
2. `README.md` — Product overview, supported file types (5 MB max), and local setup/run instructions
3. `ARCHITECTURE.md` — Architecture overview, scope tradeoffs, and roadmap
4. `AI_WORKFLOW.md` — AI tools used, acceleration areas, rejected/changed AI outputs, and verification
5. `SUBMISSION.md` — This submission manifest and test account guide
6. `LIVE_URL.txt` — Live Vercel deployment URL (`https://draft-sync-mu.vercel.app`)
7. `WALKTHROUGH_VIDEO_URL.txt` — Link to the 3–5 minute walkthrough video

## Test Accounts (No Password Required)
Open **https://draft-sync-mu.vercel.app** and use the **Team Switcher** in the bottom-left sidebar:
- **Alice Chen** (`alice@draftsync.io`) — Document Owner
- **Bob Rivera** (`bob@draftsync.io`) — Collaborator (Editor / Viewer)
- **Priya Nair** (`priya@draftsync.io`) — Collaborator

## Scope & Completeness
- **Working End-to-End:** Rich-text editor + `/` slash commands, auto-correct, TL;DR summary, file import (`.txt`, `.md`, `.docx`, `.pdf`, OCR images up to 5 MB), export (`.md`, `.docx`, `.pdf`), Owner/Editor/Viewer sharing, inline comments, version snapshots, and Vitest tests (`npm test`).
- **Intentionally Scoped Out:** HTTP auto-save with `409` conflict detection instead of WebSocket CRDTs; seeded demo switcher instead of OAuth sign-up.
- **Next 2–4 Hours:** WebSocket/Yjs live cursors, NextAuth login, and document audit logs.
