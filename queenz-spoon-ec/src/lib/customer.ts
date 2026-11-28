// 会員（Shopify 新顧客アカウント / Customer Account API）
// - Shopify モード：OAuth 2.0（PKCE）でログイン。メール＋ワンタイムコードの画面は Shopify が出す
// - デモモード：サンプルの会員2人から選んでログインする
// 注文は「ログインしている本人のトークン」でしか取得しないので、他の人の注文や住所は見られない。

import crypto from 'node:crypto';
import demo from '@content/demo-customers.json';
import type { Customer, OrderSummary } from './types';
import { storefrontConfig } from './shopify/storefront';

export const SESSION_COOKIE = 'qs_session';
export const PKCE_COOKIE = 'qs_pkce';
/** ログアウトで Shopify に渡す ID トークン（大きいので別の Cookie にする） */
export const ID_TOKEN_COOKIE = 'qs_idt';

export interface Session {
  kind: 'demo' | 'shopify';
  customerId?: string; // demo
  accessToken?: string; // shopify
  /** アクセストークンの期限（約1時間）。切れたら refreshToken で取り直す */
  expiresAt?: number;
  refreshToken?: string;
}

export function accountMode(): 'demo' | 'shopify' {
  return storefrontConfig() && process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID && process.env.SHOPIFY_SHOP_ID ? 'shopify' : 'demo';
}

// ---- セッション Cookie（HMAC で改ざんを防ぐ）----
function secret() {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  // Shopify につないでいるのに秘密の値がないのは設定ミス。固定値で動かさない
  if (accountMode() === 'shopify') throw new Error('SESSION_SECRET を設定してください（ログイン Cookie の署名に使います）');
  return 'demo-session-secret';
}

