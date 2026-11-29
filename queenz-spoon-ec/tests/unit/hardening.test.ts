import { beforeEach, describe, expect, it, vi } from 'vitest';

// Server Actions は外から直接呼べるので、型どおりでない引数・多すぎる操作を受け付けないことを確かめる。
const jar = new Map<string, string>();
let ip = '203.0.113.1';
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }),
  headers: async () => new Headers({ 'x-real-ip': ip }),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(`REDIRECT ${url}`); } }));

import { addSetToCart, applyCoupon, saveDelivery, saveGift, updateLineQuantity } from '@/app/actions';
import { subscribe } from '@/app/newsletter';
import { rateLimited } from '@/lib/request';
import { splitProportional } from '@/lib/money';
import { mapNews } from '@/lib/content';

let n = 0;
beforeEach(() => {
  jar.clear();
  ip = `203.0.113.${++n}`; // テストごとに別の接続元（回数制限を持ち越さない）
});

describe('Server Actions の入力チェック', () => {
  it('型どおりでない引数は、例外にせず「入力をご確認ください」で返す', async () => {
    const bad = { ok: false, error: '入力をご確認ください' };
    expect(await addSetToCart(null as never)).toEqual(bad);
    expect(await addSetToCart({ handle: 'omakase-6', quantity: 1, purpose: 'admin' as never })).toEqual(bad);
    expect(await addSetToCart({ handle: 'choose-6', quantity: 1, purpose: 'home', picks: [{ handle: 'milk', quantity: 1.5 }] })).toEqual(bad);
    expect(await addSetToCart({ handle: 'x'.repeat(101), quantity: 1, purpose: 'home' })).toEqual(bad);
    expect(await updateLineQuantity({} as never, 1)).toEqual(bad);
    expect(await updateLineQuantity('line', Number.NaN)).toEqual(bad);
  });

  it('都道府県は一覧にあるものだけ、郵便番号は7桁の数字だけ（日付を選ぶ前でも）', async () => {
    expect((await addSetToCart({ handle: 'omakase-6', quantity: 1, purpose: 'home' })).ok).toBe(true);
    expect(await saveDelivery({ prefecture: '<script>', date: '', timeSlot: '' })).toMatchObject({ ok: false, error: expect.stringContaining('都道府県') });
    expect(await saveDelivery({ prefecture: '東京都', date: '', timeSlot: '', postalCode: 'abc' })).toMatchObject({ ok: false, error: expect.stringContaining('郵便番号') });
    expect(await saveDelivery({ prefecture: '東京都', date: 'tomorrow', timeSlot: '' })).toMatchObject({ ok: false });
    expect(await saveDelivery({ prefecture: 1 as never, date: '', timeSlot: '' })).toMatchObject({ ok: false });
    expect(await saveDelivery({ prefecture: '東京都', date: '', timeSlot: '', postalCode: '150-0001' })).toEqual({ ok: true });
  });

  it('ギフト：文字列でない値・長すぎるクーポンを受け付けない', async () => {
    expect((await addSetToCart({ handle: 'omakase-6', quantity: 1, purpose: 'home' })).ok).toBe(true);
    expect(await saveGift({ isGift: true, message: { length: 1 } as never })).toMatchObject({ ok: false });
    expect(await saveGift(null as never)).toMatchObject({ ok: false });
    expect(await applyCoupon('x'.repeat(65))).toMatchObject({ ok: false });
    expect(await applyCoupon('a b;c')).toMatchObject({ ok: false });
  });

  it('ギフト包装を付けたあとにセットを足すと、包装の数もセットの数に合う', async () => {
    await addSetToCart({ handle: 'gift-6', quantity: 1, purpose: 'gift' });
    expect(await saveGift({ isGift: true, noshi: 'none', wrapping: 'standard' })).toEqual({ ok: true });
    await addSetToCart({ handle: 'omakase-6', quantity: 2, purpose: 'home' });
    const { getCart } = await import('@/app/actions');
    const cart = (await getCart())!;
    expect(cart.lines.find((l) => l.kind === 'option')?.quantity).toBe(3);
  });

  it('回数制限：同じ接続元からのクーポンの試行は10分に10回まで。メール登録は1時間に5回まで', async () => {
    await addSetToCart({ handle: 'omakase-6', quantity: 1, purpose: 'home' });
    for (let i = 0; i < 10; i++) expect(await applyCoupon(`TRY${i}`)).toMatchObject({ error: 'このクーポンは使えません' });
    expect(await applyCoupon('TRY10')).toMatchObject({ error: expect.stringContaining('時間をおいて') });
    for (let i = 0; i < 5; i++) expect(await subscribe(`a${i}@example.com`)).toEqual({ ok: true });
    expect(await subscribe('a5@example.com')).toMatchObject({ ok: false });
    expect(await subscribe({} as never)).toMatchObject({ ok: false });
  });

  it('rateLimited：時間の枠を過ぎると、また受け付ける', () => {
    expect(rateLimited('k', 2, 1000, 0)).toBe(false);
    expect(rateLimited('k', 2, 1000, 1)).toBe(false);
    expect(rateLimited('k', 2, 1000, 2)).toBe(true);
    expect(rateLimited('k', 2, 1000, 2000)).toBe(false);
  });
});

