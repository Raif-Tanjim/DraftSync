import type { PrismaClient } from '@prisma/client';

export const SEED_USERS = [
  {
    id: 'user_alice',
    name: 'Alice Chen',
    email: 'alice@ajaia.internal',
    avatarColor: '#4F46E5',
  },
  {
    id: 'user_bob',
    name: 'Bob Rivera',
    email: 'bob@ajaia.internal',
    avatarColor: '#0D9488',
  },
  {
    id: 'user_priya',
    name: 'Priya Nair',
    email: 'charlie@ajaia.internal',
    avatarColor: '#D97706',
  },
] as const;

export const DEFAULT_USER_EMAIL = 'alice@ajaia.internal';

const STARTER_DOCUMENTS = [
  {
    title: 'Q4 Enterprise AI Roadmap',
    icon: '🚀',
    starred: true,
    ownerEmail: 'alice@ajaia.internal',
    content: `<h1>Q4 Enterprise AI Roadmap</h1>
<p>Strategic priorities for our enterprise AI platform across Q4, focused on reliability, latency, and compliance readiness.</p>
<h2>1. Core Platform Milestones</h2>
<ul>
  <li><strong>Multi-tenant Guardrails:</strong> Roll out tenant-isolated policy enforcement and audit logging.</li>
  <li><strong>Connector SDK v2:</strong> Support incremental sync for SharePoint, Confluence, and Google Drive.</li>
</ul>
<h2>2. RAG Latency &amp; Throughput Targets</h2>
<p>Target p95 end-to-end retrieval + generation latency under <strong>1.4s</strong> for 50k-chunk workspaces. Streaming first-token latency must remain below 350ms.</p>
<ul>
  <li>Evaluate hybrid BM25 + dense vector reranking in staging.</li>
  <li>Benchmark quantized embedding cache hit rates.</li>
</ul>`,
    shares: [
      {
        userEmail: 'bob@ajaia.internal',
        role: 'EDITOR',
        note: 'Bob — please update the RAG latency targets in Section 2.',
      },
    ],
  },
  {
    title: 'HIPAA Deployment Checklist',
    icon: '🛡️',
    starred: false,
    ownerEmail: 'alice@ajaia.internal',
    content: `<h1>HIPAA Deployment Checklist</h1>
<p>Pre-launch verification checklist for regulated healthcare deployments.</p>
<h2>1. Encryption &amp; Key Management</h2>
<ul>
  <li>TLS 1.3 enforced on all ingress endpoints and internal service meshes.</li>
  <li>Customer-managed KMS keys enabled for PostgreSQL and object storage.</li>
</ul>
<h2>2. Access Control &amp; Audit Trails</h2>
<ul>
  <li>Zero-retention LLM inference agreements signed and verified.</li>
  <li>Immutable audit logs exported to customer SIEM every 5 minutes.</li>
</ul>`,
    shares: [
      {
        userEmail: 'bob@ajaia.internal',
        role: 'VIEWER',
        note: "Sharing for visibility before Friday's client kickoff.",
      },
    ],
  },
  {
    title: 'Agent Evaluation Notes',
    icon: '🤖',
    starred: false,
    ownerEmail: 'bob@ajaia.internal',
    content: `<h1>Agent Evaluation Notes</h1>
<p>Working notes from this week's tool-calling and retrieval accuracy benchmarks.</p>
<h2>Baseline Metrics</h2>
<ul>
  <li>Task completion rate on 120-prompt enterprise suite: <strong>91.7%</strong></li>
  <li>Hallucinated citation rate: <strong>1.2%</strong> (down from 3.8% after strict grounding prompt)</li>
</ul>
<h2>Open Questions</h2>
<p>Need to test fallback behavior when primary vector index times out under 10x burst load.</p>`,
    shares: [],
  },
] as const;

export async function seedDatabase(db: PrismaClient): Promise<void> {
  // 1. Upsert the 3 team accounts idempotently
  const userByEmail = new Map<string, { id: string; email: string }>();

  for (const user of SEED_USERS) {
    const upserted = await db.user.upsert({
      where: { email: user.email },
      update: {
        name: user.name,
        avatarColor: user.avatarColor,
      },
      create: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor,
      },
    });
    userByEmail.set(upserted.email, upserted);
  }

  // 2. Seed starter documents only when the database has no documents
  const existingDocCount = await db.document.count();
  if (existingDocCount === 0) {
    for (const docSpec of STARTER_DOCUMENTS) {
      const owner = userByEmail.get(docSpec.ownerEmail);
      if (!owner) continue;

      const createdDoc = await db.document.create({
        data: {
          title: docSpec.title,
          content: docSpec.content,
          icon: docSpec.icon,
          starred: docSpec.starred,
          ownerId: owner.id,
          lastEditedById: owner.id,
        },
      });

      await db.documentVersion.create({
        data: {
          documentId: createdDoc.id,
          title: createdDoc.title,
          content: createdDoc.content,
          savedById: owner.id,
        },
      });

      for (const share of docSpec.shares) {
        const targetUser = userByEmail.get(share.userEmail);
        if (!targetUser) continue;

        await db.documentShare.create({
          data: {
            documentId: createdDoc.id,
            userId: targetUser.id,
            role: share.role,
            note: share.note,
          },
        });
      }
    }
  }

  // 3. Seed 1 realistic comment from Bob on "Q4 Enterprise AI Roadmap" if no comments exist yet
  const existingCommentCount = await db.documentComment.count();
  if (existingCommentCount === 0) {
    const roadmapDoc = await db.document.findFirst({
      where: { title: 'Q4 Enterprise AI Roadmap' },
    });
    const bob = userByEmail.get('bob@ajaia.internal');
    if (roadmapDoc && bob) {
      await db.documentComment.create({
        data: {
          documentId: roadmapDoc.id,
          authorId: bob.id,
          body: 'I benchmarked the quantized embedding cache this morning — p95 latency dropped from 1.6s to 1.25s. Ready to update Section 2 once Alice signs off.',
          resolved: false,
        },
      });
    }
  }
}

let seedPromise: Promise<void> | null = null;

/**
 * Auto-seed fallback helper on initial load if the User table is empty
 * so fresh deployments work immediately.
 */
export async function ensureSeeded(db: PrismaClient): Promise<void> {
  const userCount = await db.user.count();
  if (userCount > 0) {
    return;
  }

  if (!seedPromise) {
    seedPromise = seedDatabase(db).finally(() => {
      seedPromise = null;
    });
  }
  await seedPromise;
}
