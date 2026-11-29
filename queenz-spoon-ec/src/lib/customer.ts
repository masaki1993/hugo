// 会員（Shopify 新顧客アカウント / Customer Account API）
// - Shopify モード：OAuth 2.0（PKCE）でログイン。メール＋ワンタイムコードの画面は Shopify が出す
// - デモモード：サンプルの会員2人から選んでログインする
// 注文は「ログインしている本人のトークン」でしか取得しないので、他の人の注文や住所は見られない。

import { siteOrigin } from './site';
import { parseBundleFlavors } from './bundle';
import { apiVersion } from './shopify/version';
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

/**
 * 会員機能の状態
 * - shopify：Customer Account API でログイン
 * - demo：Shopify につないでいないとき。サンプルの会員でログイン
 * - unavailable：ストアにはつないでいるが、Customer Account API の設定がまだ（実ストアでデモ会員を出さない）
 */
export function accountMode(): 'demo' | 'shopify' | 'unavailable' {
  if (!storefrontConfig()) return 'demo';
  return process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID && process.env.SHOPIFY_SHOP_ID ? 'shopify' : 'unavailable';
}

// ---- セッション Cookie（HMAC で改ざんを防ぐ）----
function secret() {
  const s = process.env.SESSION_SECRET;
  // 短い値は総当たりに弱い。32文字以上（openssl rand -base64 32）を求める
  if (s && s.length < 32 && accountMode() === 'shopify') throw new Error('SESSION_SECRET は32文字以上にしてください');
  if (s) return s;
  // Shopify につないでいるのに秘密の値がないのは設定ミス。固定値で動かさない
  if (accountMode() === 'shopify') throw new Error('SESSION_SECRET を設定してください（ログイン Cookie の署名に使います）');
  return 'demo-session-secret';
}

function key() {
  return crypto.createHash('sha256').update(secret()).digest();
}

/** セッションを暗号化して Cookie に入れる（AES-256-GCM。トークンを平文で持たせない。書き換えも検出できる） */
export function sealSession(s: Session): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(s), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
}

/** 文字列を同じ方法で暗号化する（ID トークンにはメールアドレスが入っているので、Cookie に平文で置かない） */
export function sealText(text: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
}

export function openText(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const [iv, tag, body] = value.split('.');
  if (!iv || !tag || !body) return undefined;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return undefined;
  }
}

/**
 * Cookie の値からセッションを取り出す。復号できなければ（書き換えられていれば）null。
 * - Shopify モードではデモ用のセッションを受け付けない
 * - アクセストークンの期限が切れていたら null（allowExpired: true のときは返す。更新処理用）
 */
export function openSession(value: string | undefined, opts: { allowExpired?: boolean } = {}): Session | null {
  if (!value) return null;
  const [iv, tag, body] = value.split('.');
  if (!iv || !tag || !body) return null;
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    const json = Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
    const s = JSON.parse(json) as Session;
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
  type Config = { authorization_endpoint: string; token_endpoint: string; end_session_endpoint: string };
  // いまの公式の置き場所はストアのドメイン。古い置き場所（shopify.com/authentication/{shopId}）も試す［要検証］
  const urls = [`https://${process.env.SHOPIFY_STORE_DOMAIN}/.well-known/openid-configuration`, `https://shopify.com/authentication/${process.env.SHOPIFY_SHOP_ID}/.well-known/openid-configuration`];
  for (const url of urls) {
    try {
      const res = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) });
      if (!res.ok) continue;
      const j = (await res.json()) as Config;
      if (j.authorization_endpoint && j.token_endpoint) return j;
    } catch {
      /* 次を試す */
    }
  }
  throw new Error('ログインの設定（openid-configuration）を取得できません');
}

