import { siteOrigin } from '@/lib/site';
import { NextResponse, type NextRequest } from 'next/server';
import { ID_TOKEN_COOKIE, PKCE_COOKIE, SESSION_COOKIE, exchangeCode, nonceMatches, sealSession, sealText } from '@/lib/customer';

const cookie = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };

export async function GET(req: NextRequest) {
  const origin = siteOrigin(req.nextUrl.origin);
  const fail = () => {
    const r = NextResponse.redirect(new URL('/account?error=login', origin));
    r.cookies.set(PKCE_COOKIE, '', { path: '/account', maxAge: 0 });
    return r;
  };
  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const saved = req.cookies.get(PKCE_COOKIE)?.value;
  let pkce: { verifier: string; state: string; nonce?: string } | null = null;
  try {
    pkce = saved ? JSON.parse(saved) : null;
  } catch {
    pkce = null;
  }
  if (!code || !pkce || pkce.state !== state) return fail();
  try {
    const { session, idToken } = await exchangeCode(code, pkce.verifier, `${origin}/account/callback`);
    if (!nonceMatches(idToken, pkce.nonce)) return fail();
    const res = NextResponse.redirect(new URL('/account', origin));
    // Cookie は30日。アクセストークン（約1時間）は middleware がリフレッシュトークンで取り直す
    res.cookies.set(SESSION_COOKIE, sealSession(session), { ...cookie, maxAge: 60 * 60 * 24 * 30 });
    if (idToken) res.cookies.set(ID_TOKEN_COOKIE, sealText(idToken), { ...cookie, maxAge: 60 * 60 * 24 * 30 });
    res.cookies.set(PKCE_COOKIE, '', { path: '/account', maxAge: 0 });
    return res;
  } catch (e) {
    console.error('login callback failed', e);
    return fail();
  }
}
