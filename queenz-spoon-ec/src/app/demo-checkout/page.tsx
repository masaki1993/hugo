import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { decodeDemoCart } from '@/lib/commerce/demo';
import { isDemo } from '@/lib/commerce';
import { CART_ATTR } from '@/lib/attributes';
import { formatJaDate, deliveryRules } from '@/lib/delivery';
import { yen } from '@/lib/money';

export const metadata: Metadata = { title: 'チェックアウト（デモ）', robots: { index: false } };

/** デモモードで Shopify のチェックアウト画面の代わりに出す確認画面。注文は確定しない */
export default async function DemoCheckout({ searchParams }: { searchParams: Promise<{ cart?: string }> }) {
  if (!isDemo()) notFound();
  const cart = decodeDemoCart((await searchParams).cart);
  if (!cart) notFound();
  const a = cart.attributes;
  const slot = deliveryRules.timeSlots.find((t) => t.id === a[CART_ATTR.deliveryTime])?.label;
  return (
    <div className="wrap max-w-2xl py-12">
      <p className="tag tag-rose">デモ</p>
      <h1 className="mt-2 text-2xl">ここから Shopify のチェックアウトに移ります</h1>
      <p className="mt-3 text-sm leading-loose">本番では、この画面の代わりに Shopify のチェックアウト（お届け先・お支払い）が開きます。カートで選んだ内容は、次の「注文属性」として注文に引き継がれます。</p>
      <h2 className="mt-8 text-lg">商品</h2>
      <ul className="mt-2 divide-y divide-line border-y border-line text-sm" data-testid="checkout-lines">
        {cart.lines.map((l) => (
          <li key={l.id} className="py-3">
            <p className="flex justify-between"><span>{l.title} × {l.quantity}</span><span>{yen(l.totalPrice)}</span></p>
            {l.flavors.length > 0 && <p className="note">{l.flavors.map((f) => `${f.title}×${f.quantity}`).join('、')}</p>}
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-lg">注文属性（Shopify に渡す値）</h2>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm" data-testid="checkout-attributes">
        {Object.entries(a).map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-mono text-ink-soft">{k}</dt>
            <dd data-key={k}>{v || '—'}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-6 text-sm">
        お届け：{a[CART_ATTR.deliveryPrefecture] ?? '—'}・{a[CART_ATTR.deliveryDate] ? formatJaDate(a[CART_ATTR.deliveryDate]) : '指定なし'}・{slot ?? '時間帯指定なし'}
      </p>
      {a[CART_ATTR.gift] === 'true' && <p className="mt-1 text-sm">ギフト：金額のわかる明細は同梱しません（hide_prices=true）</p>}
      <p className="mt-10"><Link href="/cart" className="btn btn-ghost">カートに戻る</Link></p>
    </div>
  );
}
