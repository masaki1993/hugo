'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Cart } from '@/lib/types';
import { applyCoupon, checkout, removeLine, saveDelivery, saveGift, updateLineQuantity, type ActionResult } from '@/app/actions';
import { CART_ATTR } from '@/lib/attributes';
import { PREFECTURES, deliveryDateOptions, deliveryRules, isExcludedPostalCode, reconcileDeliveryDate } from '@/lib/delivery';
import { estimateShipping } from '@/lib/shipping';
import { giftOptions, readGift } from '@/lib/gift';
import { splitProportional, taxBreakdown, yen } from '@/lib/money';
import { notifyCartChanged } from './HeaderLive';

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = (fn: () => Promise<ActionResult | void>, okMessage?: string) => {
    setError(null);
    setDone(null);
    start(async () => {
      try {
        const r = await fn();
        notifyCartChanged();
        // カートのページを読み直す（サーバー側では、ほかのページのキャッシュを捨てない）
        router.refresh();
        if (r && !r.ok) setError(r.error);
        else if (okMessage) setDone(okMessage);
      } catch (e) {
        // チェックアウトへ移るとき（redirect）は Next.js が処理する。それ以外は、つながらなかったことを伝える
        if (e && typeof e === 'object' && 'digest' in e && String((e as { digest: unknown }).digest).startsWith('NEXT_REDIRECT')) throw e;
        setError('ただいま操作できません。時間をおいて、もう一度お試しください');
      }
    });
  };
  return { pending, error, done, run };
}

