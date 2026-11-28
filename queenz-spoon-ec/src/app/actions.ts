'use server';

// カート操作（Server Actions）。画面での確認に加えて、ここでも必ずルールを確かめる。

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { commerce } from '@/lib/commerce';
import { CART_ATTR, LINE_ATTR } from '@/lib/attributes';
import { normalizePicks, omakaseAvailable, validatePicks, type Pick } from '@/lib/bundle';
import { validateDeliverySelection } from '@/lib/delivery';
import { giftAttributes, validateGift, type GiftSelection } from '@/lib/gift';
import { SESSION_COOKIE, openSession, getOrder } from '@/lib/customer';
import type { Cart } from '@/lib/types';

const CART_COOKIE = 'qs_cart';

export type ActionResult = { ok: true } | { ok: false, error: string };

async function token() {
  return (await cookies()).get(CART_COOKIE)?.value;
}

async function save(t: string) {
  (await cookies()).set(CART_COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 14 });
  revalidatePath('/', 'layout');
}

export async function getCart(): Promise<Cart | null> {
  try {
    return await commerce().getCart(await token());
  } catch {
    return null;
  }
}

/** 在庫：カート全体で、フレーバーごとに必要な数が在庫を超えていないか */
async function stockError(cart: Cart | null, extra: { handle: string; quantity: number }[] = []): Promise<string | null> {
  const flavors = await commerce().getFlavors();
  const need = new Map<string, number>();
  for (const l of cart?.lines ?? []) for (const f of l.flavors) need.set(f.handle, (need.get(f.handle) ?? 0) + f.quantity * l.quantity);
  for (const e of extra) need.set(e.handle, (need.get(e.handle) ?? 0) + e.quantity);
  for (const [handle, qty] of need) {
    const f = flavors.find((x) => x.handle === handle);
    if (!f || !f.available || f.quantityAvailable < qty) return `「${f?.title ?? handle}」の在庫が足りません（残り${f?.quantityAvailable ?? 0}個）`;
  }
  return null;
}

export async function addSetToCart(input: { handle: string; quantity: number; purpose: 'home' | 'gift'; picks?: Pick[] }): Promise<ActionResult> {
  const c = commerce();
  const set = await c.getSet(input.handle);
  if (!set) return { ok: false, error: '商品が見つかりません' };
  const qty = Math.max(1, Math.min(10, Math.floor(input.quantity || 1)));
  const flavors = await c.getFlavors();
  const attributes: { key: string; value: string }[] = [{ key: LINE_ATTR.purpose, value: input.purpose }];
  let wanted: { handle: string; quantity: number }[];
  if (set.type === 'choose') {
    const picks = normalizePicks(input.picks ?? []);
    const err = validatePicks(set, picks, flavors, qty);
    if (err) return { ok: false, error: err };
    attributes.unshift({ key: LINE_ATTR.bundleFlavors, value: JSON.stringify(picks) });
    wanted = picks.map((p) => ({ handle: p.handle, quantity: p.quantity * qty }));
  } else {
    if (!omakaseAvailable(set, flavors, qty)) return { ok: false, error: 'このセットはただいま在庫が足りません' };
    wanted = (set.fixedFlavors ?? []).map((f) => ({ handle: f.handle, quantity: f.quantity * qty }));
  }
  const current = await getCart();
  const stock = await stockError(current, wanted);
  if (stock) return { ok: false, error: stock };
  const res = await c.addLines(await token(), [{ merchandiseId: set.variantId, quantity: qty, attributes }]);
  let t = res.token;
  if (input.purpose === 'gift' && res.cart.attributes[CART_ATTR.gift] !== 'true') {
    t = (await c.setAttributes(t, giftAttributes({ isGift: true, noshi: 'none', wrapping: 'none' }))).token;
  }
  await save(t);
  return { ok: true };
}

export async function updateLineQuantity(lineId: string, quantity: number): Promise<ActionResult> {
  const t = await token();
  if (!t) return { ok: false, error: 'カートが見つかりません' };
  const cart = await getCart();
  const line = cart?.lines.find((l) => l.id === lineId);
  if (!line) return { ok: false, error: 'カートの商品が見つかりません' };
  const q = Math.max(0, Math.min(10, Math.floor(quantity)));
  if (q > line.quantity) {
    const extra = line.flavors.map((f) => ({ handle: f.handle, quantity: f.quantity * (q - line.quantity) }));
    const stock = await stockError(cart, extra);
    if (stock) return { ok: false, error: stock };
  }
  const res = await commerce().updateLine(t, lineId, q);
  await save(await syncWrapping(res.token, res.cart));
  return { ok: true };
}

export async function removeLine(lineId: string): Promise<ActionResult> {
  const t = await token();
  if (!t) return { ok: false, error: 'カートが見つかりません' };
  const res = await commerce().removeLines(t, [lineId]);
  await save(await syncWrapping(res.token, res.cart));
  return { ok: true };
}

