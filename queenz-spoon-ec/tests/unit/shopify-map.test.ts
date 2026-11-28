import { describe, expect, it, vi, afterEach } from 'vitest';
import { mapCart, mapFlavor, mapSet, type SfProduct } from '@/lib/shopify/map';
import { mapCustomerOrder, needsRefresh, openSession, sealSession } from '@/lib/customer';
import { demoAdapter } from '@/lib/commerce/demo';

vi.mock('server-only', () => ({}));

const product = (over: Partial<SfProduct> = {}): SfProduct => ({
  id: 'gid://shopify/Product/1',
  handle: 'milk',
  title: 'クイーンズミルク',
  description: 'やさしいコク',
  tags: ['flavor'],
  availableForSale: true,
  featuredImage: null,
  variants: { nodes: [{ id: 'gid://shopify/ProductVariant/1', availableForSale: true, quantityAvailable: 12, price: { amount: '0.0' } }] },
  metafields: [
    { key: 'kind', value: 'アイスクリーム' },
    { key: 'allergens', value: '["乳","大豆"]' },
    { key: 'tone', value: 'milk' },
    null,
  ],
  ...over,
});

describe('Storefront API の応答の変換', () => {
  it('フレーバー：メタフィールドから種類別・アレルゲンを読み、在庫数を持つ', () => {
    const f = mapFlavor(product());
    expect(f.kind).toBe('アイスクリーム');
    expect(f.allergens).toEqual(['乳', '大豆']);
    expect(f.quantityAvailable).toBe(12);
    expect(f.available).toBe(true);
  });
  it('フレーバー：在庫0は買えない扱い', () => {
    const f = mapFlavor(product({ variants: { nodes: [{ id: 'v', availableForSale: true, quantityAvailable: 0, price: { amount: '0' } }] } }));
    expect(f.available).toBe(false);
  });
  it('セット：種類・個数・固定の中身を読む', () => {
    const s = mapSet(product({ tags: ['set'], handle: 'omakase-6', variants: { nodes: [{ id: 'v', availableForSale: true, quantityAvailable: null, price: { amount: '4800.0' } }] }, metafields: [{ key: 'set_type', value: 'omakase' }, { key: 'set_size', value: '6' }, { key: 'fixed_flavors', value: '[{"handle":"milk","quantity":6}]' }] }));
    expect(s).toMatchObject({ type: 'omakase', size: 6, price: 4800, fixedFlavors: [{ handle: 'milk', quantity: 6 }], tags: ['set'] });
  });
  it('カート：選べるセットの行属性からフレーバーを復元する', () => {
    const set = product({ tags: ['set'], title: '選べる6個セット', metafields: [{ key: 'set_type', value: 'choose' }, { key: 'set_size', value: '6' }] });
    const cart = mapCart(
      {
        id: 'c1', checkoutUrl: 'https://shop/checkout', totalQuantity: 1, attributes: [{ key: 'gift', value: 'true' }], discountCodes: [],
        discountAllocations: [], cost: { subtotalAmount: { amount: '4800.0' }, totalAmount: { amount: '4800.0' } },
        lines: { nodes: [{ id: 'l1', quantity: 1, attributes: [{ key: '_bundle_flavors', value: '[{"handle":"milk","quantity":6}]' }], cost: { amountPerQuantity: { amount: '4800.0' }, totalAmount: { amount: '4800.0' } }, merchandise: { id: 'v1', product: set } }] },
      },
      { milk: 'クイーンズミルク' },
    );
    expect(cart.lines[0].flavors).toEqual([{ handle: 'milk', quantity: 6, title: 'クイーンズミルク' }]);
    expect(cart.attributes.gift).toBe('true');
    expect(cart.totalQuantity).toBe(1);
  });
  it('会員の注文：発送フレーバーのメタフィールドと配送指定を読む', () => {
    const o = mapCustomerOrder({
      id: 'gid://shopify/Order/9', name: '#1009', processedAt: '2027-01-01T00:00:00Z', financialStatus: 'PAID', totalPrice: { amount: '6400.0' },
      fulfillments: { nodes: [{ status: 'SUCCESS', trackingInformation: [{ number: '123' }] }] }, shippingAddress: { formatted: ['東京都', '渋谷区'] },
      customAttributes: [{ key: 'gift', value: 'true' }, { key: 'delivery_date', value: '2027-01-05' }],
      metafield: { value: '[{"line":"選べる6個セット","flavors":[{"handle":"milk","quantity":6}]}]' },
      lineItems: { nodes: [{ title: '選べる6個セット', quantity: 1, variantId: 'v1', customAttributes: [] }] },
    });
    expect(o.isGift).toBe(true);
    expect(o.trackingNumbers).toEqual(['123']);
    expect(o.lines[0].flavors).toEqual([{ handle: 'milk', title: 'milk', quantity: 6 }]);
    // バリアント ID つきの記録は、商品名が変わっていても ID で突き合わせる
    const renamed = mapCustomerOrder({
      id: 'gid://shopify/Order/10', name: '#1010', processedAt: '2027-01-01T00:00:00Z', financialStatus: 'PAID', totalPrice: { amount: '1.0' }, fulfillments: { nodes: [] }, shippingAddress: null, customAttributes: [],
      metafield: { value: '[{"line":"古い名前","variantId":"v9","flavors":[{"handle":"waguri","quantity":2}]}]' },
      lineItems: { nodes: [{ title: '新しい名前', quantity: 1, variantId: 'v9', customAttributes: [] }] },
    });
    expect(renamed.lines[0].flavors).toEqual([{ handle: 'waguri', title: 'waguri', quantity: 2 }]);
    expect(o.deliveryDate).toBe('2027-01-05');
  });
});

