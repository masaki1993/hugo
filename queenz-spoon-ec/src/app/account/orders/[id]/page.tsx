import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { SESSION_COOKIE, getOrder, openSession, shopifyAccountUrl } from '@/lib/customer';
import { formatJaDate, deliveryRules } from '@/lib/delivery';
import { yen } from '@/lib/money';
import { ReorderButton } from '@/components/ReorderButton';

export const metadata: Metadata = { title: '注文の詳細', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = openSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect('/account');
  // 本人の注文の中からだけ探す。他の人の注文番号を入れても見つからない
  const order = /^\d+$/.test(id) ? await getOrder(session, id) : null;
  if (!order) notFound();
  const slot = deliveryRules.timeSlots.find((t) => t.id === order.deliveryTime)?.label;
  return (
    <div className="wrap max-w-3xl py-12">
      <nav aria-label="パンくず" className="note mb-4"><Link href="/account">マイページ</Link> ／ {order.name}</nav>
      <h1 className="text-3xl">ご注文 {order.name}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        <span className="tag">{order.financialStatus}</span>
        <span className="tag">{order.fulfillmentStatus}</span>
        {order.isGift && <span className="tag tag-rose">ギフト</span>}
      </div>
      <dl className="mt-6 grid grid-cols-[8em_1fr] gap-y-1 text-sm">
        <dt className="text-ink-soft">ご注文日</dt><dd>{new Date(order.processedAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</dd>
        {order.shippingAddress && <><dt className="text-ink-soft">お届け先</dt><dd>{order.shippingAddress}</dd></>}
        <dt className="text-ink-soft">お届け日時</dt><dd>{order.deliveryDate ? formatJaDate(order.deliveryDate) : '指定なし'}・{slot ?? '時間帯指定なし'}</dd>
        {order.trackingNumbers.length > 0 && <><dt className="text-ink-soft">追跡番号</dt><dd>{order.trackingNumbers.join('、')}</dd></>}
        <dt className="text-ink-soft">合計</dt><dd>{yen(order.total)}</dd>
      </dl>
      <h2 className="mt-10 text-xl">お届けした内容</h2>
      <ul className="mt-3 space-y-3" role="list" data-testid="order-lines">
        {order.lines.map((l, i) => (
          <li key={i} className="card p-4">
            <p className="font-bold">{l.title} × {l.quantity}</p>
            {l.flavors.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5 text-xs" aria-label="発送したフレーバー">
                {l.flavors.map((f) => <li key={f.handle} className="tag">{f.title} × {f.quantity}</li>)}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-8"><ReorderButton orderId={order.id} /></div>
      <p className="note mt-6">領収書（インボイス対応）は、{shopifyAccountUrl() ? <a href={shopifyAccountUrl()!}>アカウント画面</a> : 'Shopify のアカウント画面'}から発行できます。</p>
    </div>
  );
}