export async function saveDelivery(input: { prefecture: string; date: string; timeSlot: string }): Promise<ActionResult> {
  const t = await token();
  if (!t) return { ok: false, error: 'カートが見つかりません' };
  const err = validateDeliverySelection({ prefecture: input.prefecture, date: input.date || undefined, timeSlot: input.timeSlot || undefined }, new Date());
  if (err) return { ok: false, error: err };
  const res = await commerce().setAttributes(t, {
    [CART_ATTR.deliveryPrefecture]: input.prefecture,
    [CART_ATTR.deliveryDate]: input.date,
    [CART_ATTR.deliveryTime]: input.timeSlot,
  });
  await save(res.token);
  return { ok: true };
}

/** ギフト包装は有料オプション商品（税率10%）。セットの数だけカートに入れる */
async function syncWrapping(t: string, cart: Cart): Promise<string> {
  const c = commerce();
  const option = (await c.getOptions()).find((o) => o.handle === 'gift-wrapping');
  if (!option) return t;
  const want = cart.attributes[CART_ATTR.gift] === 'true' && cart.attributes[CART_ATTR.giftWrapping] === 'standard' ? cart.totalQuantity : 0;
  const line = cart.lines.find((l) => l.merchandiseId === option.variantId);
  if (!line && want > 0) return (await c.addLines(t, [{ merchandiseId: option.variantId, quantity: want }])).token;
  if (line && want === 0) return (await c.removeLines(t, [line.id])).token;
  if (line && line.quantity !== want) return (await c.updateLine(t, line.id, want)).token;
  return t;
}

export async function saveGift(sel: GiftSelection): Promise<ActionResult> {
  const t = await token();
  if (!t) return { ok: false, error: 'カートが見つかりません' };
  const err = validateGift(sel);
  if (err) return { ok: false, error: err };
  const res = await commerce().setAttributes(t, giftAttributes(sel));
  await save(await syncWrapping(res.token, res.cart));
  return { ok: true };
}

export async function applyCoupon(code: string): Promise<ActionResult> {
  const t = await token();
  if (!t) return { ok: false, error: 'カートが見つかりません' };
  const res = await commerce().setDiscountCodes(t, code ? [code] : []);
  await save(res.token);
  if (code && !res.cart.discountCodes.some((d) => d.applicable)) return { ok: false, error: 'このクーポンは使えません' };
  return { ok: true };
}

/** チェックアウトへ：在庫と配送指定をもう一度確かめてから、Shopify のチェックアウト画面へ移る */
export async function checkout(): Promise<ActionResult> {
  const cart = await getCart();
  if (!cart || cart.totalQuantity === 0) return { ok: false, error: 'カートが空です' };
  const stock = await stockError({ ...cart, lines: [] } as Cart, cart.lines.flatMap((l) => l.flavors.map((f) => ({ handle: f.handle, quantity: f.quantity * l.quantity }))));
  if (stock) return { ok: false, error: stock };
  const a = cart.attributes;
  if (!a[CART_ATTR.deliveryPrefecture]) return { ok: false, error: 'お届け先の都道府県を選んでください' };
  const err = validateDeliverySelection({ prefecture: a[CART_ATTR.deliveryPrefecture], date: a[CART_ATTR.deliveryDate] || undefined, timeSlot: a[CART_ATTR.deliveryTime] || undefined }, new Date());
  if (err) return { ok: false, error: err };
  redirect(cart.checkoutUrl);
}

/** 過去の注文からもう一度買う（本人の注文だけ） */
export async function reorder(orderId: string): Promise<ActionResult> {
  const session = openSession((await cookies()).get(SESSION_COOKIE)?.value);
  const order = await getOrder(session, orderId);
  if (!order) return { ok: false, error: '注文が見つかりません' };
  const c = commerce();
  const sets = await c.getSets();
  let added = 0;
  const skipped: string[] = [];
  for (const l of order.lines) {
    const set = sets.find((s) => s.variantId === l.merchandiseId);
    if (!set) continue; // 包装などのオプションは、ギフト指定から付け直す
    const purpose = order.isGift ? 'gift' : 'home';
    const picks = set.type === 'choose' ? l.flavors.map((f) => ({ handle: f.handle, quantity: f.quantity })) : undefined;
    const r = await addSetToCart({ handle: set.handle, quantity: l.quantity, purpose, picks });
    if (r.ok) added++;
    else skipped.push(`${l.title}：${r.error}`);
  }
  if (!added) return { ok: false, error: skipped.join(' / ') || 'もう一度買える商品がありません' };
  if (skipped.length) return { ok: false, error: `一部の商品は入れられませんでした（${skipped.join(' / ')}）` };
  return { ok: true };
}
