// 繁忙期の「1日あたりの出荷上限」のための、出荷日ごとの件数（仕様 4章［要検証］）。
// 配送日時アプリが上限を扱えない場合の自作分。Supabase（任意）に出荷日ごとの件数を持つ。
// Supabase がなければ空（上限なしとして動く）。注文・顧客の正本は持たない。
//
//   create table shipments_by_day (ship_date date primary key, count int not null default 0);
//   create function increment_shipment(d date) returns void language sql as
//     $$ insert into shipments_by_day (ship_date, count) values (d, 1)
//        on conflict (ship_date) do update set count = shipments_by_day.count + 1 $$;

import { addDays, deliveryDateOptions, earliestShipDate, regionOf, deliveryRules } from './delivery';

function cfg() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

/** 出荷日 → 件数。繁忙期の期間だけ読めば足りる */
export async function bookedShipments(): Promise<Record<string, number>> {
  const c = cfg();
  if (!c || !deliveryRules.peakPeriods.length) return {};
  try {
    const res = await fetch(`${c.url}/rest/v1/shipments_by_day?select=ship_date,count`, { headers: { apikey: c.key, Authorization: `Bearer ${c.key}` }, cache: 'no-store' });
    if (!res.ok) return {};
    const rows = (await res.json()) as { ship_date: string; count: number }[];
    return Object.fromEntries(rows.map((r) => [r.ship_date, r.count]));
  } catch {
    return {};
  }
}

/** 注文1件ぶん、出荷日の件数を1増やす */
export async function countShipment(deliveryDate: string | undefined, prefecture: string | undefined, orderedAt: Date): Promise<void> {
  const c = cfg();
  if (!c) return;
  const region = prefecture ? regionOf(prefecture) : null;
  const ship = deliveryDate && region ? addDays(deliveryDate, -deliveryRules.transitDaysByRegion[region]) : (prefecture && deliveryDateOptions(orderedAt, prefecture)[0]?.shipDate) || earliestShipDate(orderedAt);
  await fetch(`${c.url}/rest/v1/rpc/increment_shipment`, { method: 'POST', headers: { apikey: c.key, Authorization: `Bearer ${c.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ d: ship }) });
}
