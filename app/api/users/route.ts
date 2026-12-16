import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { AUTH_COOKIE_NAME, getAllUsers } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ensureSeeded } from '@/lib/seed-data';
import { pickAvatarColor } from '@/lib/user-utils';
import { createUserSchema } from '@/lib/validation';

export async function GET() {
  try {
    const users = await getAllUsers();
    return NextResponse.json({ users });
  } catch (error) {
    console.error('GET /api/users error:', error);
    return NextResponse.json({ error: 'Failed to load users' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded(prisma);
    const body = await request.json().catch(() => null);
    const parsed = createUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid user payload' },
        { status: 400 }
      );
    }

    const { name, email, switchTo } = parsed.data;

    const existing = await prisma.user.findUnique({
      where: { email },
    });

    if (existing) {
      return NextResponse.json(
        { error: 'A user with this email already exists.' },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        id: `user_${crypto.randomUUID().slice(0, 8)}`,
        name,
        email,
        avatarColor: pickAvatarColor(email),
      },
    });

    const response = NextResponse.json({ user }, { status: 201 });
    if (switchTo) {
      response.cookies.set(AUTH_COOKIE_NAME, user.id, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return response;
  } catch (error) {
    console.error('POST /api/users error:', error);
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
  }
}
