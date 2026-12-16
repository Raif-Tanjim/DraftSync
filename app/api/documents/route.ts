import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DOCUMENT_TEMPLATES } from '@/lib/templates';
import { createDocumentSchema } from '@/lib/validation';

export async function GET() {
  try {
    const activeUser = await getActiveUser();

    const [ownedDocs, sharedRecords, trashedDocs] = await Promise.all([
      prisma.document.findMany({
        where: { ownerId: activeUser.id, deletedAt: null },
        include: {
          owner: true,
          lastEditedBy: true,
          _count: {
            select: { shares: true },
          },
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
              _count: {
                select: { shares: true },
              },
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
          _count: {
            select: { shares: true },
          },
        },
        orderBy: { deletedAt: 'desc' },
      }),
    ]);

    const owned = ownedDocs.map((doc) => ({
      id: doc.id,
      title: doc.title,
      icon: doc.icon,
      starred: doc.starred,
      deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
      updatedAt: doc.updatedAt.toISOString(),
      createdAt: doc.createdAt.toISOString(),
      owner: doc.owner,
      lastEditedBy: doc.lastEditedBy,
      collaboratorCount: doc._count.shares,
      role: 'OWNER' as const,
    }));

    const shared = sharedRecords.map((share) => ({
      id: share.document.id,
      title: share.document.title,
      icon: share.document.icon,
      starred: share.document.starred,
      deletedAt: share.document.deletedAt ? share.document.deletedAt.toISOString() : null,
      updatedAt: share.document.updatedAt.toISOString(),
      createdAt: share.document.createdAt.toISOString(),
      owner: share.document.owner,
      lastEditedBy: share.document.lastEditedBy,
      collaboratorCount: share.document._count.shares,
      role: share.role === 'EDITOR' ? ('EDITOR' as const) : ('VIEWER' as const),
      note: share.note,
    }));

    const trashed = trashedDocs.map((doc) => ({
      id: doc.id,
      title: doc.title,
      icon: doc.icon,
      starred: doc.starred,
      deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
      updatedAt: doc.updatedAt.toISOString(),
      createdAt: doc.createdAt.toISOString(),
      owner: doc.owner,
      lastEditedBy: doc.lastEditedBy,
      collaboratorCount: doc._count.shares,
      role: 'OWNER' as const,
    }));

    return NextResponse.json({ owned, shared, trashed });
  } catch (error) {
    console.error('GET /api/documents error:', error);
    return NextResponse.json({ error: 'Failed to fetch documents' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const activeUser = await getActiveUser();
    const body = await request.json().catch(() => ({}));
    const parsed = createDocumentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid document payload' },
        { status: 400 }
      );
    }

    const templateKey = parsed.data.template ?? 'blank';
    const template = DOCUMENT_TEMPLATES[templateKey];

    const title = parsed.data.title ?? template.defaultTitle;
    const content = parsed.data.content ?? template.content;
    const icon = parsed.data.icon ?? '📄';

    const document = await prisma.document.create({
      data: {
        title,
        content,
        icon,
        ownerId: activeUser.id,
        lastEditedById: activeUser.id,
        versions: {
          create: {
            title,
            content,
            savedById: activeUser.id,
          },
        },
      },
      include: {
        owner: true,
        lastEditedBy: true,
      },
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    console.error('POST /api/documents error:', error);
    return NextResponse.json({ error: 'Failed to create document' }, { status: 500 });
  }
}
