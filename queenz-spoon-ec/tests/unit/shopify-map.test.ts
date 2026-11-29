import { describe, expect, it, vi, afterEach } from 'vitest';
import { mapCart, mapFlavor, mapSet, type SfProduct } from '@/lib/shopify/map';
import { accountMode, mapCustomerOrder, needsRefresh, openSession, sealSession } from '@/lib/customer';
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
  it('会員の注文：発送フレーバーの記録がまだないときは、明細の属性（選んだ味）から出す', () => {
    const o = mapCustomerOrder({
      id: 'gid://shopify/Order/7', name: '#1007', processedAt: '2027-01-01T00:00:00Z', financialStatus: 'PAID', totalPrice: { amount: '10400.0' },
      fulfillments: { nodes: [] }, shippingAddress: null, customAttributes: [], metafield: null,
      lineItems: { nodes: [{ title: '選べる6個セット', quantity: 2, variantId: 'v1', customAttributes: [{ key: '_bundle_flavors', value: '[{"handle":"milk","quantity":4},{"handle":"pistachio","quantity":2}]' }], group: null }] },
    } as Parameters<typeof mapCustomerOrder>[0]);
    expect(o.lines[0].flavors).toEqual([{ handle: 'milk', title: 'milk', quantity: 8 }, { handle: 'pistachio', title: 'pistachio', quantity: 4 }]);
  });

  it('会員の注文：発送フレーバーの記録の形が崩れていても落ちず、Shopify の明細を出す', () => {
    for (const bad of ['{"a":1}', '[{"line":"x"}]', '[null]', '"str"', 'not json', '[{"line":"x","flavors":[null,{"handle":"milk","quantity":"6"}]}]']) {
      const o = mapCustomerOrder({
        id: 'gid://shopify/Order/8', name: '#1008', processedAt: '2027-01-01T00:00:00Z', financialStatus: 'PAID', totalPrice: { amount: '4800.0' },
        fulfillments: { nodes: [] }, shippingAddress: null, customAttributes: [], metafield: { value: bad },
        lineItems: { nodes: [{ title: '季節のおまかせ6個セット', quantity: 1, variantId: 'v1', customAttributes: [], group: null }] },
      } as Parameters<typeof mapCustomerOrder>[0]);
      expect(o.name, bad).toBe('#1008');
      expect(o.lines.length, bad).toBeGreaterThan(0);
    }
  });

  it('会員の注文：発送フレーバーの記録（注文時点の名前つき）をセットごとの明細にする。状態は日本語で出す', () => {
    const o = mapCustomerOrder({
      id: 'gid://shopify/Order/9', name: '#1009', processedAt: '2027-01-01T00:00:00Z', financialStatus: 'PAID', totalPrice: { amount: '6400.0' },
      fulfillments: { nodes: [{ status: 'SUCCESS', trackingInformation: [{ number: '123' }] }] }, shippingAddress: { formatted: ['東京都', '渋谷区'] },
      customAttributes: [{ key: 'gift', value: 'true' }, { key: 'delivery_date', value: '2027-01-05' }],
      metafield: { value: '[{"line":"選べる6個セット","variantId":"v1","quantity":2,"flavors":[{"handle":"milk","title":"クイーンズミルク","quantity":12}]}]' },
      // バンドルを展開した注文：Shopify の明細はフレーバー単位（group つき）と、包装
      lineItems: { nodes: [{ title: 'クイーンズミルク', quantity: 12, variantId: 'f1', group: { id: 'g1' }, customAttributes: [] }, { title: 'ギフト包装', quantity: 2, variantId: 'w1', customAttributes: [] }] },
    });
    expect(o.isGift).toBe(true);
    expect(o.financialStatus).toBe('支払い済み');
    expect(o.fulfillmentStatus).toBe('発送済み');
    expect(o.trackingNumbers).toEqual(['123']);
    expect(o.deliveryDate).toBe('2027-01-05');
    expect(o.lines).toEqual([
      { title: '選べる6個セット', quantity: 2, merchandiseId: 'v1', attributes: [], flavors: [{ handle: 'milk', title: 'クイーンズミルク', quantity: 12 }] },
      { title: 'ギフト包装', quantity: 2, merchandiseId: 'w1', attributes: [], flavors: [] },
    ]);
  });
  it('会員の注文：記録がまだない注文は、Shopify の明細をそのまま出す', () => {
    const o = mapCustomerOrder({
      id: 'gid://shopify/Order/10', name: '#1010', processedAt: '2027-01-01T00:00:00Z', financialStatus: 'PENDING', totalPrice: { amount: '1.0' }, fulfillments: { nodes: [] }, shippingAddress: null, customAttributes: [], metafield: null,
      lineItems: { nodes: [{ title: '選べる6個セット', quantity: 1, variantId: 'v9', customAttributes: [] }] },
    });
    expect(o.lines).toEqual([{ title: '選べる6個セット', quantity: 1, merchandiseId: 'v9', attributes: [], flavors: [] }]);
    expect(o.fulfillmentStatus).toBe('出荷準備中');
  });
});

describe('ログインのセッション', () => {
  it('暗号化して保存する（中身は読めない）。書き換えられたら無効にする', () => {
    const v = sealSession({ kind: 'demo', customerId: 'gid://shopify/Customer/5001' });
    expect(openSession(v)?.customerId).toBe('gid://shopify/Customer/5001');
    expect(Buffer.from(v.split('.')[2], 'base64url').toString()).not.toContain('5001');
    const [iv, tag, body] = v.split('.');
    const flipped = Buffer.from(body, 'base64url');
    flipped[0] ^= 1;
    expect(openSession([iv, tag, flipped.toString('base64url')].join('.'))).toBeNull();
    expect(openSession(`${iv}.${tag}`)).toBeNull();
    expect(openSession('x.y.z')).toBeNull();
  });
  it('ストアにつないでいるのに会員の設定がまだなら「準備中」（実ストアでデモ会員のログインを出さない）', () => {
    expect(accountMode()).toBe('demo');
    process.env.SHOPIFY_STORE_DOMAIN = 's.myshopify.com';
    process.env.SHOPIFY_STOREFRONT_TOKEN = 't';
    try {
      expect(accountMode()).toBe('unavailable');
      // デモ用のセッションは通らない
      expect(openSession('a.b.c')).toBeNull();
    } finally {
      delete process.env.SHOPIFY_STORE_DOMAIN;
      delete process.env.SHOPIFY_STOREFRONT_TOKEN;
    }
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
      process.env.SESSION_SECRET = 'short';
      expect(() => sealSession({ kind: 'shopify', accessToken: 't' })).toThrow(/32文字以上/);
      process.env.SESSION_SECRET = 'demo-session-secret-0123456789abcdef';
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
