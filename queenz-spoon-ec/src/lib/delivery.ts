// 配送日時の選択肢を決めるルール（仕様 4章「配送日時の表示ルール」）。
// 画面に出すのも、サーバーで受け取った値を確かめるのも、この関数を使う。

import deliveryConfig from '@content/delivery.json';
import prefectures from '@content/prefectures.json';

export type DeliveryConfig = Omit<typeof deliveryConfig, 'closedWeekdays'> & { closedWeekdays: number[] };
export type Region = keyof DeliveryConfig['transitDaysByRegion'];

export const PREFECTURES: { name: string; region: Region }[] = (prefectures as [string, string][]).map(([name, region]) => ({
  name,
  region: region as Region,
}));

function deliveryRulesDefault(): DeliveryConfig {
  return deliveryConfig as DeliveryConfig;
}

export function regionOf(prefecture: string): Region | null {
  return PREFECTURES.find((p) => p.name === prefecture)?.region ?? null;
}

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

/** 日本時間の「今日」と「時」 */
export function tokyoNow(now: Date): { date: string; hour: number } {
  const t = new Date(now.getTime() + 9 * 3600 * 1000);
  return { date: t.toISOString().slice(0, 10), hour: t.getUTCHours() };
}

/** YYYY-MM-DD の形で、実在する日付か */
export function isDateString(v: string | undefined | null): v is string {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function formatJaDate(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${m}月${d}日（${WEEK[weekday(date)]}）`;
}

/** 出荷できる日か（休業日・出荷停止日・繁忙期の上限） */
export function isShippingDay(date: string, cfg: DeliveryConfig = deliveryRulesDefault(), booked: Record<string, number> = {}): boolean {
  if (cfg.closedWeekdays.includes(weekday(date))) return false;
  if (cfg.closedDates.includes(date)) return false;
  const peak = cfg.peakPeriods.find((p) => p.from <= date && date <= p.to);
  if (peak && (booked[date] ?? 0) >= peak.maxShipmentsPerDay) return false;
  return true;
}

/** いちばん早い出荷日：注文日＋出荷準備日数（締め時刻を過ぎたら＋1日）。準備日数は営業日で数える */
export function earliestShipDate(now: Date, cfg: DeliveryConfig = deliveryRulesDefault(), booked: Record<string, number> = {}): string {
  const { date, hour } = tokyoNow(now);
  let remaining = cfg.prepDays + (hour >= cfg.cutoffHour ? 1 : 0);
  let d = date;
  while (remaining > 0) {
    d = addDays(d, 1);
    if (isShippingDay(d, cfg)) remaining--;
  }
  // 準備が終わった日が出荷できない日（繁忙期の上限など）なら、次の出荷可能日まで送る
  let guard = 0;
  while (!isShippingDay(d, cfg, booked) && guard++ < 60) d = addDays(d, 1);
  return d;
}

export interface DeliveryDateOption {
  date: string;
  label: string;
  shipDate: string;
}

/** 選べる配送希望日の一覧。都道府県ごとの配達日数を足し、出荷できない日に当たる日は除く */
export function deliveryDateOptions(
  now: Date,
  prefecture: string,
  cfg: DeliveryConfig = deliveryRulesDefault(),
  booked: Record<string, number> = {},
): DeliveryDateOption[] {
  const region = regionOf(prefecture);
  if (!region) return [];
  const transit = cfg.transitDaysByRegion[region];
  const first = earliestShipDate(now, cfg, booked);
  const last = addDays(tokyoNow(now).date, cfg.maxDaysAhead);
  const out: DeliveryDateOption[] = [];
  for (let ship = first; addDays(ship, transit) <= last; ship = addDays(ship, 1)) {
    if (!isShippingDay(ship, cfg, booked)) continue;
    const date = addDays(ship, transit);
    out.push({ date, label: formatJaDate(date), shipDate: ship });
  }
  return out;
}

/** 出荷予定日：お届け希望日があれば「希望日 − 配達日数」、なければいちばん早い出荷日 */
export function shipDateFor(deliveryDate: string | undefined, prefecture: string | undefined, orderedAt: Date, cfg: DeliveryConfig = deliveryRulesDefault(), booked: Record<string, number> = {}): string {
  const region = prefecture ? regionOf(prefecture) : null;
  if (isDateString(deliveryDate) && region) return addDays(deliveryDate, -cfg.transitDaysByRegion[region]);
  return earliestShipDate(orderedAt, cfg, booked);
}

/** 離島など、冷凍便でお届けできない郵便番号か */
export function isExcludedPostalCode(postalCode: string, cfg: DeliveryConfig = deliveryRulesDefault()): boolean {
  const digits = postalCode.replace(/[^0-9]/g, '');
  if (digits.length < 3) return false;
  const normalized = `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return cfg.excludedPostalPrefixes.some((p) => normalized.startsWith(p));
}

export interface DeliverySelection {
  prefecture?: string;
  date?: string; // 空なら「指定なし」（最短でお届け）
  timeSlot?: string;
  postalCode?: string;
}

/** 受け取った配送指定が、いまのルールで選べるものかを確かめる。問題なければ null */
export function validateDeliverySelection(
  sel: DeliverySelection,
  now: Date,
  cfg: DeliveryConfig = deliveryRulesDefault(),
  booked: Record<string, number> = {},
): string | null {
  if (sel.postalCode && isExcludedPostalCode(sel.postalCode, cfg)) return 'この地域へは冷凍便でお届けできません';
  if (sel.timeSlot && !cfg.timeSlots.some((t) => t.id === sel.timeSlot)) return '時間帯の指定が正しくありません';
  if (!sel.date) return null;
  if (!sel.prefecture || !regionOf(sel.prefecture)) return '配送先の都道府県を選んでください';
  const ok = deliveryDateOptions(now, sel.prefecture, cfg, booked).some((o) => o.date === sel.date);
  return ok ? null : 'その日はお届けできません。別の日を選んでください';
}

export const deliveryRules: DeliveryConfig = deliveryConfig as DeliveryConfig;

/** きょう注文した場合の、いちばん早いお届け日（配達日数がいちばん短い地域） */
export function earliestDeliveryLabel(now: Date): string | null {
  let best: DeliveryDateOption | null = null;
  const seen = new Set<string>();
  for (const p of PREFECTURES) {
    if (seen.has(p.region)) continue;
    seen.add(p.region);
    const o = deliveryDateOptions(now, p.name)[0];
    if (o && (!best || o.date < best.date)) best = o;
  }
  return best?.label ?? null;
}

/** 前に保存したお届け日が、いまの選択肢にあればそのまま、なければ「指定なし」（空）に戻す。expired は、戻したことを知らせるための印 */
export function reconcileDeliveryDate(picked: string, options: DeliveryDateOption[]): { date: string; expired: boolean } {
  const ok = !!picked && options.some((o) => o.date === picked);
  return { date: ok ? picked : '', expired: !!picked && !ok && options.length > 0 };
}
