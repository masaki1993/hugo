import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { MemoryEventStore, applyPlan, planOrderCreated, verifyShopifyHmac, type WebhookOrder } from '@/lib/webhook';

const SECRET = 'test-secret';
const sign = (body: string) => crypto.createHmac('sha256', SECRET).update(body, 'utf8').digest('base64');

const order = (over: Partial<WebhookOrder> = {}): WebhookOrder => ({
  id: 1,
  admin_graphql_api_id: 'gid://shopify/Order/1',
  created_at: '2027-02-01T10:00:00+09:00',
  note_attributes: [],
  shipping_address: { province: '東京都', zip: '150-0001' },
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
    expect(await s.claim('evt-1')).toBe(true);
    expect(await s.claim('evt-1')).toBe(false);
    expect(await s.claim('evt-2')).toBe(true);
    await s.release('evt-2');
    expect(await s.claim('evt-2')).toBe(true);
  });
});

describe('注文作成時の処理', () => {
  it('ギフト注文には gift / hide-prices のタグと、金額非表示のメタフィールドを付ける', () => {
    const p = planOrderCreated(order({ note_attributes: [{ name: 'gift', value: 'true' }, { name: 'delivery_prefecture', value: '東京都' }] }));
    expect(p.tags).toEqual(expect.arrayContaining(['gift', 'hide-prices']));
    expect(p.metafields).toContainEqual({ namespace: 'custom', key: 'hide_prices', type: 'boolean', value: 'true' });
  });

  it('選べるセットとおまかせセットの、発送フレーバーを注文に残す（セット数ぶん掛ける）', () => {
    const p = planOrderCreated(
      order({
        line_items: [
          { title: '選べる6個セット', quantity: 2, properties: [{ name: '_bundle_flavors', value: '[{"handle":"milk","quantity":4},{"handle":"pistachio","quantity":2}]' }] },
          { title: '季節のおまかせ6個セット', quantity: 1, properties: [] },
          { title: 'ギフト包装', quantity: 1 },
        ],
      }),
      { '季節のおまかせ6個セット': [{ handle: 'waguri', quantity: 6 }] },
    );
    const shipped = JSON.parse(p.metafields.find((m) => m.key === 'shipped_flavors')!.value);
    expect(shipped).toEqual([
      { line: '選べる6個セット', flavors: [{ handle: 'milk', quantity: 8 }, { handle: 'pistachio', quantity: 4 }] },
      { line: '季節のおまかせ6個セット', flavors: [{ handle: 'waguri', quantity: 6 }] },
    ]);
  });

  it('カートの都道府県と配送先が違う、または選べない日が指定されていたら、確認用のタグとメモを付ける', () => {
    const p = planOrderCreated(order({ note_attributes: [{ name: 'delivery_prefecture', value: '東京都' }, { name: 'delivery_date', value: '2027-02-02' }], shipping_address: { province: '北海道', zip: '060-0001' } }));
    expect(p.tags).toEqual(['delivery-check']);
    expect(p.metafields.find((m) => m.key === 'staff_notes')!.value).toMatch(/東京都.*北海道/);
  });

  it('普通の注文には何も付けない', () => {
    const p = planOrderCreated(order({ note_attributes: [{ name: 'delivery_prefecture', value: '東京都' }] }));
    expect(p.tags).toEqual([]);
  });

  it('決めた内容を Admin API に1回ずつ書き込む', async () => {
    const admin = { addTags: vi.fn(async () => {}), setMetafields: vi.fn(async () => {}) };
    await applyPlan('gid://shopify/Order/1', { tags: ['gift'], metafields: [{ namespace: 'custom', key: 'hide_prices', type: 'boolean', value: 'true' }], notes: [] }, admin);
    expect(admin.addTags).toHaveBeenCalledTimes(1);
    expect(admin.setMetafields).toHaveBeenCalledTimes(1);
  });
});
