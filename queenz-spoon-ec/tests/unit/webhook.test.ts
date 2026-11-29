import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { MemoryEventStore, applyCancel, applyPlan, planOrderCreated, planOrderCreatedSafe, restockFrom, verifyShopifyHmac, type Catalog, type OrderLine, type OrderPlan, type WebhookOrder } from '@/lib/webhook';
import { codeFromPrefecture, prefectureFromCode } from '@/lib/jp-prefectures';

const SECRET = 'test-secret';
const sign = (body: string) => crypto.createHmac('sha256', SECRET).update(body, 'utf8').digest('base64');

// 実際の Webhook と同じ形：province はローマ字、province_code が "JP-13"
const order = (over: Partial<WebhookOrder> = {}): WebhookOrder => ({
  id: 1,
  admin_graphql_api_id: 'gid://shopify/Order/1',
  created_at: '2027-02-01T10:00:00+09:00',
  note_attributes: [],
  shipping_address: { province: 'Tōkyō', province_code: 'JP-13', zip: '150-0001' },
  line_items: [],
  ...over,
});

describe('Webhook の署名', () => {
  it('正しい署名だけを通す', () => {
    const body = JSON.stringify({ id: 1 });
    expect(verifyShopifyHmac(body, sign(body), SECRET)).toBe(true);
    expect(verifyShopifyHmac(body + ' ', sign(body), SECRET)).toBe(false);
    expect(verifyShopifyHmac(body, 'bogus', SECRET)).toBe(false);
    expect(verifyShopifyHmac(body, null, SECRET)).toBe(false);
    expect(verifyShopifyHmac(body, sign(body), undefined)).toBe(false);
  });
});

describe('Webhook の重複受信', () => {
  it('同じイベント ID は1回しか処理しない。失敗したら取り消して再送で処理できる', async () => {
    const s = new MemoryEventStore();
    expect(await s.claim('evt-1')).toBe('claimed');
    expect(await s.claim('evt-1')).toBe('processing');
    await s.done('evt-1');
    expect(await s.claim('evt-1')).toBe('done');
    expect(await s.claim('evt-2')).toBe('claimed');
    await s.release('evt-2');
    expect(await s.claim('evt-2')).toBe('claimed');
  });

  it('処理中のまま止まったイベント（途中で落ちた）は、2分を過ぎたら引き取ってやり直せる。完了したものは引き取らない', async () => {
    let now = 1_000_000;
    const s = new MemoryEventStore(undefined, () => now);
    expect(await s.claim('evt-crash')).toBe('claimed');
    now += 30_000;
    expect(await s.claim('evt-crash')).toBe('processing'); // まだ処理中かもしれない
    now += 2 * 60_000;
    expect(await s.claim('evt-crash')).toBe('claimed'); // 止まっていたので引き取る
    await s.done('evt-crash');
    now += 10 * 60_000;
    expect(await s.claim('evt-crash')).toBe('done'); // 完了済み
  });
});

describe('都道府県コード', () => {
  it('JP-13 ⇔ 東京都、JP-01 ⇔ 北海道、JP-47 ⇔ 沖縄県', () => {
    expect(prefectureFromCode('JP-13')).toBe('東京都');
    expect(prefectureFromCode('JP-01')).toBe('北海道');
    expect(prefectureFromCode('JP-19')).toBe('山梨県');
    expect(prefectureFromCode('JP-47')).toBe('沖縄県');
    expect(prefectureFromCode('JP-48')).toBeNull();
    expect(prefectureFromCode(undefined)).toBeNull();
    expect(codeFromPrefecture('福岡県')).toBe('JP-40');
  });
});

const catalog: Catalog = {
  sets: {
    'gid://shopify/ProductVariant/8101': { size: 6 },
    'gid://shopify/ProductVariant/8103': { size: 6, fixedFlavors: [{ handle: 'waguri', quantity: 2 }, { handle: 'milk', quantity: 4 }] },
  },
  flavorTitles: { milk: 'クイーンズミルク', pistachio: 'ピスタチオ', waguri: '和栗' },
};