async function customerApiUrl() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const res = await fetch(`https://${domain}/.well-known/customer-account-api`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Customer Account API の場所を取得できません（${res.status}）`);
  const j = (await res.json()) as { graphql_api?: string };
  if (!j.graphql_api) throw new Error('Customer Account API の場所がありません');
  // 案内される URL の版は Shopify 側で上がっていく。ほかの API と同じ版に固定する（知らないうちに項目が変わらないように）
  return j.graphql_api.replace(/\/api\/\d{4}-\d{2}\//, `/api/${apiVersion()}/`);
}

export function pkcePair() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('base64url');
  const nonce = crypto.randomBytes(16).toString('base64url');
  return { verifier, challenge, state, nonce };
}

export async function authorizationUrl(redirectUri: string, challenge: string, state: string, nonce?: string) {
  const d = await discovery();
  const u = new URL(d.authorization_endpoint);
  u.searchParams.set('client_id', process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID!);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', 'openid email customer-account-api:full');
  u.searchParams.set('state', state);
  if (nonce) u.searchParams.set('nonce', nonce);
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
  const origin = siteOrigin('');
  const res = await fetch(d.token_endpoint, {
    method: 'POST',
    // 公開クライアント（PKCE）。Shopify はトークンの要求に Origin と User-Agent を求めることがある
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'queenz-spoon-ec', ...(origin ? { Origin: origin } : {}) },
    body: new URLSearchParams({ client_id: process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID!, ...params }),
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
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

/** ID トークンの nonce が、ログイン開始時に作ったものと同じか（別のログインの結果を差し込まれていないか） */
export function nonceMatches(idToken: string | undefined, nonce: string | undefined): boolean {
  if (!nonce) return true;
  if (!idToken) return false;
  try {
    return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString()).nonce === nonce;
  } catch {
    return false;
  }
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
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Customer Account API: ${res.status}`);
  const j = (await res.json()) as { data?: T; errors?: unknown };
  if (j.errors) throw new Error(`Customer Account API: ${JSON.stringify(j.errors)}`);
  return j.data as T;
}

const ORDER_FIELDS = `
  id name processedAt financialStatus
  totalPrice { amount }
  fulfillments(first: 5) { nodes { status trackingInformation { number } } }
  shippingAddress { formatted }
  customAttributes { key value }
  metafield(namespace: "custom", key: "shipped_flavors") { value }
  lineItems(first: 100) { nodes { title quantity variantId customAttributes { key value } group { id } } }
`;

// 一覧用の軽い項目（1回の問い合わせの重さを抑える。追跡番号と全明細は、注文の詳細でだけ読む）
const ORDER_LIST_FIELDS = `
  id name processedAt financialStatus
  totalPrice { amount }
  fulfillments(first: 1) { nodes { status } }
  customAttributes { key value }
  metafield(namespace: "custom", key: "shipped_flavors") { value }
  lineItems(first: 20) { nodes { title quantity variantId customAttributes { key value } group { id } } }
`;

interface SfOrder {
  id: string; name: string; processedAt: string; financialStatus: string;
  totalPrice: { amount: string };
  fulfillments: { nodes: { status: string; trackingInformation?: { number: string }[] }[] };
  shippingAddress?: { formatted: string[] } | null;
  customAttributes: { key: string; value: string }[];
  metafield: { value: string } | null;
  lineItems: { nodes: { title: string; quantity: number; variantId: string; group?: { id: string } | null; customAttributes: { key: string; value: string }[] }[] };
}

const FINANCIAL: Record<string, string> = { PAID: '支払い済み', PENDING: '支払い待ち', AUTHORIZED: '支払い確認中', PARTIALLY_PAID: '一部支払い済み', REFUNDED: '返金済み', PARTIALLY_REFUNDED: '一部返金済み', VOIDED: '取り消し' };
const FULFILLMENT: Record<string, string> = { SUCCESS: '発送済み', IN_PROGRESS: '出荷準備中', OPEN: '出荷準備中', PENDING: '出荷準備中', CANCELLED: 'キャンセル', ERROR: '確認中', FAILURE: '確認中' };

interface ShippedRecord {
  line: string;
  variantId?: string;
  quantity?: number;
  flavors: { handle: string; quantity: number; title?: string }[];
}

