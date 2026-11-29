// Webhook の受け口を、Shopify（Storefront / Admin API）を差し替えて端から端まで通す
import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const revalidateTag = vi.fn();
vi.mock('next/cache', () => ({ revalidateTag: (t: string) => revalidateTag(t) }));

const SECRET = 'route-secret';
const product = (handle: string, tags: string[], metafields: { key: string; value: string }[] = []) => ({
  id: `gid://shopify/Product/${handle}`, handle, title: handle === 'milk' ? 'クイーンズミルク' : handle, description: '', tags, availableForSale: true, featuredImage: null, images: { nodes: [] },
  variants: { nodes: [{ id: handle === 'choose-6' ? 'gid://shopify/ProductVariant/8101' : `gid://shopify/ProductVariant/${handle}`, availableForSale: true, quantityAvailable: 50, price: { amount: '5200.0' } }] }, metafields,
});

let adminBodies: { query: string; variables: Record<string, unknown> }[] = [];
let failLines = false;
let adjusted = true;
let cancelledNow = false;

function request(topic: string, payload: unknown, eventId: string, secret = SECRET) {
  const body = JSON.stringify(payload);
  const hmac = crypto.createHmac('sha256', secret).update(body).digest('base64');
  return new Request('https://shop.example/api/webhooks/shopify', { method: 'POST', body, headers: { 'x-shopify-hmac-sha256': hmac, 'x-shopify-topic': topic, 'x-shopify-event-id': eventId } });
}

const order = {
  id: 1, admin_graphql_api_id: 'gid://shopify/Order/1', created_at: '2027-02-01T10:00:00+09:00',
  note_attributes: [{ name: 'gift', value: 'true' }, { name: 'delivery_prefecture', value: '東京都' }, { name: 'delivery_date', value: '2027-02-10' }],
  shipping_address: { province: 'Tōkyō', province_code: 'JP-13', zip: '150-0001' },
  line_items: [{ title: 'クイーンズミルク', quantity: 6, variant_id: 9101 }],
};

beforeEach(() => {
  adminBodies = [];
  failLines = false;
  adjusted = true;
  cancelledNow = false;
  revalidateTag.mockClear();
  Object.assign(process.env, { SHOPIFY_STORE_DOMAIN: 't.myshopify.com', SHOPIFY_STOREFRONT_TOKEN: 'pub', SHOPIFY_ADMIN_TOKEN: 'shpat_x', SHOPIFY_WEBHOOK_SECRET: SECRET });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (url.includes('/admin/api/')) {
      adminBodies.push(body);
      if (body.query.includes('lineItemGroup')) {
        if (failLines) return new Response(JSON.stringify({ errors: [{ message: 'throttled' }] }), { status: 200 });
        return new Response(JSON.stringify({ data: { order: { lineItems: { nodes: [{ title: 'クイーンズミルク', quantity: 6, variant: { id: 'gid://shopify/ProductVariant/milk', product: { handle: 'milk' } }, customAttributes: [], lineItemGroup: { id: 'g1', title: '選べる6個セット', variantId: 'gid://shopify/ProductVariant/8101', quantity: 1 } }] } } } }));
      }
      if (body.query.includes('cancelledAt')) return new Response(JSON.stringify({ data: { order: { cancelledAt: cancelledNow ? '2027-02-01T10:05:00+09:00' : null } } }));
      if (body.query.includes('shipped_flavors')) return new Response(JSON.stringify({ data: { order: { shipped: { value: JSON.stringify([{ line: '選べる6個セット', variantId: 'v', quantity: 1, flavors: [{ handle: 'milk', title: 'クイーンズミルク', quantity: 6 }] }]) }, shipDate: { value: '2027-02-09' }, adjusted: adjusted ? { value: 'true' } : null } } }));
      if (body.query.includes('products(')) return new Response(JSON.stringify({ data: { products: { nodes: [{ handle: 'milk', variants: { nodes: [{ inventoryItem: { id: 'gid://shopify/InventoryItem/1' } }] } }] } } }));
      const key = ['tagsAdd', 'metafieldsSet', 'inventoryAdjustQuantities'].find((k) => body.query.includes(k))!;
      return new Response(JSON.stringify({ data: { [key]: { userErrors: [] } } }));
    }
    const tag = String(body.variables.query);
    const nodes = tag === 'tag:flavor' ? [product('milk', ['flavor'])] : tag === 'tag:set' ? [product('choose-6', ['set', '6cups', 'choose'], [{ key: 'set_type', value: 'choose' }, { key: 'set_size', value: '6' }])] : [];
    return new Response(JSON.stringify({ data: { products: { nodes } } }));
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const k of ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_STOREFRONT_TOKEN', 'SHOPIFY_ADMIN_TOKEN', 'SHOPIFY_WEBHOOK_SECRET', 'INVENTORY_MODE', 'SHOPIFY_LOCATION_ID']) delete process.env[k];
});

