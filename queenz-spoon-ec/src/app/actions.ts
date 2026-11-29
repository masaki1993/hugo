'use server';

// カート操作（Server Actions）。画面での確認に加えて、ここでも必ずルールを確かめる。

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { commerce } from '@/lib/commerce';
import { CART_ATTR, LINE_ATTR } from '@/lib/attributes';
import { normalizePicks, omakaseAvailable, validatePicks, type Pick } from '@/lib/bundle';
import { regionOf, validateDeliverySelection } from '@/lib/delivery';
import { tooMany } from '@/lib/request';
import { bookedShipments } from '@/lib/booked';
import shippingConfig from '@content/shipping.json';
import { codeFromPrefecture } from '@/lib/jp-prefectures';
import { giftAttributes, validateGift, type GiftSelection } from '@/lib/gift';
import { SESSION_COOKIE, getOrder, needsRefresh, openSession, refreshSession, sealSession } from '@/lib/customer';
import type { Cart } from '@/lib/types';

const CART_COOKIE = 'qs_cart';

export type ActionResult = { ok: true } | { ok: false, error: string };

// Server Actions は外から直接呼べる。引数の型は信用せず、ここで形を確かめる
const BUSY: ActionResult = { ok: false, error: '操作が続いています。少し時間をおいてお試しください' };
const BAD: ActionResult = { ok: false, error: '入力をご確認ください' };
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const optStr = (v: unknown, max: number): v is string | undefined => v === undefined || str(v, max);
/** カートを変える操作は、同じ接続元から1分に60回まで */
const busy = () => tooMany('cart', 60, 60_000);

async function token() {
  return (await cookies()).get(CART_COOKIE)?.value;
}

/**
 * いま使えるカートの ID。Cookie に ID が残っていても、Shopify 側のカートがなくなっていれば（注文が完了した・期限が切れた）undefined。
 * その ID に書き込もうとすると失敗し続けるので、なくなったカートの Cookie は消して、次の追加で新しいカートを作る
 */
async function liveCart(): Promise<{ t: string; cart: Cart } | null> {
  const t = await token();
  if (!t) return null;
  const cart = await commerce().getCart(t);
  if (cart) return { t, cart };
  (await cookies()).delete(CART_COOKIE);
  return null;
}

async function liveToken(): Promise<string | undefined> {
  return (await liveCart())?.t;
}

async function save(t: string) {
  (await cookies()).set(CART_COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 14 });
  // ここで revalidatePath はしない。カートの操作のたびに全ページの作り置き（キャッシュ）を捨てることになるため。
  // カートのページは毎回サーバーで作り、ヘッダーの点数は /api/cart から読むので、キャッシュを捨てる必要がない
}

/**
 * カートを読む。カートがない（まだ作っていない・期限切れ）ときだけ null。
 * Shopify につながらないときは例外にする（「空のカート」として扱うと、個数の上限や在庫の確認をすり抜けてしまう）
 */
export async function getCart(): Promise<Cart | null> {
  return commerce().getCart(await token());
}

