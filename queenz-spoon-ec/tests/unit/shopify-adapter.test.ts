// Shopify モードのアダプターを、fetch を差し替えて通す（実際のストアなしで、要求と応答の扱いを確かめる）
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const product = (handle: string, tags: string[], qty: number | null, metafields: { key: string; value: string }[] = []) => ({
  id: `gid://shopify/Product/${handle}`, handle, title: handle, description: '', tags, availableForSale: true, featuredImage: null, images: { nodes: [] },
  variants: { nodes: [{ id: `gid://shopify/ProductVariant/${handle}`, availableForSale: true, quantityAvailable: qty, price: { amount: '4800.0' } }] }, metafields,
});

const sfCart = (id: string) => ({
  id, checkoutUrl: `https://shop.example/cart/c/${id}`, totalQuantity: 1, attributes: [{ key: 'gift', value: 'true' }], discountCodes: [{ code: 'A', applicable: true }],
  discountAllocations: [{ discountedAmount: { amount: '100.0' } }], cost: { subtotalAmount: { amount: '4800.0' }, totalAmount: { amount: '4500.0' } },
  lines: { nodes: [{ id: 'l1', quantity: 1, attributes: [], discountAllocations: [{ discountedAmount: { amount: '200.0' } }], cost: { amountPerQuantity: { amount: '4800.0' }, totalAmount: { amount: '4800.0' } }, merchandise: { id: 'gid://shopify/ProductVariant/omakase-18', product: product('omakase-18', ['set', '18cups'], null, [{ key: 'set_type', value: 'omakase' }, { key: 'set_size', value: '18' }, { key: 'fixed_flavors', value: '[{"handle":"milk","quantity":18}]' }]) } }] },
});

let calls: { url: string; init: RequestInit; body: { query: string; variables: Record<string, unknown> } }[] = [];
let respond: (body: { query: string; variables: Record<string, unknown> }) => unknown;

beforeEach(() => {
  calls = [];
  process.env.SHOPIFY_STORE_DOMAIN = 'test.myshopify.com';
  process.env.SHOPIFY_STOREFRONT_TOKEN = 'public-token';
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push({ url, init, body });
    return new Response(JSON.stringify({ data: respond(body) }), { status: 200 });
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.SHOPIFY_STORE_DOMAIN;
  delete process.env.SHOPIFY_STOREFRONT_TOKEN;
});

