import { describe, expect, it } from 'vitest';
import { estimateShipping, boxFor } from '@/lib/shipping';
import { includedTax, taxBreakdown, yen } from '@/lib/money';
import { maxPickable, normalizePicks, omakaseAvailable, validatePicks } from '@/lib/bundle';
import { giftAttributes, readGift, validateGift } from '@/lib/gift';
import { ALL_CART_ATTR_KEYS, CART_ATTR, LINE_ATTR } from '@/lib/attributes';
import { demoAdapter, demoFlavors, demoSets } from '@/lib/commerce/demo';
import fs from 'node:fs';
import path from 'node:path';
import { deliveryRules } from '@/lib/delivery';
import { giftOptions } from '@/lib/gift';

describe('送料（冷凍便）', () => {
  it('地域と個数で箱の大きさと送料が決まる', () => {
    expect(boxFor(6)?.id).toBe('60');
    expect(boxFor(7)?.id).toBe('80');
    expect(estimateShipping('東京都', 6)).toBe(1600);
    expect(estimateShipping('東京都', 12)).toBe(1900);
    expect(estimateShipping('北海道', 6)).toBe(2200);
  });
  it('大きい箱に入らない数は箱を分ける', () => {
    expect(estimateShipping('東京都', 30)).toBe(2300 + 1600);
  });
  it('箱の大きさはセットの数ではなく、カップの数で決まる（18個セット1つは100サイズ）', async () => {
    const add = async (variant: number, qty = 1) => (await demoAdapter.addLines(undefined, [{ merchandiseId: `gid://shopify/ProductVariant/${variant}`, quantity: qty }])).cart;
    const six = await add(8103);
    const twelve = await add(8104);
    const eighteen = await add(8110);
    const twoSixes = await add(8103, 2);
    expect([six.totalCups, twelve.totalCups, eighteen.totalCups, twoSixes.totalCups]).toEqual([6, 12, 18, 12]);
    expect(eighteen.totalQuantity).toBe(1);
    expect(estimateShipping('東京都', six.totalCups)).toBe(1600);
    expect(estimateShipping('東京都', twelve.totalCups)).toBe(1900);
    expect(estimateShipping('東京都', eighteen.totalCups)).toBe(2300);
    expect(estimateShipping('東京都', twoSixes.totalCups)).toBe(1900);
  });
  it('都道府県がわからないとき・0個のときは出さない', () => {
    expect(estimateShipping('', 6)).toBeNull();
    expect(estimateShipping('東京都', 0)).toBeNull();
  });
});

describe('税（商品8%・送料と包装10%）', () => {
  it('税込金額に含まれる税を税率ごとに1回だけ切り捨てで出す', () => {
    expect(includedTax(4800, 0.08)).toBe(355);
    expect(includedTax(330, 0.1)).toBe(30);
    const t = taxBreakdown([{ amount: 4800, rate: 0.08 }, { amount: 4800, rate: 0.08 }, { amount: 1600, rate: 0.1 }, { amount: 330, rate: 0.1 }]);
    expect(t).toEqual([{ rate: 0.08, base: 9600, tax: 711 }, { rate: 0.1, base: 1930, tax: 175 }]);
  });
  it('円の表示', () => expect(yen(12345)).toBe('¥12,345'));
});