describe('売り切れ・古い指定', () => {
  it('販売していないセット（売り切れ・設定の不備）は、画面を通さない呼び出しでもカートに入らない', async () => {
    const { demoAdapter } = await import('@/lib/commerce/demo');
    const real = demoAdapter.getSet.bind(demoAdapter);
    const spy = vi.spyOn(demoAdapter, 'getSet').mockImplementation(async (h) => ({ ...(await real(h))!, available: false }));
    try {
      expect(await addSetToCart({ handle: 'choose-6', quantity: 1, purpose: 'home', picks: [{ handle: 'milk', quantity: 6 }] })).toEqual({ ok: false, error: 'このセットはただいま販売していません' });
    } finally {
      spy.mockRestore();
    }
  });

  it('前に保存したお届け日が選べなくなっていたら「指定なし」に戻し、戻したことを知らせる', async () => {
    const { deliveryDateOptions, reconcileDeliveryDate } = await import('@/lib/delivery');
    const options = deliveryDateOptions(new Date('2027-02-01T01:00:00Z'), '東京都');
    expect(reconcileDeliveryDate(options[2].date, options)).toEqual({ date: options[2].date, expired: false });
    expect(reconcileDeliveryDate('2027-01-20', options)).toEqual({ date: '', expired: true });
    expect(reconcileDeliveryDate('', options)).toEqual({ date: '', expired: false });
  });
});

describe('ギフト包装の商品が見つからないとき', () => {
  it('包装つきの指定は保存も購入手続きも止める（無料で通さない）。包装なしなら進める', async () => {
    const { demoAdapter } = await import('@/lib/commerce/demo');
    const { checkout } = await import('@/app/actions');
    await addSetToCart({ handle: 'gift-6', quantity: 1, purpose: 'gift' });
    const spy = vi.spyOn(demoAdapter, 'getOptions').mockResolvedValue([]);
    try {
      expect(await saveGift({ isGift: true, noshi: 'none', wrapping: 'standard' })).toMatchObject({ ok: false, error: expect.stringContaining('ギフト包装を承れません') });
      expect(await checkout({ delivery: { prefecture: '東京都', date: '', timeSlot: '' }, gift: { isGift: true, noshi: 'none', wrapping: 'standard' } })).toMatchObject({ ok: false, error: expect.stringContaining('ギフト包装を承れません') });
      expect(await saveGift({ isGift: true, noshi: 'none', wrapping: 'none' })).toEqual({ ok: true });
    } finally {
      spy.mockRestore();
    }
  });
});

