import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, getActiveUser, getAllUsers } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ensureSeeded } from '@/lib/seed-data';
import { switchUserSchema } from '@/lib/validation';

export async function GET() {
  try {
    const [activeUser, users] = await Promise.all([getActiveUser(), getAllUsers()]);
    return NextResponse.json({ activeUser, users });
  } catch (error) {
    console.error('GET /api/auth/switch error:', error);
    return NextResponse.json({ error: 'Failed to load user session' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded(prisma);
    const body = await request.json().catch(() => null);
    const parsed = switchUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid request payload' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const response = NextResponse.json({ user });
    response.cookies.set(AUTH_COOKIE_NAME, user.id, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error) {
    console.error('POST /api/auth/switch error:', error);
    return NextResponse.json({ error: 'Failed to switch user' }, { status: 500 });
  }
}