describe('ログインのセッション', () => {
  it('署名つきで保存し、書き換えられたら無効にする', () => {
    const v = sealSession({ kind: 'demo', customerId: 'gid://shopify/Customer/5001' });
    expect(openSession(v)?.customerId).toBe('gid://shopify/Customer/5001');
    const [body] = v.split('.');
    const forged = Buffer.from(JSON.stringify({ kind: 'demo', customerId: 'gid://shopify/Customer/5002' })).toString('base64url');
    expect(openSession(`${forged}.${v.split('.')[1]}`)).toBeNull();
    expect(openSession(`${body}.xxx`)).toBeNull();
  });
  it('Shopify モードでは、デモ用のセッションを受け付けない。期限切れは更新処理のときだけ取り出せる', () => {
    const demo = sealSession({ kind: 'demo', customerId: 'gid://shopify/Customer/5001' });
    process.env.SHOPIFY_STORE_DOMAIN = 's.myshopify.com';
    process.env.SHOPIFY_STOREFRONT_TOKEN = 't';
    process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID = 'c';
    process.env.SHOPIFY_SHOP_ID = '1';
    try {
      // 秘密の値がないまま Shopify モードで動かそうとしたら止める（固定値で署名しない）
      expect(() => sealSession({ kind: 'shopify', accessToken: 't' })).toThrow(/SESSION_SECRET/);
      process.env.SESSION_SECRET = 'demo-session-secret';
      expect(openSession(demo)).toBeNull();
      const expired = sealSession({ kind: 'shopify', accessToken: 't', refreshToken: 'r', expiresAt: Date.now() - 1 });
      expect(openSession(expired)).toBeNull();
      expect(openSession(expired, { allowExpired: true })?.refreshToken).toBe('r');
      expect(needsRefresh({ kind: 'shopify', accessToken: 't', expiresAt: Date.now() + 60_000 })).toBe(true);
      expect(needsRefresh({ kind: 'shopify', accessToken: 't', expiresAt: Date.now() + 30 * 60_000 })).toBe(false);
    } finally {
      for (const k of ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_STOREFRONT_TOKEN', 'SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', 'SHOPIFY_SHOP_ID', 'SESSION_SECRET']) delete process.env[k];
    }
  });
});

describe('デモのカート', () => {
  afterEach(() => vi.restoreAllMocks());
  it('同じ商品・同じ中身は数量を足し、違う中身は別の行にする', async () => {
    const a = { key: '_bundle_flavors', value: '[{"handle":"milk","quantity":6}]' };
    const b = { key: '_bundle_flavors', value: '[{"handle":"pistachio","quantity":6}]' };
    let r = await demoAdapter.addLines(undefined, [{ merchandiseId: 'gid://shopify/ProductVariant/8101', quantity: 1, attributes: [a] }]);
    r = await demoAdapter.addLines(r.token, [{ merchandiseId: 'gid://shopify/ProductVariant/8101', quantity: 1, attributes: [a] }]);
    r = await demoAdapter.addLines(r.token, [{ merchandiseId: 'gid://shopify/ProductVariant/8101', quantity: 1, attributes: [b] }]);
    expect(r.cart.lines.map((l) => l.quantity)).toEqual([2, 1]);
    expect(r.cart.subtotal).toBe(5200 * 3);
  });
  it('クーポン WELCOME10 で商品代が10%引きになる。知らないコードは使えない', async () => {
    let r = await demoAdapter.addLines(undefined, [{ merchandiseId: 'gid://shopify/ProductVariant/8101', quantity: 1, attributes: [] }]);
    r = await demoAdapter.setDiscountCodes(r.token, ['welcome10']);
    expect(r.cart.discount).toBe(520);
    r = await demoAdapter.setDiscountCodes(r.token, ['NOPE']);
    expect(r.cart.discount).toBe(0);
    expect(r.cart.discountCodes[0].applicable).toBe(false);
  });
  it('壊れたカートの値は空として扱う', async () => {
    expect(await demoAdapter.getCart('not-base64-json')).toBeNull();
  });
});