describe('Webhook の受け口（/api/webhooks/shopify）', () => {
  it('注文作成：展開された明細を読み直し、タグ・発送フレーバー・出荷予定日・金額非表示を書き込む。2回目は何もしない', async () => {
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    const res = await POST(request('orders/create', order, 'evt-create-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, tags: ['gift', 'hide-prices'], shipDate: '2027-02-09' });
    const tags = adminBodies.find((b) => b.query.includes('tagsAdd'))!;
    expect(tags.variables).toEqual({ id: 'gid://shopify/Order/1', tags: ['gift', 'hide-prices'] });
    const mf = (adminBodies.find((b) => b.query.includes('metafieldsSet'))!.variables.m as { key: string; value: string; ownerId: string }[]);
    expect(mf.every((m) => m.ownerId === 'gid://shopify/Order/1')).toBe(true);
    expect(mf.find((m) => m.key === 'hide_prices')!.value).toBe('true');
    expect(mf.find((m) => m.key === 'ship_date')!.value).toBe('2027-02-09');
    expect(JSON.parse(mf.find((m) => m.key === 'shipped_flavors')!.value)).toEqual([{ line: '選べる6個セット', variantId: 'gid://shopify/ProductVariant/8101', quantity: 1, flavors: [{ handle: 'milk', title: 'クイーンズミルク', quantity: 6 }] }]);
    // バンドルのモードでは在庫を触らない
    expect(adminBodies.some((b) => b.query.includes('inventoryAdjustQuantities'))).toBe(false);
    const before = adminBodies.length;
    const again = await POST(request('orders/create', order, 'evt-create-1'));
    expect(await again.json()).toEqual({ ok: true, duplicate: true });
    expect(adminBodies.length).toBe(before);
  });

  it('注文作成：明細の読み直しに失敗したら 500 を返し、再送されたらもう一度処理する', async () => {
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    failLines = true;
    const failed = await POST(request('orders/create', order, 'evt-create-2'));
    expect(failed.status).toBe(500);
    expect(adminBodies.some((b) => b.query.includes('metafieldsSet'))).toBe(false);
    failLines = false;
    const retried = await POST(request('orders/create', order, 'evt-create-2'));
    expect(retried.status).toBe(200);
    expect(adminBodies.some((b) => b.query.includes('metafieldsSet'))).toBe(true);
  });

  it('キャンセル：webhook モードでは、注文に保存した記録の数だけ在庫を戻す', async () => {
    process.env.INVENTORY_MODE = 'webhook';
    process.env.SHOPIFY_LOCATION_ID = 'gid://shopify/Location/1';
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    const res = await POST(request('orders/cancelled', order, 'evt-cancel-1'));
    expect(await res.json()).toEqual({ ok: true, cancelled: true, restocked: 1 });
    const call = adminBodies.find((b) => b.query.includes('inventoryAdjustQuantities'))!;
    const adj = call.variables.input as { changes: { delta: number }[] };
    expect(adj.changes).toEqual([{ inventoryItemId: 'gid://shopify/InventoryItem/1', locationId: 'gid://shopify/Location/1', delta: 6, changeFromQuantity: null }]);
    // 2026-04 以降の版で必須の冪等キー。同じ注文のやり直しでは同じキーになる（Shopify 側で二重の調整を防ぐ）
    expect(call.query).toContain('@idempotent(key: $idempotencyKey)');
    const key1 = call.variables.idempotencyKey;
    expect(key1).toMatch(/^[0-9a-f]{64}$/);
    await POST(request('orders/cancelled', order, 'evt-cancel-2'));
    const again = adminBodies.filter((b) => b.query.includes('inventoryAdjustQuantities'));
    expect(again).toHaveLength(2);
    expect(again[1].variables.idempotencyKey).toBe(key1);
  });

  it('キャンセル：在庫を減らした印のない注文（減らす前に失敗した・作成より先に届いた）では、在庫を戻さない', async () => {
    process.env.INVENTORY_MODE = 'webhook';
    process.env.SHOPIFY_LOCATION_ID = 'gid://shopify/Location/1';
    adjusted = false;
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    expect((await POST(request('orders/cancelled', order, 'evt-cancel-noadj'))).status).toBe(200);
    expect(adminBodies.some((b) => b.query.includes('inventoryAdjustQuantities'))).toBe(false);
  });

  it('注文作成：webhook モードでは、在庫を減らしたあとに「減らした」印を注文に残す', async () => {
    process.env.INVENTORY_MODE = 'webhook';
    process.env.SHOPIFY_LOCATION_ID = 'gid://shopify/Location/1';
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    expect((await POST(request('orders/create', { ...order, line_items: [{ title: '選べる6個セット', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","quantity":6}]' }] }] }, 'evt-adj-1'))).status).toBe(200);
    const i = adminBodies.findIndex((b) => b.query.includes('inventoryAdjustQuantities'));
    const marker = adminBodies.findIndex((b) => b.query.includes('metafieldsSet') && JSON.stringify(b.variables).includes('inventory_adjusted'));
    expect(i).toBeGreaterThan(-1);
    expect(marker).toBeGreaterThan(i);
  });

  it('注文作成の通知が、キャンセルの処理のあとに届いた（再送された）とき：いまの状態を読み、在庫を減らさない', async () => {
    process.env.INVENTORY_MODE = 'webhook';
    process.env.SHOPIFY_LOCATION_ID = 'gid://shopify/Location/1';
    cancelledNow = true;
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    const res = await POST(request('orders/create', { ...order, line_items: [{ title: '選べる6個セット', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","quantity":6}]' }] }] }, 'evt-late-create'));
    expect(res.status).toBe(200);
    expect(adminBodies.some((b) => b.query.includes('cancelledAt'))).toBe(true);
    expect(adminBodies.some((b) => b.query.includes('inventoryAdjustQuantities'))).toBe(false);
  });

  it('最初の処理が終わる前に同じ Webhook が届いたら、503 で再送を頼む（200 で止めると、最初が失敗したときに取りこぼす）', async () => {
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    const both = await Promise.all([POST(request('orders/create', order, 'evt-race-1')), POST(request('orders/create', order, 'evt-race-1'))]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 503]);
    // 終わったあとの再送は、処理済みとして 200
    expect(await (await POST(request('orders/create', order, 'evt-race-1'))).json()).toMatchObject({ duplicate: true });
  });

  it('同じイベント ID でも、トピックが違えば別のものとして処理する。扱わないトピックは記録しない', async () => {
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    expect(await (await POST(request('orders/paid', order, 'evt-shared-1'))).json()).toEqual({ ok: true, ignored: 'orders/paid' });
    const created = await (await POST(request('orders/create', order, 'evt-shared-1'))).json();
    expect(created.duplicate).toBeUndefined();
    expect(created.shipDate).toBeTruthy();
    expect((await (await POST(request('orders/create', order, 'evt-shared-1'))).json()).duplicate).toBe(true);
  });

  it('署名が違えば 401、イベント ID がなければ 400。商品の更新ではキャッシュを捨てる', async () => {
    const { POST } = await import('@/app/api/webhooks/shopify/route');
    expect((await POST(request('orders/create', order, 'evt-x', 'wrong-secret'))).status).toBe(401);
    const noId = request('orders/create', order, 'evt-y');
    noId.headers.delete('x-shopify-event-id');
    expect((await POST(noId)).status).toBe(400);
    expect(adminBodies).toEqual([]);
    const upd = await POST(request('inventory_levels/update', { inventory_item_id: 1 }, 'evt-inv-1'));
    expect(await upd.json()).toEqual({ ok: true, revalidated: 'catalog' });
    expect(revalidateTag).toHaveBeenCalledWith('catalog');
  });
});
