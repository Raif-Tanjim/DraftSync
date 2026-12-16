import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getActiveUser } from '@/lib/auth';
import { getDocumentWithAccess } from '@/lib/permissions';
import { prisma } from '@/lib/prisma';
import { deriveNameFromEmail, pickAvatarColor } from '@/lib/user-utils';
import { deleteShareSchema, shareDocumentSchema } from '@/lib/validation';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const activeUser = await getActiveUser();
    const access = await getDocumentWithAccess(prisma, id, activeUser.id);

    if (access.status === 'NOT_FOUND') {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (access.status === 'FORBIDDEN' || access.role !== 'OWNER') {
      return NextResponse.json(
        { error: 'Forbidden: only the document owner can manage sharing' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = shareDocumentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid share payload' },
        { status: 400 }
      );
    }

    let targetUser = null;

    if (parsed.data.userId) {
      targetUser = await prisma.user.findUnique({
        where: { id: parsed.data.userId },
      });
      if (!targetUser) {
        return NextResponse.json({ error: 'Target user not found' }, { status: 404 });
      }
    } else if (parsed.data.email) {
      targetUser = await prisma.user.findUnique({
        where: { email: parsed.data.email },
      });
      if (!targetUser) {
        targetUser = await prisma.user.create({
          data: {
            id: `user_${crypto.randomUUID().slice(0, 8)}`,
            name: parsed.data.name ?? deriveNameFromEmail(parsed.data.email),
            email: parsed.data.email,
            avatarColor: pickAvatarColor(parsed.data.email),
          },
        });
      }
    }

    if (!targetUser) {
      return NextResponse.json({ error: 'Target user not found' }, { status: 404 });
    }

    if (targetUser.id === access.document.ownerId) {
      return NextResponse.json(
        { error: 'Owner already has full access to this document' },
        { status: 400 }
      );
    }

    const cleanNote = parsed.data.note?.trim() ? parsed.data.note.trim() : null;

    const share = await prisma.documentShare.upsert({
      where: {
        documentId_userId: {
          documentId: id,
          userId: targetUser.id,
        },
      },
      update: {
        role: parsed.data.role,
        ...(parsed.data.note !== undefined ? { note: cleanNote } : {}),
      },
      create: {
        documentId: id,
        userId: targetUser.id,
        role: parsed.data.role,
        note: cleanNote,
      },
      include: {
        user: true,
      },
    });

    return NextResponse.json({ share });
  } catch (error) {
    console.error('POST /api/documents/[id]/share error:', error);
    return NextResponse.json({ error: 'Failed to update sharing settings' }, { status: 500 });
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

    if (access.status === 'FORBIDDEN' || access.role !== 'OWNER') {
      return NextResponse.json(
        { error: 'Forbidden: only the document owner can remove collaborators' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = deleteShareSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid delete share payload' },
        { status: 400 }
      );
    }

    await prisma.documentShare.deleteMany({
      where: {
        documentId: id,
        userId: parsed.data.userId,
      },
    });

    return NextResponse.json({ removed: true });
  } catch (error) {
    console.error('DELETE /api/documents/[id]/share error:', error);
    return NextResponse.json({ error: 'Failed to remove collaborator' }, { status: 500 });
  }
}
