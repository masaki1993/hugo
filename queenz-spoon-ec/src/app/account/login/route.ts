import { NextResponse } from 'next/server';
import { PKCE_COOKIE, accountMode, authorizationUrl, pkcePair } from '@/lib/customer';

/** ログイン：Shopify の新顧客アカウント（メール＋ワンタイムコード）へ。デモではサンプル会員の選択画面へ */
export async function GET(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const mode = accountMode();
  if (mode === 'demo') return NextResponse.redirect(new URL('/account/demo-login', origin));
  if (mode === 'unavailable') return NextResponse.redirect(new URL('/account', origin));
  const { verifier, challenge, state, nonce } = pkcePair();
  const url = await authorizationUrl(`${origin}/account/callback`, challenge, state, nonce);
  const res = NextResponse.redirect(url);
  res.cookies.set(PKCE_COOKIE, JSON.stringify({ verifier, state, nonce }), { httpOnly: true, secure: true, sameSite: 'lax', path: '/account', maxAge: 600 });
  return res;
}
