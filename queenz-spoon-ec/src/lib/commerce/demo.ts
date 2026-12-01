// デモモード：Shopify につながず、content/catalog.json の商品で動く。
// カートの中身は Cookie に入れる（Base64 の JSON）。チェックアウトは /demo-checkout が代わりを務める。

import catalog from '@content/catalog.json';
import type { Attribute, Cart, CartLine, Flavor, OptionProduct, SetProduct } from '../types';
import { LINE_ATTR } from '../attributes';
import { TAX_RATE_FOOD } from '../money';
import type { CartResult, CommerceAdapter, LineInput } from './types';

interface DemoState {
  id: string;
  lines: { id: string; merchandiseId: string; quantity: number; attributes: Attribute[] }[];
  attributes: Record<string, string>;
  discountCodes: string[];
}

/** デモ用の割引コード（Shopify ではディスカウント機能で作る） */
const DEMO_DISCOUNTS: Record<string, { rate: number; minSubtotal: number }> = {
  WELCOME10: { rate: 0.1, minSubtotal: 0 },
};

export function demoFlavors(): Flavor[] {
  return catalog.flavors.map((f) => ({
    ...f,
    tone: f.tone as Flavor['tone'],
    available: f.quantityAvailable > 0,
    image: null,
  }));
}

export function demoSets(): SetProduct[] {
  const flavors = demoFlavors();
  return catalog.sets.map((s) => {
    const set: SetProduct = {
      id: s.id,
      variantId: s.variantId,
      handle: s.handle,
      title: s.title,
      type: s.type as SetProduct['type'],
      size: s.size,
      price: s.price,
      description: s.description,
      tone: s.tone as SetProduct['tone'],
      fixedFlavors: (s as { fixedFlavors?: { handle: string; quantity: number }[] }).fixedFlavors,
      available: true,
      image: null,
      images: [],
      tags: (s as { tags?: string[] }).tags ?? [],
    };
    if (set.type === 'omakase') {
      set.available = (set.fixedFlavors ?? []).every((ff) => (flavors.find((f) => f.handle === ff.handle)?.quantityAvailable ?? 0) >= ff.quantity);
    } else {
      set.available = flavors.reduce((s, f) => s + f.quantityAvailable, 0) >= set.size;
    }
    return set;
  });
}

export function demoOptions(): OptionProduct[] {
  return catalog.options.map((o) => ({ ...o }));
}

function encode(state: DemoState): string {
  return Buffer.from(JSON.stringify(state), 'utf8').toString('base64url');
}

function decode(token: string | undefined): DemoState | null {
  if (!token) return null;
  try {
    const s = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as DemoState;
    if (!s || !Array.isArray(s.lines)) return null;
    return s;
  } catch {
    return null;
  }
}

function newState(): DemoState {
  return { id: `demo-${Date.now().toString(36)}`, lines: [], attributes: {}, discountCodes: [] };
}

function parseFlavors(attrs: Attribute[]): { handle: string; quantity: number }[] {
  const raw = attrs.find((a) => a.key === LINE_ATTR.bundleFlavors)?.value;
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    // 書き換えられた値でも落ちないように、形の合うものだけ使う
    if (!Array.isArray(v)) return [];
    return v.filter((x): x is { handle: string; quantity: number } => !!x && typeof x.handle === 'string' && Number.isInteger(x.quantity) && x.quantity > 0).map((x) => ({ handle: x.handle, quantity: x.quantity }));
  } catch {
    return [];
  }
}

