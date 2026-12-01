import { describe, expect, it } from 'vitest';
import { addDays, deliveryDateOptions, earliestShipDate, isExcludedPostalCode, tokyoNow, validateDeliverySelection, type DeliveryConfig } from '@/lib/delivery';
import base from '@content/delivery.json';

// 日本時間 2027-02-01（月）10:00 = UTC 01:00
const MON_10 = new Date('2027-02-01T01:00:00Z');
// 日本時間 2027-02-01（月）13:00（締め時刻12時を過ぎている）
const MON_13 = new Date('2027-02-01T04:00:00Z');

const cfg = (over: Partial<DeliveryConfig> = {}): DeliveryConfig => ({ ...base, closedDates: [], peakPeriods: [], ...over }) as DeliveryConfig;

describe('配送日時のルール', () => {
  it('日本時間で日付を数える（UTC の日付ずれがない）', () => {
    expect(tokyoNow(new Date('2027-01-31T16:00:00Z'))).toEqual({ date: '2027-02-01', hour: 1 });
  });

  it('出荷は注文日＋準備日数。締め時刻を過ぎたら＋1日', () => {
    expect(earliestShipDate(MON_10, cfg())).toBe('2027-02-03');
    expect(earliestShipDate(MON_13, cfg())).toBe('2027-02-04');
  });

  it('休業日・出荷停止日は準備日数に数えず、その日には出荷しない', () => {
    expect(earliestShipDate(MON_10, cfg({ closedDates: ['2027-02-02'] }))).toBe('2027-02-04');
    expect(earliestShipDate(MON_10, cfg({ closedWeekdays: [3] }))).toBe('2027-02-04'); // 水曜休み
  });

  it('都道府県ごとの配達日数を足す（北海道は2日、東京は1日）', () => {
    expect(deliveryDateOptions(MON_10, '東京都', cfg())[0].date).toBe('2027-02-04');
    expect(deliveryDateOptions(MON_10, '北海道', cfg())[0].date).toBe('2027-02-05');
    expect(deliveryDateOptions(MON_10, '沖縄県', cfg())[0].date).toBe('2027-02-06');
  });

  it('指定できる最遠日までしか出さない', () => {
    const opts = deliveryDateOptions(MON_10, '東京都', cfg());
    expect(opts[opts.length - 1].date).toBe(addDays('2027-02-01', base.maxDaysAhead));
  });

  it('出荷停止日に出荷が必要になる日は選べない', () => {
    const opts = deliveryDateOptions(MON_10, '東京都', cfg({ closedDates: ['2027-02-10'] }));
    expect(opts.map((o) => o.date)).not.toContain('2027-02-11'); // 2/10 出荷 → 2/11 着
  });

  it('繁忙期は1日の出荷上限に達した日を選べない', () => {
    const c = cfg({ peakPeriods: [{ label: '母の日', from: '2027-02-01', to: '2027-02-28', maxShipmentsPerDay: 2 }] });
    const opts = deliveryDateOptions(MON_10, '東京都', c, { '2027-02-05': 2 });
    expect(opts.map((o) => o.date)).not.toContain('2027-02-06');
    expect(opts.map((o) => o.date)).toContain('2027-02-07');
  });

  it('離島など、お届けできない郵便番号を見分ける', () => {
    expect(isExcludedPostalCode('100-0101', cfg())).toBe(true); // 伊豆大島
    expect(isExcludedPostalCode('1000101', cfg())).toBe(true);
    expect(isExcludedPostalCode('100-0001', cfg())).toBe(false); // 千代田区
  });

  it('受け取った指定を確かめる：選べない日・時間帯・地域は断る', () => {
    expect(validateDeliverySelection({ prefecture: '東京都', date: '2027-02-04', timeSlot: 'am' }, MON_10, cfg())).toBeNull();
    expect(validateDeliverySelection({ prefecture: '東京都', date: '2027-02-02' }, MON_10, cfg())).toMatch(/お届けできません/);
    expect(validateDeliverySelection({ prefecture: '東京都', timeSlot: '23-24' }, MON_10, cfg())).toMatch(/時間帯/);
    expect(validateDeliverySelection({ prefecture: '東京都', postalCode: '100-0101' }, MON_10, cfg())).toMatch(/お届けできません/);
    expect(validateDeliverySelection({ date: '2027-02-04' }, MON_10, cfg())).toMatch(/都道府県/);
    expect(validateDeliverySelection({ prefecture: '東京都' }, MON_10, cfg())).toBeNull(); // 日付指定なしは OK
  });

  it('時間帯の選択肢は冷凍便の区分にそろっている', () => {
    expect(base.timeSlots.map((t) => t.label)).toEqual(['午前中', '14〜16時', '16〜18時', '18〜20時', '19〜21時']);
  });
});
