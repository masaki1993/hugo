// 繁忙期の「1日あたりの出荷上限」のための、出荷日ごとの件数（仕様 4章［要検証］）。
// 配送日時アプリが上限を扱えない場合の自作分。Supabase（任意）に出荷日ごとの件数を持つ。
// Supabase がなければ空（上限なしとして動く）。注文・顧客の正本は持たない。
//
// 注文ごとに1行（注文 ID が主キー）で持つので、同じ注文の Webhook を何度処理しても件数は増えない。
//
//   create table shipments (order_id text primary key, ship_date date not null);
//   create view shipments_by_day with (security_invoker = true) as select ship_date, count(*)::int as count from shipments group by ship_date;
//   alter table shipments enable row level security;   -- 公開用のキーからは読み書きさせない（定義の全体は docs/shopify-setup.md 6章）
//
// 上限は「目安」：カートで日付を選んでから注文が確定するまでの間は枠を押さえないので、同時の注文で上限を少し超えることがある。
// 超えた注文は Webhook が delivery-check タグを付けるので、出荷担当が調整する。

import { deliveryRules, tokyoNow } from './delivery';

function cfg() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

/**
 * この注文を除いた出荷件数（Webhook をやり直すとき用）。すでに記録済みの自分の1件を、上限の判定に数えない
 */
export async function bookedShipmentsExcluding(orderId: string): Promise<Record<string, number>> {
  const c = cfg();
  const booked = await bookedShipments();
  if (!c || !Object.keys(booked).length) return booked;
  try {
    const res = await fetch(`${c.url}/rest/v1/shipments?select=ship_date&order_id=eq.${encodeURIComponent(orderId)}`, { headers: { apikey: c.key, Authorization: `Bearer ${c.key}` }, cache: 'no-store', signal: AbortSignal.timeout(3000) });
    const own = res.ok ? ((await res.json()) as { ship_date: string }[])[0]?.ship_date : undefined;
    if (own && booked[own]) booked[own] -= 1;
  } catch {
    /* 読めなければ、そのままの件数で判定する */
  }
  return booked;
}

/** 出荷日 → 件数。繁忙期の期間だけ読めば足りる */
export async function bookedShipments(): Promise<Record<string, number>> {
  const c = cfg();
  if (!c || !deliveryRules.peakPeriods.length) return {};
  try {
    const res = await fetch(`${c.url}/rest/v1/shipments_by_day?select=ship_date,count&ship_date=gte.${tokyoNow(new Date()).date}`, { headers: { apikey: c.key, Authorization: `Bearer ${c.key}` }, cache: 'no-store', signal: AbortSignal.timeout(3000) });
    if (!res.ok) {
      console.error(`出荷件数を読めませんでした（${res.status}）。上限なしとして続けます`);
      return {};
    }
    const rows = (await res.json()) as { ship_date: string; count: number }[];
    return Object.fromEntries(rows.map((r) => [r.ship_date, r.count]));
  } catch {
    return {};
  }
}

async function write(path: string, init: RequestInit & { prefer?: string }): Promise<void> {
  const c = cfg();
  if (!c) return;
  const res = await fetch(`${c.url}/rest/v1/shipments${path}`, { ...init, headers: { apikey: c.key, Authorization: `Bearer ${c.key}`, 'Content-Type': 'application/json', Prefer: init.prefer ?? 'return=minimal' }, signal: AbortSignal.timeout(3000) });
  // 記録に失敗したら知らせる（気づかないまま繁忙期の上限がずれないように）
  if (!res.ok) throw new Error(`出荷件数を記録できませんでした（${res.status}）`);
}

/** 注文の出荷日を記録する。同じ注文をもう一度記録しても、件数は増えない */
export async function recordShipment(orderId: string, shipDate: string): Promise<void> {
  await write('?on_conflict=order_id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: JSON.stringify({ order_id: orderId, ship_date: shipDate }) });
}

/** キャンセルされた注文を、件数から外す */
export async function removeShipment(orderId: string): Promise<void> {
  await write(`?order_id=eq.${encodeURIComponent(orderId)}`, { method: 'DELETE' });
}
