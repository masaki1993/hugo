'use server';

import { isDemo } from '@/lib/commerce';
import { adminConfigured, subscribeNewsletter } from '@/lib/shopify/admin';

/** メールマガジンの登録。Shopify では顧客のメール配信の同意として記録する（Admin API・サーバー側だけ） */
export async function subscribe(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const e = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 254) return { ok: false, error: 'メールアドレスの形をご確認ください' };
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
