import { cookies } from 'next/headers';
import type { User } from '@prisma/client';
import { prisma } from './prisma';
import { DEFAULT_USER_EMAIL, ensureSeeded } from './seed-data';

export const AUTH_COOKIE_NAME = 'ajaia_user_id';

export async function getActiveUser(): Promise<User> {
  await ensureSeeded(prisma);

  const cookieStore = await cookies();
  const cookieUserId = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (cookieUserId) {
    const user = await prisma.user.findUnique({
      where: { id: cookieUserId },
    });
    if (user) {
      return user;
    }
  }

  const defaultUser = await prisma.user.findUnique({
    where: { email: DEFAULT_USER_EMAIL },
  });
  if (defaultUser) {
    return defaultUser;
  }

  const fallbackUser = await prisma.user.findFirst({
    orderBy: { name: 'asc' },
  });
  if (!fallbackUser) {
    throw new Error('No users found in database after seeding.');
  }
  return fallbackUser;
}

export async function getAllUsers(): Promise<User[]> {
  await ensureSeeded(prisma);
  return prisma.user.findMany({
    orderBy: { name: 'asc' },
  });
}
