// Storefront API の応答を、画面で使う型に変換する（テストは tests/unit/shopify-map.test.ts）

import { parseBundleFlavors } from '../bundle';
import type { Attribute, Cart, CartLine, Flavor, OptionProduct, SetProduct, Tone } from '../types';
import { LINE_ATTR } from '../attributes';
import { TAX_RATE_FOOD, TAX_RATE_STANDARD } from '../money';

export interface SfProduct {
  id: string;
  handle: string;
  title: string;
  description: string;
  tags: string[];
  availableForSale: boolean;
  featuredImage: { url: string; altText: string | null; width?: number; height?: number } | null;
  images?: { nodes: { url: string; altText: string | null; width?: number; height?: number }[] };
  variants: { nodes: { id: string; availableForSale: boolean; quantityAvailable: number | null; price: { amount: string } }[] };
  metafields: ({ key: string; value: string } | null)[];
}

export interface SfCart {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  attributes: Attribute[];
  discountCodes: { code: string; applicable: boolean }[];
  discountAllocations: { discountedAmount: { amount: string } }[];
  cost: { subtotalAmount: { amount: string }; totalAmount: { amount: string } };
  lines: {
    nodes: {
      id: string;
      quantity: number;
      attributes: Attribute[];
      discountAllocations?: { discountedAmount: { amount: string } }[];
      cost: { amountPerQuantity: { amount: string }; totalAmount: { amount: string } };
      merchandise: { id: string; product: SfProduct };
    }[];
  };
}

function mf(p: SfProduct): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of p.metafields ?? []) if (m) out[m.key] = m.value;
  return out;
}

function listValue(v: string | undefined): string[] {
  if (!v) return [];
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed.map(String) : [String(parsed)];
  } catch {
    return v.split(/[、,]/).map((s) => s.trim()).filter(Boolean);
  }
}

const TONES: Tone[] = ['milk', 'pistachio', 'cocoa', 'matcha', 'caramel', 'chestnut', 'berry', 'store'];

export function mapFlavor(p: SfProduct): Flavor {
  const m = mf(p);
  const v = p.variants.nodes[0];
  const qty = v?.quantityAvailable ?? (v?.availableForSale ? 999 : 0);
  return {
    id: p.id,
    variantId: v?.id ?? '',
    handle: p.handle,
    title: p.title,
    titleEn: m.title_en,
    description: p.description ?? '',
    tone: (TONES.includes(m.tone as Tone) ? m.tone : 'milk') as Tone,
    color: m.color || '#E9DFCF',
    kind: m.kind || '',
    ingredients: m.ingredients || '',
    allergens: listValue(m.allergens),
    volume: m.volume || '',
    storage: m.storage || '−18℃以下で保存してください',
    bestBefore: m.best_before,
    quantityAvailable: Math.max(0, qty),
    available: !!v?.availableForSale && qty > 0,
    seasonal: m.seasonal === 'true',
    rich: m.rich ? Number(m.rich) : undefined,
    sweet: m.sweet ? Number(m.sweet) : undefined,
    image: p.featuredImage,
  };
}

/** custom.fixed_flavors は JSON：[{"handle":"milk","quantity":2}, ...] */
export function mapSet(p: SfProduct): SetProduct {
  const m = mf(p);
  const v = p.variants.nodes[0];
  // メタフィールドの入力ミス（配列でない・数が整数でない）で、一覧のページごと落とさない。形の合う値だけ使い、合わなければ売らない
  const fixed: SetProduct['fixedFlavors'] = parseBundleFlavors(m.fixed_flavors) ?? undefined;
  const size = Number(m.set_size);
  const sizeOk = Number.isInteger(size) && size > 0;
  const configured = sizeOk && (m.set_type === 'choose' || (m.set_type === 'omakase' && !!fixed && fixed.reduce((s, f) => s + f.quantity, 0) === size));
  if (!configured) console.error(`セット「${p.handle}」のメタフィールド（set_type / set_size / fixed_flavors）を確認してください`);
  return {
    id: p.id,
    variantId: v?.id ?? '',
    handle: p.handle,
    title: p.title,
    type: m.set_type === 'omakase' ? 'omakase' : 'choose',
    size: sizeOk ? size : 6,
    ...(m.sort_order && Number.isFinite(Number(m.sort_order)) ? { sortOrder: Number(m.sort_order) } : {}),
    price: Number(v?.price.amount ?? 0),
    description: p.description,
    tone: (TONES.includes(m.tone as Tone) ? m.tone : 'caramel') as Tone,
    fixedFlavors: fixed,
    // set_type の入れ忘れ・書き間違いは、選べるセットとして売らずに「在庫なし」にして気づけるようにする
    available: !!v?.availableForSale && configured,
    image: p.featuredImage ?? null,
    images: p.images?.nodes ?? [],
    tags: p.tags,
  };
}