describe('Shopify アダプター', () => {
  it('Storefront API を公開トークンで呼ぶ。商品一覧は60秒キャッシュ、在庫確認はキャッシュなし', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    respond = () => ({ products: { nodes: [product('milk', ['flavor'], 3, [{ key: 'kind', value: 'アイスクリーム' }])] } });
    const cached = await shopifyAdapter.getFlavors();
    const fresh = await shopifyAdapter.getFlavors({ fresh: true });
    expect(cached[0]).toMatchObject({ handle: 'milk', quantityAvailable: 3, kind: 'アイスクリーム' });
    expect(fresh[0].quantityAvailable).toBe(3);
    expect(calls[0].url).toBe('https://test.myshopify.com/api/2025-07/graphql.json');
    expect((calls[0].init.headers as Record<string, string>)['X-Shopify-Storefront-Access-Token']).toBe('public-token');
    expect(calls[0].body.variables).toEqual({ query: 'tag:flavor' });
    expect(calls[0].init.next).toEqual({ revalidate: 60, tags: ['catalog'] });
    expect(calls[1].init.cache).toBe('no-store');
    expect(calls[1].init.next).toBeUndefined();
  });

  it('カートがなければ cartCreate、あれば cartLinesAdd。割引はカート分と行の分を足し、カップ数を数える', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    respond = (b) => {
      if (b.query.includes('cartCreate')) return { cartCreate: { cart: sfCart('gid://shopify/Cart/1'), userErrors: [] } };
      if (b.query.includes('cartLinesAdd')) return { cartLinesAdd: { cart: sfCart('gid://shopify/Cart/1'), userErrors: [] } };
      return { products: { nodes: [product('milk', ['flavor'], 30)] } };
    };
    const line = { merchandiseId: 'gid://shopify/ProductVariant/omakase-18', quantity: 1, attributes: [{ key: '_purpose', value: 'home' }] };
    const created = await shopifyAdapter.addLines(undefined, [line]);
    expect(calls[0].body.query).toContain('cartCreate');
    expect(calls[0].body.variables).toEqual({ input: { lines: [line] } });
    expect(created.token).toBe('gid://shopify/Cart/1');
    expect(created.cart).toMatchObject({ discount: 300, totalQuantity: 1, totalCups: 18, checkoutUrl: 'https://shop.example/cart/c/gid://shopify/Cart/1' });
    expect(created.cart.lines[0].flavors).toEqual([{ handle: 'milk', quantity: 18, title: 'milk' }]);
    await shopifyAdapter.addLines(created.token, [line]);
    const add = calls.find((c) => c.body.query.includes('cartLinesAdd'))!;
    expect(add.body.variables).toEqual({ cartId: 'gid://shopify/Cart/1', lines: [line] });
    expect(add.init.cache).toBe('no-store');
  });

  it('属性・クーポン・数量の更新は、それぞれの mutation に正しい変数で送る', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    respond = (b) => {
      for (const k of ['cartAttributesUpdate', 'cartDiscountCodesUpdate', 'cartLinesUpdate', 'cartLinesRemove']) if (b.query.includes(k)) return { [k]: { cart: sfCart('c'), userErrors: [] } };
      return { products: { nodes: [] } };
    };
    await shopifyAdapter.setAttributes('c', { delivery_date: '2027-02-04', gift: 'true' });
    await shopifyAdapter.setDiscountCodes('c', ['WELCOME10']);
    await shopifyAdapter.updateLine('c', 'l1', 2);
    await shopifyAdapter.removeLines('c', ['l1']);
    const v = (k: string) => calls.find((c) => c.body.query.includes(k))!.body.variables;
    expect(v('cartAttributesUpdate')).toEqual({ cartId: 'c', attributes: [{ key: 'delivery_date', value: '2027-02-04' }, { key: 'gift', value: 'true' }] });
    expect(v('cartDiscountCodesUpdate')).toEqual({ cartId: 'c', discountCodes: ['WELCOME10'] });
    expect(v('cartLinesUpdate')).toEqual({ cartId: 'c', lines: [{ id: 'l1', quantity: 2 }] });
    expect(v('cartLinesRemove')).toEqual({ cartId: 'c', lineIds: ['l1'] });
  });

  it('Shopify が返した userErrors は例外にする（在庫切れなどを握りつぶさない）', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    respond = () => ({ cartLinesAdd: { cart: null, userErrors: [{ message: '在庫がありません' }] } });
    await expect(shopifyAdapter.addLines('c', [{ merchandiseId: 'v', quantity: 1 }])).rejects.toThrow('在庫がありません');
  });

  it('接続設定があれば Shopify、なければデモを選ぶ', async () => {
    const { commerce } = await import('@/lib/commerce');
    expect(commerce().mode).toBe('shopify');
    delete process.env.SHOPIFY_STOREFRONT_TOKEN;
    expect(commerce().mode).toBe('demo');
  });
});

describe('選べるセットの展開（Cart Transform の下書き）', () => {
  it('属性のフレーバーを構成品に展開し、価格をカップ数で割り当てる。属性のない行・壊れた属性は触らない', async () => {
    const path = '../../extensions/cart-transform/src/run.js';
    const { run } = (await import(/* @vite-ignore */ path)) as { run: (i: unknown) => { operations: { expand: { cartLineId: string; expandedCartItems: { merchandiseId: string; quantity: number; price: { adjustment: { fixedPricePerUnit: { amount: string } } } }[] } }[] } };
    const line = (id: string, value: string | null) => ({ id, quantity: 1, bundleFlavors: value === null ? null : { value }, cost: { amountPerQuantity: { amount: '5200.0' } }, merchandise: { __typename: 'ProductVariant', id: 'v', title: { title: '選べる6個セット' } } });
    const out = run({ cart: { lines: [
      line('a', '[{"handle":"milk","variantId":"gid://shopify/ProductVariant/9101","quantity":4},{"handle":"pistachio","variantId":"gid://shopify/ProductVariant/9102","quantity":2}]'),
      line('b', null),
      line('c', 'not json'),
      line('d', '[{"handle":"milk","quantity":6}]'),
    ] } });
    expect(out.operations).toHaveLength(1);
    const items = out.operations[0].expand.expandedCartItems;
    expect(out.operations[0].expand.cartLineId).toBe('a');
    expect(items.map((i) => [i.merchandiseId, i.quantity])).toEqual([['gid://shopify/ProductVariant/9101', 4], ['gid://shopify/ProductVariant/9102', 2]]);
    expect(items.reduce((s, i) => s + Number(i.price.adjustment.fixedPricePerUnit.amount) * i.quantity, 0)).toBeCloseTo(5200, 0);
  });
});
