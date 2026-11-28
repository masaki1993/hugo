// Shopify Storefront API（GraphQL）の呼び出し。公開トークンだけを使う（Admin API のトークンはここに置かない）。

export class ShopifyError extends Error {
  constructor(message: string, public details?: unknown) {
    super(message);
  }
}

export function storefrontConfig() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const token = process.env.SHOPIFY_STOREFRONT_TOKEN;
  const version = process.env.SHOPIFY_API_VERSION || '2025-07';
  return domain && token ? { domain, token, version } : null;
}

export async function storefront<T>(query: string, variables: Record<string, unknown> = {}, opts: { cache?: RequestCache; tags?: string[] } = {}): Promise<T> {
  const cfg = storefrontConfig();
  if (!cfg) throw new ShopifyError('Shopify の接続設定がありません（SHOPIFY_STORE_DOMAIN / SHOPIFY_STOREFRONT_TOKEN）');
  const res = await fetch(`https://${cfg.domain}/api/${cfg.version}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': cfg.token,
    },
    body: JSON.stringify({ query, variables }),
    cache: opts.cache ?? 'no-store',
    ...(opts.tags ? { next: { tags: opts.tags } } : {}),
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
