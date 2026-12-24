import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { SESSION_COOKIE, hashSecret } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { readSessionToken } from '@/lib/sessionCookie';

export async function POST() {
  const cookieStore = await cookies();
  const token = await readSessionToken(cookieStore.get(SESSION_COOKIE)?.value);

  if (token) {
    try {
      await prisma.authSession.deleteMany({
        where: { tokenHash: hashSecret(token) },
      });
    } catch {}
  }

  const response = NextResponse.json({ message: 'Logged out.' });
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: new Date(0),
    maxAge: 0,
  });
  return response;
}
