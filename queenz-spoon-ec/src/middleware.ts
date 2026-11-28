// マイページを開くとき、アクセストークンの期限が近ければ取り直す（Server Component では Cookie を書けないため、ここで行う）
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, needsRefresh, openSession, refreshSession, sealSession } from '@/lib/customer';

export const config = { matcher: ['/account/:path*'], runtime: 'nodejs' };

export async function middleware(req: NextRequest) {
  const raw = req.cookies.get(SESSION_COOKIE)?.value;
  let session = null;
  try {
    session = openSession(raw, { allowExpired: true });
  } catch {
    return NextResponse.next();
  }
  if (!session || !needsRefresh(session)) return NextResponse.next();
  const fresh = await refreshSession(session);
  if (!fresh) {
    // 取り直せなかったとき：同時に開いた別の画面が先に取り直している場合があるので、Cookie は消さずに進む。
    // 本当に期限が切れていれば、ページ側で「ログインしてください」になる
    return NextResponse.next();
  }
  const sealed = sealSession(fresh);
  // この要求の中でも新しいトークンが使われるように、要求側の Cookie も差し替える
  req.cookies.set(SESSION_COOKIE, sealed);
  const res = NextResponse.next({ request: { headers: req.headers } });
  res.cookies.set(SESSION_COOKIE, sealed, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  return res;
}
