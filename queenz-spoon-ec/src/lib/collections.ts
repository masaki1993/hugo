import data from '@content/collections.json';
import type { SetProduct } from './types';

export interface Collection {
  handle: string;
  title: string;
  en: string;
  tag: string;
}

export const collections: Collection[] = data.collections;
export const sizeCollections = collections.filter((c) => /cups$/.test(c.handle));

export function getCollection(handle: string): Collection | null {
  return collections.find((c) => c.handle === handle) ?? null;
}

export function inCollection(set: SetProduct, c: Collection): boolean {
  return !c.tag || set.tags.includes(c.tag);
}

export type SortKey = 'recommended' | 'price-asc' | 'price-desc' | 'title';

/** 在庫と価格で絞り込む */
export function filterSets(sets: SetProduct[], f: { inStock?: boolean; min?: number; max?: number }): SetProduct[] {
  return sets.filter((s) => (!f.inStock || s.available) && (f.min === undefined || s.price >= f.min) && (f.max === undefined || s.price <= f.max));
}

export function sortSets(sets: SetProduct[], key: SortKey): SetProduct[] {
  const s = [...sets];
  if (key === 'price-asc') s.sort((a, b) => a.price - b.price);
  else if (key === 'price-desc') s.sort((a, b) => b.price - a.price);
  else if (key === 'title') s.sort((a, b) => a.title.localeCompare(b.title, 'ja'));
  // おすすめ順：お店が決めた並び（custom.sort_order の小さい順）。番号のない商品は、もとの順のまま後ろに置く
  else s.sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER));
  return s;
}

/** パンくず用：サイズと種類のコレクション */
export function breadcrumbCollections(set: SetProduct): Collection[] {
  const size = sizeCollections.find((c) => set.tags.includes(c.tag));
  const kind = collections.find((c) => ['omakase', 'choose', 'gift'].includes(c.handle) && set.tags.includes(c.tag));
  return [size, kind].filter(Boolean) as Collection[];
}
