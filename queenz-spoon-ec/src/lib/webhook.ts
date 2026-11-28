// カスタムアプリ：Shopify Webhook の受け取り（仕様 7・8章）
// - 署名（HMAC-SHA256）を必ず検証する
// - X-Shopify-Event-Id で重複を見分け、同じイベントで注文の書き換えを二重に行わない
// - 注文作成時：ギフト注文の印付け（タグ・金額非表示フラグ）、発送フレーバーの記録、配送指定の再確認

import crypto from 'node:crypto';
import { CART_ATTR, LINE_ATTR } from './attributes';
import { validateDeliverySelection } from './delivery';
import { prefectureFromCode } from './jp-prefectures';

export function verifyShopifyHmac(rawBody: string, hmacHeader: string | null, secret: string | undefined): boolean {
  if (!hmacHeader || !secret) return false;
  const digest = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64');
  const a = Buffer.from(digest);
  const b = Buffer.from(hmacHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** 処理済みイベントの記録。本番は Supabase（任意）など永続ストアを使う */
export interface EventStore {
  /** 初めてのイベントなら true を返して記録する。すでにあれば false */
  claim(eventId: string): Promise<boolean>;
  /** 処理に失敗したときに記録を消す（Shopify の再送で、もう一度処理できるように） */
  release(eventId: string): Promise<void>;
}

export class MemoryEventStore implements EventStore {
  private seen = new Map<string, number>();
  constructor(private ttlMs = 1000 * 60 * 60 * 48) {}
  async claim(eventId: string) {
    const now = Date.now();
    for (const [k, t] of this.seen) if (now - t > this.ttlMs) this.seen.delete(k);
    if (this.seen.has(eventId)) return false;
    this.seen.set(eventId, now);
    return true;
  }
  async release(eventId: string) {
    this.seen.delete(eventId);
  }
}

/** Supabase の webhook_events テーブル（event_id に一意制約）に入れる。重複なら 409 */
export class SupabaseEventStore implements EventStore {
  constructor(private url: string, private key: string) {}
  async claim(eventId: string) {
    const res = await fetch(`${this.url}/rest/v1/webhook_events`, {
      method: 'POST',
      headers: { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ event_id: eventId }),
    });
    if (res.status === 409) return false;
    if (!res.ok) throw new Error(`event store ${res.status}`);
    return true;
  }
  async release(eventId: string) {
    await fetch(`${this.url}/rest/v1/webhook_events?event_id=eq.${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
      headers: { apikey: this.key, Authorization: `Bearer ${this.key}` },
    });
  }
}

// ---- 注文作成（orders/create）の処理 ----

export interface WebhookOrder {
  id: number;
  admin_graphql_api_id: string;
  created_at: string;
  note_attributes?: { name: string; value: string }[];
  /** province は言語設定で "Tōkyō" などになるため使わない。province_code（"JP-13"）で判定する */
  shipping_address?: { province?: string; province_code?: string; zip?: string } | null;
  line_items: { title: string; quantity: number; product_id?: number | null; variant_id?: number | null; properties?: { name: string; value: string }[] }[];
}

export interface AdminActions {
  addTags(orderGid: string, tags: string[]): Promise<void>;
  setMetafields(orderGid: string, fields: { namespace: string; key: string; type: string; value: string }[]): Promise<void>;
  /** フレーバー（単品商品）の在庫を減らす。delta は負の数 */
  adjustInventory(changes: { handle: string; delta: number }[], reason: string): Promise<void>;
}

export interface OrderPlan {
  tags: string[];
  metafields: { namespace: string; key: string; type: string; value: string }[];
  notes: string[];
  /** INVENTORY_MODE=webhook のときに減らす在庫（フレーバーごとの合計） */
  inventory: { handle: string; delta: number }[];
}

export const variantGid = (id: number | string | null | undefined) => (id ? `gid://shopify/ProductVariant/${String(id).split('/').pop()}` : '');

/**
 * 注文から、書き込む内容を決める（書き込み自体はしない。テストしやすいように分けている）。
 * fixedBundles：おまかせ（固定バンドル）の中身。キーはセットのバリアント ID（gid）。商品名では突き合わせない。
 */
export function planOrderCreated(order: WebhookOrder, fixedBundles: Record<string, { handle: string; quantity: number }[]> = {}): OrderPlan {
  const attrs = Object.fromEntries((order.note_attributes ?? []).map((a) => [a.name, a.value]));
  const plan: OrderPlan = { tags: [], metafields: [], notes: [], inventory: [] };

  if (attrs[CART_ATTR.gift] === 'true') {
    plan.tags.push('gift', 'hide-prices');
    plan.metafields.push({ namespace: 'custom', key: 'hide_prices', type: 'boolean', value: 'true' });
  }

  // 発送したフレーバーを注文ごとに残す（過去の注文には当時の中身が残る）
  const shipped: { line: string; variantId: string; flavors: { handle: string; quantity: number }[] }[] = [];
  const totals = new Map<string, number>();
  for (const li of order.line_items) {
    const vid = variantGid(li.variant_id);
    const prop = li.properties?.find((p) => p.name === LINE_ATTR.bundleFlavors)?.value;
    let flavors: { handle: string; quantity: number }[] | undefined;
    if (prop) {
      try {
        flavors = JSON.parse(prop);
      } catch {
        plan.notes.push(`「${li.title}」のフレーバー指定を読めませんでした`);
      }
    } else if (vid && fixedBundles[vid]) {
      flavors = fixedBundles[vid];
    }
    if (flavors) {
      const perLine = flavors.map((f) => ({ handle: f.handle, quantity: f.quantity * li.quantity }));
      shipped.push({ line: li.title, variantId: vid, flavors: perLine });
      for (const f of perLine) totals.set(f.handle, (totals.get(f.handle) ?? 0) + f.quantity);
    }
  }
  if (shipped.length) plan.metafields.push({ namespace: 'custom', key: 'shipped_flavors', type: 'json', value: JSON.stringify(shipped) });
  plan.inventory = [...totals.entries()].map(([handle, q]) => ({ handle, delta: -q }));

  // 配送指定の再確認（チェックアウトで住所を変えた場合など）
  const pref = attrs[CART_ATTR.deliveryPrefecture];
  const actual = prefectureFromCode(order.shipping_address?.province_code);
  if (pref && actual && pref !== actual) {
    plan.tags.push('delivery-check');
    plan.notes.push(`カートで選んだ都道府県（${pref}）と配送先（${actual}）が違います`);
  }
  const err = validateDeliverySelection(
    { prefecture: actual || pref, date: attrs[CART_ATTR.deliveryDate] || undefined, timeSlot: attrs[CART_ATTR.deliveryTime] || undefined, postalCode: order.shipping_address?.zip },
    new Date(order.created_at),
  );
  if (err) {
    if (!plan.tags.includes('delivery-check')) plan.tags.push('delivery-check');
    plan.notes.push(err);
  }
  if (plan.notes.length) plan.metafields.push({ namespace: 'custom', key: 'staff_notes', type: 'multi_line_text_field', value: plan.notes.join('\n') });
  return plan;
}

/**
 * 在庫の引当方法（仕様 8章［要検証］）
 * - bundle（既定）：Shopify のバンドル（固定バンドル＋Cart Transform）が構成品の在庫を減らす。Webhook では在庫を触らない
 * - webhook：バンドルを使わず、注文作成の Webhook でフレーバーの在庫を減らす
 */
export function inventoryMode(): 'bundle' | 'webhook' {
  return process.env.INVENTORY_MODE === 'webhook' ? 'webhook' : 'bundle';
}

export async function applyPlan(orderGid: string, plan: OrderPlan, admin: AdminActions, mode: 'bundle' | 'webhook' = inventoryMode()) {
  if (plan.tags.length) await admin.addTags(orderGid, plan.tags);
  if (plan.metafields.length) await admin.setMetafields(orderGid, plan.metafields);
  if (mode === 'webhook' && plan.inventory.length) await admin.adjustInventory(plan.inventory, `order ${orderGid}`);
}
