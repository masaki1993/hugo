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
    expect(calls[0].url).toBe('https://test.myshopify.com/api/2026-10/graphql.json');
    expect((calls[0].init.headers as Record<string, string>)['X-Shopify-Storefront-Access-Token']).toBe('public-token');
    expect(calls[0].body.variables).toEqual({ query: 'tag:flavor', after: null });
    expect(calls[0].init.next).toEqual({ revalidate: 60, tags: ['catalog'] });
    expect(calls[1].init.cache).toBe('no-store');
    expect(calls[1].init.next).toBeUndefined();
  });

  it('カートがなければ cartCreate、あれば cartLinesAdd。割引は Shopify が返す割引の割り当て（カート全体＋行ごと）の合計、カップ数を数える', async () => {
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

  it('属性は、いまの属性と合わせて送る（お届け日時を保存してもギフトの指定が消えない）。空の値は消す', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    respond = (b) => {
      if (b.query.includes('cartAttributesUpdate')) return { cartAttributesUpdate: { cart: sfCart('c'), userErrors: [] } };
      if (b.query.includes('cart(id: $id) { attributes')) return { cart: { attributes: [{ key: 'gift', value: 'true' }, { key: 'gift_message', value: 'おめでとう' }, { key: 'hide_prices', value: 'true' }] } };
      return { products: { nodes: [] } };
    };
    await shopifyAdapter.setAttributes('c', { delivery_date: '2027-02-04', gift_message: '' });
    expect(calls.find((c) => c.body.query.includes('cartAttributesUpdate'))!.body.variables).toEqual({
      cartId: 'c',
      attributes: [{ key: 'gift', value: 'true' }, { key: 'hide_prices', value: 'true' }, { key: 'delivery_date', value: '2027-02-04' }],
    });
  });

  it('クーポン・数量・削除・会員との結び付けは、それぞれの mutation に正しい変数で送る', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    respond = (b) => {
      for (const k of ['cartDiscountCodesUpdate', 'cartLinesUpdate', 'cartLinesRemove', 'cartBuyerIdentityUpdate']) if (b.query.includes(k)) return { [k]: { cart: sfCart('c'), userErrors: [] } };
      return { products: { nodes: [] } };
    };
    await shopifyAdapter.setDiscountCodes('c', ['WELCOME10']);
    await shopifyAdapter.updateLine('c', 'l1', 2);
    await shopifyAdapter.removeLines('c', ['l1']);
    await shopifyAdapter.setBuyer('c', 'customer-token');
    await shopifyAdapter.setBuyer('c', null);
    const v = (k: string, n = 0) => calls.filter((c) => c.body.query.includes(k))[n].body.variables;
    expect(v('cartDiscountCodesUpdate')).toEqual({ cartId: 'c', discountCodes: ['WELCOME10'] });
    expect(v('cartLinesUpdate')).toEqual({ cartId: 'c', lines: [{ id: 'l1', quantity: 2 }] });
    expect(v('cartLinesRemove')).toEqual({ cartId: 'c', lineIds: ['l1'] });
    expect(v('cartBuyerIdentityUpdate')).toEqual({ cartId: 'c', buyerIdentity: { countryCode: 'JP', customerAccessToken: 'customer-token' } });
    expect(v('cartBuyerIdentityUpdate', 1)).toEqual({ cartId: 'c', buyerIdentity: { countryCode: 'JP' } });
  });

  it('カートで選んだ都道府県と郵便番号を、チェックアウトの配送先に先に入れる（国は日本、1件だけ選択状態）', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    respond = (b) => (b.query.includes('cartDeliveryAddressesReplace') ? { cartDeliveryAddressesReplace: { cart: sfCart('c'), userErrors: [] } } : { products: { nodes: [] } });
    await shopifyAdapter.setDeliveryAddress('c', { provinceCode: 'JP-13', zip: '150-0001' });
    await shopifyAdapter.setDeliveryAddress('c', { provinceCode: 'JP-01' });
    const v = calls.filter((c) => c.body.query.includes('cartDeliveryAddressesReplace')).map((c) => c.body.variables);
    expect(v[0]).toEqual({ cartId: 'c', addresses: [{ selected: true, address: { deliveryAddress: { countryCode: 'JP', provinceCode: 'JP-13', zip: '150-0001' } } }] });
    expect(v[1]).toEqual({ cartId: 'c', addresses: [{ selected: true, address: { deliveryAddress: { countryCode: 'JP', provinceCode: 'JP-01' } } }] });
  });

  it('読み込みは、一時的な失敗（5xx）のときに1回だけやり直す。430（ボット対策）と書き込みはやり直さない', async () => {
    const { storefront } = await import('@/lib/shopify/storefront');
    const { CART_LINES_ADD } = await import('@/lib/shopify/queries');
    let n = 0;
    let first = 503;
    vi.stubGlobal('fetch', vi.fn(async () => (++n === 1 ? new Response('busy', { status: first }) : new Response(JSON.stringify({ data: { ok: true } })))));
    expect(await storefront('query { shop { name } }')).toEqual({ ok: true });
    expect(n).toBe(2);
    n = 0;
    await expect(storefront(CART_LINES_ADD, {})).rejects.toThrow(/503/);
    expect(n).toBe(1);
    // 最初が 5xx、やり直しが時間切れでも、3回目は試さない
    n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => { if (++n === 1) return new Response('busy', { status: 503 }); throw new Error('timeout'); }));
    await expect(storefront('query { shop { name } }')).rejects.toThrow(/接続できません/);
    expect(n).toBe(2);
    vi.stubGlobal('fetch', vi.fn(async () => (++n === 1 ? new Response('busy', { status: first }) : new Response(JSON.stringify({ data: { ok: true } })))));
    n = 0;
    first = 430;
    await expect(storefront('query { shop { name } }')).rejects.toThrow(/430/);
    expect(n).toBe(1);
  });

  it('すべての問い合わせを、日本のマーケット・日本語で行う（@inContext）', async () => {
    const Q = await import('@/lib/shopify/queries');
    for (const [name, q] of Object.entries(Q)) if (/^[A-Z_]+$/.test(name) && /\b(query|mutation) \w+\(/.test(q as string)) expect(q, name).toContain('@inContext(country: JP, language: JA)');
  });

  it('おまかせセットは、入っているフレーバーの在庫が足りなければ「在庫なし」。set_type の入れ忘れも売らない', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    const meta = (type: string | null, fixed: string) => [...(type ? [{ key: 'set_type', value: type }] : []), { key: 'set_size', value: '6' }, { key: 'fixed_flavors', value: fixed }];
    respond = (b) => ({
      products: {
        nodes: String(b.variables.query) === 'tag:flavor'
          ? [product('milk', ['flavor'], 10), product('waguri', ['flavor'], 1)]
          : [product('ok-6', ['set'], null, meta('omakase', '[{"handle":"milk","quantity":6}]')), product('short-6', ['set'], null, meta('omakase', '[{"handle":"milk","quantity":4},{"handle":"waguri","quantity":2}]')), product('choose-6', ['set'], null, meta('choose', '[]')), product('typo-6', ['set'], null, meta(null, '[]'))],
      },
    });
    const sets = await shopifyAdapter.getSets();
    expect(Object.fromEntries(sets.map((x) => [x.handle, x.available]))).toEqual({ 'ok-6': true, 'short-6': false, 'choose-6': true, 'typo-6': false });
  });

  it('セットのメタフィールドの入力ミス（配列でない fixed_flavors、数字でない set_size、合計の合わない中身）でも一覧は落ちず、そのセットだけ売らない', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    const m = (type: string, size: string, fixed: string) => [{ key: 'set_type', value: type }, { key: 'set_size', value: size }, { key: 'fixed_flavors', value: fixed }];
    respond = (b) => ({
      products: {
        nodes: String(b.variables.query) === 'tag:flavor'
          ? [product('milk', ['flavor'], 50)]
          : [product('good-6', ['set'], null, m('omakase', '6', '[{"handle":"milk","quantity":6}]')), product('obj-6', ['set'], null, m('omakase', '6', '{"milk":6}')), product('nan-6', ['set'], null, m('choose', 'six', '[]')), product('sum-6', ['set'], null, m('omakase', '6', '[{"handle":"milk","quantity":5}]'))],
      },
    });
    const sets = await shopifyAdapter.getSets();
    expect(Object.fromEntries(sets.map((x) => [x.handle, x.available]))).toEqual({ 'good-6': true, 'obj-6': false, 'nan-6': false, 'sum-6': false });
    expect(sets.every((x) => Number.isInteger(x.size))).toBe(true);
  });

  it('在庫切れ・在庫不足の warnings（Shopify が行を外した／数を減らした）を、呼び出し元に伝える', async () => {
    const { shopifyAdapter } = await import('@/lib/commerce/shopify');
    const { CART_LINES_ADD } = await import('@/lib/shopify/queries');
    expect(CART_LINES_ADD).toContain('warnings { code message }');
    let warnings: { code: string; message: string }[] = [{ code: 'MERCHANDISE_NOT_ENOUGH_STOCK', message: 'only 1 left' }];
    respond = (b) => (b.query.includes('cartLinesAdd') ? { cartLinesAdd: { cart: sfCart('c'), userErrors: [], warnings } } : { products: { nodes: [] } });
    expect((await shopifyAdapter.addLines('c', [{ merchandiseId: 'v', quantity: 5 }])).stockWarning).toBe(true);
    warnings = [];
    expect((await shopifyAdapter.addLines('c', [{ merchandiseId: 'v', quantity: 1 }])).stockWarning).toBeUndefined();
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
  const path = '../../extensions/cart-transform/src/run.js';
  type Item = { merchandiseId: string; quantity: number; price: { adjustment: { fixedPricePerUnit: { amount: string } } } };
  const load = async () => (await import(/* @vite-ignore */ path)) as { run: (i: unknown) => { operations: { lineExpand: { cartLineId: string; title: string; expandedCartItems: Item[] } }[] }; allocate: (total: number, picks: { quantity: number }[]) => { quantity: number; amount: number }[] };
  const known = { value: JSON.stringify({ milk: 'gid://shopify/ProductVariant/9101', pistachio: 'gid://shopify/ProductVariant/9102' }) };
  const line = (id: string, value: string | null, price = '5200.0', size = '6') => ({ id, quantity: 1, bundleFlavors: value === null ? null : { value }, cost: { amountPerQuantity: { amount: price } }, merchandise: { __typename: 'ProductVariant', id: 'v', product: { title: '選べるセット', setSize: { value: size } } } });
  const total = (items: Item[]) => items.reduce((s, i) => s + Number(i.price.adjustment.fixedPricePerUnit.amount) * i.quantity, 0);

  it('null の要素や、オブジェクトの既定の項目名（constructor・__proto__ など）のハンドルでも、落ちずに展開を見送る', async () => {
    const { run } = await load();
    const out = run({ cartTransform: { flavors: known }, cart: { lines: [
      line('n', '[null]'),
      line('p', '[{"handle":"constructor","quantity":6}]'),
      line('q', '[{"handle":"__proto__","quantity":6}]'),
      line('r', '[{"handle":"toString","quantity":6}]'),
      line('s', '"text"'),
    ] } });
    expect(out.operations).toEqual([]);
    // 一覧そのものが壊れていても落ちない
    expect(run({ cartTransform: { flavors: { value: '[1,2]' } }, cart: { lines: [line('t', '[{"handle":"0","quantity":6}]')] } }).operations).toEqual([]);
  });

  it('登録済みのフレーバーだけを、一覧のバリアント ID で展開する。個数が合わない・知らない味・壊れた属性は展開しない', async () => {
    const { run } = await load();
    const out = run({ cartTransform: { flavors: known }, cart: { lines: [
      line('a', '[{"handle":"milk","quantity":4},{"handle":"pistachio","quantity":2}]'),
      line('b', null),
      line('c', 'not json'),
      // 属性に別の商品のバリアント ID を書いても使われない（一覧から引く）。知らないハンドルは展開しない
      line('d', '[{"handle":"gold-bar","variantId":"gid://shopify/ProductVariant/1","quantity":6}]'),
      line('e', '[{"handle":"milk","quantity":18}]'), // 6個セットに18個
      line('f', '[{"handle":"milk","quantity":6.5}]'),
      line('g', '[{"handle":"milk","variantId":"gid://shopify/ProductVariant/EVIL","quantity":6}]'),
    ] } });
    expect(out.operations.map((o) => o.lineExpand.cartLineId)).toEqual(['a', 'g']);
    // 5200 ÷ 6 は割り切れないので、最後の1個だけ別の行（端数つき）になる。フレーバーごとの合計は選んだとおり
    const perVariant = (items: Item[]) => Object.fromEntries([...new Set(items.map((i) => i.merchandiseId))].map((id) => [id, items.filter((i) => i.merchandiseId === id).reduce((n, i) => n + i.quantity, 0)]));
    expect(perVariant(out.operations[0].lineExpand.expandedCartItems)).toEqual({ 'gid://shopify/ProductVariant/9101': 4, 'gid://shopify/ProductVariant/9102': 2 });
    expect(out.operations[1].lineExpand.expandedCartItems[0].merchandiseId).toBe('gid://shopify/ProductVariant/9101');
    // フレーバーの一覧が登録されていなければ、何も展開しない
    expect(run({ cartTransform: { flavors: null }, cart: { lines: [line('a', '[{"handle":"milk","quantity":6}]')] } }).operations).toEqual([]);
  });

  it('展開後の合計は、必ずセットの価格と同じ（円で割り切れない分は最後の1個に寄せる）', async () => {
    const { run, allocate } = await load();
    const six = run({ cartTransform: { flavors: known }, cart: { lines: [line('a', '[{"handle":"milk","quantity":4},{"handle":"pistachio","quantity":2}]', '5200.0')] } }).operations[0].lineExpand.expandedCartItems;
    expect(total(six)).toBe(5200);
    const eighteen = run({ cartTransform: { flavors: known }, cart: { lines: [line('a', '[{"handle":"milk","quantity":11},{"handle":"pistachio","quantity":7}]', '14000.0', '18')] } }).operations[0].lineExpand.expandedCartItems;
    expect(total(eighteen)).toBe(14000);
    expect(eighteen.reduce((s, i) => s + i.quantity, 0)).toBe(18);
    expect(eighteen.every((i) => /^\d+$/.test(i.price.adjustment.fixedPricePerUnit.amount))).toBe(true);
    for (const [price, qs] of [[4800, [6]], [9800, [5, 4, 3]], [13400, [1, 17]], [100, [3]]] as [number, number[]][]) {
      const items = allocate(price, qs.map((quantity) => ({ quantity })));
      expect(items.reduce((s, i) => s + i.amount * i.quantity, 0)).toBe(price);
      expect(items.reduce((s, i) => s + i.quantity, 0)).toBe(qs.reduce((a, b) => a + b, 0));
    }
  });
});

