import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getActiveUser } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';

type RouteContext = {
  params: Promise<{ id: string }>;
};

const restoreVersionSchema = z.object({
  versionId: z.string().min(1),
});

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const activeUser = await getActiveUser();
    const access = await getDocumentWithAccess(prisma, id, activeUser.id);

    if (access.status === 'NOT_FOUND') {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (access.status === 'FORBIDDEN') {
      return NextResponse.json(
        { error: 'Forbidden: you do not have access to this document' },
        { status: 403 }
      );
    }

    const versions = await prisma.documentVersion.findMany({
      where: { documentId: id },
      include: { savedBy: true },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ versions });
  } catch (error) {
    console.error('GET /api/documents/[id]/versions error:', error);
    return NextResponse.json({ error: 'Failed to load version history' }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const activeUser = await getActiveUser();
    const access = await getDocumentWithAccess(prisma, id, activeUser.id);

    if (access.status === 'NOT_FOUND') {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (access.status === 'FORBIDDEN' || access.role === 'VIEWER') {
      return NextResponse.json(
        { error: 'Forbidden: you do not have permission to restore versions' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = restoreVersionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: 'versionId is required' }, { status: 400 });
    }

    const version = await prisma.documentVersion.findFirst({
      where: {
        id: parsed.data.versionId,
        documentId: id,
      },
    });

    if (!version) {
      return NextResponse.json({ error: 'Version not found' }, { status: 404 });
    }

    const updated = await prisma.document.update({
      where: { id },
      data: {
        title: version.title,
        content: version.content,
        lastEditedById: activeUser.id,
        versions: {
          create: {
            title: version.title,
            content: version.content,
            savedById: activeUser.id,
          },
        },
      },
      include: {
        owner: true,
        lastEditedBy: true,
        shares: {
          include: { user: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return NextResponse.json({ document: updated });
  } catch (error) {
    console.error('POST /api/documents/[id]/versions error:', error);
    return NextResponse.json({ error: 'Failed to restore version' }, { status: 500 });
  }
}
