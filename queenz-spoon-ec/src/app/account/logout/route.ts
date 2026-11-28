import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/customer';

export async function POST(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const res = NextResponse.redirect(new URL('/account', origin), { status: 303 });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
