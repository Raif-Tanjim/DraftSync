import { NextResponse } from 'next/server';
import { getActiveUser } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { updateDocumentSchema } from '@/lib/validation';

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

    return NextResponse.json({
      document: access.document,
      role: access.role,
      shareNote: access.shareNote,
    });
  } catch (error) {
    console.error('GET /api/documents/[id] error:', error);
    return NextResponse.json({ error: 'Failed to load document' }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const activeUser = await getActiveUser();
    const access = await getDocumentWithAccess(prisma, id, activeUser.id);

    if (access.status === 'NOT_FOUND') {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (access.status === 'FORBIDDEN' || access.role === 'VIEWER') {
      return NextResponse.json(
        { error: 'Forbidden: you do not have edit permissions for this document' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = updateDocumentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid update payload' },
        { status: 400 }
      );
    }

    const {
      title,
      content,
      icon,
      starred,
      restoreFromTrash,
      expectedUpdatedAt,
      forceOverwrite,
      createVersion,
    } = parsed.data;

    if (expectedUpdatedAt && !forceOverwrite) {
      const expectedMs = new Date(expectedUpdatedAt).getTime();
      const serverMs = access.document.updatedAt.getTime();
      if (!Number.isNaN(expectedMs) && serverMs > expectedMs) {
        return NextResponse.json(
          {
            error: 'Document was updated by another user while you were editing.',
            serverDocument: access.document,
          },
          { status: 409 }
        );
      }
    }

    const nextTitle = title ?? access.document.title;
    const nextContent = content ?? access.document.content;

    const updated = await prisma.document.update({
      where: { id },
      data: {
        title: nextTitle,
        content: nextContent,
        ...(icon !== undefined ? { icon } : {}),
        ...(starred !== undefined ? { starred } : {}),
        ...(restoreFromTrash ? { deletedAt: null } : {}),
        lastEditedById: activeUser.id,
        ...(createVersion
          ? {
              versions: {
                create: {
                  title: nextTitle,
                  content: nextContent,
                  savedById: activeUser.id,
                },
              },
            }
          : {}),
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
    console.error('PATCH /api/documents/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update document' }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const activeUser = await getActiveUser();
    const access = await getDocumentWithAccess(prisma, id, activeUser.id);

    if (access.status === 'NOT_FOUND') {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (access.status === 'FORBIDDEN' || access.role !== 'OWNER' || !access.document) {
      return NextResponse.json(
        { error: 'Forbidden: only the document owner can delete this document' },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const permanent = url.searchParams.get('permanent') === 'true';

    if (permanent || access.document.deletedAt !== null) {
      await prisma.document.delete({
        where: { id },
      });
      return NextResponse.json({ deleted: true, permanent: true });
    }

    await prisma.document.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({ deleted: true, permanent: false });
  } catch (error) {
    console.error('DELETE /api/documents/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete document' }, { status: 500 });
  }
}
