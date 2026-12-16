import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { touchPresence } from '@/lib/presence';
import { prisma } from '@/lib/prisma';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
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

    const viewers = touchPresence(id, {
      id: activeUser.id,
      name: activeUser.name,
      avatarColor: activeUser.avatarColor,
    });

    return NextResponse.json({ viewers });
  } catch (error) {
    console.error('POST /api/documents/[id]/presence error:', error);
    return NextResponse.json({ error: 'Failed to update presence' }, { status: 500 });
  }
}
