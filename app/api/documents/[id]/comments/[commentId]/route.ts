import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { updateCommentSchema } from '@/lib/validation';

type RouteContext = {
  params: Promise<{ id: string; commentId: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id, commentId } = await context.params;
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

    const existing = await prisma.documentComment.findFirst({
      where: { id: commentId, documentId: id },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const parsed = updateCommentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid comment update payload' },
        { status: 400 }
      );
    }

    const comment = await prisma.documentComment.update({
      where: { id: commentId },
      data: { resolved: parsed.data.resolved },
      include: { author: true },
    });

    return NextResponse.json({ comment });
  } catch (error) {
    console.error('PATCH /api/documents/[id]/comments/[commentId] error:', error);
    return NextResponse.json({ error: 'Failed to update comment' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id, commentId } = await context.params;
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

    const existing = await prisma.documentComment.findFirst({
      where: { id: commentId, documentId: id },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }

    if (existing.authorId !== activeUser.id && access.document.ownerId !== activeUser.id) {
      return NextResponse.json(
        { error: 'Forbidden: only the comment author or document owner can delete this comment' },
        { status: 403 }
      );
    }

    await prisma.documentComment.delete({
      where: { id: commentId },
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error('DELETE /api/documents/[id]/comments/[commentId] error:', error);
    return NextResponse.json({ error: 'Failed to delete comment' }, { status: 500 });
  }
}
