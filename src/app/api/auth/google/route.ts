import { NextResponse } from 'next/server';
import { createToken, getBaseUrl } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(new URL('/login?error=google-not-configured', request.url));
  }
  const state = createToken(16);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${getBaseUrl(request.url)}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  const response = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  response.cookies.set('google_oauth_state', state, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    path: '/', maxAge: 600,
  });
  return response;
}