describe('Admin API（サーバー側）', () => {
  const adminCalls: { url: string; headers: Record<string, string>; body: string }[] = [];
  let adminRespond: (url: string, body: string) => unknown;
  beforeEach(() => {
    adminCalls.length = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      adminCalls.push({ url, headers: init.headers as Record<string, string>, body: String(init.body) });
      return new Response(JSON.stringify(adminRespond(url, String(init.body))), { status: 200 });
    }));
  });
  afterEach(() => {
    for (const k of ['SHOPIFY_ADMIN_TOKEN', 'SHOPIFY_CLIENT_ID', 'SHOPIFY_CLIENT_SECRET', 'SHOPIFY_LOCATION_ID']) delete process.env[k];
  });

  it('クライアント資格情報でトークンを取り、使い回す。在庫はフレーバーのハンドルから在庫アイテムを引いて増減する', async () => {
    process.env.SHOPIFY_CLIENT_ID = 'cid';
    process.env.SHOPIFY_CLIENT_SECRET = 'csecret';
    process.env.SHOPIFY_LOCATION_ID = 'gid://shopify/Location/1';
    const { adminActions } = await import('@/lib/shopify/admin');
    adminRespond = (url, body) => {
      if (url.endsWith('/admin/oauth/access_token')) return { access_token: 'tmp-token', expires_in: 86399 };
      if (body.includes('inventoryAdjustQuantities')) return { data: { inventoryAdjustQuantities: { userErrors: [] } } };
      return { data: { products: { nodes: [{ handle: 'milk', variants: { nodes: [{ inventoryItem: { id: 'gid://shopify/InventoryItem/11' } }] } }] } } };
    };
    await adminActions.adjustInventory([{ handle: 'milk', delta: -6 }], 'order 1');
    await adminActions.adjustInventory([{ handle: 'milk', delta: 6 }], 'cancel 1');
    expect(adminCalls.filter((c) => c.url.endsWith('/admin/oauth/access_token'))).toHaveLength(1);
    expect(adminCalls[0].body).toContain('grant_type=client_credentials');
    expect(adminCalls[1].headers['X-Shopify-Access-Token']).toBe('tmp-token');
    const adj = JSON.parse(adminCalls.find((c) => c.body.includes('inventoryAdjustQuantities'))!.body).variables.input;
    expect(adj).toMatchObject({ name: 'available', changes: [{ inventoryItemId: 'gid://shopify/InventoryItem/11', locationId: 'gid://shopify/Location/1', delta: -6 }] });
    // 見つからない商品があれば、黙って進めずに止める
    await expect(adminActions.adjustInventory([{ handle: 'unknown', delta: -1 }], 'x')).rejects.toThrow('unknown');
  });

  it('メールマガジン：新しいアドレスは確認待ちで登録。登録済みのアドレスは何も変えずに成功を返す', async () => {
    process.env.SHOPIFY_ADMIN_TOKEN = 'shpat_x';
    const { subscribeNewsletter } = await import('@/lib/shopify/admin');
    adminRespond = () => ({ data: { customerCreate: { customer: { id: 'gid://shopify/Customer/1' }, userErrors: [] } } });
    await subscribeNewsletter('a@example.com');
    const input = JSON.parse(adminCalls[0].body).variables.input;
    expect(input).toEqual({ email: 'a@example.com', emailMarketingConsent: { marketingState: 'PENDING', marketingOptInLevel: 'CONFIRMED_OPT_IN' } });
    adminRespond = () => ({ data: { customerCreate: { customer: null, userErrors: [{ message: 'Email has already been taken', field: ['email'] }] } } });
    await subscribeNewsletter('taken@example.com');
    expect(adminCalls).toHaveLength(2); // 既存の顧客を書き換える要求は送らない
    adminRespond = () => ({ data: { customerCreate: { customer: null, userErrors: [{ message: 'boom', field: null }] } } });
    await expect(subscribeNewsletter('b@example.com')).rejects.toThrow('boom');
  });

  it('展開された注文の明細を、親のセットつきで読む', async () => {
    process.env.SHOPIFY_ADMIN_TOKEN = 'shpat_x';
    const { adminActions } = await import('@/lib/shopify/admin');
    adminRespond = () => ({ data: { order: { lineItems: { nodes: [
      { title: 'クイーンズミルク', quantity: 6, variant: { id: 'f1', product: { handle: 'milk' } }, customAttributes: [], lineItemGroup: { id: 'g1', title: '選べる6個セット', variantId: 's1', quantity: 1 } },
      { title: 'ギフト包装', quantity: 1, variant: { id: 'w1', product: { handle: 'gift-wrapping' } }, customAttributes: [], lineItemGroup: null },
    ] } } } });
    expect(await adminActions.getOrderLines('gid://shopify/Order/1')).toEqual([
      { title: 'クイーンズミルク', quantity: 6, variantId: 'f1', handle: 'milk', bundleFlavors: undefined, group: { id: 'g1', title: '選べる6個セット', variantId: 's1', quantity: 1 } },
      { title: 'ギフト包装', quantity: 1, variantId: 'w1', handle: undefined, bundleFlavors: undefined, group: undefined },
    ]);
  });
});

