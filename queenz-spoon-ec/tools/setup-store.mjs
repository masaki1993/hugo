// 開発ストアの初期登録をまとめて行う（Phase 0 用）。docs/shopify-setup.md の 2章を手で設定する代わりに使う。
//
//   まず内容を確かめる（何も書き込まない）:
//     node tools/setup-store.mjs
//   実際に登録する:
//     SHOPIFY_STORE_DOMAIN=… SHOPIFY_ADMIN_TOKEN=… node tools/setup-store.mjs --apply
//     （固定のトークンがないストアでは SHOPIFY_CLIENT_ID=… SHOPIFY_CLIENT_SECRET=… を渡す）
//   サンプルの在庫数も入れる（開発ストア向け。SHOPIFY_LOCATION_ID が必要）:
//     … node tools/setup-store.mjs --apply --with-stock
//
// 登録するもの（content/catalog.json から）:
//   1. メタフィールド定義：商品（custom.*・Storefront API から読める）、注文（custom.*。shipped_flavors は顧客アカウントから読める）
//   2. メタオブジェクト定義：news_article（お知らせ。Storefront API から読める）
//   3. 商品：フレーバー（タグ flavor・在庫を追跡）、セット（タグ set・在庫を追跡しない）、ギフト包装（タグ option）
//
// 何度実行してもよい：定義は「すでにある」なら飛ばし、商品はハンドルで上書きする（タグとメタフィールドは、このスクリプトの値に置き換わる）。
// 本番ストアでは、--apply の前に必ず引数なしで内容を確かめること。
//
// やらないこと（管理画面で行う。docs/shopify-setup.md）:
//   - 商品を販売チャネル「Headless」に公開する（公開しないと Storefront API から見えない）
//   - 税率（商品 8%・包装 10%）、送料、通知メール、納品書のテンプレート
//
// 必要なスコープ：write_products, write_metaobject_definitions（--with-stock のときは write_inventory, read_locations も）
//
// ［要検証］次の入力の形は、Shopify の公式ドキュメント（2026-10）で項目名までは確認できていない。
//   エラーになったら、表示される userErrors と、使う版のドキュメントを見比べて直す:
//   - productSet の variants[].inventoryItem（tracked、measurement.weight）と inventoryQuantities（locationId・name・quantity）
//   - メタオブジェクト定義の access の値（ドキュメントの例は admin: MERCHANT_READ_WRITE, storefront: PUBLIC_READ）

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = new Set(process.argv.slice(2));
const APPLY = args.has('--apply');
const WITH_STOCK = args.has('--with-stock');
const domain = process.env.SHOPIFY_STORE_DOMAIN;
const version = process.env.SHOPIFY_API_VERSION || '2026-10';
/** 1個（120ml カップ）の重さ。送料の重さの段階（docs 3章：6個 = 0.9kg）に合わせる */
const CUP_GRAMS = 150;
/** フレーバー単品の価格（単品では売らないが、商品には価格が要る。バンドルではセットの価格から割り当てる） */
const FLAVOR_PRICE = Number(process.env.FLAVOR_PRICE || 800);

const catalog = JSON.parse(readFileSync(fileURLToPath(new URL('../content/catalog.json', import.meta.url)), 'utf8'));

// ---- 登録する内容を組み立てる（ここまでは通信しない）----

const PRODUCT_DEFS = [
  ['kind', '種類別', 'single_line_text_field'],
  ['ingredients', '原材料', 'multi_line_text_field'],
  ['allergens', '特定原材料', 'list.single_line_text_field'],
  ['volume', '内容量', 'single_line_text_field'],
  ['storage', '保存方法', 'single_line_text_field'],
  ['best_before', '賞味期限の表示', 'single_line_text_field'],
  ['title_en', '英語の名前', 'single_line_text_field'],
  ['tone', '写真がないときの色（名前）', 'single_line_text_field'],
  ['color', '写真がないときの色（#RRGGBB）', 'single_line_text_field'],
  ['rich', '濃厚さ（1〜5）', 'number_integer'],
  ['sweet', '甘さ（1〜5）', 'number_integer'],
  ['seasonal', '季節フレーバー', 'boolean'],
  ['set_type', 'セットの種類（choose / omakase）', 'single_line_text_field'],
  ['set_size', 'セットの個数', 'number_integer'],
  ['fixed_flavors', 'おまかせの中身', 'json'],
  ['sort_order', 'おすすめ順（小さいほど先）', 'number_integer'],
].map(([key, name, type]) => ({ name, namespace: 'custom', key, type, ownerType: 'PRODUCT', access: { storefront: 'PUBLIC_READ' } }));