/** 在庫：カート全体で、フレーバーごとに必要な数が在庫を超えていないか */
async function stockError(cart: Cart | null, extra: { handle: string; quantity: number }[] = []): Promise<string | null> {
  const flavors = await commerce().getFlavors({ fresh: true });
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
  if (!input || !str(input.handle, 100) || typeof input.quantity !== 'number' || (input.purpose !== 'home' && input.purpose !== 'gift')) return BAD;
  if (input.picks !== undefined && (!Array.isArray(input.picks) || input.picks.length > 50 || input.picks.some((p) => !p || !str(p.handle, 100) || !Number.isInteger(p.quantity) || p.quantity < 0 || p.quantity > 48))) return BAD;
  if (await busy()) return BUSY;
  const c = commerce();
  const set = await c.getSet(input.handle);
  if (!set) return { ok: false, error: '商品が見つかりません' };
  // 売り切れ・設定に不備のあるセットは、画面を通さない呼び出しでも受け付けない
  if (!set.available) return { ok: false, error: 'このセットはただいま販売していません' };
  const qty = Math.max(1, Math.min(10, Math.floor(input.quantity || 1)));
  const flavors = await c.getFlavors({ fresh: true });
  const attributes: { key: string; value: string }[] = [{ key: LINE_ATTR.purpose, value: input.purpose }];
  let wanted: { handle: string; quantity: number }[];
  if (set.type === 'choose') {
    const picks = normalizePicks(input.picks ?? []);
    const err = validatePicks(set, picks, flavors, qty);
    if (err) return { ok: false, error: err };
    // Cart Transform が構成品に展開できるように、フレーバーのバリアント ID も入れる
    const withIds = picks.map((p) => ({ handle: p.handle, variantId: flavors.find((f) => f.handle === p.handle)!.variantId, quantity: p.quantity }));
    attributes.unshift({ key: LINE_ATTR.bundleFlavors, value: JSON.stringify(withIds) });
    wanted = picks.map((p) => ({ handle: p.handle, quantity: p.quantity * qty }));
  } else {
    if (!omakaseAvailable(set, flavors, qty)) return { ok: false, error: 'このセットはただいま在庫が足りません' };
    wanted = (set.fixedFlavors ?? []).map((f) => ({ handle: f.handle, quantity: f.quantity * qty }));
  }
  const current = await getCart();
  if ((current?.totalCups ?? 0) + set.size * qty > shippingConfig.maxCupsPerOrder) return { ok: false, error: `1回のご注文は${shippingConfig.maxCupsPerOrder}個までです。分けてご注文ください` };
  const stock = await stockError(current, wanted);
  if (stock) return { ok: false, error: stock };
  // カートがなくなっていたら（注文の完了後・期限切れ）、古い ID は使わずに新しいカートを作る
  const res = await c.addLines(current ? await token() : undefined, [{ merchandiseId: set.variantId, quantity: qty, attributes }]);
  let t = res.token;
  if (res.stockWarning) {
    // Shopify 側の在庫で入らなかった（こちらの確認のあとに売れた、など）。カートは Shopify が直した状態のまま保存し、入らなかったことを伝える
    await save(t);
    return { ok: false, error: '在庫が足りないため、ご希望の数をカートに入れられませんでした' };
  }
  if (input.purpose === 'gift' && res.cart.attributes[CART_ATTR.gift] !== 'true') {
    t = (await c.setAttributes(t, giftAttributes({ isGift: true, noshi: 'none', wrapping: 'none' }))).token;
  }
  // ギフト包装の数を、セットの数に合わせ直す
  const after = t === res.token ? res.cart : await c.getCart(t);
  await save(after ? await syncWrapping(t, after) : t);
  return { ok: true };
}

export async function updateLineQuantity(lineId: string, quantity: number): Promise<ActionResult> {
  if (!str(lineId, 300) || typeof quantity !== 'number' || !Number.isFinite(quantity)) return BAD;
  if (await busy()) return BUSY;
  const live = await liveCart();
  if (!live) return { ok: false, error: 'カートが見つかりません。商品をもう一度カートに入れてください' };
  const { t, cart } = live;
  const line = cart.lines.find((l) => l.id === lineId);
  if (!line) return { ok: false, error: 'カートの商品が見つかりません' };
  const q = Math.max(0, Math.min(10, Math.floor(quantity)));
  if (q > line.quantity && (cart?.totalCups ?? 0) + (line.set?.size ?? 0) * (q - line.quantity) > shippingConfig.maxCupsPerOrder) return { ok: false, error: `1回のご注文は${shippingConfig.maxCupsPerOrder}個までです。分けてご注文ください` };
  if (q > line.quantity) {
    const extra = line.flavors.map((f) => ({ handle: f.handle, quantity: f.quantity * (q - line.quantity) }));
    const stock = await stockError(cart, extra);
    if (stock) return { ok: false, error: stock };
  }
  const res = await commerce().updateLine(t, lineId, q);
  if (res.stockWarning) {
    await save(await syncWrapping(res.token, res.cart));
    return { ok: false, error: '在庫が足りないため、数量を変更できませんでした' };
  }
  await save(await syncWrapping(res.token, res.cart));
  return { ok: true };
}