export function sealSession(s: Session): string {
  const body = Buffer.from(JSON.stringify(s)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

/**
 * Cookie の値からセッションを取り出す。署名が合わなければ null。
 * - Shopify モードではデモ用のセッションを受け付けない
 * - アクセストークンの期限が切れていたら null（allowExpired: true のときは返す。更新処理用）
 */
export function openSession(value: string | undefined, opts: { allowExpired?: boolean } = {}): Session | null {
  if (!value) return null;
  const [body, sig] = value.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString()) as Session;
    if (s.kind !== accountMode()) return null;
    if (!opts.allowExpired && s.expiresAt && s.expiresAt < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

// ---- デモ ----
type DemoCustomer = (typeof demo.customers)[number];

export const demoCustomers = demo.customers.map((c) => ({ id: c.id, name: `${c.lastName} ${c.firstName}`, email: c.email }));

function demoCustomer(id: string | undefined): DemoCustomer | null {
  return demo.customers.find((c) => c.id === id) ?? null;
}

// ---- Shopify Customer Account API ----
async function discovery() {
  const shopId = process.env.SHOPIFY_SHOP_ID;
  const res = await fetch(`https://shopify.com/authentication/${shopId}/.well-known/openid-configuration`, { cache: 'force-cache' });
  return (await res.json()) as { authorization_endpoint: string; token_endpoint: string; end_session_endpoint: string };
}

async function customerApiUrl() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const res = await fetch(`https://${domain}/.well-known/customer-account-api`, { cache: 'force-cache' });
  const j = (await res.json()) as { graphql_api: string };
  return j.graphql_api;
}

export function pkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('base64url');
  return { verifier, challenge, state };
}

export async function authorizationUrl(redirectUri: string, challenge: string, state: string) {
  const d = await discovery();
  const u = new URL(d.authorization_endpoint);
  u.searchParams.set('client_id', process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID!);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', 'openid email customer-account-api:full');
  u.searchParams.set('state', state);
  u.searchParams.set('code_challenge', challenge);
  u.searchParams.set('code_challenge_method', 'S256');
  return u.toString();
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  id_token?: string;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const d = await discovery();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || '';
  const res = await fetch(d.token_endpoint, {
    method: 'POST',
    // 公開クライアント（PKCE）。Shopify はトークンの要求に Origin と User-Agent を求めることがある
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'queenz-spoon-ec', ...(origin ? { Origin: origin } : {}) },
    body: new URLSearchParams({ client_id: process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID!, ...params }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  return (await res.json()) as TokenResponse;
}

function toSession(t: TokenResponse, previous?: Session): Session {
  return { kind: 'shopify', accessToken: t.access_token, expiresAt: Date.now() + t.expires_in * 1000, refreshToken: t.refresh_token ?? previous?.refreshToken };
}

export async function exchangeCode(code: string, verifier: string, redirectUri: string): Promise<{ session: Session; idToken?: string }> {
  const t = await tokenRequest({ grant_type: 'authorization_code', redirect_uri: redirectUri, code, code_verifier: verifier });
  return { session: toSession(t), idToken: t.id_token };
}

/** アクセストークンの期限が近い・切れているとき、リフレッシュトークンで取り直す。できなければ null（ログインし直し） */
export async function refreshSession(s: Session): Promise<Session | null> {
  if (s.kind !== 'shopify' || !s.refreshToken) return null;
  try {
    return toSession(await tokenRequest({ grant_type: 'refresh_token', refresh_token: s.refreshToken }), s);
  } catch {
    return null;
  }
}

export function needsRefresh(s: Session, now = Date.now()): boolean {
  return s.kind === 'shopify' && !!s.expiresAt && s.expiresAt - now < 2 * 60 * 1000;
}

/** Shopify 側のログアウト先（ここへ移動すると Shopify のログイン状態も終わる） */
export async function logoutUrl(idToken: string | undefined, returnTo: string): Promise<string | null> {
  if (accountMode() !== 'shopify' || !idToken) return null;
  const d = await discovery();
  const u = new URL(d.end_session_endpoint);
  u.searchParams.set('id_token_hint', idToken);
  u.searchParams.set('post_logout_redirect_uri', returnTo);
  return u.toString();
}

async function customerQuery<T>(session: Session, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(await customerApiUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: session.accessToken! },
    body: JSON.stringify({ query, variables }),
    cache: 'no-store',
  });
  const j = (await res.json()) as { data?: T; errors?: unknown };
  if (!res.ok || j.errors) throw new Error(`Customer Account API: ${JSON.stringify(j.errors ?? res.status)}`);
  return j.data as T;
}

const ORDER_FIELDS = `
  id name processedAt financialStatus
  totalPrice { amount }
  fulfillments(first: 5) { nodes { status trackingInformation { number } } }
  shippingAddress { formatted }
  customAttributes { key value }
  metafield(namespace: "custom", key: "shipped_flavors") { value }
  lineItems(first: 50) { nodes { title quantity variantId customAttributes { key value } } }
`;

interface SfOrder {
  id: string; name: string; processedAt: string; financialStatus: string;
  totalPrice: { amount: string };
  fulfillments: { nodes: { status: string; trackingInformation: { number: string }[] }[] };
  shippingAddress: { formatted: string[] } | null;
  customAttributes: { key: string; value: string }[];
  metafield: { value: string } | null;
  lineItems: { nodes: { title: string; quantity: number; variantId: string; customAttributes: { key: string; value: string }[] }[] };
}

export function mapCustomerOrder(o: SfOrder): OrderSummary {
  const attrs = Object.fromEntries(o.customAttributes.map((a) => [a.key, a.value]));
  let shipped: { line: string; variantId?: string; flavors: { handle: string; quantity: number; title?: string }[] }[] = [];
  try {
    shipped = o.metafield ? JSON.parse(o.metafield.value) : [];
  } catch {
    shipped = [];
  }
  const f = o.fulfillments.nodes;
  return {
    id: o.id,
    name: o.name,
    processedAt: o.processedAt,
    total: Number(o.totalPrice.amount),
    financialStatus: o.financialStatus,
    fulfillmentStatus: f.length ? f[f.length - 1].status : '出荷準備中',
    trackingNumbers: f.flatMap((x) => x.trackingInformation.map((t) => t.number)),
    isGift: attrs.gift === 'true',
    shippingAddress: o.shippingAddress?.formatted.join(' '),
    deliveryDate: attrs.delivery_date || undefined,
    deliveryTime: attrs.delivery_time || undefined,
    lines: o.lineItems.nodes.map((l) => ({
      title: l.title,
      quantity: l.quantity,
      merchandiseId: l.variantId,
      attributes: l.customAttributes,
      // バリアント ID で突き合わせる（商品名を変えても壊れない）。古い記録は商品名で
      flavors: (shipped.find((s) => (s.variantId ? s.variantId === l.variantId : s.line === l.title))?.flavors ?? []).map((x) => ({ handle: x.handle, title: x.title ?? x.handle, quantity: x.quantity })),
    })),
  };
}

// ---- 共通の取得関数 ----
export async function getCustomer(session: Session | null): Promise<Customer | null> {
  if (!session) return null;
  if (session.kind === 'demo') {
    const c = demoCustomer(session.customerId);
    return c ? { id: c.id, firstName: c.firstName, lastName: c.lastName, email: c.email, phone: (c as { phone?: string }).phone, addresses: c.addresses } : null;
  }
  const d = await customerQuery<{ customer: { id: string; firstName: string; lastName: string; emailAddress: { emailAddress: string }; phoneNumber: { phoneNumber: string } | null; defaultAddress: { id: string } | null; addresses: { nodes: { id: string; formatted: string[] }[] } } }>(
    session,
    `query { customer { id firstName lastName emailAddress { emailAddress } phoneNumber { phoneNumber } defaultAddress { id } addresses(first: 10) { nodes { id formatted } } } }`,
  );
  const c = d.customer;
  return {
    id: c.id, firstName: c.firstName, lastName: c.lastName, email: c.emailAddress.emailAddress, phone: c.phoneNumber?.phoneNumber,
    addresses: c.addresses.nodes.map((a) => ({ id: a.id, formatted: a.formatted.join(' '), isDefault: a.id === c.defaultAddress?.id })),
  };
}

export async function getOrders(session: Session | null): Promise<OrderSummary[]> {
  if (!session) return [];
  if (session.kind === 'demo') return (demoCustomer(session.customerId)?.orders ?? []) as OrderSummary[];
  const d = await customerQuery<{ customer: { orders: { nodes: SfOrder[] } } }>(session, `query { customer { orders(first: 20, sortKey: PROCESSED_AT, reverse: true) { nodes { ${ORDER_FIELDS} } } } }`);
  return d.customer.orders.nodes.map(mapCustomerOrder);
}

/** 本人の注文の中から探す（他の人の注文 ID を指定しても見つからない） */
export async function getOrder(session: Session | null, id: string): Promise<OrderSummary | null> {
  if (!session) return null;
  const gid = id.startsWith('gid://') ? id : `gid://shopify/Order/${id}`;
  if (session.kind === 'demo') return ((demoCustomer(session.customerId)?.orders ?? []) as OrderSummary[]).find((o) => o.id === gid) ?? null;
  // Customer Account API は、ログインしている本人の注文しか返さない（他の人の ID を指定しても null）
  const d = await customerQuery<{ order: SfOrder | null }>(session, `query($id: ID!) { order(id: $id) { ${ORDER_FIELDS} } }`, { id: gid });
  return d.order ? mapCustomerOrder(d.order) : null;
}
