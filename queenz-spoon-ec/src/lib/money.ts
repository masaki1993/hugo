// 金額の表示と税（商品は軽減税率8%、送料・包装料は10%。価格はすべて税込で持つ）

export const TAX_RATE_FOOD = 0.08;
export const TAX_RATE_STANDARD = 0.1;

export function yen(amount: number): string {
  return `¥${Math.round(amount).toLocaleString('ja-JP')}`;
}

/** 税込金額に含まれる消費税（インボイスの端数処理：税率ごとに1回、切り捨て） */
export function includedTax(taxIncluded: number, rate: number): number {
  // 小数の誤差を避けるため、税率を整数（%）にして計算する（330円・10% → 30円）
  const pct = Math.round(rate * 100);
  return Math.floor((Math.round(taxIncluded) * pct) / (100 + pct));
}

export interface TaxBreakdown {
  rate: number;
  base: number; // 対象（税込）
  tax: number;
}

/** 税率ごとの内訳（領収書・カートの表示用） */
export function taxBreakdown(items: { amount: number; rate: number }[]): TaxBreakdown[] {
  const byRate = new Map<number, number>();
  for (const it of items) byRate.set(it.rate, (byRate.get(it.rate) ?? 0) + it.amount);
  return [...byRate.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate, base]) => ({ rate, base, tax: includedTax(base, rate) }));
}