const ORDER_DEFS = [
  // マイページの注文履歴に出すので、顧客アカウントから読めるようにする
  { key: 'shipped_flavors', name: '発送フレーバー', type: 'json', access: { customerAccount: 'READ' } },
  { key: 'hide_prices', name: '納品書に金額を出さない', type: 'boolean' },
  { key: 'ship_date', name: '出荷予定日', type: 'date' },
  { key: 'staff_notes', name: 'スタッフ向けメモ（自動）', type: 'multi_line_text_field' },
  { key: 'inventory_adjusted', name: '在庫を減らし終えた印', type: 'boolean' },
].map((d) => ({ namespace: 'custom', ownerType: 'ORDER', ...d }));

const NEWS_DEFINITION = {
  type: 'news_article',
  name: 'お知らせ',
  displayNameKey: 'title',
  access: { admin: 'MERCHANT_READ_WRITE', storefront: 'PUBLIC_READ' },
  capabilities: { publishable: { enabled: true } },
  fieldDefinitions: [
    { key: 'title', name: '題', type: 'single_line_text_field', required: true },
    { key: 'published_at', name: '日付', type: 'date', required: true },
    { key: 'body', name: '本文', type: 'multi_line_text_field' },
  ],
};

const mf = (key, type, value) => (value === undefined || value === null || value === '' ? [] : [{ namespace: 'custom', key, type, value: String(value) }]);
const variant = (price, { tracked, grams, quantity }) => ({
  optionValues: [{ optionName: 'Title', name: 'Default Title' }],
  price,
  // 税込価格で登録する（ストアの設定「価格に税を含める」を有効にしておく。docs 3章）
  taxable: true,
  inventoryPolicy: 'DENY',
  inventoryItem: { tracked, measurement: { weight: { value: grams, unit: 'GRAMS' } } },
  ...(WITH_STOCK && tracked && process.env.SHOPIFY_LOCATION_ID ? { inventoryQuantities: [{ locationId: process.env.SHOPIFY_LOCATION_ID, name: 'available', quantity }] } : {}),
});
const base = (p, tags, v, metafields) => ({
  handle: p.handle,
  title: p.title,
  descriptionHtml: p.description ? `<p>${String(p.description).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</p>` : '',
  status: 'ACTIVE',
  tags,
  productOptions: [{ name: 'Title', position: 1, values: [{ name: 'Default Title' }] }],
  variants: [v],
  metafields,
});

export const products = [
  ...catalog.flavors.map((f) =>
    base(f, ['flavor'], variant(FLAVOR_PRICE, { tracked: true, grams: CUP_GRAMS, quantity: f.quantityAvailable ?? 0 }), [
      ...mf('kind', 'single_line_text_field', f.kind),
      ...mf('ingredients', 'multi_line_text_field', f.ingredients),
      ...mf('allergens', 'list.single_line_text_field', f.allergens?.length ? JSON.stringify(f.allergens) : ''),
      ...mf('volume', 'single_line_text_field', f.volume),
      ...mf('storage', 'single_line_text_field', f.storage),
      ...mf('title_en', 'single_line_text_field', f.titleEn),
      ...mf('tone', 'single_line_text_field', f.tone),
      ...mf('color', 'single_line_text_field', f.color),
      ...mf('rich', 'number_integer', f.rich),
      ...mf('sweet', 'number_integer', f.sweet),
      ...mf('seasonal', 'boolean', f.seasonal ? 'true' : ''),
    ]),
  ),
  ...catalog.sets.map((s, i) =>
    // セットそのものは在庫を追跡しない（在庫はフレーバーで管理する。追跡すると、在庫 0 で全部 Sold out になる）
    base(s, ['set', ...(s.tags ?? [])], variant(s.price, { tracked: false, grams: CUP_GRAMS * s.size, quantity: 0 }), [
      ...mf('set_type', 'single_line_text_field', s.type),
      ...mf('set_size', 'number_integer', s.size),
      ...mf('fixed_flavors', 'json', s.fixedFlavors ? JSON.stringify(s.fixedFlavors) : ''),
      ...mf('tone', 'single_line_text_field', s.tone),
      ...mf('sort_order', 'number_integer', (i + 1) * 10),
    ]),
  ),
  ...(catalog.options ?? []).map((o) => base(o, ['option'], variant(o.price, { tracked: false, grams: 0, quantity: 0 }), [])),
];

// ---- 内容の点検（通信しない）----
const problems = [];
const flavorHandles = new Set(catalog.flavors.map((f) => f.handle));
for (const s of catalog.sets) {
  if (s.type !== 'choose' && s.type !== 'omakase') problems.push(`${s.handle}: type が choose / omakase ではありません`);
  if (s.type === 'omakase') {
    const sum = (s.fixedFlavors ?? []).reduce((n, f) => n + f.quantity, 0);
    if (sum !== s.size) problems.push(`${s.handle}: おまかせの中身の合計（${sum}）が個数（${s.size}）と合いません`);
    for (const f of s.fixedFlavors ?? []) if (!flavorHandles.has(f.handle)) problems.push(`${s.handle}: 中身の ${f.handle} がフレーバーにありません`);
  }
}
for (const p of products) if (!/^[a-z0-9][a-z0-9-]*$/.test(p.handle)) problems.push(`${p.handle}: ハンドルは英小文字・数字・ハイフンにしてください`);