describe('ログイン（Customer Account API）', () => {
  afterEach(() => {
    for (const k of ['SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', 'SHOPIFY_SHOP_ID', 'SESSION_SECRET', 'NEXT_PUBLIC_SITE_URL']) delete process.env[k];
  });
  it('認可コードをトークンに換え、期限が近づいたらリフレッシュトークンで取り直す。ログアウト先も作る', async () => {
    process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID = 'client-1';
    process.env.SHOPIFY_SHOP_ID = '123';
    process.env.SESSION_SECRET = 's'.repeat(32);
    process.env.NEXT_PUBLIC_SITE_URL = 'https://shop.example';
    const posts: { url: string; body: string; headers: Record<string, string> }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('.well-known/openid-configuration')) return new Response(JSON.stringify({ authorization_endpoint: 'https://shopify.com/authentication/123/oauth/authorize', token_endpoint: 'https://shopify.com/authentication/123/oauth/token', end_session_endpoint: 'https://shopify.com/authentication/123/logout' }));
      posts.push({ url, body: String(init?.body), headers: init?.headers as Record<string, string> });
      const refresh = String(init?.body).includes('grant_type=refresh_token');
      return new Response(JSON.stringify({ access_token: refresh ? 'at-2' : 'at-1', expires_in: 3600, refresh_token: refresh ? 'rt-2' : 'rt-1', id_token: 'idt' }));
    }));
    const c = await import('@/lib/customer');
    const { verifier, challenge, state } = c.pkcePair();
    const auth = new URL(await c.authorizationUrl('https://shop.example/account/callback', challenge, state));
    expect(auth.searchParams.get('code_challenge_method')).toBe('S256');
    expect(auth.searchParams.get('scope')).toContain('customer-account-api:full');
    const { session, idToken } = await c.exchangeCode('code-1', verifier, 'https://shop.example/account/callback');
    expect(session).toMatchObject({ kind: 'shopify', accessToken: 'at-1', refreshToken: 'rt-1' });
    expect(posts[0].body).toContain('grant_type=authorization_code');
    expect(posts[0].body).toContain(`code_verifier=${verifier}`);
    expect(posts[0].headers.Origin).toBe('https://shop.example');
    const fresh = await c.refreshSession(session);
    expect(fresh).toMatchObject({ accessToken: 'at-2', refreshToken: 'rt-2' });
    expect(posts[1].body).toContain('refresh_token=rt-1');
    expect(await c.logoutUrl(idToken, 'https://shop.example/account')).toBe('https://shopify.com/authentication/123/logout?id_token_hint=idt&post_logout_redirect_uri=https%3A%2F%2Fshop.example%2Faccount');
    expect(c.shopifyAccountUrl()).toBe('https://shopify.com/123/account');
    // リフレッシュトークンがなければ取り直せない（ログインし直し）
    expect(await c.refreshSession({ kind: 'shopify', accessToken: 'x' })).toBeNull();
    // nonce：ログイン開始時の値と ID トークンの値が同じときだけ通す
    const idt = (nonce: string) => `h.${Buffer.from(JSON.stringify({ nonce })).toString('base64url')}.s`;
    expect(auth.searchParams.get('nonce')).toBeNull();
    const withNonce = new URL(await c.authorizationUrl('https://shop.example/account/callback', challenge, state, 'n-1'));
    expect(withNonce.searchParams.get('nonce')).toBe('n-1');
    expect(c.nonceMatches(idt('n-1'), 'n-1')).toBe(true);
    expect(c.nonceMatches(idt('other'), 'n-1')).toBe(false);
    expect(c.nonceMatches(undefined, 'n-1')).toBe(false);
  });
});
