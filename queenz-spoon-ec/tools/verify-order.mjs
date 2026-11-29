// 開発ストアでテスト注文をしたあと、注文に入った値を一覧で確かめる（Phase 0 用）。
//   SHOPIFY_STORE_DOMAIN=… SHOPIFY_ADMIN_TOKEN=… node tools/verify-order.mjs '#1001'
//   （固定のトークンがないストアでは SHOPIFY_CLIENT_ID=… SHOPIFY_CLIENT_SECRET=… を渡す）
// 注文属性（docs/attribute-keys.md）、タグ、Webhook が書いたメタフィールド、明細（バンドルの親つき）を出し、
// 期待どおりでない点を「要確認」として並べる。読むだけで、何も書き換えない。

const [name] = process.argv.slice(2);
const domain = process.env.SHOPIFY_STORE_DOMAIN;
// 固定のトークンがなければ、クライアント資格情報でトークンを取る（Dev Dashboard のアプリ。src/lib/shopify/admin.ts と同じ手順）
async function adminToken() {
  if (process.env.SHOPIFY_ADMIN_TOKEN) return process.env.SHOPIFY_ADMIN_TOKEN;
  const { SHOPIFY_CLIENT_ID: id, SHOPIFY_CLIENT_SECRET: secret } = process.env;
  if (!domain || !id || !secret) return undefined;
  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
  });
  if (!res.ok) {
    console.error(`Admin API のトークンを取得できません（${res.status}）`);
    process.exit(1);
  }
  return (await res.json()).access_token;
}
const token = await adminToken();
const version = process.env.SHOPIFY_API_VERSION || '2026-10';
if (!name || !domain || !token) {
  console.error("使い方: SHOPIFY_STORE_DOMAIN=… SHOPIFY_ADMIN_TOKEN=…（または SHOPIFY_CLIENT_ID=… SHOPIFY_CLIENT_SECRET=…） node tools/verify-order.mjs '#1001'");
  process.exit(1);
}

const query = `query($q: String!) { orders(first: 1, query: $q) { nodes {
  id name tags displayFinancialStatus cancelledAt
  customAttributes { key value }
  shippingAddress { provinceCode zip }
  shipped: metafield(namespace: "custom", key: "shipped_flavors") { value }
  shipDate: metafield(namespace: "custom", key: "ship_date") { value }
  hidePrices: metafield(namespace: "custom", key: "hide_prices") { value }
  staffNotes: metafield(namespace: "custom", key: "staff_notes") { value }
  lineItems(first: 100) { nodes { title quantity variant { id product { handle } } customAttributes { key value } lineItemGroup { id title quantity } } }
} } }`;

const res = await fetch(`https://${domain}/admin/api/${version}/graphql.json`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
  body: JSON.stringify({ query, variables: { q: `name:${name}` } }),
});
const json = await res.json();
const order = json.data?.orders?.nodes?.[0];
if (!order) {
  console.error('注文が見つかりません', JSON.stringify(json.errors ?? json, null, 2));
  process.exit(1);
}

const attrs = Object.fromEntries(order.customAttributes.map((a) => [a.key, a.value]));
console.log(`注文 ${order.name}（${order.displayFinancialStatus}${order.cancelledAt ? '・キャンセル済み' : ''}）`);
console.log('注文属性:', attrs);
console.log('タグ:', order.tags);
console.log('配送先:', order.shippingAddress);
console.log('出荷予定日:', order.shipDate?.value ?? '（なし）');
console.log('金額非表示:', order.hidePrices?.value ?? '（なし）');
console.log('スタッフ向けメモ:', order.staffNotes?.value ?? '（なし）');
console.log('発送フレーバー:', order.shipped ? JSON.stringify(JSON.parse(order.shipped.value), null, 2) : '（なし）');
console.log('明細:');
for (const l of order.lineItems.nodes) console.log(`  ${l.title} × ${l.quantity}${l.lineItemGroup ? `  ← ${l.lineItemGroup.title}` : ''}`);

const issues = [];
if (!attrs.delivery_prefecture) issues.push('注文属性 delivery_prefecture がありません（カート属性が注文に引き継がれていない）');
if (!order.shipDate) issues.push('custom.ship_date がありません（Webhook orders/create が動いていない）');
if (!order.shipped) issues.push('custom.shipped_flavors がありません（セットの注文なら Webhook かバンドルの設定を確認）');
if (attrs.gift === 'true' && !(order.tags.includes('gift') && order.hidePrices?.value === 'true')) issues.push('ギフト注文なのに、gift タグか hide_prices がありません');
if (order.tags.includes('delivery-check') || order.tags.includes('bundle-check')) issues.push(`確認用のタグが付いています：${order.staffNotes?.value ?? ''}`);
console.log(issues.length ? `\n要確認 ${issues.length} 件:\n- ${issues.join('\n- ')}` : '\n要確認 0 件');