export async function removeLine(lineId: string): Promise<ActionResult> {
  if (!str(lineId, 300)) return BAD;
  if (await busy()) return BUSY;
  const t = await liveToken();
  if (!t) return { ok: false, error: 'カートが見つかりません。商品をもう一度カートに入れてください' };
  const res = await commerce().removeLines(t, [lineId]);
  await save(await syncWrapping(res.token, res.cart));
  return { ok: true };
}

export interface DeliveryInput {
  prefecture: string;
  date: string;
  timeSlot: string;
  postalCode?: string;
}

async function deliveryError(input: DeliveryInput): Promise<string | null> {
  if (!input || !str(input.prefecture, 10) || !str(input.date, 10) || !str(input.timeSlot, 20) || !optStr(input.postalCode, 10)) return '入力をご確認ください';
  if (!input.prefecture) return 'お届け先の都道府県を選んでください';
  // 日付を選ぶ前でも、都道府県は一覧にあるものだけ受け付ける（注文属性に自由な文字を書かせない）
  if (!regionOf(input.prefecture)) return 'お届け先の都道府県が正しくありません';
  if (input.date && !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return 'お届け希望日が正しくありません';
  const postal = (input.postalCode ?? '').trim();
  if (postal && !/^\d{3}-?\d{4}$/.test(postal)) return '郵便番号は7桁の数字で入力してください';
  return validateDeliverySelection(
    { prefecture: input.prefecture, date: input.date || undefined, timeSlot: input.timeSlot || undefined, postalCode: input.postalCode || undefined },
    new Date(),
    undefined,
    await bookedShipments(),
  );
}

function deliveryAttributes(input: DeliveryInput): Record<string, string> {
  return {
    [CART_ATTR.deliveryPrefecture]: input.prefecture,
    [CART_ATTR.deliveryPostalCode]: (input.postalCode ?? '').trim(),
    [CART_ATTR.deliveryDate]: input.date,
    [CART_ATTR.deliveryTime]: input.timeSlot,
  };
}

export async function saveDelivery(input: DeliveryInput): Promise<ActionResult> {
  if (await busy()) return BUSY;
  const t = await liveToken();
  if (!t) return { ok: false, error: 'カートが見つかりません。商品をもう一度カートに入れてください' };
  const err = await deliveryError(input);
  if (err) return { ok: false, error: err };
  const res = await commerce().setAttributes(t, deliveryAttributes(input));
  await save(res.token);
  return { ok: true };
}

/** ギフト包装は有料オプション商品（税率10%）。セットの数だけカートに入れる */
class WrappingUnavailable extends Error {}
const WRAP_ERROR: ActionResult = { ok: false, error: 'ただいまギフト包装を承れません。包装を「なし」にしてお進みいただくか、お問い合わせください' };

async function syncWrappingCart(t: string, cart: Cart): Promise<{ token: string; cart: Cart }> {
  const c = commerce();
  const option = (await c.getOptions()).find((o) => o.handle === 'gift-wrapping');
  const requested = cart.attributes[CART_ATTR.gift] === 'true' && cart.attributes[CART_ATTR.giftWrapping] === 'standard';
  if (!option) {
    // 包装を頼まれているのに、包装の商品が見つからない（未登録・非公開）。無料で通さず、設定の不備として止める
    if (requested) throw new WrappingUnavailable();
    return { token: t, cart };
  }
  const want = cart.attributes[CART_ATTR.gift] === 'true' && cart.attributes[CART_ATTR.giftWrapping] === 'standard' ? cart.totalQuantity : 0;
  const line = cart.lines.find((l) => l.merchandiseId === option.variantId);
  if (!line && want > 0) return c.addLines(t, [{ merchandiseId: option.variantId, quantity: want }]);
  if (line && want === 0) return c.removeLines(t, [line.id]);
  if (line && line.quantity !== want) return c.updateLine(t, line.id, want);
  return { token: t, cart };
}

/** 商品の追加・数量の変更のあとに使う。包装の商品が見つからなくても、その操作自体は止めない（ギフトの保存と購入手続きで止める） */
async function syncWrapping(t: string, cart: Cart): Promise<string> {
  try {
    return (await syncWrappingCart(t, cart)).token;
  } catch (e) {
    if (!(e instanceof WrappingUnavailable)) throw e;
    console.error('ギフト包装の商品（ハンドル gift-wrapping、タグ option）が見つかりません。Shopify の商品と販売チャネルを確認してください');
    return t;
  }
}

export async function saveGift(sel: GiftSelection): Promise<ActionResult> {
  if (await busy()) return BUSY;
  const t = await liveToken();
  if (!t) return { ok: false, error: 'カートが見つかりません。商品をもう一度カートに入れてください' };
  const err = validateGift(sel);
  if (err) return { ok: false, error: err };
  const res = await commerce().setAttributes(t, giftAttributes(sel));
  try {
    await save((await syncWrappingCart(res.token, res.cart)).token);
  } catch (e) {
    if (!(e instanceof WrappingUnavailable)) throw e;
    console.error('ギフト包装の商品（ハンドル gift-wrapping、タグ option）が見つかりません');
    await save(res.token);
    return WRAP_ERROR;
  }
  return { ok: true };
}

export async function applyCoupon(code: string): Promise<ActionResult> {
  if (!str(code, 64) || !/^[\p{L}\p{N}_\-]*$/u.test(code)) return { ok: false, error: 'このクーポンは使えません' };
  // クーポンの総当たりを止める（同じ接続元から10分に10回まで）
  if (await tooMany('coupon', 10, 600_000)) return BUSY;
  const t = await liveToken();
  if (!t) return { ok: false, error: 'カートが見つかりません。商品をもう一度カートに入れてください' };
  const before = (await getCart())?.discountCodes.filter((d) => d.applicable).map((d) => d.code) ?? [];
  const res = await commerce().setDiscountCodes(t, code ? [code] : []);
  if (code && !res.cart.discountCodes.some((d) => d.applicable && d.code.toLowerCase() === code.toLowerCase())) {
    // 使えないコードをカートに残さない（あとで条件を満たして、気づかないうちに適用されるのを防ぐ）。前に効いていたコードに戻す
    await save((await commerce().setDiscountCodes(res.token, before)).token);
    return { ok: false, error: 'このクーポンは使えません' };
  }
  await save(res.token);
  return { ok: true };
}

/**
 * チェックアウトへ：画面に入力されているお届け日時とギフトの指定を保存し（保存ボタンを押し忘れても消えない）、
 * 在庫と配送指定をもう一度確かめてから、Shopify のチェックアウト画面へ移る
 */
export async function checkout(input: { delivery: DeliveryInput; gift: GiftSelection }): Promise<ActionResult> {
  if (!input || !input.delivery || !input.gift) return BAD;
  if (await busy()) return BUSY;
  const live = await liveCart();
  if (!live || live.cart.totalQuantity === 0) return { ok: false, error: 'カートが空です' };
  const { t, cart } = live;
  const dErr = await deliveryError(input.delivery);
  if (dErr) return { ok: false, error: dErr };
  const gErr = validateGift(input.gift);
  if (gErr) return { ok: false, error: gErr };
  // 選べるセットは、フレーバーの数がセットの個数と合っているものだけ手続きに進める（画面を通さずにカートを書き換えた場合の歯止め）
  const broken = cart.lines.find((l) => l.set?.type === 'choose' && l.flavors.reduce((s, f) => s + f.quantity, 0) !== l.set.size);
  if (broken) return { ok: false, error: `「${broken.title}」のフレーバーの指定を読み取れませんでした。お手数ですが、いったん削除して入れ直してください` };
  const stock = await stockError(null, cart.lines.flatMap((l) => l.flavors.map((f) => ({ handle: f.handle, quantity: f.quantity * l.quantity }))));
  if (stock) return { ok: false, error: stock };
  // ここからは、各操作が返すカートを引き継いで使う（操作のたびにカートを読み直さない。Shopify への往復を減らす）
  let cur = await commerce().setAttributes(t, { ...deliveryAttributes(input.delivery), ...giftAttributes(input.gift) });
  try {
    cur = await syncWrappingCart(cur.token, cur.cart);
  } catch (e) {
    if (!(e instanceof WrappingUnavailable)) throw e;
    console.error('ギフト包装の商品（ハンドル gift-wrapping、タグ option）が見つかりません');
    await save(cur.token);
    return WRAP_ERROR;
  }
  // ログインしていれば会員とカートを結び付ける（チェックアウトで住所帳が使え、ログインし直さずに済む）。国は日本に固定
  const jar = await cookies();
  let session = openSession(jar.get(SESSION_COOKIE)?.value, { allowExpired: true });
  if (session && needsRefresh(session)) {
    // ログインから時間がたっていても、ここでトークンを取り直してから渡す
    session = await refreshSession(session);
    if (session) jar.set(SESSION_COOKIE, sealSession(session), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  }
  const before = cur;
  cur = await commerce().setBuyer(cur.token, session?.kind === 'shopify' ? (session.accessToken ?? null) : null).catch((e) => {
    // 結び付けに失敗しても手続きは止めない（ゲストとしてチェックアウトに進む）。原因は残す
    console.error('setBuyer failed', e);
    return before;
  });
  // カートで選んだ都道府県と郵便番号を、チェックアウトの配送先に先に入れておく。失敗しても手続きは止めない（注文後の確認タグで拾う）
  const provinceCode = codeFromPrefecture(input.delivery.prefecture);
  if (provinceCode) {
    const prev = cur;
    cur = await commerce().setDeliveryAddress(cur.token, { provinceCode, zip: input.delivery.postalCode?.trim() || undefined }).catch((e) => {
      console.error('setDeliveryAddress failed', e);
      return prev;
    });
  }
  await save(cur.token);
  redirect(cur.cart.checkoutUrl);
}

/** 過去の注文からもう一度買う（本人の注文だけ） */
export async function reorder(orderId: string): Promise<ActionResult> {
  if (!str(orderId, 300)) return BAD;
  const session = openSession((await cookies()).get(SESSION_COOKIE)?.value);
  const order = await getOrder(session, orderId);
  if (!order) return { ok: false, error: '注文が見つかりません' };
  if (order.recordPending) return { ok: false, error: 'ご注文の内容を確認しています。少し時間をおいてから、もう一度お試しください' };
  const c = commerce();
  const sets = await c.getSets();
  let added = 0;
  const skipped: string[] = [];
  for (const l of order.lines) {
    const set = sets.find((s) => s.variantId === l.merchandiseId);
    if (!set) continue; // 包装などのオプションは、ギフト指定から付け直す
    const purpose = order.isGift ? 'gift' : 'home';
    // 記録はセットの数を掛けた合計なので、1セットぶんに戻す
    const picks = set.type === 'choose' ? l.flavors.map((f) => ({ handle: f.handle, quantity: Math.round(f.quantity / Math.max(1, l.quantity)) })) : undefined;
    const r = await addSetToCart({ handle: set.handle, quantity: l.quantity, purpose, picks });
    if (r.ok) added++;
    else skipped.push(`${l.title}：${r.error}`);
  }
  if (!added) return { ok: false, error: skipped.join(' / ') || 'もう一度買える商品がありません' };
  if (skipped.length) return { ok: false, error: `一部の商品は入れられませんでした（${skipped.join(' / ')}）` };
  return { ok: true };
}
