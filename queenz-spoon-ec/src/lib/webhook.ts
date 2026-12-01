// カスタムアプリ：Shopify Webhook の受け取り（仕様 7・8章）
// - 署名（HMAC-SHA256）を必ず検証する
// - X-Shopify-Event-Id で重複を見分け、同じイベントで注文の書き換えを二重に行わない
// - 注文作成時：ギフト注文の印付け（タグ・金額非表示フラグ）、発送フレーバーの記録、配送指定の再確認

import crypto from 'node:crypto';
import { CART_ATTR, LINE_ATTR } from './attributes';
import { earliestShipDate, isDateString, shipDateFor, validateDeliverySelection } from './delivery';
import { parseBundleFlavors } from './bundle';
import { prefectureFromCode } from './jp-prefectures';

export function verifyShopifyHmac(rawBody: string | Uint8Array, hmacHeader: string | null, secret: string | undefined): boolean {
  if (!hmacHeader || !secret) return false;
  const digest = crypto.createHmac('sha256', secret).update(typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody).digest('base64');
  const a = Buffer.from(digest);
  const b = Buffer.from(hmacHeader);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Webhook の重複判定。イベントごとに「処理中 → 完了」を記録する。
 * - 完了したイベントがもう一度届いたら、何もしない
 * - 処理中のまま止まったもの（サーバーが途中で落ちた・時間切れ）は、STALE_MS を過ぎたら次の再送で引き取ってやり直す
 * 本番は Supabase など、複数台で共有できる保存先を使う
 */
export type ClaimResult = 'claimed' | 'done' | 'processing';

export interface EventStore {
  /**
   * claimed：このイベントを処理してよい（初めて、または処理中のまま止まっていた）
   * done：処理済み（200 を返して再送を止める）
   * processing：ほかが処理中（まだ終わっていないので、あとで再送してもらう）
   */
  claim(eventId: string): Promise<ClaimResult>;
  /** 処理が終わった印を付ける（以後の再送は重複として扱う） */
  done(eventId: string): Promise<void>;
  /** 処理に失敗したときに記録を消す（Shopify の再送で、もう一度処理できるように） */
  release(eventId: string): Promise<void>;
}

/** 処理中のまま、これより長く止まっていたら引き取る（Shopify が待つのは5秒、関数の上限よりも長く取る） */
export const STALE_MS = 2 * 60_000;

export class MemoryEventStore implements EventStore {
  private seen = new Map<string, { at: number; done: boolean }>();
  constructor(private ttlMs = 1000 * 60 * 60 * 48, private now: () => number = Date.now) {}
  async claim(eventId: string) {
    const now = this.now();
    for (const [k, v] of this.seen) if (now - v.at > this.ttlMs) this.seen.delete(k);
    const cur = this.seen.get(eventId);
    if (cur?.done) return 'done' as const;
    if (cur && now - cur.at < STALE_MS) return 'processing' as const;
    this.seen.set(eventId, { at: now, done: false });
    return 'claimed' as const;
  }
  async done(eventId: string) {
    this.seen.set(eventId, { at: this.now(), done: true });
  }
  async release(eventId: string) {
    this.seen.delete(eventId);
  }
}

/** Supabase の webhook_events テーブル（event_id が主キー、status、claimed_at）。定義は docs/shopify-setup.md 6章 */
export class SupabaseEventStore implements EventStore {
  constructor(private url: string, private key: string) {}
  private req(path: string, init: RequestInit & { prefer?: string }) {
    return fetch(`${this.url}/rest/v1/webhook_events${path}`, {
      ...init,
      headers: { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json', Prefer: init.prefer ?? 'return=minimal' },
      signal: AbortSignal.timeout(3000),
    });
  }
  async claim(eventId: string) {
    const res = await this.req('', { method: 'POST', body: JSON.stringify({ event_id: eventId, status: 'processing' }) });
    if (res.ok) return 'claimed' as const;
    if (res.status !== 409) throw new Error(`event store ${res.status}`);
    // すでに記録がある。処理中のまま止まっているものだけ引き取る（条件つきの更新なので、同時に届いても1つだけが通る）
    const stale = new Date(Date.now() - STALE_MS).toISOString();
    const take = await this.req(`?event_id=eq.${encodeURIComponent(eventId)}&status=eq.processing&claimed_at=lt.${encodeURIComponent(stale)}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: JSON.stringify({ claimed_at: new Date().toISOString() }),
    });
    if (!take.ok) throw new Error(`event store ${take.status}`);
    if (((await take.json()) as unknown[]).length > 0) return 'claimed' as const;
    // 引き取れなかった：完了済みか、ほかがまだ処理中か
    const cur = await this.req(`?event_id=eq.${encodeURIComponent(eventId)}&select=status`, { method: 'GET' });
    if (!cur.ok) throw new Error(`event store ${cur.status}`);
    const rows = (await cur.json()) as { status: string }[];
    // 行がない（ちょうど消された）ときは、再送でやり直してもらう
    return rows[0]?.status === 'done' ? ('done' as const) : ('processing' as const);
  }
  async done(eventId: string) {
    const res = await this.req(`?event_id=eq.${encodeURIComponent(eventId)}`, { method: 'PATCH', body: JSON.stringify({ status: 'done' }) });
    // 印を付けられなくても処理は終わっている。次の再送でもう一度処理されるが、書き込みは同じ値の上書きなので害はない（在庫の調整だけは二重になりうるので知らせる）
    if (!res.ok) console.error(`webhook event ${eventId} を完了にできませんでした（${res.status}）`);
  }
  async release(eventId: string) {
    const res = await this.req(`?event_id=eq.${encodeURIComponent(eventId)}`, { method: 'DELETE' });
    // 消せなくても、処理中のまま STALE_MS を過ぎれば次の再送で引き取られる
    if (!res.ok) console.error(`webhook event ${eventId} の記録を消せませんでした（${res.status}）`);
  }
}

// ---- 注文作成（orders/create）の処理 ----

export interface WebhookOrder {
  id: number;
  admin_graphql_api_id: string;
  created_at: string;
  /** 作成の通知が、キャンセルのあとに届くことがある。入っていれば、在庫と出荷件数は動かさない */
  cancelled_at?: string | null;
  note_attributes?: { name: string; value: string }[];
  /** province は言語設定で "Tōkyō" などになるため使わない。province_code（"JP-13"）で判定する */
  shipping_address?: { province?: string; province_code?: string; zip?: string } | null;
  line_items: { title: string; quantity: number; product_id?: number | null; variant_id?: number | null; properties?: { name: string; value: string }[] }[];
}

/**
 * 注文の明細（Webhook の line_items と、Admin API の lineItems のどちらからも作れる共通の形）。
 * バンドルを展開した注文では、明細はフレーバー（構成品）になり、group に親のセットが入る。
 */
export interface OrderLine {
  title: string;
  quantity: number;
  variantId: string;
  /** フレーバー（構成品）のときのハンドル */
  handle?: string;
  bundleFlavors?: string;
  group?: { id: string; title: string; variantId: string; quantity: number };
}

export interface SetInfo {
  size: number;
  fixedFlavors?: { handle: string; quantity: number }[];
}

export interface Catalog {
  /** セットのバリアント ID（gid）→ セット */
  sets: Record<string, SetInfo>;
  /** フレーバーのハンドル → 名前（注文時点の名前を注文に写しておく） */
  flavorTitles: Record<string, string>;
}

export interface AdminActions {
  addTags(orderGid: string, tags: string[]): Promise<void>;
  setMetafields(orderGid: string, fields: { namespace: string; key: string; type: string; value: string }[]): Promise<void>;
  /** フレーバー（単品商品）の在庫を増減する（注文で負、キャンセルで正） */
  adjustInventory(changes: { handle: string; delta: number }[], reason: string): Promise<void>;
  /** バンドルを展開した注文の明細を、親のセットつきで読む（INVENTORY_MODE=bundle のとき） */
  getOrderLines(orderGid: string): Promise<OrderLine[]>;
  /** 注文に保存した記録（発送フレーバーと出荷予定日）を読む。キャンセルのときに、注文時点の中身で戻すため */
  isCancelled?(orderGid: string): Promise<boolean>;
  getOrderRecord(orderGid: string): Promise<{ shipped: ShippedSet[]; shipDate: string; inventoryAdjusted?: boolean } | null>;
}

export interface ShippedSet {
  /** 中身を確かめられなかったセット。在庫の調整（減らす・戻す）には使わない */
  skipInventory?: true;
  line: string;
  variantId: string;
  /** セットの数 */
  quantity: number;
  /** フレーバーごとの合計（セットの数を掛けたもの）。名前は注文時点のもの */
  flavors: { handle: string; title: string; quantity: number }[];
}

export interface OrderPlan {
  tags: string[];
  metafields: { namespace: string; key: string; type: string; value: string }[];
  notes: string[];
  /** INVENTORY_MODE=webhook のときに減らす在庫（フレーバーごとの合計） */
  inventory: { handle: string; delta: number }[];
  shipped: ShippedSet[];
  shipDate: string;
}

export const variantGid = (id: number | string | null | undefined) => (id ? `gid://shopify/ProductVariant/${String(id).split('/').pop()}` : '');

export function linesFromWebhook(order: WebhookOrder): OrderLine[] {
  return order.line_items.map((li) => ({
    title: li.title,
    quantity: li.quantity,
    variantId: variantGid(li.variant_id),
    bundleFlavors: li.properties?.find((p) => p.name === LINE_ATTR.bundleFlavors)?.value,
  }));
}

/** 明細から、セットごとの発送フレーバーをまとめる */
export function shippedSets(lines: OrderLine[], catalog: Catalog, notes: string[] = []): ShippedSet[] {
  // ハンドルは外から来る値。'constructor' などがオブジェクトの既定の項目に当たらないよう、自前の項目だけを見る
  const known = (h: string) => Object.hasOwn(catalog.flavorTitles, h);
  const title = (h: string) => (known(h) ? catalog.flavorTitles[h] : h);
  const out: ShippedSet[] = [];
  // 1) バンドルを展開した注文：同じ group の構成品をまとめる
  const groups = new Map<string, ShippedSet>();
  for (const l of lines) {
    if (!l.group) continue;
    const g = groups.get(l.group.id) ?? { line: l.group.title, variantId: l.group.variantId, quantity: l.group.quantity, flavors: [] };
    const handle = l.handle ?? l.title;
    const f = g.flavors.find((x) => x.handle === handle);
    if (f) f.quantity += l.quantity;
    else g.flavors.push({ handle, title: l.handle ? title(l.handle) : l.title, quantity: l.quantity });
    groups.set(l.group.id, g);
  }
  for (const g of groups.values()) {
    // 展開された構成品も確かめる：取り扱いのあるフレーバーか、個数がセットと合っているか
    const set = catalog.sets[g.variantId];
    const cups = g.flavors.reduce((n, f) => n + f.quantity, 0);
    const unknown = Object.keys(catalog.flavorTitles).length ? g.flavors.filter((f) => !known(f.handle)).map((f) => f.title) : [];
    if (set && cups !== set.size * g.quantity) notes.push(`「${g.line}」の構成品の数（${cups}個）が、セットの個数（${set.size}個 × ${g.quantity}）と合いません`);
    if (unknown.length) notes.push(`「${g.line}」に、フレーバー以外の商品が入っています（${unknown.join('、')}）`);
    out.push(g);
  }
  // 2) 展開していない注文：行の属性（選べる）か、固定の中身（おまかせ）から
  for (const l of lines) {
    if (l.group) continue;
    const set = catalog.sets[l.variantId];
    let flavors: { handle: string; quantity: number }[] | undefined;
    // 中身を確かめられたセットだけ、在庫の調整に使う（買い手が書ける値で、在庫を好きな数だけ動かせないように）
    let verified = true;
    if (l.bundleFlavors) {
      // 行の属性は公開トークンから書けるので、形の合うものだけ使う（配列でない・数が整数でない値で、処理を止めない）
      flavors = parseBundleFlavors(l.bundleFlavors) ?? undefined;
      if (!flavors) notes.push(`「${l.title}」のフレーバー指定を読めませんでした`);
      // 行の属性は公開トークンから書けるので、個数がセットの大きさと合っているかを確かめる
      const cups = (flavors ?? []).reduce((n, f) => n + (Number.isInteger(f.quantity) && f.quantity > 0 ? f.quantity : NaN), 0);
      const unknown = (flavors ?? []).filter((f) => !known(f.handle)).map((f) => f.handle);
      if (flavors && set && cups !== set.size) notes.push(`「${l.title}」のフレーバーの数（${Number.isNaN(cups) ? '不正' : cups}個）が、セットの個数（${set.size}個）と合いません`);
      const hasCatalog = Object.keys(catalog.flavorTitles).length > 0;
      if (unknown.length && hasCatalog) notes.push(`「${l.title}」に、取り扱いのないフレーバーが入っています（${unknown.join('、')}）`);
      verified = !!flavors && !!set && cups === set.size && (!hasCatalog || unknown.length === 0);
    } else if (set?.fixedFlavors) {
      flavors = set.fixedFlavors;
    }
    if (flavors) out.push({ line: l.title, variantId: l.variantId, quantity: l.quantity, ...(verified ? {} : { skipInventory: true as const }), flavors: flavors.map((f) => ({ handle: f.handle, title: title(f.handle), quantity: (Number(f.quantity) || 0) * l.quantity })) });
  }
  return out;
}

/**
 * 注文から、書き込む内容を決める（書き込み自体はしない。テストしやすいように分けている）。
 * lines を渡さなければ Webhook の明細から作る。
 */
export function planOrderCreated(order: WebhookOrder, catalog: Catalog = { sets: {}, flavorTitles: {} }, lines: OrderLine[] = linesFromWebhook(order), booked: Record<string, number> = {}): OrderPlan {
  const attrs = Object.fromEntries((order.note_attributes ?? []).map((a) => [a.name, a.value]));
  const plan: OrderPlan = { tags: [], metafields: [], notes: [], inventory: [], shipped: [], shipDate: '' };
  const check: string[] = [];

  if (attrs[CART_ATTR.gift] === 'true') {
    plan.tags.push('gift', 'hide-prices');
    plan.metafields.push({ namespace: 'custom', key: 'hide_prices', type: 'boolean', value: 'true' });
  }

  // 発送したフレーバーを注文ごとに残す（過去の注文には当時の中身と名前が残る）
  const before = plan.notes.length;
  plan.shipped = shippedSets(lines, catalog, plan.notes);
  if (plan.notes.length > before) check.push('bundle-check');
  if (plan.shipped.length) plan.metafields.push({ namespace: 'custom', key: 'shipped_flavors', type: 'json', value: JSON.stringify(plan.shipped) });
  const totals = new Map<string, number>();
  for (const s of plan.shipped) if (!s.skipInventory) for (const f of s.flavors) totals.set(f.handle, (totals.get(f.handle) ?? 0) + f.quantity);
  // すでにキャンセルされた注文（通知の順番が前後した）では、在庫を減らさない（キャンセルの通知は、減らした印がなければ戻さないので、減ったままになるのを防ぐ）
  plan.inventory = order.cancelled_at ? [] : [...totals.entries()].map(([handle, q]) => ({ handle, delta: -q }));

  // 配送指定の再確認（チェックアウトで住所を変えた場合など）
  const pref = attrs[CART_ATTR.deliveryPrefecture];
  const actual = prefectureFromCode(order.shipping_address?.province_code);
  const orderedAt = new Date(order.created_at);
  const before2 = plan.notes.length;
  if (pref && actual && pref !== actual) plan.notes.push(`カートで選んだ都道府県（${pref}）と配送先（${actual}）が違います`);
  const err = validateDeliverySelection(
    { prefecture: actual || pref, date: attrs[CART_ATTR.deliveryDate] || undefined, timeSlot: attrs[CART_ATTR.deliveryTime] || undefined, postalCode: order.shipping_address?.zip },
    orderedAt,
    undefined,
    // 繁忙期の出荷上限も確かめ直す（カートで日付を選んでから注文までの間に、その日の枠が埋まることがある）
    booked,
  );
  if (err) plan.notes.push(err);
  if (plan.notes.length > before2) check.push('delivery-check');
  plan.tags.push(...check);

  // 出荷予定日を注文に残す（出荷指示・伝票の連携に使う）
  // 日付の指定がない注文は、繁忙期の出荷上限に達した日を避けて、いちばん早い出荷日にする
  // 日付の形でない値（配送日時アプリが別の書式で書いた、書き換えられた）は使わず、いちばん早い出荷日にする（上の確認で delivery-check が付く）
  plan.shipDate = shipDateFor(isDateString(attrs[CART_ATTR.deliveryDate]) ? attrs[CART_ATTR.deliveryDate] : undefined, actual || pref, orderedAt, undefined, booked);
  plan.metafields.push({ namespace: 'custom', key: 'ship_date', type: 'date', value: plan.shipDate });

  if (plan.notes.length) plan.metafields.push({ namespace: 'custom', key: 'staff_notes', type: 'multi_line_text_field', value: plan.notes.join('\n') });
  return plan;
}

/**
 * planOrderCreated が想定外の値で失敗しても、Webhook を失敗させ続けない。
 * 最低限の印（確認用のタグ、ギフトなら金額非表示）だけを付けた計画を返し、スタッフが注文を確認できるようにする
 */
export function planOrderCreatedSafe(...args: Parameters<typeof planOrderCreated>): OrderPlan {
  try {
    return planOrderCreated(...args);
  } catch (e) {
    console.error('planOrderCreated failed', e);
    const [order, , , booked] = args;
    const attrs = Object.fromEntries((order.note_attributes ?? []).map((a) => [a.name, a.value]));
    const gift = attrs[CART_ATTR.gift] === 'true';
    const at = new Date(order.created_at);
    const shipDate = earliestShipDate(Number.isNaN(at.getTime()) ? new Date() : at, undefined, booked ?? {});
    const note = '注文の内容を自動で読み取れませんでした。フレーバーの指定とお届け日時を確認してください';
    return {
      tags: [...(gift ? ['gift', 'hide-prices'] : []), 'bundle-check', 'delivery-check'],
      metafields: [
        ...(gift ? [{ namespace: 'custom', key: 'hide_prices', type: 'boolean', value: 'true' }] : []),
        { namespace: 'custom', key: 'ship_date', type: 'date', value: shipDate },
        { namespace: 'custom', key: 'staff_notes', type: 'multi_line_text_field', value: note },
      ],
      notes: [note],
      inventory: [],
      shipped: [],
      shipDate,
    };
  }
}

/**
 * 在庫の引当方法（仕様 8章［要検証］）
 * - bundle（既定）：Shopify のバンドル（固定バンドル＋Cart Transform）が構成品の在庫を減らす。Webhook では在庫を触らない
 * - webhook：バンドルを使わず、注文作成の Webhook でフレーバーの在庫を減らす（キャンセルで戻す）
 */
export function inventoryMode(): 'bundle' | 'webhook' {
  return process.env.INVENTORY_MODE === 'webhook' ? 'webhook' : 'bundle';
}

export async function applyPlan(orderGid: string, plan: OrderPlan, admin: AdminActions, mode: 'bundle' | 'webhook' = inventoryMode()) {
  // タグとメタフィールドは別の対象への書き込みなので、同時に送る（Webhook の応答時間を短くする）
  await Promise.all([plan.tags.length ? admin.addTags(orderGid, plan.tags) : null, plan.metafields.length ? admin.setMetafields(orderGid, plan.metafields) : null]);
  if (mode === 'webhook' && plan.inventory.length) {
    await admin.adjustInventory(plan.inventory, `order ${orderGid}`);
    // 在庫を減らし終えた印。キャンセルのときは、この印がある注文だけ在庫を戻す（減らしていない在庫を戻さない）
    await admin.setMetafields(orderGid, [{ namespace: 'custom', key: 'inventory_adjusted', type: 'boolean', value: 'true' }]);
  }
}

/** 発送フレーバーの記録から、戻す在庫（フレーバーごとの合計）を求める */
export function restockFrom(shipped: ShippedSet[]): { handle: string; delta: number }[] {
  const totals = new Map<string, number>();
  // 注文のときに在庫を減らさなかったセット（中身を確かめられなかったもの）は、戻すときも数えない
  for (const s of shipped) if (!s.skipInventory) for (const f of s.flavors) totals.set(f.handle, (totals.get(f.handle) ?? 0) + f.quantity);
  return [...totals.entries()].map(([handle, q]) => ({ handle, delta: q }));
}

/**
 * キャンセル：webhook モードで減らした在庫を戻す。
 * 戻す数は、いまの商品設定から計算し直さず、注文に保存した記録（注文時点の中身）から求める
 * （注文のあとでおまかせの中身を入れ替えても、別の味の在庫を戻さない）。
 * 全額キャンセルだけを扱う。一部返金・注文の編集は管理画面で在庫を直す（docs に記載）。
 */
export async function applyCancel(orderGid: string, shipped: ShippedSet[], admin: AdminActions, mode: 'bundle' | 'webhook' = inventoryMode(), inventoryAdjusted = true) {
  const changes = restockFrom(shipped);
  if (mode === 'webhook' && inventoryAdjusted && changes.length) await admin.adjustInventory(changes, `cancel ${orderGid}`);
}
