import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, hashSecret } from '@/lib/auth';
import { isPrimaryAdminEmail } from '@/lib/accessFlow';
import { prisma } from '@/lib/prisma';
import { readSessionToken } from '@/lib/sessionCookie';

export const dynamic = 'force-dynamic';

async function requireAdmin() {
  const cookieStore = await cookies();
  const token = await readSessionToken(cookieStore.get(SESSION_COOKIE)?.value);
  if (!token) return null;
  const session = await prisma.authSession.findUnique({ where: { tokenHash: hashSecret(token) } });
  if (!session || session.expiresAt < new Date()) return null;
  if (isPrimaryAdminEmail(session.email)) return session.email;
  const user = await prisma.user.findUnique({ where: { email: session.email } });
  return user?.role === 'ADMIN' && user.status === 'active' ? session.email : null;
}

export async function GET() {
  if (!await requireAdmin()) return NextResponse.json({ message: 'Admin only.' }, { status: 403 });
  const [users, requests] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, email: true, image: true, department: true, role: true, status: true, provider: true, createdAt: true, updatedAt: true } }),
    prisma.accessRequest.findMany({ orderBy: { requestedAt: 'desc' } }),
  ]);
  return NextResponse.json({ users, requests });
}

export async function PATCH(request: Request) {
  const adminEmail = await requireAdmin();
  if (!adminEmail) return NextResponse.json({ message: 'Admin only.' }, { status: 403 });
  const body = await request.json() as { userId?: string; role?: string; status?: string; department?: string };
  if (!body.userId) return NextResponse.json({ message: 'userId required.' }, { status: 400 });
  const target = await prisma.user.findUnique({ where: { id: body.userId } });
  if (!target) return NextResponse.json({ message: 'User not found.' }, { status: 404 });
  if (target.email && isPrimaryAdminEmail(target.email) && body.status && body.status !== 'active') {
    return NextResponse.json({ message: 'The primary administrator cannot be blocked.' }, { status: 400 });
  }
  const user = await prisma.user.update({
    where: { id: body.userId },
    data: {
      role: body.role && ['ADMIN', 'STAFF', 'VOLUNTEER'].includes(body.role) ? body.role : undefined,
      status: body.status && ['active', 'pending', 'blocked'].includes(body.status) ? body.status : undefined,
      department: body.department ?? undefined,
    },
  });
  if (user.email && user.status === 'active') {
    await prisma.accessRequest.updateMany({ where: { email: user.email }, data: { status: 'APPROVED', reviewedAt: new Date() } });
  }
  return NextResponse.json({ user });
}
