// Admin API（サーバー側だけ。トークンはブラウザに出さない）
// トークンの取り方は2通り：
//  1) SHOPIFY_ADMIN_TOKEN … 管理画面で作ったカスタムアプリの固定トークン（shpat_…）
//  2) SHOPIFY_CLIENT_ID / SHOPIFY_CLIENT_SECRET … Dev Dashboard のアプリ。クライアント資格情報で24時間有効のトークンを取り直す

import 'server-only';
import type { AdminActions } from '../webhook';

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
  });
  if (!res.ok) throw new Error(`Admin API のトークンを取得できません（${res.status}）`);
  const j = (await res.json()) as { access_token: string; expires_in?: number };
  cached = { token: j.access_token, expiresAt: Date.now() + (j.expires_in ?? 86_400) * 1000 };
  return cached.token;
}

export async function admin<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const version = process.env.SHOPIFY_API_VERSION || '2025-07';
  if (!adminConfigured()) throw new Error('Admin API の設定がありません');
  const res = await fetch(`https://${domain}/admin/api/${version}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': await adminToken() },
    body: JSON.stringify({ query, variables }),
    cache: 'no-store',
  });
  const json = (await res.json()) as { data?: T; errors?: unknown };
  if (!res.ok || json.errors) throw new Error(`Admin API error: ${JSON.stringify(json.errors ?? res.status)}`);
  return json.data as T;
}

function assertOk(errors: { message: string }[]) {
  if (errors.length) throw new Error(errors.map((e) => e.message).join(' / '));
}

export const adminActions: AdminActions = {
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
    const q = changes.map((c) => `handle:${c.handle}`).join(' OR ');
    const d = await admin<{ products: { nodes: { handle: string; variants: { nodes: { inventoryItem: { id: string } }[] } }[] } }>(
      `query($q: String!) { products(first: 100, query: $q) { nodes { handle variants(first: 1) { nodes { inventoryItem { id } } } } } }`,
      { q },
    );
    const itemId = Object.fromEntries(d.products.nodes.map((p) => [p.handle, p.variants.nodes[0]?.inventoryItem.id]));
    const missing = changes.filter((c) => !itemId[c.handle]).map((c) => c.handle);
    if (missing.length) throw new Error(`在庫を減らす商品が見つかりません: ${missing.join(', ')}`);
    const r = await admin<{ inventoryAdjustQuantities: { userErrors: { message: string }[] } }>(
      `mutation($input: InventoryAdjustQuantitiesInput!) { inventoryAdjustQuantities(input: $input) { userErrors { message } } }`,
      { input: { name: 'available', reason: 'correction', referenceDocumentUri: `gid://queenz-spoon-ec/Webhook/${encodeURIComponent(reason)}`, changes: changes.map((c) => ({ inventoryItemId: itemId[c.handle], locationId, delta: c.delta })) } },
    );
    assertOk(r.inventoryAdjustQuantities.userErrors);
  },
};

/** ポリシー（特定商取引法に基づく表記は Storefront API にないため、Admin API から読む） */
export async function shopPolicy(type: 'LEGAL_NOTICE' | 'PRIVACY_POLICY' | 'TERMS_OF_SERVICE' | 'SHIPPING_POLICY' | 'REFUND_POLICY'): Promise<string | null> {
  const d = await admin<{ shop: { shopPolicies: { type: string; body: string }[] } }>(`query { shop { shopPolicies { type body } } }`);
  return d.shop.shopPolicies.find((p) => p.type === type)?.body || null;
}

/** メールマガジンの登録（顧客を作り、メール配信の同意を記録する。すでにいる場合は同意を更新） */
export async function subscribeNewsletter(email: string): Promise<void> {
  const consent = { marketingState: 'SUBSCRIBED', marketingOptInLevel: 'SINGLE_OPT_IN' };
  const c = await admin<{ customerCreate: { customer: { id: string } | null; userErrors: { message: string; field: string[] | null }[] } }>(
    `mutation($input: CustomerInput!) { customerCreate(input: $input) { customer { id } userErrors { message field } } }`,
    { input: { email, emailMarketingConsent: consent } },
  );
  if (c.customerCreate.customer) return;
  // すでに登録済みのメールアドレス：同意だけ更新する
  const f = await admin<{ customers: { nodes: { id: string }[] } }>(`query($q: String!) { customers(first: 1, query: $q) { nodes { id } } }`, { q: `email:"${email.replace(/"/g, '')}"` });
  const id = f.customers.nodes[0]?.id;
  if (!id) assertOk(c.customerCreate.userErrors);
  const u = await admin<{ customerEmailMarketingConsentUpdate: { userErrors: { message: string }[] } }>(
    `mutation($input: CustomerEmailMarketingConsentUpdateInput!) { customerEmailMarketingConsentUpdate(input: $input) { userErrors { message } } }`,
    { input: { customerId: id, emailMarketingConsent: consent } },
  );
  assertOk(u.customerEmailMarketingConsentUpdate.userErrors);
}