describe('選べるセット', () => {
  const flavors = demoFlavors();
  const six = demoSets().find((s) => s.handle === 'choose-6')!;
  it('ちょうどセットの数でないと入れられない', () => {
    expect(validatePicks(six, [{ handle: 'milk', quantity: 5 }], flavors)).toMatch(/6個/);
    expect(validatePicks(six, [{ handle: 'milk', quantity: 3 }, { handle: 'pistachio', quantity: 3 }], flavors)).toBeNull();
  });
  it('在庫のないフレーバーは選べない', () => {
    expect(validatePicks(six, [{ handle: 'matcha', quantity: 6 }], flavors)).toMatch(/在庫/);
  });
  it('在庫は「セット数 × 個数」で判定する', () => {
    // 和栗は在庫4。2個入りを2セットなら OK、3セットなら NG
    const p = [{ handle: 'waguri', quantity: 2 }, { handle: 'milk', quantity: 4 }];
    expect(validatePicks(six, p, flavors, 2)).toBeNull();
    expect(validatePicks(six, p, flavors, 3)).toMatch(/和栗/);
  });
  it('知らないフレーバーは断る', () => {
    expect(validatePicks(six, [{ handle: 'unknown', quantity: 6 }], flavors)).toMatch(/選べない/);
  });
  it('同じフレーバーは1行にまとめる', () => {
    expect(normalizePicks([{ handle: 'milk', quantity: 2 }, { handle: 'milk', quantity: 1 }, { handle: 'pistachio', quantity: 0 }])).toEqual([{ handle: 'milk', quantity: 3 }]);
  });
  it('1つの味で選べる上限は、在庫とセットの大きさの小さいほう', () => {
    expect(maxPickable(flavors.find((f) => f.handle === 'waguri')!, six)).toBe(4);
    expect(maxPickable(flavors.find((f) => f.handle === 'milk')!, six)).toBe(6);
    expect(maxPickable(flavors.find((f) => f.handle === 'matcha')!, six)).toBe(0);
  });
  it('おまかせセットは、構成のどれかが足りなければ買えない', () => {
    const om6 = demoSets().find((s) => s.handle === 'omakase-6')!;
    expect(omakaseAvailable(om6, flavors, 1)).toBe(true);
    expect(omakaseAvailable(om6, flavors, 3)).toBe(false); // 和栗2×3=6 > 在庫4
  });
});

describe('ギフト', () => {
  it('ギフトの属性には必ず金額非表示のフラグが立つ', () => {
    const a = giftAttributes({ isGift: true, noshi: 'oiwai', noshiName: '山田', wrapping: 'standard', message: 'おめでとう' });
    expect(a[CART_ATTR.gift]).toBe('true');
    expect(a[CART_ATTR.hidePrices]).toBe('true');
    expect(readGift(a)).toEqual({ isGift: true, noshi: 'oiwai', noshiName: '山田', wrapping: 'standard', message: 'おめでとう' });
  });
  it('ギフトをやめたら、前の指定を消す', () => {
    const a = giftAttributes({ isGift: false });
    expect(a[CART_ATTR.giftMessage]).toBe('');
    expect(a[CART_ATTR.hidePrices]).toBe('false');
  });
  it('文字数・選択肢・名入れの条件を確かめる', () => {
    expect(validateGift({ isGift: true, message: 'あ'.repeat(121) })).toMatch(/120文字/);
    expect(validateGift({ isGift: true, noshi: 'xxx' })).toMatch(/熨斗/);
    // 熨斗を「なし」に戻したあとに名前が残っていても、止めない（名前は書き込まない）
    expect(validateGift({ isGift: true, noshi: 'none', noshiName: '山田' })).toBeNull();
    expect(giftAttributes({ isGift: true, noshi: 'none', noshiName: '山田' }).gift_noshi_name).toBe('');
    expect(giftAttributes({ isGift: true, noshi: 'oseibo', noshiName: ' 山田 ' }).gift_noshi_name).toBe('山田');
    expect(validateGift({ isGift: true, noshi: 'oseibo', noshiName: '山田', wrapping: 'standard', message: 'ありがとう' })).toBeNull();
  });
});

describe('文書と設定の一致（物流・アプリ連携の基準になる一覧）', () => {
  const doc = fs.readFileSync(path.resolve(__dirname, '../../docs/attribute-keys.md'), 'utf8');
  it('属性キー一覧に、すべてのキーが載っている', () => {
    for (const k of [...ALL_CART_ATTR_KEYS, ...Object.values(LINE_ATTR)]) expect(doc, k).toContain(`\`${k}\``);
  });
  it('熨斗・包装・時間帯の ID が、設定ファイルと一致している', () => {
    for (const n of giftOptions.noshi) expect(doc, n.id).toContain(`\`${n.id}\``);
    for (const w of giftOptions.wrapping) expect(doc, w.id).toContain(`\`${w.id}\``);
    for (const t of deliveryRules.timeSlots) expect(doc, t.id).toContain(`\`${t.id}\``);
  });
});

describe('属性キー（変えない約束）', () => {
  it('配送・ギフトの注文属性キーは決めた名前のまま', () => {
    expect(ALL_CART_ATTR_KEYS).toEqual(['delivery_date', 'delivery_time', 'delivery_prefecture', 'delivery_postal_code', 'gift', 'gift_noshi', 'gift_noshi_name', 'gift_wrapping', 'gift_message', 'hide_prices']);
    expect(LINE_ATTR.bundleFlavors.startsWith('_')).toBe(true); // チェックアウトで顧客に見せない
  });
});