export function CartView({ cart, booked, now, wrapPrice: wrapUnit }: { cart: Cart; booked: Record<string, number>; /** サーバーの時刻（端末の時計がずれていても、選べる日がサーバーの判定と合うように） */ now: number; /** ギフト包装の1セットあたりの料金（Shopify の商品の価格。見つからなければ null） */ wrapPrice: number | null }) {
  const a = cart.attributes;
  const lines = useAction();
  const delivery = useAction();
  const gift = useAction();
  const coupon = useAction();
  const pay = useAction();

  const [prefecture, setPrefecture] = useState(a[CART_ATTR.deliveryPrefecture] ?? '');
  const [pickedDate, setDate] = useState(a[CART_ATTR.deliveryDate] ?? '');
  const [slot, setSlot] = useState(a[CART_ATTR.deliveryTime] ?? '');
  const [postal, setPostal] = useState(a[CART_ATTR.deliveryPostalCode] ?? '');
  const dateOptions = useMemo(() => (prefecture ? deliveryDateOptions(new Date(now), prefecture, undefined, booked) : []), [prefecture, booked, now]);
  // 前に保存した日が、もう選べなくなっていることがある（日がたった、休業日になった、など）。そのときは「指定なし」に戻して知らせる
  const { date, expired: dateExpired } = reconcileDeliveryDate(pickedDate, dateOptions);
  const g0 = readGift(a);
  const [g, setG] = useState(g0);
  const [code, setCode] = useState(cart.discountCodes[0]?.code ?? '');

  const shippingFee = prefecture ? estimateShipping(prefecture, cart.totalCups, cart.subtotal) : null;
  // ギフト包装は、保存（または購入手続き）のときにカートへ入る。画面で選んだだけの状態でも、合計と税の内訳には入れて見せる
  // （手続きに進んだあとで金額が増えた、とならないように）
  const wrapPrice = wrapUnit ?? 0;
  const wrapInCart = cart.lines.filter((l) => l.kind === 'option').reduce((sum, l) => sum + l.totalPrice, 0);
  const wrapWanted = g.isGift && g.wrapping === 'standard' ? wrapPrice * cart.totalQuantity : 0;
  const wrapPending = wrapWanted - wrapInCart;
  const total = cart.subtotal + wrapPending - cart.discount + (shippingFee ?? 0);
  // 税率ごとの内訳：行ごとの割引は、Shopify が割り当てたその行から引く。残り（カート全体の割引）は、セットの行に金額の比で割り当てる
  // （端数は最後の行に寄せ、合計が割引額と必ず同じになるようにする）
  const setLines = cart.lines.filter((l) => l.kind === 'set');
  const lineDiscounts = cart.lines.reduce((s, l) => s + (l.discount ?? 0), 0);
  const shares = splitProportional(Math.max(0, cart.discount - lineDiscounts), setLines.map((l) => l.totalPrice - (l.discount ?? 0)));
  const taxes = taxBreakdown([
    ...cart.lines.map((l) => ({ amount: l.totalPrice - (l.discount ?? 0) - (l.kind === 'set' ? shares[setLines.indexOf(l)] : 0), rate: l.taxRate })),
    ...(wrapPending ? [{ amount: wrapPending, rate: 0.1 }] : []),
    ...(shippingFee ? [{ amount: shippingFee, rate: 0.1 }] : []),
  ]);
  const savedDelivery = a[CART_ATTR.deliveryPrefecture] === prefecture && (a[CART_ATTR.deliveryDate] ?? '') === date && (a[CART_ATTR.deliveryTime] ?? '') === slot && !!prefecture;
  const postalBlocked = postal.length >= 7 && isExcludedPostalCode(postal);

  return (
    <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-10">
        <section aria-labelledby="lines-title">
          <h2 id="lines-title" className="sr-only">カートの商品</h2>
          <ul className="divide-y divide-line border-y border-line" role="list">
            {cart.lines.map((l) => (
              <li key={l.id} className="py-5" data-testid="cart-line">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">{l.title}</p>
                    {l.kind === 'set' && (
                      <p className="note">{yen(l.unitPrice)}（税込8%）</p>
                    )}
                    {l.kind === 'option' && <p className="note">{yen(l.unitPrice)}（税込10%）・ギフト包装の数はセットの数に合わせています</p>}
                    {l.flavors.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-1.5 text-xs" aria-label="中身">
                        {l.flavors.map((f) => <li key={f.handle} className="tag">{f.title} × {f.quantity}</li>)}
                      </ul>
                    )}
                  </div>
                  <p className="font-bold">{yen(l.totalPrice)}</p>
                </div>
                {l.kind === 'set' && (
                  <div className="mt-3 flex items-center gap-3">
                    <label className="note" htmlFor={`q-${l.id}`}>数量</label>
                    <select id={`q-${l.id}`} key={`${l.quantity}-${lines.error ?? ''}`} className="input !min-h-10 !w-20 !py-1" defaultValue={l.quantity} disabled={lines.pending} onChange={(e) => lines.run(() => updateLineQuantity(l.id, Number(e.target.value)))}>
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
                    </select>
                    <button type="button" className="text-sm text-rose underline" disabled={lines.pending} onClick={() => lines.run(() => removeLine(l.id))}>削除</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {lines.error && <p role="alert" className="mt-2 text-sm font-bold text-error">{lines.error}</p>}
          <p className="mt-3 text-sm"><Link href="/collections/all">買い物を続ける</Link></p>
        </section>

        <section aria-labelledby="delivery-title" className="space-y-4">
          <h2 id="delivery-title" className="text-xl">お届け先と日時</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field">
              <label htmlFor="pref">お届け先の都道府県</label>
              <select id="pref" className="input" value={prefecture} onChange={(e) => { setPrefecture(e.target.value); setDate(''); }}>
                <option value="">選んでください</option>
                {PREFECTURES.map((p) => <option key={p.name}>{p.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="postal">郵便番号（任意・お届け可否の確認）</label>
              <input id="postal" className="input" inputMode="numeric" autoComplete="postal-code" placeholder="例：810-0001" value={postal} onChange={(e) => setPostal(e.target.value)} aria-describedby="postal-note" />
              <p id="postal-note" className={`text-xs ${postalBlocked ? 'font-bold text-error' : 'note'}`} aria-live="polite">{postalBlocked ? '申し訳ありません。この地域へは冷凍便でお届けできません。' : '離島など一部の地域へはお届けできません。'}</p>
            </div>
            <div className="field">
              <label htmlFor="date">お届け希望日</label>
              <select id="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} disabled={!prefecture}>
                <option value="">指定なし（いちばん早い日）</option>
                {dateOptions.map((o) => <option key={o.date} value={o.date}>{o.label}</option>)}
              </select>
              {dateExpired && <p role="status" className="text-xs font-bold text-rose-deep" data-testid="date-expired">前に選んだお届け日は選べなくなりました。もう一度お選びください。</p>}
              {prefecture && dateOptions[0] && <p className="note">いちばん早いお届け：{dateOptions[0].label}</p>}
            </div>
            <div className="field">
              <label htmlFor="slot">時間帯</label>
              <select id="slot" className="input" value={slot} onChange={(e) => setSlot(e.target.value)}>
                <option value="">指定なし</option>
                {deliveryRules.timeSlots.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-ghost btn-sm" disabled={!prefecture || delivery.pending || postalBlocked} onClick={() => delivery.run(() => saveDelivery({ prefecture, date, timeSlot: slot, postalCode: postal }), 'お届け日時を保存しました')}>
              {savedDelivery ? '保存済み' : 'お届け日時を保存'}
            </button>
            <span role="status" className="text-sm text-ok">{delivery.done}</span>
          </div>
          {delivery.error && <p role="alert" className="text-sm font-bold text-error">{delivery.error}</p>}
          <p className="note">チェックアウトで入力するお届け先も、ここで選んだ都道府県にしてください。日時を選ばない場合は、いちばん早い日にお届けします。</p>
        </section>

        <section aria-labelledby="gift-title" className="space-y-4">
          <h2 id="gift-title" className="text-xl">ギフトの指定</h2>
          <label className="flex items-center gap-3">
            <input type="checkbox" className="h-5 w-5 accent-rose" checked={g.isGift} onChange={(e) => setG({ ...g, isGift: e.target.checked })} />
            <span>ギフトとして贈る（金額のわかる明細は同梱しません）</span>
          </label>
          {g.isGift && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="field">
                <label htmlFor="noshi">熨斗</label>
                <select id="noshi" className="input" value={g.noshi} onChange={(e) => setG({ ...g, noshi: e.target.value, noshiName: e.target.value === 'none' ? '' : g.noshiName })}>
                  {giftOptions.noshi.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="noshiName">名入れ（任意・{giftOptions.noshiNameMaxLength}文字まで）</label>
                <input id="noshiName" className="input" maxLength={giftOptions.noshiNameMaxLength} value={g.noshiName} onChange={(e) => setG({ ...g, noshiName: e.target.value })} disabled={g.noshi === 'none'} />
              </div>
              <div className="field">
                <label htmlFor="wrapping">包装</label>
                <select id="wrapping" className="input" value={g.wrapping} onChange={(e) => setG({ ...g, wrapping: e.target.value })}>
                  {giftOptions.wrapping.map((w) => <option key={w.id} value={w.id}>{w.label}{w.id === 'standard' && wrapUnit ? `（1セット ${yen(wrapUnit)}）` : ''}</option>)}
                </select>
              </div>
              <div className="field sm:col-span-2">
                <label htmlFor="message">メッセージカード（任意・{giftOptions.messageMaxLength}文字まで）</label>
                <textarea id="message" className="input min-h-28" maxLength={giftOptions.messageMaxLength} value={g.message} onChange={(e) => setG({ ...g, message: e.target.value })} aria-describedby="msg-count" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {giftOptions.messageTemplates.map((t, i) => (
                      <button key={i} type="button" className="tag hover:bg-rose-soft" onClick={() => setG({ ...g, message: t })}>文例{i + 1}</button>
                    ))}
                  </div>
                  <span id="msg-count" className="note">{(g.message ?? '').length}／{giftOptions.messageMaxLength}</span>
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-ghost btn-sm" disabled={gift.pending} onClick={() => gift.run(() => saveGift(g), 'ギフトの指定を保存しました')}>ギフトの指定を保存</button>
            <span role="status" className="text-sm text-ok">{gift.done}</span>
          </div>
          {gift.error && <p role="alert" className="text-sm font-bold text-error">{gift.error}</p>}
          <p className="note">ご注文者と異なるお届け先は、チェックアウトで入力できます。</p>
        </section>
      </div>

      <aside aria-labelledby="summary-title" className="lg:sticky lg:top-24 lg:self-start">
        <div className="card space-y-4 p-5">
          <h2 id="summary-title" className="text-xl">ご注文金額</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt>商品小計</dt><dd data-testid="subtotal">{yen(cart.subtotal - wrapInCart)}</dd></div>
            {wrapInCart > 0 && wrapPending === 0 && <div className="flex justify-between" data-testid="wrap-line"><dt>ギフト包装</dt><dd>{yen(wrapInCart)}</dd></div>}
            {wrapPending !== 0 && <div className="flex justify-between" data-testid="wrap-pending"><dt>ギフト包装（{wrapWanted > 0 ? '手続きのときに追加・変更' : '手続きのときに外します'}）</dt><dd>{yen(wrapWanted)}</dd></div>}
            {cart.discount > 0 && <div className="flex justify-between text-rose"><dt>クーポン割引</dt><dd>−{yen(cart.discount)}</dd></div>}
            <div className="flex justify-between">
              <dt>送料（冷凍便）</dt>
              <dd data-testid="shipping">{shippingFee === null ? <span className="note">都道府県を選ぶと表示</span> : yen(shippingFee)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-base font-bold"><dt>合計（目安）</dt><dd data-testid="total">{yen(total)}</dd></div>
          </dl>
          <div className="note space-y-0.5" aria-label="消費税の内訳">
            {taxes.map((t) => <p key={t.rate}>{Math.round(t.rate * 100)}%対象 {yen(t.base)}（うち消費税 {yen(t.tax)}）</p>)}
          </div>
          <div className="field">
            <label htmlFor="coupon">クーポンコード</label>
            <div className="flex gap-2">
              <input id="coupon" className="input" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
              <button type="button" className="btn btn-ghost btn-sm shrink-0" disabled={coupon.pending} onClick={() => coupon.run(() => applyCoupon(code), code ? 'クーポンを使いました' : 'クーポンを外しました')}>適用</button>
            </div>
            {coupon.error && <p role="alert" className="text-sm font-bold text-error">{coupon.error}</p>}
            <span role="status" className="text-sm text-ok">{coupon.done}</span>
          </div>
          {pay.error && <p role="alert" className="text-sm font-bold text-error">{pay.error}</p>}
          <button type="button" className="btn w-full" disabled={pay.pending || !prefecture || postalBlocked} onClick={() => pay.run(() => checkout({ delivery: { prefecture, date, timeSlot: slot, postalCode: postal }, gift: g }))}>
            {pay.pending ? '移動しています…' : 'ご購入手続きへ'}
          </button>
          {!prefecture && <p className="note text-center">お届け先の都道府県を選ぶと、手続きに進めます</p>}
          <p className="note text-center">入力中のお届け日時とギフトの指定は、このボタンで保存されます。</p>
          <p className="note">お支払い（クレジットカード・Apple Pay・Google Pay・Shop Pay）は、次の Shopify の画面で行います。送料は最終的にチェックアウトで確定します。</p>
          <p className="rounded-md bg-rose-soft p-3 text-sm text-rose-deep">冷凍便でお届けします。届いたら、すぐに冷凍庫へ入れてください。</p>
        </div>
      </aside>
    </div>
  );
}
