import crypto from 'node:crypto';
// Admin API（サーバー側だけ。トークンはブラウザに出さない）
// トークンの取り方は2通り：
//  1) SHOPIFY_ADMIN_TOKEN … 管理画面で作ったカスタムアプリの固定トークン（shpat_…）
//  2) SHOPIFY_CLIENT_ID / SHOPIFY_CLIENT_SECRET … Dev Dashboard のアプリ。クライアント資格情報で24時間有効のトークンを取り直す

import 'server-only';
import type { AdminActions, OrderLine } from '../webhook';
import { apiVersion } from './version';

let cached: { token: string; expiresAt: number } | null = null;

export function adminConfigured(): boolean {
  return !!process.env.SHOPIFY_STORE_DOMAIN && (!!process.env.SHOPIFY_ADMIN_TOKEN || (!!process.env.SHOPIFY_CLIENT_ID && !!process.env.SHOPIFY_CLIENT_SECRET));
}

async function adminToken(): Promise<string> {
  if (process.env.SHOPIFY_ADMIN_TOKEN) return process.env.SHOPIFY_ADMIN_TOKEN;
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.SHOPIFY_CLIENT_ID ?? '', client_secret: process.env.SHOPIFY_CLIENT_SECRET ?? '' }),
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`Admin API のトークンを取得できません（${res.status}）`);
  const j = (await res.json()) as { access_token: string; expires_in?: number };
  cached = { token: j.access_token, expiresAt: Date.now() + (j.expires_in ?? 86_400) * 1000 };
  return cached.token;
}

/** revalidate を指定すると、その秒数だけ結果をキャッシュする（ポリシーなど、めったに変わらない読み込み用）。Webhook の中で使うので、待つのは4秒まで */
export async function admin<T>(query: string, variables: Record<string, unknown> = {}, opts: { revalidate?: number; tags?: string[] } = {}): Promise<T> {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const version = apiVersion();
  if (!adminConfigured()) throw new Error('Admin API の設定がありません');
  const res = await fetch(`https://${domain}/admin/api/${version}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': await adminToken() },
    body: JSON.stringify({ query, variables }),
    ...(opts.revalidate ? { next: { revalidate: opts.revalidate, tags: opts.tags ?? [] } } : { cache: 'no-store' as RequestCache }),
    signal: AbortSignal.timeout(4000),
  });
  // 先に状態を見る（エラーのときは JSON でない本文が返ることがある）
  if (!res.ok) throw new Error(`Admin API error: ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: unknown };
  if (json.errors) throw new Error(`Admin API error: ${JSON.stringify(json.errors)}`);
  return json.data as T;
}

function assertOk(errors: { message: string }[]) {
  if (errors.length) throw new Error(errors.map((e) => e.message).join(' / '));
}

// ハンドル → 在庫 ID（Map：'constructor' などの名前が既定の項目に当たらない）
const itemId = new Map<string, string>();

