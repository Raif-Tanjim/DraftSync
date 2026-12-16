import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { createCommentSchema } from '@/lib/validation';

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

    if (access.status === 'FORBIDDEN') {
      return NextResponse.json(
        { error: 'Forbidden: you do not have access to this document' },
        { status: 403 }
      );
    }

    const comments = await prisma.documentComment.findMany({
      where: { documentId: id },
      include: { author: true },
      orderBy: { createdAt: 'asc' },
    });

    return NextResponse.json({ comments });
  } catch (error) {
    console.error('GET /api/documents/[id]/comments error:', error);
    return NextResponse.json({ error: 'Failed to load comments' }, { status: 500 });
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

    if (access.status === 'FORBIDDEN') {
      return NextResponse.json(
        { error: 'Forbidden: you do not have access to comment on this document' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = createCommentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid comment payload' },
        { status: 400 }
      );
    }

    const comment = await prisma.documentComment.create({
      data: {
        documentId: id,
        authorId: activeUser.id,
        body: parsed.data.body,
        selectedText: parsed.data.selectedText ?? null,
      },
      include: { author: true },
    });

    return NextResponse.json({ comment }, { status: 201 });
  } catch (error) {
    console.error('POST /api/documents/[id]/comments error:', error);
    return NextResponse.json({ error: 'Failed to post comment' }, { status: 500 });
  }
}
