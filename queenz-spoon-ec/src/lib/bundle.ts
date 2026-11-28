// 選べるセットの中身を確かめる（数・在庫）。画面とサーバーの両方で使う。

import type { Flavor, SetProduct } from './types';

export interface Pick {
  handle: string;
  quantity: number;
}

export function totalPicked(picks: Pick[]): number {
  return picks.reduce((s, p) => s + p.quantity, 0);
}

/** 同じフレーバーを1行にまとめ、0個の行を消す */
export function normalizePicks(picks: Pick[]): Pick[] {
  const m = new Map<string, number>();
  for (const p of picks) if (p.quantity > 0) m.set(p.handle, (m.get(p.handle) ?? 0) + Math.floor(p.quantity));
  return [...m.entries()].map(([handle, quantity]) => ({ handle, quantity })).sort((a, b) => a.handle.localeCompare(b.handle));
}

/**
 * セットに入れるフレーバーを確かめる。問題なければ null。
 * setQuantity はセットの個数（同じ構成を2セット買うなら 2）。在庫はセット数ぶんで判定する。
 */
export function validatePicks(set: SetProduct, picks: Pick[], flavors: Flavor[], setQuantity = 1): string | null {
  if (set.type !== 'choose') return 'このセットは中身を選べません';
  const n = normalizePicks(picks);
  const total = totalPicked(n);
  if (total !== set.size) return `${set.size}個になるように選んでください（いま${total}個）`;
  for (const p of n) {
    const f = flavors.find((x) => x.handle === p.handle);
    if (!f) return '選べないフレーバーが入っています';
    if (!f.available || f.quantityAvailable < p.quantity * setQuantity) return `「${f.title}」は在庫が足りません`;
  }
  return null;
}

/** 固定バンドル（おまかせ）が在庫の範囲で買えるか */
export function omakaseAvailable(set: SetProduct, flavors: Flavor[], setQuantity = 1): boolean {
  if (set.type !== 'omakase' || !set.fixedFlavors) return false;
  return set.fixedFlavors.every((ff) => {
    const f = flavors.find((x) => x.handle === ff.handle);
    return !!f && f.available && f.quantityAvailable >= ff.quantity * setQuantity;
  });
}

/** 選べるセットで、1つのフレーバーを最大いくつまで選べるか（在庫とセットの大きさの小さいほう） */
/** 1セットの中で選べる上限。セットを複数買うときは、在庫をセットの数で割る（2セットなら、1セットあたり在庫の半分まで） */
export function maxPickable(flavor: Flavor, set: SetProduct, setQuantity = 1): number {
  if (!flavor.available) return 0;
  return Math.min(set.size, Math.floor(flavor.quantityAvailable / Math.max(1, setQuantity)));
}
