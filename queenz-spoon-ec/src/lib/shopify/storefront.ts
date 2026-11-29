// Shopify Storefront API（GraphQL）の呼び出し。Admin API のトークンはここに置かない。
// サーバーから呼ぶので、Headless チャネルの「プライベートアクセストークン」があればそれを使い、買い物客の IP を添える
// （添えないと、全員が同じ接続元に見えて、Shopify のボット対策で 430 を返されることがある）。なければ公開トークンで動く。

import { apiVersion } from './version';
import { clientIp } from '../request';

/** Shopify の応答を待つ上限。これを超えたら失敗にする（ページや Webhook が止まったままにならないように） */
const TIMEOUT_MS = 5000;

export class ShopifyError extends Error {
  constructor(message: string, public details?: unknown) {
    super(message);
  }
}

export function storefrontConfig() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const token = process.env.SHOPIFY_STOREFRONT_TOKEN;
  const version = apiVersion();
  return domain && token ? { domain, token, version } : null;
}

export async function storefront<T>(query: string, variables: Record<string, unknown> = {}, opts: { revalidate?: number; tags?: string[] } = {}): Promise<T> {
  const cfg = storefrontConfig();
  if (!cfg) throw new ShopifyError('Shopify の接続設定がありません（SHOPIFY_STORE_DOMAIN / SHOPIFY_STOREFRONT_TOKEN）');
  const privateToken = process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;
  // キャッシュする読み込み（商品一覧）には IP を付けない（付けると人ごとに別のキャッシュになり、ページも静的にできない）
  const buyerIp = privateToken && !opts.revalidate ? await clientIp() : null;
  // 読み込み（query）は、サーバー側の一時的な失敗（5xx）・時間切れのときに1回だけやり直す。書き込み（mutation）は二重に実行しないよう、やり直さない
  const retryable = !/^\s*(\$\{|fragment[\s\S]*?)?\s*mutation\b/.test(query) && !/\bmutation\s+\w*\s*\(/.test(query);
  const call = () => fetch(`https://${cfg.domain}/api/${cfg.version}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(privateToken ? { 'Shopify-Storefront-Private-Token': privateToken } : { 'X-Shopify-Storefront-Access-Token': cfg.token }),
      ...(buyerIp ? { 'Shopify-Storefront-Buyer-IP': buyerIp } : {}),
    },
    body: JSON.stringify({ query, variables }),
    // revalidate を指定したものだけキャッシュする（商品一覧は60秒。Webhook で revalidateTag すると即時更新）。それ以外は毎回取りにいく
    ...(opts.revalidate ? { next: { revalidate: opts.revalidate, tags: opts.tags ?? [] } } : { cache: 'no-store' as RequestCache }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // 試すのは最大2回（最初の1回＋やり直し1回）
  let res: Response | null = null;
  for (let attempt = 0; attempt < (retryable ? 2 : 1); attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 300));
    try {
      res = await call();
    } catch (e) {
      if (attempt === (retryable ? 1 : 0)) throw new ShopifyError('Storefront API に接続できません', e);
      continue;
    }
    // 430（ボット対策）はすぐにやり直しても通らないので、やり直さない
    if (res.status < 500) break;
  }
  if (!res) throw new ShopifyError('Storefront API に接続できません');
  if (!res.ok) throw new ShopifyError(`Storefront API ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: unknown };
  if (json.errors) throw new ShopifyError('Storefront API error', json.errors);
  return json.data as T;
}

/** cartLinesAdd などの userErrors を例外にする */
export function assertNoUserErrors(payload: { userErrors?: { message: string }[] } | null | undefined) {
  const errs = payload?.userErrors ?? [];
  if (errs.length) throw new ShopifyError(errs.map((e) => e.message).join(' / '), errs);
}
