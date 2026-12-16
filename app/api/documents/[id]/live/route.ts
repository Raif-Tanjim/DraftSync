import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { getActiveViewers } from '@/lib/presence';
import { prisma } from '@/lib/prisma';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const activeUser = await getActiveUser();
    const access = await getDocumentWithAccess(prisma, id, activeUser.id);

    if (access.status === 'NOT_FOUND') {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (access.status === 'FORBIDDEN' || !access.document) {
      return NextResponse.json(
        { error: 'Forbidden: you do not have access to this document' },
        { status: 403 }
      );
    }

    const viewers = getActiveViewers(id);

    return NextResponse.json({
      updatedAt: access.document.updatedAt.toISOString(),
      title: access.document.title,
      content: access.document.content,
      icon: access.document.icon,
      starred: access.document.starred,
      lastEditedBy: access.document.lastEditedBy,
      viewers,
    });
  } catch (error) {
    console.error('GET /api/documents/[id]/live error:', error);
    return NextResponse.json({ error: 'Failed to poll live document state' }, { status: 500 });
  }
}
