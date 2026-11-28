import { NextResponse, type NextRequest } from 'next/server';
import { ID_TOKEN_COOKIE, SESSION_COOKIE, logoutUrl, openText } from '@/lib/customer';

export async function POST(req: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
  // Shopify 側のログイン状態も終わらせる（デモではそのままマイページへ）
  const shopify = await logoutUrl(openText(req.cookies.get(ID_TOKEN_COOKIE)?.value), `${origin}/account`).catch(() => null);
  const res = NextResponse.redirect(shopify ?? new URL('/account', origin), { status: 303 });
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(ID_TOKEN_COOKIE);
  return res;
}
