// ヘッダーのカートの点数。ページ本体をキャッシュできるように、点数だけをここから読む。
import { NextResponse } from 'next/server';
import { getCart } from '@/app/actions';

export const dynamic = 'force-dynamic';

export async function GET() {
  // 読めないときは 0 と表示する（ヘッダーの点数のために、ページ全体を失敗にしない）
  const cart = await getCart().catch(() => null);
  return NextResponse.json({ count: cart?.totalQuantity ?? 0 }, { headers: { 'Cache-Control': 'private, no-store' } });
}