describe('金額の割り当て', () => {
  it('割引を行に分けても、合計は必ず割引額と同じ', () => {
    expect(splitProportional(1000, [3300, 3300, 3300])).toEqual([333, 333, 334]);
    expect(splitProportional(500, [3300, 0])).toEqual([500, 0]);
    expect(splitProportional(0, [3300])).toEqual([0]);
    for (const [t, w] of [[777, [3300, 6200, 9100]], [1, [1, 1, 1]]] as [number, number[]][]) expect(splitProportional(t, w).reduce((s, x) => s + x, 0)).toBe(t);
  });

  it('Cart Transform：端数は1個だけのフレーバーに寄せる（同じ商品を2行にしない）', async () => {
    const path = '../../extensions/cart-transform/src/run.js';
    const { allocate } = (await import(path)) as { allocate: (total: number, picks: { handle: string; quantity: number }[]) => unknown };
    const items = allocate(3500, [{ handle: 'milk', quantity: 1 }, { handle: 'matcha', quantity: 5 }]) as { handle: string; quantity: number; amount: number }[];
    expect(items).toHaveLength(2);
    expect(items.reduce((s, it) => s + it.amount * it.quantity, 0)).toBe(3500);
  });
});

describe('お知らせ（メタオブジェクト）', () => {
  it('日付の新しい順に並べ、日付や題のないものは出さない', () => {
    const node = (handle: string, f: Record<string, string>) => ({ handle, fields: Object.entries(f).map(([key, value]) => ({ key, value })) });
    expect(mapNews([node('a', { title: '古い', published_at: '2026-11-01', body: 'x' }), node('b', { title: '新しい', published_at: '2026-11-20T00:00:00Z', body: 'y' }), node('c', { title: '', published_at: '2026-11-21' }), node('d', { title: '日付なし' })])).toEqual([
      { date: '2026-11-20', title: '新しい', body: 'y' },
      { date: '2026-11-01', title: '古い', body: 'x' },
    ]);
  });
});

describe('Storefront API の呼び出し元', () => {
  it('プライベートトークンがあれば、それと買い物客の IP を添える。キャッシュする読み込みには IP を付けない', async () => {
    const { storefront } = await import('@/lib/shopify/storefront');
    const seen: Record<string, string>[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
      seen.push(init.headers as Record<string, string>);
      return new Response(JSON.stringify({ data: {} }));
    }) as typeof fetch;
    Object.assign(process.env, { SHOPIFY_STORE_DOMAIN: 'x.myshopify.com', SHOPIFY_STOREFRONT_TOKEN: 'public', SHOPIFY_STOREFRONT_PRIVATE_TOKEN: 'private' });
    try {
      await storefront('query { shop { name } }');
      await storefront('query { shop { name } }', {}, { revalidate: 60 });
      expect(seen[0]).toMatchObject({ 'Shopify-Storefront-Private-Token': 'private', 'Shopify-Storefront-Buyer-IP': ip });
      expect(seen[0]['X-Shopify-Storefront-Access-Token']).toBeUndefined();
      expect(seen[1]['Shopify-Storefront-Buyer-IP']).toBeUndefined();
    } finally {
      globalThis.fetch = realFetch;
      for (const k of ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_STOREFRONT_TOKEN', 'SHOPIFY_STOREFRONT_PRIVATE_TOKEN']) delete process.env[k];
    }
  });
});

