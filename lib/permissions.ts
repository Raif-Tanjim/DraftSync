import type { PrismaClient } from '@prisma/client';

export type DocumentRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export async function getDocumentWithAccess(
  db: PrismaClient,
  documentId: string,
  userId: string
) {
  const document = await db.document.findUnique({
    where: { id: documentId },
    include: {
      owner: true,
      lastEditedBy: true,
      shares: {
        include: {
          user: true,
        },
        orderBy: {
          createdAt: 'asc',
        },
      },
    },
  });

  if (!document) {
    return { status: 'NOT_FOUND' as const, document: null, role: null, shareNote: null };
  }

  if (document.ownerId === userId) {
    return {
      status: 'OK' as const,
      document,
      role: 'OWNER' as DocumentRole,
      shareNote: null,
    };
  }

  const share = document.shares.find((s) => s.userId === userId);
  if (!share) {
    return { status: 'FORBIDDEN' as const, document: null, role: null, shareNote: null };
  }

  const role: DocumentRole = share.role === 'EDITOR' ? 'EDITOR' : 'VIEWER';
  return {
    status: 'OK' as const,
    document,
    role,
    shareNote: share.note ?? null,
  };
}