export function mapOption(p: SfProduct): OptionProduct {
  const v = p.variants.nodes[0];
  return { id: p.id, variantId: v?.id ?? '', handle: p.handle, title: p.title, price: Number(v?.price.amount ?? 0), taxRate: TAX_RATE_STANDARD };
}

export function mapCart(c: SfCart, flavorTitles: Record<string, string> = {}): Cart {
  const lines: CartLine[] = c.lines.nodes.map((n) => {
    const p = n.merchandise.product;
    const isSet = p.tags.includes('set');
    const set = isSet ? mapSet(p) : undefined;
    let flavors: CartLine['flavors'] = [];
    if (set?.type === 'choose') {
      const raw = n.attributes.find((a) => a.key === LINE_ATTR.bundleFlavors)?.value;
      flavors = (parseBundleFlavors(raw) ?? []).map((f) => ({ ...f, title: Object.hasOwn(flavorTitles, f.handle) ? flavorTitles[f.handle] : f.handle }));
    } else if (set?.fixedFlavors) {
      flavors = set.fixedFlavors.map((f) => ({ ...f, title: Object.hasOwn(flavorTitles, f.handle) ? flavorTitles[f.handle] : f.handle }));
    }
    return {
      id: n.id,
      discount: Math.round((n.discountAllocations ?? []).reduce((s, x) => s + Number(x.discountedAmount.amount), 0)),
      merchandiseId: n.merchandise.id,
      quantity: n.quantity,
      title: p.title,
      kind: isSet ? 'set' : 'option',
      set,
      unitPrice: Number(n.cost.amountPerQuantity.amount),
      // 行の金額は割引前（単価 × 数量）にそろえる。割引はカート全体の discount で持つ
      totalPrice: Number(n.cost.amountPerQuantity.amount) * n.quantity,
      taxRate: isSet ? TAX_RATE_FOOD : TAX_RATE_STANDARD,
      attributes: n.attributes,
      flavors,
    };
  });
  // 小計は割引前（単価 × 数量）。割引は、Shopify が返す「割引の割り当て」の合計で求める
  // （行に割り当てられた分＋カート全体に割り当てられた分。合計金額からの引き算にすると、税や送料が合計に含まれる設定で狂う）。
  // 送料無料のクーポンは商品の割引ではないので、ここには入らない（送料はチェックアウトで確定）。
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const allocated = (list: { discountedAmount: { amount: string } }[] | undefined) => (list ?? []).reduce((s, a) => s + Number(a.discountedAmount.amount), 0);
  const discount = Math.min(subtotal, Math.round(allocated(c.discountAllocations) + c.lines.nodes.reduce((s, n) => s + allocated(n.discountAllocations), 0)));
  return {
    id: c.id,
    lines,
    attributes: Object.fromEntries(c.attributes.map((a) => [a.key, a.value])),
    discountCodes: c.discountCodes,
    totalQuantity: lines.filter((l) => l.kind === 'set').reduce((s, l) => s + l.quantity, 0),
    totalCups: lines.reduce((s, l) => s + (l.set?.size ?? 0) * l.quantity, 0),
    subtotal,
    discount,
    checkoutUrl: c.checkoutUrl,
  };
}
