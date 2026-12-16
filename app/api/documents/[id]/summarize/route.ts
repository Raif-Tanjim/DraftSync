import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { extractDocumentBrief } from '@/lib/summarize';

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

    if (access.status === 'FORBIDDEN' || !access.document) {
      return NextResponse.json(
        { error: 'Forbidden: you do not have access to this document' },
        { status: 403 }
      );
    }

    const brief = extractDocumentBrief(access.document.title, access.document.content);
    return NextResponse.json({ brief });
  } catch (error) {
    console.error('POST /api/documents/[id]/summarize error:', error);
    return NextResponse.json({ error: 'Failed to summarize document' }, { status: 500 });
  }
}