console.log(`登録する内容（${APPLY ? '実行' : '確認のみ。書き込みません'}）`);
console.log(`- メタフィールド定義：商品 ${PRODUCT_DEFS.length} 件、注文 ${ORDER_DEFS.length} 件`);
console.log(`- メタオブジェクト定義：${NEWS_DEFINITION.type}`);
console.log(`- 商品 ${products.length} 件：`);
for (const p of products) console.log(`    ${p.handle.padEnd(22)} ${String(p.variants[0].price).padStart(6)}円  [${p.tags.join(', ')}]  メタフィールド ${p.metafields.length} 件${p.variants[0].inventoryItem.tracked ? '  在庫を追跡' : ''}`);
if (problems.length) {
  console.error(`\n内容に問題があります（登録しません）:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
if (!APPLY) {
  console.log('\n確認のみで終わりました。登録するには --apply を付けて実行してください。');
  process.exit(0);
}

// ---- ここから書き込み ----
async function adminToken() {
  if (process.env.SHOPIFY_ADMIN_TOKEN) return process.env.SHOPIFY_ADMIN_TOKEN;
  const { SHOPIFY_CLIENT_ID: id, SHOPIFY_CLIENT_SECRET: secret } = process.env;
  if (!domain || !id || !secret) return undefined;
  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
  });
  if (!res.ok) throw new Error(`Admin API のトークンを取得できません（${res.status}）`);
  return (await res.json()).access_token;
}
const token = await adminToken();
if (!domain || !token) {
  console.error('SHOPIFY_STORE_DOMAIN と、SHOPIFY_ADMIN_TOKEN（または SHOPIFY_CLIENT_ID・SHOPIFY_CLIENT_SECRET）を渡してください');
  process.exit(1);
}
if (WITH_STOCK && !process.env.SHOPIFY_LOCATION_ID) {
  console.error('--with-stock には SHOPIFY_LOCATION_ID（gid://shopify/Location/…）が必要です');
  process.exit(1);
}

async function admin(query, variables) {
  const res = await fetch(`https://${domain}/admin/api/${version}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Admin API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = await res.json();
  if (json.errors) throw new Error(`Admin API: ${JSON.stringify(json.errors)}`);
  return json.data;
}

let failed = 0;
const report = (label, errors, existsCodes = []) => {
  if (!errors?.length) return console.log(`  ✓ ${label}`);
  if (errors.every((e) => existsCodes.includes(e.code))) return console.log(`  － ${label}（すでにあります）`);
  failed++;
  console.error(`  ✗ ${label}: ${errors.map((e) => `${e.code ?? ''} ${(e.field ?? []).join('.')} ${e.message}`).join(' / ')}`);
};

console.log('\nメタフィールド定義');
for (const definition of [...PRODUCT_DEFS, ...ORDER_DEFS]) {
  const d = await admin(`mutation($definition: MetafieldDefinitionInput!) { metafieldDefinitionCreate(definition: $definition) { createdDefinition { id } userErrors { field message code } } }`, { definition });
  report(`${definition.ownerType} custom.${definition.key}`, d.metafieldDefinitionCreate.userErrors, ['TAKEN']);
}

console.log('\nメタオブジェクト定義');
{
  const d = await admin(`mutation($definition: MetaobjectDefinitionCreateInput!) { metaobjectDefinitionCreate(definition: $definition) { metaobjectDefinition { id } userErrors { field message code } } }`, { definition: NEWS_DEFINITION });
  report(NEWS_DEFINITION.type, d.metaobjectDefinitionCreate.userErrors, ['TAKEN']);
}

console.log('\n商品');
for (const input of products) {
  const d = await admin(`mutation($input: ProductSetInput!, $identifier: ProductSetIdentifiers) { productSet(input: $input, identifier: $identifier, synchronous: true) { product { id handle } userErrors { field message code } } }`, { input, identifier: { handle: input.handle } });
  report(input.handle, d.productSet.userErrors);
}

console.log(
  failed
    ? `\n${failed} 件が登録できませんでした。上のエラーと、使う版のドキュメント（冒頭の［要検証］）を見比べてください。`
    : '\n登録が終わりました。次に、管理画面で商品を販売チャネル「Headless」に公開してください（docs/shopify-setup.md 2章）。',
);
process.exit(failed ? 1 : 0);
