import { DashboardClient, type DashboardDocItem } from '@/components/DashboardClient';
import { getActiveUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const activeUser = await getActiveUser();

  const [ownedDocs, sharedRecords, trashedDocs] = await Promise.all([
    prisma.document.findMany({
      where: { ownerId: activeUser.id, deletedAt: null },
      include: {
        owner: true,
        lastEditedBy: true,
        _count: { select: { shares: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.documentShare.findMany({
      where: {
        userId: activeUser.id,
        document: { deletedAt: null },
      },
      include: {
        document: {
          include: {
            owner: true,
            lastEditedBy: true,
            _count: { select: { shares: true } },
          },
        },
      },
      orderBy: {
        document: { updatedAt: 'desc' },
      },
    }),
    prisma.document.findMany({
      where: { ownerId: activeUser.id, deletedAt: { not: null } },
      include: {
        owner: true,
        lastEditedBy: true,
        _count: { select: { shares: true } },
      },
      orderBy: { deletedAt: 'desc' },
    }),
  ]);

  const initialOwned: DashboardDocItem[] = ownedDocs.map((doc) => ({
    id: doc.id,
    title: doc.title,
    icon: doc.icon,
    starred: doc.starred,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    updatedAt: doc.updatedAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    collaboratorCount: doc._count.shares,
    role: 'OWNER',
    owner: doc.owner,
    lastEditedBy: doc.lastEditedBy,
  }));

  const initialShared: DashboardDocItem[] = sharedRecords.map((share) => ({
    id: share.document.id,
    title: share.document.title,
    icon: share.document.icon,
    starred: share.document.starred,
    deletedAt: share.document.deletedAt ? share.document.deletedAt.toISOString() : null,
    updatedAt: share.document.updatedAt.toISOString(),
    createdAt: share.document.createdAt.toISOString(),
    collaboratorCount: share.document._count.shares,
    role: share.role === 'EDITOR' ? 'EDITOR' : 'VIEWER',
    note: share.note,
    owner: share.document.owner,
    lastEditedBy: share.document.lastEditedBy,
  }));

  const initialTrashed: DashboardDocItem[] = trashedDocs.map((doc) => ({
    id: doc.id,
    title: doc.title,
    icon: doc.icon,
    starred: doc.starred,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    updatedAt: doc.updatedAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    collaboratorCount: doc._count.shares,
    role: 'OWNER',
    owner: doc.owner,
    lastEditedBy: doc.lastEditedBy,
  }));

  return (
    <DashboardClient
      key={activeUser.id}
      initialOwned={initialOwned}
      initialShared={initialShared}
      initialTrashed={initialTrashed}
    />
  );
}