describe('ログインの戻り先（/account/callback）', () => {
  it('state が合わない・控えがない・コードがないときは、トークンの交換をせずにログイン失敗で戻す', async () => {
    const { NextRequest } = await import('next/server');
    const { GET } = await import('@/app/account/callback/route');
    const { PKCE_COOKIE, SESSION_COOKIE } = await import('@/lib/customer');
    const realFetch = globalThis.fetch;
    let fetched = 0;
    globalThis.fetch = (async () => { fetched++; return new Response('{}'); }) as typeof fetch;
    try {
      const pkce = encodeURIComponent(JSON.stringify({ verifier: 'v', state: 'expected', nonce: 'n' }));
      const cases = [
        new NextRequest('https://shop.example/account/callback?code=abc&state=attacker', { headers: { cookie: `${PKCE_COOKIE}=${pkce}` } }),
        new NextRequest('https://shop.example/account/callback?code=abc&state=expected'),
        new NextRequest('https://shop.example/account/callback?state=expected', { headers: { cookie: `${PKCE_COOKIE}=${pkce}` } }),
      ];
      for (const req of cases) {
        const res = await GET(req);
        expect(res.headers.get('location')).toContain('/account?error=login');
        expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined();
      }
      expect(fetched).toBe(0);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe('Shopify モードでの操作（Storefront API を差し替えて、Server Action から通す）', () => {
  const product = (handle: string, tags: string[], qty: number, metafields: { key: string; value: string }[] = []) => ({
    id: `gid://shopify/Product/${handle}`, handle, title: handle, description: '', tags, availableForSale: true, featuredImage: null, images: { nodes: [] },
    variants: { nodes: [{ id: `gid://shopify/ProductVariant/${handle}`, availableForSale: true, quantityAvailable: qty, price: { amount: '4800.0' } }] }, metafields,
  });
  const setMeta = [{ key: 'set_type', value: 'omakase' }, { key: 'set_size', value: '6' }, { key: 'fixed_flavors', value: '[{"handle":"milk","quantity":6}]' }];
  const sfCart = (id: string) => ({
    id, checkoutUrl: `https://shop.example/cart/c/${id}`, totalQuantity: 1, attributes: [], discountCodes: [], discountAllocations: [], cost: { subtotalAmount: { amount: '4800.0' }, totalAmount: { amount: '4800.0' } },
    lines: { nodes: [{ id: 'l1', quantity: 1, attributes: [], discountAllocations: [], cost: { amountPerQuantity: { amount: '4800.0' }, totalAmount: { amount: '4800.0' } }, merchandise: { id: 'gid://shopify/ProductVariant/omakase-6', product: product('omakase-6', ['set'], 10, setMeta) } }] },
  });

  it('注文の完了・期限切れでなくなったカートの ID が Cookie に残っていても、新しいカートを作って入れる。ほかの操作は古い ID に書き込まず、Cookie を消す', async () => {
    const calls: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { query: string; variables: Record<string, unknown> };
      const op = /(?:query|mutation) (\w+)/.exec(body.query)![1];
      calls.push(op === 'Cart' ? `Cart:${body.variables.id}` : op);
      const data =
        op === 'ProductsByTag' ? { products: { nodes: String(body.variables.query) === 'tag:flavor' ? [product('milk', ['flavor'], 50)] : String(body.variables.query) === 'tag:set' ? [product('omakase-6', ['set'], 10, setMeta)] : [] } }
        : op === 'ProductByHandle' ? { product: product('omakase-6', ['set'], 10, setMeta) }
        : op === 'Cart' ? { cart: body.variables.id === 'new-cart' ? sfCart('new-cart') : null }
        : op === 'CartCreate' ? { cartCreate: { cart: sfCart('new-cart'), userErrors: [], warnings: [] } }
        : {};
      return new Response(JSON.stringify({ data }));
    }) as typeof fetch;
    Object.assign(process.env, { SHOPIFY_STORE_DOMAIN: 'x.myshopify.com', SHOPIFY_STOREFRONT_TOKEN: 'public' });
    try {
      jar.set('qs_cart', 'completed-cart');
      // 古いカートへの書き込みはしない
      expect(await saveDelivery({ prefecture: '東京都', date: '', timeSlot: '' })).toMatchObject({ ok: false, error: expect.stringContaining('カートが見つかりません') });
      expect(calls.some((c) => c.startsWith('CartAttributesUpdate'))).toBe(false);
      jar.set('qs_cart', 'completed-cart');
      expect(await addSetToCart({ handle: 'omakase-6', quantity: 1, purpose: 'home' })).toEqual({ ok: true });
      expect(calls).toContain('Cart:completed-cart');
      expect(calls).toContain('CartCreate');
      expect(calls).not.toContain('CartLinesAdd');
      expect(jar.get('qs_cart')).toBe('new-cart');
    } finally {
      globalThis.fetch = realFetch;
      for (const k of ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_STOREFRONT_TOKEN']) delete process.env[k];
    }
  });
});

describe('ログイン・ログアウトと問い合わせの重さ', () => {
  it('ログインの開始：Shopify のログイン設定を読めないときは、エラー画面ではなくマイページへ戻す', async () => {
    const { GET } = await import('@/app/account/login/route');
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response('down', { status: 503 })) as typeof fetch;
    Object.assign(process.env, { SHOPIFY_STORE_DOMAIN: 'x.myshopify.com', SHOPIFY_STOREFRONT_TOKEN: 'public', SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: 'cid', SHOPIFY_SHOP_ID: '1' });
    try {
      const res = await GET(new Request('https://shop.example/account/login'));
      expect(res.headers.get('location')).toBe('https://shop.example/account?error=login');
    } finally {
      globalThis.fetch = realFetch;
      for (const k of ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_STOREFRONT_TOKEN', 'SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', 'SHOPIFY_SHOP_ID']) delete process.env[k];
    }
  });

  it('ログアウト：Shopify モードでは、会員と結び付けたカートの Cookie も消す', async () => {
    const { NextRequest } = await import('next/server');
    const { POST } = await import('@/app/account/logout/route');
    Object.assign(process.env, { SHOPIFY_STORE_DOMAIN: 'x.myshopify.com', SHOPIFY_STOREFRONT_TOKEN: 'public', SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: 'cid', SHOPIFY_SHOP_ID: '1', SESSION_SECRET: 's'.repeat(32) });
    try {
      const res = await POST(new NextRequest('https://shop.example/account/logout', { method: 'POST' }));
      const cleared = res.headers.getSetCookie().filter((c) => /Max-Age=0|Expires=Thu, 01 Jan 1970/.test(c)).map((c) => c.split('=')[0]);
      expect(cleared).toEqual(expect.arrayContaining(['qs_cart', 'qs_session']));
    } finally {
      for (const k of ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_STOREFRONT_TOKEN', 'SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', 'SHOPIFY_SHOP_ID', 'SESSION_SECRET']) delete process.env[k];
    }
  });

  it('カートの問い合わせには、画像の一覧や説明文を付けない（最大100行でも重くなりすぎないように）', async () => {
    const { CART_QUERY, CART_DISCOUNT_CODES_UPDATE } = await import('@/lib/shopify/queries');
    expect(CART_QUERY).toContain('...CartProductFields');
    expect(CART_QUERY).not.toContain('images(first');
    expect(CART_QUERY).not.toContain('description');
    expect(CART_DISCOUNT_CODES_UPDATE).toContain('$discountCodes: [String!]!');
  });
});

describe('並び順・お知らせのリンク・再注文の待ち', () => {
  it('おすすめ順は、お店が決めた番号（custom.sort_order）の小さい順。番号のない商品は、もとの順で後ろ', async () => {
    const { sortSets } = await import('@/lib/collections');
    const s = (handle: string, sortOrder?: number) => ({ handle, sortOrder, title: handle, price: 1 }) as never;
    expect(sortSets([s('c'), s('b', 20), s('d'), s('a', 10)], 'recommended').map((x: { handle: string }) => x.handle)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('同じ日のお知らせが複数あっても、ページ内リンクの ID が重ならない', async () => {
    const { newsAnchor } = await import('@/lib/content');
    const items = [{ date: '2026-11-28', title: 'A', body: '' }, { date: '2026-11-28', title: 'B', body: '' }, { date: '2026-11-20', title: 'C', body: '' }];
    expect(items.map((_, i) => newsAnchor(items, i))).toEqual(['n-2026-11-28', 'n-2026-11-28-2', 'n-2026-11-20']);
  });

  it('バンドルを展開した注文で、発送フレーバーの記録がまだないときは「処理中」の印を付ける（再注文を待ってもらう）', async () => {
    const { mapCustomerOrder } = await import('@/lib/customer');
    const o = mapCustomerOrder({
      id: 'gid://shopify/Order/6', name: '#1006', processedAt: '2027-01-01T00:00:00Z', financialStatus: 'PAID', totalPrice: { amount: '5200.0' },
      fulfillments: { nodes: [] }, shippingAddress: null, customAttributes: [], metafield: null,
      lineItems: { nodes: [{ title: 'クイーンズミルク', quantity: 6, variantId: 'f1', customAttributes: [], group: { id: 'g1' } }] },
    } as Parameters<typeof mapCustomerOrder>[0]);
    expect(o.recordPending).toBe(true);
  });
});

describe('サイトの URL と通知の順番', () => {
  it('NEXT_PUBLIC_SITE_URL の末尾にスラッシュが付いていても、ログインの戻り先は登録した URL と同じ形になる', async () => {
    const { GET } = await import('@/app/account/login/route');
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ authorization_endpoint: 'https://shopify.com/authentication/1/oauth/authorize', token_endpoint: 'https://t', end_session_endpoint: 'https://e' }))) as typeof fetch;
    Object.assign(process.env, { SHOPIFY_STORE_DOMAIN: 'x.myshopify.com', SHOPIFY_STOREFRONT_TOKEN: 'public', SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: 'cid', SHOPIFY_SHOP_ID: '1', NEXT_PUBLIC_SITE_URL: 'https://shop.example/' });
    try {
      const res = await GET(new Request('https://internal.example/account/login'));
      const to = new URL(res.headers.get('location')!);
      expect(to.searchParams.get('redirect_uri')).toBe('https://shop.example/account/callback');
    } finally {
      globalThis.fetch = realFetch;
      for (const k of ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_STOREFRONT_TOKEN', 'SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', 'SHOPIFY_SHOP_ID', 'NEXT_PUBLIC_SITE_URL']) delete process.env[k];
    }
  });

  it('キャンセルのあとに届いた注文作成の通知では、在庫を減らさない', async () => {
    const { planOrderCreated } = await import('@/lib/webhook');
    const order = {
      id: 3, admin_graphql_api_id: 'gid://shopify/Order/3', created_at: '2027-02-01T10:00:00+09:00', note_attributes: [], shipping_address: null,
      line_items: [{ title: '選べる6個セット', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","quantity":6}]' }] }],
    };
    const cat = { sets: { 'gid://shopify/ProductVariant/8101': { size: 6 } }, flavorTitles: { milk: 'クイーンズミルク' } };
    expect(planOrderCreated(order, cat).inventory).toEqual([{ handle: 'milk', delta: -6 }]);
    expect(planOrderCreated({ ...order, cancelled_at: '2027-02-01T10:05:00+09:00' }, cat).inventory).toEqual([]);
  });
});

describe('ポリシーのページ', () => {
  it('Shopify から読めなかったときは、下書きを出さずに失敗にする（作り置きの正しい版が配られ続ける）。デモでは下書きを出す', async () => {
    const { default: Policy } = await import('@/app/policies/[handle]/page');
    const params = Promise.resolve({ handle: 'privacy-policy' });
    // デモ（Shopify 未接続）：下書きの見出しで表示できる
    await expect(Policy({ params })).resolves.toBeTruthy();
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response('down', { status: 503 })) as typeof fetch;
    Object.assign(process.env, { SHOPIFY_STORE_DOMAIN: 'x.myshopify.com', SHOPIFY_STOREFRONT_TOKEN: 'public' });
    try {
      await expect(Policy({ params })).rejects.toThrow();
    } finally {
      globalThis.fetch = realFetch;
      for (const k of ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_STOREFRONT_TOKEN']) delete process.env[k];
    }
  });

  it('ホームページの URL は、末尾のスラッシュの有無にかかわらず、下のページへのリンクが正しくできる', () => {
    const norm = (u: string) => u.replace(/\/*$/, '/');
    expect(`${norm('https://example.jp')}wholesale.html`).toBe('https://example.jp/wholesale.html');
    expect(`${norm('https://example.jp/brand/')}wholesale.html`).toBe('https://example.jp/brand/wholesale.html');
  });
});
