// Shopify Storefront API（GraphQL）の呼び出し。公開トークンだけを使う（Admin API のトークンはここに置かない）。

import { apiVersion } from './version';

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
  const res = await fetch(`https://${cfg.domain}/api/${cfg.version}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': cfg.token,
    },
    body: JSON.stringify({ query, variables }),
    // revalidate を指定したものだけキャッシュする（商品一覧は60秒。Webhook で revalidateTag すると即時更新）。それ以外は毎回取りにいく
    ...(opts.revalidate ? { next: { revalidate: opts.revalidate, tags: opts.tags ?? [] } } : { cache: 'no-store' as RequestCache }),
  });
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
