# DraftSync

**DraftSync** is a clean, collaborative document editor where teams can write together, import files or scanned images, leave comments on specific lines, and export their work—all in one place.

---

## What You Can Do

### Write & Polish Faster
- **Rich-Text Editor:** Format documents with headings, bold/italic/underline text, bullet lists, interactive checklists (`[ ]`), quotes, and code blocks—or type `/` anywhere for a quick command menu.
- **Smart Auto-Correct:** Toggle **Auto-Correct** on or off in the top bar to fix spelling typos, grammar slips, and capitalization as you type without messing up your headings or lists.
- **Quick Selection Menu:** Highlight any sentence to shorten it, turn it into a checklist, or attach a comment.
- **Instant TL;DR Summary:** Generate a short summary and action-item list in the side panel, then insert it at the top of your document with one click.

### Import & Export Anything
- **Upload & Edit Files (up to 5 MB):** Drag and drop files onto the dashboard (or insert them into an open draft) to turn them into editable documents:
  - **Text & Markdown:** `.txt`, `.md`
  - **Word & PDF:** `.docx`, `.pdf`
  - **Images with Text (OCR):** `.png`, `.jpg`, `.jpeg`, `.webp` — automatically scans text from screenshots or photos so you can edit it.
- **Save As / Export:** Download any document as **Markdown (`.md`)**, **Word (`.docx`)**, or **PDF (`.pdf`)**.

### Collaborate Safely
- **See Who's Online:** View active teammate avatars at the top of the page while changes sync automatically in the background.
- **Edit Conflict Protection:** If two people edit at the exact same time, DraftSync warns you so nobody's changes get accidentally overwritten.
- **Inline Comments:** Highlight any phrase to start a comment thread right on that passage, and mark threads resolved when done.
- **Version History:** Save snapshots of your draft anytime and restore older versions in one click.
- **Role Permissions:** Control who can **Edit** or only **View** each shared document.

### Stay Organized
- **Workspace Folders:** Filter your work across **All Documents**, **Starred**, **Shared with Me**, **Templates** (*Blank*, *Meeting Notes*, *Project Spec*), and **Trash**.
- **Team Switcher:** Test multi-user collaboration right away using the pre-loaded demo accounts (**Alice Chen**, **Bob Rivera**, **Priya Nair**), or click **+ Add Team Member** to create new users anytime.

---

## Built With

- **Frontend:** Next.js, TypeScript, Tailwind CSS, Tiptap Editor
- **Database:** PostgreSQL + Prisma ORM
- **File & Text Processing:** `typo-js` (spellcheck), `mammoth` (Word), `unpdf` (PDF), `tesseract.js` (Image OCR), `docx` & `turndown` (Export)

---

## How to Run Locally

1. **Clone, install, and start the app:**
   ```bash
   git clone [https://github.com/Raif-Tanjim/draftsync.git](https://github.com/Raif-Tanjim/draftsync.git)
   cd draftsync
   npm install
   npx prisma generate
   npx prisma db push
   npm run dev


   Add your database URL:
2. **Before running npx prisma db push, create a .env file in the root folder with your PostgreSQL connection string:

      DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public"

3. **Open in browser:
Go to http://localhost:3000. Starter accounts and sample documents load automatically.
