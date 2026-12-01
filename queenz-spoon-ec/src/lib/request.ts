import 'server-only';
import { headers } from 'next/headers';

/**
 * 接続元の IP。Vercel が付けるヘッダーを優先する（x-forwarded-for の先頭は、利用者が自由に書けるので信用しない）。
 * リクエストの外（ビルド時など）では null。
 */
export async function clientIp(): Promise<string | null> {
  try {
    const h = await headers();
    const vercel = h.get('x-vercel-forwarded-for');
    if (vercel) return vercel.split(',')[0].trim();
    // Vercel 以外：いちばん手前のプロキシが足した値（x-forwarded-for の最後の要素）を使う。なければ x-real-ip
    const xff = h.get('x-forwarded-for');
    return (xff ? xff.split(',').pop()!.trim() : h.get('x-real-ip')?.trim()) || null;
  } catch {
    return null;
  }
}

// 連続した操作を止める簡易な制限（1台ごと・メモリ上）。台数が増える本番では、Vercel WAF のレート制限を主にして、これは最後の歯止めにする
const hits = new Map<string, number[]>();
let lastSweep = 0;

export function rateLimited(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  if (now - lastSweep > 60_000) {
    // 古い記録を捨てる（キーが増え続けないように）
    for (const [k, v] of hits) if (!v.some((t) => now - t < 3600_000)) hits.delete(k);
    lastSweep = now;
  }
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > max;
}

/** この接続元からの操作が多すぎるか（name ごとに数える） */
export async function tooMany(name: string, max: number, windowMs: number): Promise<boolean> {
  const ip = await clientIp();
  // 接続元がわからない環境では数えない（全員を1つの枠に入れると、少しの操作で全員が止まってしまう）。その場合は WAF に任せる
  if (!ip) return false;
  return rateLimited(`${name}:${ip}`, max, windowMs);
}
