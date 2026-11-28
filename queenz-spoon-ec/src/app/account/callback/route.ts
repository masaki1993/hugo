import { NextResponse, type NextRequest } from 'next/server';
import { PKCE_COOKIE, SESSION_COOKIE, exchangeCode, sealSession } from '@/lib/customer';

export async function GET(req: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const saved = req.cookies.get(PKCE_COOKIE)?.value;
  let pkce: { verifier: string; state: string } | null = null;
  try {
    pkce = saved ? JSON.parse(saved) : null;
  } catch {
    pkce = null;
  }
  if (!code || !pkce || pkce.state !== state) return NextResponse.redirect(new URL('/account?error=login', origin));
  const session = await exchangeCode(code, pkce.verifier, `${origin}/account/callback`);
  const res = NextResponse.redirect(new URL('/account', origin));
  res.cookies.set(SESSION_COOKIE, sealSession(session), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 7 });
  res.cookies.delete(PKCE_COOKIE);
  return res;
}
