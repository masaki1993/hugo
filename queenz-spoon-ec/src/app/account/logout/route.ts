import { siteOrigin } from '@/lib/site';
import { NextResponse, type NextRequest } from 'next/server';
import { ID_TOKEN_COOKIE, SESSION_COOKIE, accountMode, logoutUrl, openText } from '@/lib/customer';

export async function POST(req: NextRequest) {
  const origin = siteOrigin(req.nextUrl.origin);
  // ほかのサイトに置かれたフォームからのログアウト（いやがらせ）を受け付けない
  const from = req.headers.get('origin');
  if (from && from !== req.nextUrl.origin && from !== origin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  // Shopify 側のログイン状態も終わらせる（デモではそのままマイページへ）
  const shopify = await logoutUrl(openText(req.cookies.get(ID_TOKEN_COOKIE)?.value), `${origin}/account`).catch(() => null);
  const res = NextResponse.redirect(shopify ?? new URL('/account', origin), { status: 303 });
  res.cookies.delete(SESSION_COOKIE);
  res.cookies.delete(ID_TOKEN_COOKIE);
  // ログイン中に会員と結び付けたカートは、ログアウトで手放す（共用の端末で、次の人のチェックアウトが前の会員につながらないように）
  if (accountMode() === 'shopify') res.cookies.delete('qs_cart');
  return res;
}
