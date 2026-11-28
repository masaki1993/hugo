'use server';

import { headers } from 'next/headers';
import { isDemo } from '@/lib/commerce';
import { adminConfigured, subscribeNewsletter } from '@/lib/shopify/admin';

// 同じ接続元からの連続した登録を止める（1時間に5回まで。1台ごとの簡易な制限。本格的な対策は WAF・CAPTCHA で）
const hits = new Map<string, number[]>();
function limited(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 5;
}

/** メールマガジンの登録。Shopify では顧客のメール配信の同意として記録する（Admin API・サーバー側だけ） */
export async function subscribe(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const e = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 254) return { ok: false, error: 'メールアドレスの形をご確認ください' };
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (limited(ip)) return { ok: false, error: '時間をおいてもう一度お試しください' };
  if (isDemo()) return { ok: true }; // デモでは保存しない
  if (!adminConfigured()) return { ok: false, error: 'ただいま登録を受け付けていません' };
  try {
    await subscribeNewsletter(e);
    return { ok: true };
  } catch (err) {
    console.error('newsletter subscribe failed', err);
    return { ok: false, error: '登録できませんでした。時間をおいてもう一度お試しください' };
  }
}