describe('注文作成時の処理', () => {
  it('ギフト注文には gift / hide-prices のタグと、金額非表示のメタフィールドを付ける', () => {
    const p = planOrderCreated(order({ note_attributes: [{ name: 'gift', value: 'true' }, { name: 'delivery_prefecture', value: '東京都' }] }));
    expect(p.tags).toEqual(['gift', 'hide-prices']);
    expect(p.metafields).toContainEqual({ namespace: 'custom', key: 'hide_prices', type: 'boolean', value: 'true' });
  });

  it('発送フレーバーを、注文時点の名前つきで残す。おまかせの中身は商品名ではなくバリアント ID で引く', () => {
    const p = planOrderCreated(
      order({
        line_items: [
          { title: '選べる6個セット', quantity: 2, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","variantId":"gid://shopify/ProductVariant/9101","quantity":4},{"handle":"pistachio","variantId":"gid://shopify/ProductVariant/9102","quantity":2}]' }] },
          { title: '（名前を変えた）おまかせ', quantity: 1, variant_id: 8103, properties: [] },
          { title: 'ギフト包装', quantity: 1, variant_id: 7101 },
        ],
      }),
      catalog,
    );
    expect(JSON.parse(p.metafields.find((m) => m.key === 'shipped_flavors')!.value)).toEqual([
      { line: '選べる6個セット', variantId: 'gid://shopify/ProductVariant/8101', quantity: 2, flavors: [{ handle: 'milk', title: 'クイーンズミルク', quantity: 8 }, { handle: 'pistachio', title: 'ピスタチオ', quantity: 4 }] },
      { line: '（名前を変えた）おまかせ', variantId: 'gid://shopify/ProductVariant/8103', quantity: 1, flavors: [{ handle: 'waguri', title: '和栗', quantity: 2 }, { handle: 'milk', title: 'クイーンズミルク', quantity: 4 }] },
    ]);
    // 在庫はフレーバーごとに合計して減らす
    expect(p.inventory).toEqual(expect.arrayContaining([{ handle: 'milk', delta: -12 }, { handle: 'pistachio', delta: -4 }, { handle: 'waguri', delta: -2 }]));
    expect(p.tags).toEqual([]);
  });

  it('バンドルを展開した注文（明細がフレーバー）は、親のセットごとにまとめる', () => {
    const group = { id: 'gid://shopify/LineItemGroup/1', title: '選べる6個セット', variantId: 'gid://shopify/ProductVariant/8101', quantity: 1 };
    const lines: OrderLine[] = [
      { title: 'クイーンズミルク', quantity: 4, variantId: 'gid://shopify/ProductVariant/9101', handle: 'milk', group },
      { title: 'ピスタチオ', quantity: 2, variantId: 'gid://shopify/ProductVariant/9102', handle: 'pistachio', group },
      { title: 'ギフト包装', quantity: 1, variantId: 'gid://shopify/ProductVariant/7101' },
    ];
    const p = planOrderCreated(order(), catalog, lines);
    expect(p.shipped).toEqual([{ line: '選べる6個セット', variantId: 'gid://shopify/ProductVariant/8101', quantity: 1, flavors: [{ handle: 'milk', title: 'クイーンズミルク', quantity: 4 }, { handle: 'pistachio', title: 'ピスタチオ', quantity: 2 }] }]);
  });

  it('展開された注文でも、個数が合わない・フレーバー以外が入っているものには bundle-check を付ける', () => {
    const group = { id: 'g1', title: '選べる6個セット', variantId: 'gid://shopify/ProductVariant/8101', quantity: 1 };
    const tooMany = planOrderCreated(order(), catalog, [{ title: 'クイーンズミルク', quantity: 18, variantId: 'f', handle: 'milk', group }]);
    expect(tooMany.tags).toEqual(['bundle-check']);
    const other = planOrderCreated(order(), catalog, [{ title: '別の商品', quantity: 6, variantId: 'x', handle: 'gold-bar', group }]);
    expect(other.tags).toEqual(['bundle-check']);
    expect(other.notes[0]).toMatch(/フレーバー以外/);
  });

  it('行の属性を書き換えた注文（個数が合わない・知らないフレーバー）には bundle-check を付ける', () => {
    const p = planOrderCreated(order({ line_items: [{ title: '選べる6個セット', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","quantity":18}]' }] }] }), catalog);
    expect(p.tags).toEqual(['bundle-check']);
    expect(p.notes[0]).toMatch(/18個.*6個/);
    const q = planOrderCreated(order({ line_items: [{ title: '選べる6個セット', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"gold","quantity":6}]' }] }] }), catalog);
    expect(q.tags).toEqual(['bundle-check']);
  });

  it('出荷予定日を注文に残す（希望日 − 配達日数。指定がなければいちばん早い出荷日）', () => {
    const withDate = planOrderCreated(order({ note_attributes: [{ name: 'delivery_prefecture', value: '東京都' }, { name: 'delivery_date', value: '2027-02-10' }] }));
    expect(withDate.metafields).toContainEqual({ namespace: 'custom', key: 'ship_date', type: 'date', value: '2027-02-09' });
    const noDate = planOrderCreated(order({ note_attributes: [{ name: 'delivery_prefecture', value: '東京都' }] }));
    expect(noDate.shipDate).toBe('2027-02-03');
  });

  it('配送先の都道府県はコードで判定する（province が "Tōkyō" でも、カートの「東京都」と一致）', () => {
    const p = planOrderCreated(order({ note_attributes: [{ name: 'delivery_prefecture', value: '東京都' }, { name: 'delivery_date', value: '2027-02-04' }, { name: 'delivery_time', value: 'am' }] }));
    expect(p.tags).toEqual([]);
    expect(p.notes).toEqual([]);
  });

  it('カートの都道府県と配送先が違う、または選べない日が指定されていたら、確認用のタグとメモを付ける', () => {
    const p = planOrderCreated(order({ note_attributes: [{ name: 'delivery_prefecture', value: '東京都' }, { name: 'delivery_date', value: '2027-02-04' }], shipping_address: { province: 'Hokkaidō', province_code: 'JP-01', zip: '060-0001' } }));
    expect(p.tags).toEqual(['delivery-check']);
    const notes = p.metafields.find((m) => m.key === 'staff_notes')!.value;
    expect(notes).toMatch(/東京都.*北海道/);
    expect(notes).toMatch(/お届けできません/); // 北海道は配達2日。2/4 には届かない
  });

  it('離島の郵便番号は確認用のタグが付く', () => {
    const p = planOrderCreated(order({ note_attributes: [{ name: 'delivery_prefecture', value: '東京都' }], shipping_address: { province_code: 'JP-13', zip: '100-0101' } }));
    expect(p.tags).toEqual(['delivery-check']);
  });

  it('決めた内容を Admin API に書き込む。在庫を減らすのは INVENTORY_MODE=webhook のときだけ', async () => {
    const admin = { addTags: vi.fn(async () => {}), setMetafields: vi.fn(async () => {}), adjustInventory: vi.fn(async () => {}), getOrderLines: vi.fn(async () => []), getOrderRecord: vi.fn(async () => null) };
    const plan: OrderPlan = { tags: ['gift'], metafields: [{ namespace: 'custom', key: 'hide_prices', type: 'boolean', value: 'true' }], notes: [], inventory: [{ handle: 'milk', delta: -6 }], shipped: [], shipDate: '2027-02-03' };
    await applyPlan('gid://shopify/Order/1', plan, admin, 'bundle');
    expect(admin.addTags).toHaveBeenCalledTimes(1);
    expect(admin.setMetafields).toHaveBeenCalledTimes(1);
    expect(admin.adjustInventory).not.toHaveBeenCalled();
    await applyPlan('gid://shopify/Order/1', plan, admin, 'webhook');
    expect(admin.adjustInventory).toHaveBeenLastCalledWith([{ handle: 'milk', delta: -6 }], 'order gid://shopify/Order/1');
  });

  it('キャンセル：注文に保存した記録（注文時点の中身）の数だけ在庫を戻す。いまの商品設定からは計算し直さない', async () => {
    const admin = { addTags: vi.fn(async () => {}), setMetafields: vi.fn(async () => {}), adjustInventory: vi.fn(async () => {}), getOrderLines: vi.fn(async () => []), getOrderRecord: vi.fn(async () => null) };
    // 注文したときのおまかせは 和栗2＋ミルク4。そのあと商品設定が変わっていても、戻すのはこの数
    const shipped = [
      { line: 'おまかせ', variantId: 'v', quantity: 2, flavors: [{ handle: 'waguri', title: '和栗', quantity: 4 }, { handle: 'milk', title: 'クイーンズミルク', quantity: 8 }] },
      { line: '選べる', variantId: 'w', quantity: 1, flavors: [{ handle: 'milk', title: 'クイーンズミルク', quantity: 6 }] },
    ];
    expect(restockFrom(shipped)).toEqual([{ handle: 'waguri', delta: 4 }, { handle: 'milk', delta: 14 }]);
    await applyCancel('gid://shopify/Order/1', shipped, admin, 'bundle');
    expect(admin.adjustInventory).not.toHaveBeenCalled();
    await applyCancel('gid://shopify/Order/1', shipped, admin, 'webhook');
    expect(admin.adjustInventory).toHaveBeenCalledWith([{ handle: 'waguri', delta: 4 }, { handle: 'milk', delta: 14 }], 'cancel gid://shopify/Order/1');
  });

  it('日付の指定がない注文の出荷予定日は、繁忙期の上限に達した日を避ける', () => {
    const o = order({ created_at: '2026-12-07T10:00:00+09:00', note_attributes: [{ name: 'delivery_prefecture', value: '東京都' }] });
    expect(planOrderCreated(o, catalog).shipDate).toBe('2026-12-09');
    expect(planOrderCreated(o, catalog, undefined, { '2026-12-09': 40 }).shipDate).toBe('2026-12-10');
  });
});

describe('Webhook：形の崩れた値でも止まらない（公開トークンから書ける属性・別のアプリが書いた書式）', () => {
  const cat: Catalog = { sets: { 'gid://shopify/ProductVariant/8101': { size: 6 } }, flavorTitles: { milk: 'クイーンズミルク' } };
  const base = (flavorsValue: string, date = '2027-02-10'): WebhookOrder => ({
    id: 9, admin_graphql_api_id: 'gid://shopify/Order/9', created_at: '2027-02-01T10:00:00+09:00',
    note_attributes: [{ name: 'gift', value: 'true' }, { name: 'delivery_prefecture', value: '東京都' }, { name: 'delivery_date', value: date }],
    shipping_address: { province_code: 'JP-13', zip: '150-0001' },
    line_items: [{ title: '選べる6個セット', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: flavorsValue }] }],
  });

  it('_bundle_flavors が配列でない・中身が null・数が整数でないとき、例外にせず bundle-check を付ける', () => {
    for (const bad of ['{"a":1}', '5', '[null]', '[{"handle":"milk"}]', '[{"handle":"milk","quantity":1.5}]', '[{"handle":5,"quantity":6}]', 'not json', '[]']) {
      const plan = planOrderCreated(base(bad), cat);
      expect(plan.tags, bad).toEqual(expect.arrayContaining(['gift', 'hide-prices', 'bundle-check']));
      expect(plan.shipDate, bad).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('オブジェクトの既定の項目名（constructor など）をハンドルに書いても、取り扱いのあるフレーバーとは見なさない', () => {
    for (const h of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      const plan = planOrderCreated(base(JSON.stringify([{ handle: h, quantity: 6 }])), cat);
      expect(plan.tags, h).toContain('bundle-check');
      expect(plan.notes.join(' '), h).toContain('取り扱いのないフレーバー');
    }
  });

  it('中身を確かめられなかったセット（知らないハンドル・個数が合わない）は、在庫の調整に使わない。戻すときも数えない', () => {
    const two: WebhookOrder = { ...base('[{"handle":"milk","quantity":6}]'), line_items: [
      { title: '正しいセット', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","quantity":6}]' }] },
      { title: '知らない味', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","quantity":5},{"handle":"zzz OR tag:set","quantity":1}]' }] },
      { title: '数が多い', quantity: 1, variant_id: 8101, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","quantity":100}]' }] },
    ] };
    const plan = planOrderCreated(two, cat);
    expect(plan.tags).toContain('bundle-check');
    expect(plan.inventory).toEqual([{ handle: 'milk', delta: -6 }]);
    expect(plan.shipped.map((x) => !!x.skipInventory)).toEqual([false, true, true]);
    expect(restockFrom(plan.shipped)).toEqual([{ handle: 'milk', delta: 6 }]);
  });

  it('繁忙期の出荷上限を、注文のあとにも確かめ直す（枠が埋まった日の注文に delivery-check）', () => {
    const order = base('[{"handle":"milk","quantity":6}]', '2026-12-05');
    order.created_at = '2026-12-01T10:00:00+09:00';
    const free = planOrderCreated(order, cat, undefined, {});
    expect(free.tags).not.toContain('delivery-check');
    const full = planOrderCreated(order, cat, undefined, { [free.shipDate]: 9999 });
    expect(full.tags).toContain('delivery-check');
  });

  it('delivery_date が日付の形でないとき、例外にせず delivery-check を付け、出荷予定日はいちばん早い日にする', () => {
    for (const bad of ['2027/02/10', 'abc', '2027-13-45', '2027-02-10T00:00:00Z', '2027-02-30']) {
      const plan = planOrderCreated(base('[{"handle":"milk","quantity":6}]', bad), cat);
      expect(plan.tags, bad).toContain('delivery-check');
      expect(plan.shipDate, bad).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(plan.metafields.find((m) => m.key === 'ship_date')?.value, bad).toBe(plan.shipDate);
    }
  });

  it('想定外の失敗でも、確認用のタグとギフトの印だけは付ける（Webhook を失敗させ続けない）', () => {
    const broken = { ...base('[{"handle":"milk","quantity":6}]'), line_items: null } as unknown as WebhookOrder;
    const plan = planOrderCreatedSafe(broken, cat);
    expect(plan.tags).toEqual(['gift', 'hide-prices', 'bundle-check', 'delivery-check']);
    expect(plan.metafields.map((m) => m.key)).toEqual(['hide_prices', 'ship_date', 'staff_notes']);
  });
});