export const adminActions: AdminActions = {
  /** 注文が、いまキャンセル済みか（作成の通知がキャンセルのあとに届いたときの見分けに使う） */
  async isCancelled(orderGid) {
    const d = await admin<{ order: { cancelledAt: string | null } | null }>(`query($id: ID!) { order(id: $id) { cancelledAt } }`, { id: orderGid });
    return !!d.order?.cancelledAt;
  },
  async getOrderRecord(orderGid) {
    const d = await admin<{ order: { shipped: { value: string } | null; shipDate: { value: string } | null; adjusted: { value: string } | null } | null }>(
      `query($id: ID!) { order(id: $id) { shipped: metafield(namespace: "custom", key: "shipped_flavors") { value } shipDate: metafield(namespace: "custom", key: "ship_date") { value } adjusted: metafield(namespace: "custom", key: "inventory_adjusted") { value } } }`,
      { id: orderGid },
    );
    if (!d.order) return null;
    let shipped = [];
    try {
      shipped = d.order.shipped ? JSON.parse(d.order.shipped.value) : [];
    } catch {
      shipped = [];
    }
    return { shipped, shipDate: d.order.shipDate?.value ?? '', inventoryAdjusted: d.order.adjusted?.value === 'true' };
  },
  /** バンドルを展開した注文では、明細がフレーバー（構成品）になる。親のセット（lineItemGroup）つきで読む */
  async getOrderLines(orderGid) {
    const d = await admin<{ order: { lineItems: { nodes: { title: string; quantity: number; variant: { id: string; product: { handle: string } } | null; customAttributes: { key: string; value: string }[]; lineItemGroup: { id: string; title: string; variantId: string | null; quantity: number } | null }[] } } | null }>(
      `query($id: ID!) { order(id: $id) { lineItems(first: 100) { nodes { title quantity variant { id product { handle } } customAttributes { key value } lineItemGroup { id title variantId quantity } } } } }`,
      { id: orderGid },
    );
    return (d.order?.lineItems.nodes ?? []).map((n): OrderLine => ({
      title: n.title,
      quantity: n.quantity,
      variantId: n.variant?.id ?? '',
      handle: n.lineItemGroup ? n.variant?.product.handle : undefined,
      bundleFlavors: n.customAttributes.find((a) => a.key === '_bundle_flavors')?.value,
      group: n.lineItemGroup ? { id: n.lineItemGroup.id, title: n.lineItemGroup.title, variantId: n.lineItemGroup.variantId ?? '', quantity: n.lineItemGroup.quantity } : undefined,
    }));
  },
  async addTags(orderGid, tags) {
    const d = await admin<{ tagsAdd: { userErrors: { message: string }[] } }>(`mutation($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { userErrors { message } } }`, { id: orderGid, tags });
    assertOk(d.tagsAdd.userErrors);
  },
  async setMetafields(orderGid, fields) {
    const d = await admin<{ metafieldsSet: { userErrors: { message: string }[] } }>(`mutation($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { message } } }`, { m: fields.map((f) => ({ ...f, ownerId: orderGid })) });
    assertOk(d.metafieldsSet.userErrors);
  },
  /** フレーバーの在庫を減らす（INVENTORY_MODE=webhook のときだけ使う） */
  async adjustInventory(changes, reason) {
    const locationId = process.env.SHOPIFY_LOCATION_ID;
    if (!locationId) throw new Error('SHOPIFY_LOCATION_ID がありません（在庫を減らすロケーション）');
    // ハンドルは検索の式に入れるので、ハンドルの形（英小文字・数字・ハイフン）のものだけ扱う（式を書き換えさせない）
    const odd = changes.filter((c) => !/^[a-z0-9][a-z0-9-]{0,254}$/.test(c.handle)).map((c) => c.handle);
    if (odd.length) throw new Error(`在庫を調整するハンドルの形が正しくありません: ${odd.join(', ')}`);
    // フレーバーの在庫 ID は変わらないので覚えておく（注文のたびに商品を引き直さない）
    const unknown = changes.filter((c) => !itemId.has(c.handle));
    if (unknown.length) {
      const d = await admin<{ products: { nodes: { handle: string; variants: { nodes: { inventoryItem: { id: string } }[] } }[] } }>(
        `query($q: String!) { products(first: 100, query: $q) { nodes { handle variants(first: 1) { nodes { inventoryItem { id } } } } } }`,
        { q: unknown.map((c) => `handle:${c.handle}`).join(' OR ') },
      );
      for (const p of d.products.nodes) if (p.variants.nodes[0]) itemId.set(p.handle, p.variants.nodes[0].inventoryItem.id);
    }
    const missing = changes.filter((c) => !itemId.has(c.handle)).map((c) => c.handle);
    if (missing.length) throw new Error(`在庫を減らす商品が見つかりません: ${missing.join(', ')}`);
    // 2026-04 以降の版では、冪等キー（@idempotent）が必須。同じ注文・同じ向きの調整は同じキーになるので、Webhook が再送されても二重には減らない。
    // changeFromQuantity は必ず渡す項目（null なら、いまの在庫数との照合をしない）
    const idempotencyKey = crypto.createHash('sha256').update(`${reason}|${changes.map((c) => `${c.handle}:${c.delta}`).sort().join(',')}`).digest('hex');
    const r = await admin<{ inventoryAdjustQuantities: { userErrors: { message: string }[] } }>(
      `mutation($input: InventoryAdjustQuantitiesInput!, $idempotencyKey: String!) { inventoryAdjustQuantities(input: $input) @idempotent(key: $idempotencyKey) { userErrors { message } } }`,
      {
        input: { name: 'available', reason: 'correction', referenceDocumentUri: `gid://queenz-spoon-ec/Webhook/${encodeURIComponent(reason)}`, changes: changes.map((c) => ({ inventoryItemId: itemId.get(c.handle), locationId, delta: c.delta, changeFromQuantity: null })) },
        idempotencyKey,
      },
    );
    assertOk(r.inventoryAdjustQuantities.userErrors);
  },
};

/** ポリシー（特定商取引法に基づく表記は Storefront API にないため、Admin API から読む） */
export async function shopPolicy(type: 'LEGAL_NOTICE' | 'PRIVACY_POLICY' | 'TERMS_OF_SERVICE' | 'SHIPPING_POLICY' | 'REFUND_POLICY'): Promise<string | null> {
  const d = await admin<{ shop: { shopPolicies: { type: string; body: string }[] } }>(`query { shop { shopPolicies { type body } } }`, {}, { revalidate: 3600, tags: ['policies'] });
  return d.shop.shopPolicies.find((p) => p.type === type)?.body || null;
}

/**
 * メールマガジンの登録。
 * - 新しいメールアドレスだけ顧客として作り、「確認待ち（PENDING・CONFIRMED_OPT_IN）」で記録する。
 *   Shopify の「メール登録の確認（ダブルオプトイン）」を有効にしておくと、本人に確認メールが届き、承認して初めて配信対象になる
 * - すでに顧客がいるメールアドレスは何も変えない（他人のメールアドレスで同意を書き換えられないように）
 */
export async function subscribeNewsletter(email: string): Promise<void> {
  const c = await admin<{ customerCreate: { customer: { id: string } | null; userErrors: { message: string; field: string[] | null }[] } }>(
    `mutation($input: CustomerInput!) { customerCreate(input: $input) { customer { id } userErrors { message field } } }`,
    { input: { email, emailMarketingConsent: { marketingState: 'PENDING', marketingOptInLevel: 'CONFIRMED_OPT_IN' } } },
  );
  if (c.customerCreate.customer) return;
  // 「すでに使われています」は成功として扱う（登録済みかどうかを外に漏らさない）。それ以外のエラーは知らせる
  // customerCreate の userErrors にはコードがないので、メールの項目についた「使用済み」の文言で見分ける。形式の誤りなどは成功にしない
  const taken = c.customerCreate.userErrors.length > 0 && c.customerCreate.userErrors.every((e) => (e.field ?? []).includes('email') && /taken|already|使用|使われ|登録済/i.test(e.message));
  if (!taken) assertOk(c.customerCreate.userErrors);
}