export function mapCustomerOrder(o: SfOrder): OrderSummary {
  const attrs = Object.fromEntries(o.customAttributes.map((a) => [a.key, a.value]));
  let shipped: ShippedRecord[] = [];
  try {
    // 管理画面で書き換えられた・形の崩れた値でも、マイページを止めない。形の合う記録だけ使い、なければ Shopify の明細を出す
    const v: unknown = o.metafield ? JSON.parse(o.metafield.value) : [];
    shipped = Array.isArray(v)
      ? v
          .filter((r): r is ShippedRecord => !!r && typeof r === 'object' && typeof (r as ShippedRecord).line === 'string' && Array.isArray((r as ShippedRecord).flavors))
          .map((r) => ({ ...r, flavors: r.flavors.filter((x) => !!x && typeof x.handle === 'string' && Number.isInteger(x.quantity)) }))
      : [];
  } catch {
    shipped = [];
  }
  const f = o.fulfillments.nodes;
  const flavorsOf = (r: ShippedRecord) => r.flavors.map((x) => ({ handle: x.handle, title: x.title ?? x.handle, quantity: x.quantity }));
  // 発送フレーバーの記録（Webhook が注文時点の名前つきで保存したもの）があれば、それをセットごとの明細にする。
  // バンドルを展開した注文では Shopify の明細がフレーバー単位になるため、記録のほうが「買ったセット」を正しく表す。
  const setVariantIds = new Set(shipped.map((r) => r.variantId).filter(Boolean));
  const lines: OrderSummary['lines'] = shipped.length
    ? [
        ...shipped.map((r) => ({ title: r.line, quantity: r.quantity ?? 1, merchandiseId: r.variantId ?? '', attributes: [], flavors: flavorsOf(r) })),
        // セットでも構成品でもない明細（ギフト包装など）
        ...o.lineItems.nodes
          .filter((l) => !setVariantIds.has(l.variantId) && !l.group && !shipped.some((r) => r.line === l.title))
          .map((l) => ({ title: l.title, quantity: l.quantity, merchandiseId: l.variantId, attributes: l.customAttributes, flavors: [] })),
      ]
    : // 記録がまだない（Webhook の処理中・失敗）ときは、明細の属性（選べるセットで選んだ味）から出す。
      // 明細がセットの単位のままなら、再注文もこの値でできる。バンドルを展開した注文（明細がフレーバー単位）は、記録ができるまで再注文できない
      o.lineItems.nodes.map((l) => ({
        title: l.title,
        quantity: l.quantity,
        merchandiseId: l.variantId,
        attributes: l.customAttributes,
        flavors: (parseBundleFlavors(l.customAttributes.find((a) => a.key === '_bundle_flavors')?.value) ?? []).map((f) => ({ handle: f.handle, title: f.handle, quantity: f.quantity * l.quantity })),
      }));
  return {
    id: o.id,
    ...(!shipped.length && o.lineItems.nodes.some((l) => l.group) ? { recordPending: true } : {}),
    name: o.name,
    processedAt: o.processedAt,
    total: Number(o.totalPrice.amount),
    financialStatus: FINANCIAL[o.financialStatus] ?? o.financialStatus,
    fulfillmentStatus: f.length ? (FULFILLMENT[f[f.length - 1].status] ?? f[f.length - 1].status) : '出荷準備中',
    trackingNumbers: f.flatMap((x) => (x.trackingInformation ?? []).map((t) => t.number)),
    isGift: attrs.gift === 'true',
    shippingAddress: o.shippingAddress?.formatted.join(' '),
    deliveryDate: attrs.delivery_date || undefined,
    deliveryTime: attrs.delivery_time || undefined,
    lines,
  };
}

/** Shopify のアカウント画面（住所帳・カードの変更・領収書）。Shop ID から決まる */
export function shopifyAccountUrl(): string | null {
  const id = process.env.SHOPIFY_SHOP_ID;
  return accountMode() === 'shopify' && id ? `https://shopify.com/${id}/account` : null;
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

export const ORDERS_PER_PAGE = 10;

/** 注文履歴を1ページぶん。next があれば、続きがある（?after= に渡す） */
export async function getOrdersPage(session: Session | null, after?: string): Promise<{ orders: OrderSummary[]; next: string | null }> {
  if (!session) return { orders: [], next: null };
  if (session.kind === 'demo') return { orders: (demoCustomer(session.customerId)?.orders ?? []) as OrderSummary[], next: null };
  const d = await customerQuery<{ customer: { orders: { nodes: SfOrder[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } }>(
    session,
    `query($first: Int!, $after: String) { customer { orders(first: $first, after: $after, sortKey: PROCESSED_AT, reverse: true) { nodes { ${ORDER_LIST_FIELDS} } pageInfo { hasNextPage endCursor } } } }`,
    { first: ORDERS_PER_PAGE, after: after || null },
  );
  const o = d.customer.orders;
  return { orders: o.nodes.map(mapCustomerOrder), next: o.pageInfo?.hasNextPage ? o.pageInfo.endCursor : null };
}

export async function getOrders(session: Session | null): Promise<OrderSummary[]> {
  return (await getOrdersPage(session)).orders;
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