export function buildDemoCart(state: DemoState): Cart {
  const sets = demoSets();
  const options = demoOptions();
  const flavors = demoFlavors();
  const title = (h: string) => flavors.find((f) => f.handle === h)?.title ?? h;
  const lines: CartLine[] = [];
  for (const l of state.lines) {
    const set = sets.find((s) => s.variantId === l.merchandiseId);
    const opt = options.find((o) => o.variantId === l.merchandiseId);
    if (set) {
      const picked = set.type === 'choose' ? parseFlavors(l.attributes) : (set.fixedFlavors ?? []);
      lines.push({
        id: l.id, merchandiseId: l.merchandiseId, quantity: l.quantity, title: set.title, kind: 'set', set,
        unitPrice: set.price, totalPrice: set.price * l.quantity, taxRate: TAX_RATE_FOOD, attributes: l.attributes,
        flavors: picked.map((p) => ({ handle: p.handle, title: title(p.handle), quantity: p.quantity })),
      });
    } else if (opt) {
      lines.push({
        id: l.id, merchandiseId: l.merchandiseId, quantity: l.quantity, title: opt.title, kind: 'option',
        unitPrice: opt.price, totalPrice: opt.price * l.quantity, taxRate: opt.taxRate, attributes: l.attributes, flavors: [],
      });
    }
  }
  const subtotal = lines.reduce((s, l) => s + l.totalPrice, 0);
  const foodSubtotal = lines.filter((l) => l.kind === 'set').reduce((s, l) => s + l.totalPrice, 0);
  const discountCodes = state.discountCodes.map((code) => {
    const d = DEMO_DISCOUNTS[code.toUpperCase()];
    return { code, applicable: !!d && subtotal >= d.minSubtotal };
  });
  const discount = discountCodes
    .filter((d) => d.applicable)
    .reduce((s, d) => s + Math.floor(foodSubtotal * DEMO_DISCOUNTS[d.code.toUpperCase()].rate), 0);
  return {
    id: state.id,
    lines,
    attributes: state.attributes,
    discountCodes,
    totalQuantity: lines.filter((l) => l.kind === 'set').reduce((s, l) => s + l.quantity, 0),
    totalCups: lines.reduce((s, l) => s + (l.set?.size ?? 0) * l.quantity, 0),
    subtotal,
    discount,
    checkoutUrl: `/demo-checkout?cart=${encodeURIComponent(encode(state))}`,
  };
}

function result(state: DemoState): CartResult {
  return { token: encode(state), cart: buildDemoCart(state) };
}

function sameAttrs(a: Attribute[], b: Attribute[]): boolean {
  const k = (x: Attribute[]) => JSON.stringify([...x].sort((p, q) => p.key.localeCompare(q.key)));
  return k(a) === k(b);
}

export const demoAdapter: CommerceAdapter = {
  mode: 'demo',
  async getFlavors() {
    return demoFlavors();
  },
  async getSets() {
    return demoSets();
  },
  async getSet(handle) {
    return demoSets().find((s) => s.handle === handle) ?? null;
  },
  async getOptions() {
    return demoOptions();
  },
  async getCart(token) {
    const s = decode(token);
    return s ? buildDemoCart(s) : null;
  },
  async addLines(token, lines: LineInput[]) {
    const s = decode(token) ?? newState();
    for (const l of lines) {
      const attrs = l.attributes ?? [];
      // Shopify と同じく、商品と行属性が同じなら数量を足す
      const same = s.lines.find((x) => x.merchandiseId === l.merchandiseId && sameAttrs(x.attributes, attrs));
      if (same) same.quantity += l.quantity;
      else s.lines.push({ id: `line-${s.lines.length + 1}-${Math.random().toString(36).slice(2, 7)}`, merchandiseId: l.merchandiseId, quantity: l.quantity, attributes: attrs });
    }
    return result(s);
  },
  async updateLine(token, lineId, quantity) {
    const s = decode(token) ?? newState();
    s.lines = s.lines.map((l) => (l.id === lineId ? { ...l, quantity } : l)).filter((l) => l.quantity > 0);
    return result(s);
  },
  async removeLines(token, lineIds) {
    const s = decode(token) ?? newState();
    s.lines = s.lines.filter((l) => !lineIds.includes(l.id));
    return result(s);
  },
  async setAttributes(token, attrs) {
    const s = decode(token) ?? newState();
    s.attributes = Object.fromEntries(Object.entries({ ...s.attributes, ...attrs }).filter(([, v]) => v !== ''));
    return result(s);
  },
  async setBuyer(token) {
    return result(decode(token) ?? newState());
  },
  async setDeliveryAddress(token) {
    return result(decode(token) ?? newState());
  },
  async setDiscountCodes(token, codes) {
    const s = decode(token) ?? newState();
    s.discountCodes = codes.map((c) => c.trim()).filter(Boolean);
    return result(s);
  },
};

export function decodeDemoCart(token: string | undefined) {
  const s = decode(token);
  return s ? buildDemoCart(s) : null;
}
