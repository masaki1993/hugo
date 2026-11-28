// Admin API（サーバー側だけ。トークンはブラウザに出さない）

import 'server-only';
import type { AdminActions } from '../webhook';

async function admin<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const token = process.env.SHOPIFY_ADMIN_TOKEN;
  const version = process.env.SHOPIFY_API_VERSION || '2025-07';
  if (!domain || !token) throw new Error('Admin API の設定がありません');
  const res = await fetch(`https://${domain}/admin/api/${version}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json()) as { data?: T; errors?: unknown };
  if (!res.ok || json.errors) throw new Error(`Admin API error: ${JSON.stringify(json.errors ?? res.status)}`);
  return json.data as T;
}

export const adminActions: AdminActions = {
  async addTags(orderGid, tags) {
    const data = await admin<{ tagsAdd: { userErrors: { message: string }[] } }>(
      `mutation($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { userErrors { message } } }`,
      { id: orderGid, tags },
    );
    if (data.tagsAdd.userErrors.length) throw new Error(data.tagsAdd.userErrors.map((e) => e.message).join('/'));
  },
  async setMetafields(orderGid, fields) {
    const data = await admin<{ metafieldsSet: { userErrors: { message: string }[] } }>(
      `mutation($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { message } } }`,
      { m: fields.map((f) => ({ ...f, ownerId: orderGid })) },
    );
    if (data.metafieldsSet.userErrors.length) throw new Error(data.metafieldsSet.userErrors.map((e) => e.message).join('/'));
  },
};
