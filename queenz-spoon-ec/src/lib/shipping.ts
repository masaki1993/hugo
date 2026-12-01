// 冷凍便の送料（カートの段階で目安を見せる。正式な金額は Shopify の配送設定で決まる）

import shipping from '@content/shipping.json';
import { regionOf } from './delivery';

export type ShippingConfig = typeof shipping;

export function boxFor(items: number, cfg: ShippingConfig = shipping) {
  return cfg.boxes.find((b) => items <= b.maxItems) ?? null;
}

/**
 * 送料の目安（税込・クール料金込み）。
 * 1つの箱に入らない数は、いちばん大きい箱を必要な数だけ使う。
 */
export function estimateShipping(prefecture: string, items: number, subtotal = 0, cfg: ShippingConfig = shipping): number | null {
  const region = regionOf(prefecture) as keyof ShippingConfig['fees'] | null;
  if (!region || items <= 0) return null;
  if (cfg.freeShippingThreshold !== null && subtotal >= (cfg.freeShippingThreshold as number)) return 0;
  const fees = cfg.fees[region] as Record<string, number>;
  const largest = cfg.boxes[cfg.boxes.length - 1];
  let rest = items;
  let total = 0;
  while (rest > largest.maxItems) {
    total += fees[largest.id];
    rest -= largest.maxItems;
  }
  const box = boxFor(rest, cfg);
  if (box) total += fees[box.id];
  return total;
}
