import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory store simulating Prisma models for deterministic API route tests
interface MockUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
}

interface MockDocument {
  id: string;
  title: string;
  content: string;
  icon: string;
  starred: boolean;
  deletedAt: Date | null;
  ownerId: string;
  lastEditedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MockShare {
  id: string;
  documentId: string;
  userId: string;
  role: string;
  note: string | null;
  createdAt: Date;
}

interface MockVersion {
  id: string;
  documentId: string;
  title: string;
  content: string;
  savedById: string;
  createdAt: Date;
}

interface MockComment {
  id: string;
  documentId: string;
  authorId: string;
  body: string;
  selectedText: string | null;
  resolved: boolean;
  createdAt: Date;
}

const store = {
  activeUserId: 'user_alice',
  users: new Map<string, MockUser>(),
  documents: new Map<string, MockDocument>(),
  shares: new Map<string, MockShare>(),
  versions: new Map<string, MockVersion>(),
  comments: new Map<string, MockComment>(),
  seq: 1,
};

function resetStore() {
  store.activeUserId = 'user_alice';
  store.users.clear();
  store.documents.clear();
  store.shares.clear();
  store.versions.clear();
  store.comments.clear();
  store.seq = 1;

  const seedUsers: MockUser[] = [
    { id: 'user_alice', name: 'Alice Chen', email: 'alice@ajaia.internal', avatarColor: '#4F46E5' },
    { id: 'user_bob', name: 'Bob Rivera', email: 'bob@ajaia.internal', avatarColor: '#0D9488' },
    { id: 'user_priya', name: 'Priya Nair', email: 'charlie@ajaia.internal', avatarColor: '#D97706' },
  ];
  for (const u of seedUsers) {
    store.users.set(u.id, u);
  }
}

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'ajaia_user_id' ? { name, value: store.activeUserId } : undefined,
  }),
}));

const mammothMock = vi.fn();
vi.mock('mammoth', () => ({
  default: {
    convertToHtml: (...args: unknown[]) => mammothMock(...args),
  },
}));

const unpdfMock = vi.fn();
vi.mock('unpdf', () => ({
  extractText: (...args: unknown[]) => unpdfMock(...args),
}));

const tesseractRecognizeMock = vi.fn();
vi.mock('tesseract.js', () => ({
  recognize: (...args: unknown[]) => tesseractRecognizeMock(...args),
}));

