import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getBaseUrl, normalizeEmail } from '@/lib/auth';
import { isPrimaryAdminEmail } from '@/lib/accessFlow';
import { prisma } from '@/lib/prisma';
import { createApprovedSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieStore = await cookies();
  const savedState = cookieStore.get('google_oauth_state')?.value;
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, request.url));

  if (!code || !state || state !== savedState) return fail('google-state');
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return fail('google-not-configured');

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id: clientId, client_secret: clientSecret,
      redirect_uri: `${getBaseUrl(request.url)}/api/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  if (!tokenRes.ok) return fail('google-token');
  const tokens = await tokenRes.json() as { access_token?: string };
  if (!tokens.access_token) return fail('google-token');

  const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) return fail('google-profile');
  const profile = await profileRes.json() as { sub: string; email?: string; email_verified?: boolean; name?: string; picture?: string };
  if (!profile.email || profile.email_verified === false) return fail('google-email');
  const email = normalizeEmail(profile.email);
  const isAdmin = isPrimaryAdminEmail(email);

  const existing = await prisma.user.findUnique({ where: { email } });
  const access = await prisma.accessRequest.findUnique({ where: { email } });
  const approved = isAdmin || existing?.status === 'active' && existing?.provider === 'google' || access?.status === 'APPROVED';

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      name: profile.name ?? existing?.name, image: profile.picture ?? existing?.image,
      provider: 'google', providerId: profile.sub, emailVerified: new Date(),
      role: isAdmin ? 'ADMIN' : existing?.role ?? 'STAFF',
      status: approved ? 'active' : existing?.status ?? 'pending',
    },
    create: {
      email, name: profile.name, image: profile.picture, provider: 'google',
      providerId: profile.sub, emailVerified: new Date(),
      role: isAdmin ? 'ADMIN' : 'STAFF', status: approved ? 'active' : 'pending',
    },
  });

  if (!approved || user.status !== 'active') {
    if (!access) {
      await prisma.accessRequest.create({
        data: { email, name: profile.name, status: 'PENDING', adminToken: crypto.randomUUID() },
      }).catch(() => null);
    }
    return fail('pending-approval');
  }

  await createApprovedSession(email);
  const response = NextResponse.redirect(new URL('/dashboard', request.url));
  response.cookies.delete('google_oauth_state');
  return response;
}