vi.mock('@/lib/prisma', () => {
  const nextId = (prefix: string) => `${prefix}_${store.seq++}`;

  const hydrateDoc = (doc: MockDocument, include?: Record<string, unknown>) => {
    const out: Record<string, unknown> = { ...doc };
    if (include?.owner) {
      out.owner = store.users.get(doc.ownerId) ?? null;
    }
    if (include?.lastEditedBy) {
      out.lastEditedBy = doc.lastEditedById ? store.users.get(doc.lastEditedById) ?? null : null;
    }
    if (include?.shares) {
      out.shares = Array.from(store.shares.values())
        .filter((s) => s.documentId === doc.id)
        .map((s) => ({ ...s, user: store.users.get(s.userId) ?? null }));
    }
    return out;
  };

  const mockPrisma = {
    user: {
      count: async () => store.users.size,
      findUnique: async ({ where }: { where: { id?: string; email?: string } }) => {
        if (where.id) return store.users.get(where.id) ?? null;
        if (where.email) {
          return Array.from(store.users.values()).find((u) => u.email === where.email) ?? null;
        }
        return null;
      },
      findFirst: async () => Array.from(store.users.values())[0] ?? null,
      findMany: async () => Array.from(store.users.values()),
      create: async ({ data }: { data: MockUser }) => {
        store.users.set(data.id, data);
        return data;
      },
    },
    document: {
      count: async () => store.documents.size,
      create: async ({
        data,
        include,
      }: {
        data: {
          title: string;
          content: string;
          icon?: string;
          starred?: boolean;
          ownerId: string;
          lastEditedById?: string;
          versions?: { create: { title: string; content: string; savedById: string } };
        };
        include?: Record<string, unknown>;
      }) => {
        const now = new Date();
        const doc: MockDocument = {
          id: nextId('doc'),
          title: data.title,
          content: data.content,
          icon: data.icon ?? '📄',
          starred: data.starred ?? false,
          deletedAt: null,
          ownerId: data.ownerId,
          lastEditedById: data.lastEditedById ?? null,
          createdAt: now,
          updatedAt: now,
        };
        store.documents.set(doc.id, doc);

        if (data.versions?.create) {
          const ver: MockVersion = {
            id: nextId('ver'),
            documentId: doc.id,
            title: data.versions.create.title,
            content: data.versions.create.content,
            savedById: data.versions.create.savedById,
            createdAt: now,
          };
          store.versions.set(ver.id, ver);
        }

        return hydrateDoc(doc, include);
      },
      findUnique: async ({
        where,
        include,
      }: {
        where: { id: string };
        include?: Record<string, unknown>;
      }) => {
        const doc = store.documents.get(where.id);
        if (!doc) return null;
        return hydrateDoc(doc, include);
      },
      update: async ({
        where,
        data,
        include,
      }: {
        where: { id: string };
        data: {
          title?: string;
          content?: string;
          lastEditedById?: string;
          versions?: { create: { title: string; content: string; savedById: string } };
        };
        include?: Record<string, unknown>;
      }) => {
        const existing = store.documents.get(where.id);
        if (!existing) throw new Error('Not found');
        const updated: MockDocument = {
          ...existing,
          title: data.title ?? existing.title,
          content: data.content ?? existing.content,
          lastEditedById: data.lastEditedById ?? existing.lastEditedById,
          updatedAt: new Date(Date.now() + 10),
        };
        store.documents.set(updated.id, updated);

        if (data.versions?.create) {
          const ver: MockVersion = {
            id: nextId('ver'),
            documentId: updated.id,
            title: data.versions.create.title,
            content: data.versions.create.content,
            savedById: data.versions.create.savedById,
            createdAt: new Date(),
          };
          store.versions.set(ver.id, ver);
        }

        return hydrateDoc(updated, include);
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const existing = store.documents.get(where.id);
        store.documents.delete(where.id);
        return existing;
      },
    },
    documentShare: {
      upsert: async ({
        where,
        update,
        create,
      }: {
        where: { documentId_userId: { documentId: string; userId: string } };
        update: { role: string; note?: string | null };
        create: { documentId: string; userId: string; role: string; note?: string | null };
      }) => {
        const existing = Array.from(store.shares.values()).find(
          (s) =>
            s.documentId === where.documentId_userId.documentId &&
            s.userId === where.documentId_userId.userId
        );
        if (existing) {
          const next: MockShare = {
            ...existing,
            role: update.role,
            note: update.note !== undefined ? update.note : existing.note,
          };
          store.shares.set(existing.id, next);
          return { ...next, user: store.users.get(next.userId) ?? null };
        }
        const created: MockShare = {
          id: nextId('share'),
          documentId: create.documentId,
          userId: create.userId,
          role: create.role,
          note: create.note ?? null,
          createdAt: new Date(),
        };
        store.shares.set(created.id, created);
        return { ...created, user: store.users.get(created.userId) ?? null };
      },
      deleteMany: async ({ where }: { where: { documentId: string; userId: string } }) => {
        for (const [id, share] of store.shares.entries()) {
          if (share.documentId === where.documentId && share.userId === where.userId) {
            store.shares.delete(id);
          }
        }
      },
    },
    documentVersion: {
      findMany: async ({ where }: { where: { documentId: string } }) => {
        return Array.from(store.versions.values())
          .filter((v) => v.documentId === where.documentId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((v) => ({ ...v, savedBy: store.users.get(v.savedById) ?? null }));
      },
    },
    documentComment: {
      count: async () => store.comments.size,
      findMany: async ({ where }: { where: { documentId: string } }) => {
        return Array.from(store.comments.values())
          .filter((c) => c.documentId === where.documentId)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((c) => ({ ...c, author: store.users.get(c.authorId) ?? null }));
      },
      create: async ({
        data,
      }: {
        data: {
          documentId: string;
          authorId: string;
          body: string;
          selectedText?: string | null;
          resolved?: boolean;
        };
      }) => {
        const created: MockComment = {
          id: nextId('cmt'),
          documentId: data.documentId,
          authorId: data.authorId,
          body: data.body,
          selectedText: data.selectedText ?? null,
          resolved: data.resolved ?? false,
          createdAt: new Date(),
        };
        store.comments.set(created.id, created);
        return { ...created, author: store.users.get(created.authorId) ?? null };
      },
    },
  };

  return { prisma: mockPrisma };
});

import { POST as createDoc } from '@/app/api/documents/route';
import { GET as getDoc, PATCH as patchDoc } from '@/app/api/documents/[id]/route';
import { POST as shareDoc } from '@/app/api/documents/[id]/share/route';
import { GET as getVersions } from '@/app/api/documents/[id]/versions/route';
import { POST as importDoc } from '@/app/api/documents/import/route';
import { GET as getComments, POST as postComment } from '@/app/api/documents/[id]/comments/route';
import { POST as summarizeDoc } from '@/app/api/documents/[id]/summarize/route';
import { POST as aiAssist } from '@/app/api/ai/assist/route';
import { POST as createUser } from '@/app/api/users/route';
import { generateDocxBuffer } from '@/lib/export-doc';
import { applyAutoCorrectToSentence, correctWordAndContext } from '@/lib/autocorrect';
import { extractHtmlFromImageClient } from '@/lib/client-ocr';

describe('Ajaia Docs API & Business Logic', () => {
  beforeEach(() => {
    resetStore();
  });

  it('1. Document Persistence: creates and updates a document and records version history', async () => {
    store.activeUserId = 'user_alice';

    const createReq = new Request('http://localhost/api/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Architecture RFC',
        content: '<h1>Architecture RFC</h1><p>Initial draft</p>',
      }),
    });

    const createRes = await createDoc(createReq);
    expect(createRes.status).toBe(201);
    const { document: created } = await createRes.json();
    expect(created.title).toBe('Architecture RFC');
    expect(created.ownerId).toBe('user_alice');

    const patchReq = new Request(`http://localhost/api/documents/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Architecture RFC v2',
        content: '<h1>Architecture RFC</h1><p>Updated content</p>',
        createVersion: true,
      }),
    });

    const patchRes = await patchDoc(patchReq, { params: Promise.resolve({ id: created.id }) });
    expect(patchRes.status).toBe(200);
    const { document: updated } = await patchRes.json();
    expect(updated.title).toBe('Architecture RFC v2');
    expect(updated.content).toContain('Updated content');

    const versionsRes = await getVersions(
      new Request(`http://localhost/api/documents/${created.id}/versions`),
      { params: Promise.resolve({ id: created.id }) }
    );
    expect(versionsRes.status).toBe(200);
    const { versions } = await versionsRes.json();
    expect(versions.length).toBe(2);
    expect(versions[0].title).toBe('Architecture RFC v2');
  });

  it('2. Authorization & Sharing: OWNER shares as VIEWER/EDITOR; VIEWER gets 403 on PATCH; unshared user gets 403 on GET', async () => {
    store.activeUserId = 'user_alice';

    const createRes = await createDoc(
      new Request('http://localhost/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Secret Spec', content: '<p>Confidential</p>' }),
      })
    );
    const { document } = await createRes.json();

    // Share with Bob as VIEWER
    const shareRes = await shareDoc(
      new Request(`http://localhost/api/documents/${document.id}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user_bob', role: 'VIEWER', note: 'Read only' }),
      }),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(shareRes.status).toBe(200);

    // Switch to Bob (VIEWER) -> GET succeeds, PATCH returns 403
    store.activeUserId = 'user_bob';
    const bobGet = await getDoc(new Request(`http://localhost/api/documents/${document.id}`), {
      params: Promise.resolve({ id: document.id }),
    });
    expect(bobGet.status).toBe(200);

    const bobPatch = await patchDoc(
      new Request(`http://localhost/api/documents/${document.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Hacked Title' }),
      }),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(bobPatch.status).toBe(403);

    // Switch to Priya (unshared) -> GET returns 403
    store.activeUserId = 'user_priya';
    const priyaGet = await getDoc(new Request(`http://localhost/api/documents/${document.id}`), {
      params: Promise.resolve({ id: document.id }),
    });
    expect(priyaGet.status).toBe(403);

    // Switch back to Alice, upgrade Bob to EDITOR -> Bob PATCH succeeds
    store.activeUserId = 'user_alice';
    const upgradeRes = await shareDoc(
      new Request(`http://localhost/api/documents/${document.id}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user_bob', role: 'EDITOR' }),
      }),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(upgradeRes.status).toBe(200);

    store.activeUserId = 'user_bob';
    const bobEditorPatch = await patchDoc(
      new Request(`http://localhost/api/documents/${document.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Bob Edited Title' }),
      }),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(bobEditorPatch.status).toBe(200);
    const { document: bobUpdated } = await bobEditorPatch.json();
    expect(bobUpdated.lastEditedById).toBe('user_bob');
    expect(bobUpdated.lastEditedBy?.name).toBe('Bob Rivera');
  });

  it('3. File Import Validation & Conversion: rejects unsupported types (.zip/.exe) with 400 and converts .md headings/lists/bold to HTML', async () => {
    store.activeUserId = 'user_alice';

    // Reject .zip
    const zipForm = new FormData();
    zipForm.append('file', new File(['PK'], 'archive.zip', { type: 'application/zip' }));
    const zipRes = await importDoc(
      new Request('http://localhost/api/documents/import', { method: 'POST', body: zipForm })
    );
    expect(zipRes.status).toBe(400);

    // Reject .exe
    const exeForm = new FormData();
    exeForm.append('file', new File(['MZ'], 'setup.exe', { type: 'application/octet-stream' }));
    const exeRes = await importDoc(
      new Request('http://localhost/api/documents/import', { method: 'POST', body: exeForm })
    );
    expect(exeRes.status).toBe(400);

    // Convert valid .md with heading, list, bold, and raw <script>
    const mdContent = `# Launch Plan\n\n- **Step 1**: Verify DB\n- **Step 2**: Deploy\n\n<script>alert('xss')</script>`;
    const mdForm = new FormData();
    mdForm.append('file', new File([mdContent], 'launch-plan.md', { type: 'text/markdown' }));

    const mdRes = await importDoc(
      new Request('http://localhost/api/documents/import', { method: 'POST', body: mdForm })
    );
    expect(mdRes.status).toBe(201);
    const { document } = await mdRes.json();
    expect(document.title).toBe('launch-plan');
    expect(document.content).toContain('<h1>Launch Plan</h1>');
    expect(document.content).toContain('<ul>');
    expect(document.content).toContain('<strong>Step 1</strong>');
    expect(document.content).not.toContain('<script>');
  });

  it('4. Document Comments: VIEWER can post and read comments on a shared doc while unshared users get 403', async () => {
    store.activeUserId = 'user_alice';

    const createRes = await createDoc(
      new Request('http://localhost/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Review Doc', content: '<p>Draft text</p>' }),
      })
    );
    const { document } = await createRes.json();

    // Share with Bob as VIEWER
    await shareDoc(
      new Request(`http://localhost/api/documents/${document.id}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user_bob', role: 'VIEWER' }),
      }),
      { params: Promise.resolve({ id: document.id }) }
    );

    // Bob (VIEWER) can post a comment
    store.activeUserId = 'user_bob';
    const bobCommentRes = await postComment(
      new Request(`http://localhost/api/documents/${document.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: 'Looks good, please clarify section 1.' }),
      }),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(bobCommentRes.status).toBe(201);
    const { comment } = await bobCommentRes.json();
    expect(comment.body).toBe('Looks good, please clarify section 1.');
    expect(comment.authorId).toBe('user_bob');

    // Bob can read comments
    const bobListRes = await getComments(
      new Request(`http://localhost/api/documents/${document.id}/comments`),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(bobListRes.status).toBe(200);
    const { comments } = await bobListRes.json();
    expect(comments.length).toBe(1);

    // Priya (unshared) gets 403 on both GET and POST
    store.activeUserId = 'user_priya';
    const priyaGet = await getComments(
      new Request(`http://localhost/api/documents/${document.id}/comments`),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(priyaGet.status).toBe(403);

    const priyaPost = await postComment(
      new Request(`http://localhost/api/documents/${document.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: 'Unauthorized comment' }),
      }),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(priyaPost.status).toBe(403);
  });

  it('5. Smart Brief: /api/documents/[id]/summarize returns structured summary bullets', async () => {
    store.activeUserId = 'user_alice';

    const createRes = await createDoc(
      new Request('http://localhost/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Q4 Launch Plan',
          content: `<h1>Q4 Launch Plan</h1>
<p>We are launching the enterprise RAG pipeline across three regions this quarter. Target p95 latency must stay under 1.4 seconds.</p>
<h2>Action Items</h2>
<ul>
  <li>Verify KMS encryption keys before Friday.</li>
  <li>Benchmark quantized embedding cache hit rates.</li>
</ul>`,
        }),
      })
    );
    const { document } = await createRes.json();

    const sumRes = await summarizeDoc(
      new Request(`http://localhost/api/documents/${document.id}/summarize`, { method: 'POST' }),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(sumRes.status).toBe(200);
    const { brief } = await sumRes.json();
    expect(Array.isArray(brief.tldr)).toBe(true);
    expect(brief.tldr.length).toBeGreaterThanOrEqual(2);
    expect(Array.isArray(brief.actionItems)).toBe(true);
    expect(brief.actionItems.length).toBeGreaterThanOrEqual(2);
    expect(brief.headings).toContain('Q4 Launch Plan');
  });

  it('6. Grammar & Punctuation Assistant: /api/ai/assist fixes capitalization, typos, spacing, and converts checklists', async () => {
    store.activeUserId = 'user_alice';

    const grammarRes = await aiAssist(
      new Request('http://localhost/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'grammar',
          text: 'i  think teh update occured yesterday and we should of recieve it',
        }),
      })
    );
    expect(grammarRes.status).toBe(200);
    const { result } = await grammarRes.json();
    expect(result).toBe('I think the update occurred yesterday and we should have receive it.');

    const checklistRes = await aiAssist(
      new Request('http://localhost/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'checklist',
          text: 'Deploy database\nRun smoke tests',
        }),
      })
    );
    expect(checklistRes.status).toBe(200);
    const checklistData = await checklistRes.json();
    expect(checklistData.isHtml).toBe(true);
    expect(checklistData.result).toContain('data-type="taskList"');
    expect(checklistData.result).toContain('Deploy database');
  });

  it('7. Rich File Imports: supports .docx, .pdf (with empty-text 400), and image OCR (with empty-OCR 400)', async () => {
    store.activeUserId = 'user_alice';

    // .docx conversion via mammoth
    mammothMock.mockResolvedValueOnce({
      value: '<h1>Quarterly Review</h1><p><strong>Revenue</strong> grew 24%.</p>',
    });
    const docxForm = new FormData();
    docxForm.append(
      'file',
      new File([new Uint8Array([0x50, 0x4b])], 'quarterly-review.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
    );
    const docxRes = await importDoc(
      new Request('http://localhost/api/documents/import', { method: 'POST', body: docxForm })
    );
    expect(docxRes.status).toBe(201);
    const { document: docxDoc } = await docxRes.json();
    expect(docxDoc.title).toBe('quarterly-review');
    expect(docxDoc.icon).toBe('📘');
    expect(docxDoc.content).toContain('<h1>Quarterly Review</h1>');

    // .pdf with embedded text
    unpdfMock.mockResolvedValueOnce({
      text: 'PROJECT SUMMARY\nAll systems are operational.',
      totalPages: 1,
    });
    const pdfForm = new FormData();
    pdfForm.append('file', new File(['%PDF-1.4'], 'summary.pdf', { type: 'application/pdf' }));
    const pdfRes = await importDoc(
      new Request('http://localhost/api/documents/import', { method: 'POST', body: pdfForm })
    );
    expect(pdfRes.status).toBe(201);
    const { document: pdfDoc } = await pdfRes.json();
    expect(pdfDoc.icon).toBe('📕');
    expect(pdfDoc.content).toContain('<h2>PROJECT SUMMARY</h2>');
    expect(pdfDoc.content).toContain('<p>All systems are operational.</p>');

    // .pdf with no embedded text -> 400
    unpdfMock.mockResolvedValueOnce({ text: '   ', totalPages: 1 });
    const emptyPdfForm = new FormData();
    emptyPdfForm.append(
      'file',
      new File(['%PDF-1.4'], 'scanned.pdf', { type: 'application/pdf' })
    );
    const emptyPdfRes = await importDoc(
      new Request('http://localhost/api/documents/import', { method: 'POST', body: emptyPdfForm })
    );
    expect(emptyPdfRes.status).toBe(400);

    // Client-side Image OCR (.png) with readable text -> saved via POST /api/documents
    tesseractRecognizeMock.mockResolvedValueOnce({
      data: { text: 'Whiteboard Notes\nShip v2 by Friday' },
    });
    const fakeImg = new File([new Uint8Array([0x89, 0x50])], 'notes.png', { type: 'image/png' });
    const ocrHtml = await extractHtmlFromImageClient(fakeImg);
    expect(ocrHtml).toContain('<p>Whiteboard Notes</p>');
    expect(ocrHtml).toContain('<p>Ship v2 by Friday</p>');

    const saveOcrRes = await createDoc(
      new Request('http://localhost/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'notes', content: ocrHtml, icon: '🖼️' }),
      })
    );
    expect(saveOcrRes.status).toBe(201);
    const { document: imgDoc } = await saveOcrRes.json();
    expect(imgDoc.icon).toBe('🖼️');
    expect(imgDoc.content).toContain('<p>Whiteboard Notes</p>');

    // Client-side Image OCR with no readable text -> throws clear error
    tesseractRecognizeMock.mockResolvedValueOnce({ data: { text: '  ' } });
    const blankImg = new File([new Uint8Array([0x89, 0x50])], 'blank.png', { type: 'image/png' });
    await expect(extractHtmlFromImageClient(blankImg)).rejects.toThrow(
      'No readable text detected in this image.'
    );

    // Server /api/documents/import rejects raw image uploads with 400 (must run in browser)
    const serverImgForm = new FormData();
    serverImgForm.append('file', fakeImg);
    const serverImgRes = await importDoc(
      new Request('http://localhost/api/documents/import', { method: 'POST', body: serverImgForm })
    );
    expect(serverImgRes.status).toBe(400);
  });

  it('8. Dynamic User Creation: POST /api/users creates a new user and rejects duplicate emails with 409', async () => {
    const createRes = await createUser(
      new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Samira Patel',
          email: 'samira@ajaia.internal',
          switchTo: true,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const { user } = await createRes.json();
    expect(user.name).toBe('Samira Patel');
    expect(user.email).toBe('samira@ajaia.internal');
    expect(user.avatarColor).toBeTruthy();

    // Duplicate email -> 409 Conflict
    const dupRes = await createUser(
      new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Samira Duplicate',
          email: 'samira@ajaia.internal',
        }),
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it('9. Inline Email Sharing: sharing with a brand-new email creates the user and grants document access', async () => {
    store.activeUserId = 'user_alice';

    const createRes = await createDoc(
      new Request('http://localhost/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Partner Brief', content: '<p>Welcome</p>' }),
      })
    );
    const { document } = await createRes.json();

    const shareRes = await shareDoc(
      new Request(`http://localhost/api/documents/${document.id}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'external.partner@client.com',
          name: 'External Partner',
          role: 'EDITOR',
          note: 'Please review Section 1',
        }),
      }),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(shareRes.status).toBe(200);
    const { share } = await shareRes.json();
    expect(share.user.email).toBe('external.partner@client.com');
    expect(share.user.name).toBe('External Partner');
    expect(share.role).toBe('EDITOR');

    // Newly created user can immediately read the shared document
    store.activeUserId = share.user.id;
    const partnerGet = await getDoc(new Request(`http://localhost/api/documents/${document.id}`), {
      params: Promise.resolve({ id: document.id }),
    });
    expect(partnerGet.status).toBe(200);
  });

  it('10. Multi-Format Export: generateDocxBuffer produces a valid non-empty .docx ZIP buffer', async () => {
    const html = `<h1>Roadmap</h1><h2>Milestones</h2><p>Ship <strong>v2</strong> with <em>confidence</em>.</p><ul><li>Item A</li><li>Item B</li></ul>`;
    const buffer = await generateDocxBuffer('Q4 Roadmap', html);
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.byteLength).toBeGreaterThan(1000);
    // .docx is a ZIP archive starting with PK (0x50, 0x4B)
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
  });

  it('11. Auto-Correct & Grammar Engine: fixes real typos, contextual grammar, and dictionary words', () => {
    expect(applyAutoCorrectToSentence('Go fot it')).toBe('Go for it');
    expect(applyAutoCorrectToSentence('Go at ths zoo')).toBe('Go to the zoo');
    expect(applyAutoCorrectToSentence('i dont think it occured')).toBe(
      "I don't think it occurred"
    );
    expect(applyAutoCorrectToSentence('We should of seen a apple and an dog')).toBe(
      'We should have seen an apple and a dog'
    );
    expect(applyAutoCorrectToSentence('Visit the the park')).toBe('Visit the park');

    // Typo("en_US") dictionary fallback check
    const dictRes = correctWordAndContext('langauge', 'the');
    expect(dictRes.changed).toBe(true);
    expect(dictRes.word).toBe('language');
  });
});
