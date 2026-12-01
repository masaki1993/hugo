import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, accountMode, getCustomer, getOrdersPage, openSession, shopifyAccountUrl } from '@/lib/customer';
import { yen } from '@/lib/money';

export const metadata: Metadata = { title: 'マイページ', robots: { index: false } };
export const dynamic = 'force-dynamic';

function orderPath(id: string) {
  return `/account/orders/${id.split('/').pop()}`;
}

export default async function Account({ searchParams }: { searchParams: Promise<{ after?: string; error?: string }> }) {
  const { after, error } = await searchParams;
  const session = openSession((await cookies()).get(SESSION_COOKIE)?.value);
  // 「ログインしていない」と「Shopify から読めなかった」を分ける（障害のときにログイン画面を出さない）
  let customer: Awaited<ReturnType<typeof getCustomer>> = null;
  let orders: Awaited<ReturnType<typeof getOrdersPage>>['orders'] = [];
  let next: string | null = null;
  let failed = false;
  try {
    customer = await getCustomer(session);
    if (customer) ({ orders, next } = await getOrdersPage(session, typeof after === 'string' && after.length < 500 ? after : undefined));
  } catch (e) {
    console.error('account load failed', e);
    failed = true;
  }
  if (failed) {
    return (
      <div className="wrap max-w-md py-12">
        <h1 className="text-3xl">マイページ</h1>
        <p role="alert" className="mt-6 rounded-md bg-rose-soft p-4 text-sm text-rose-deep">ただいま会員情報を読み込めません。時間をおいて、もう一度お試しください。</p>
        <p className="note mt-4">ログインしなくても、ご購入いただけます。</p>
      </div>
    );
  }
  if (!customer) {
    return (
      <div className="wrap max-w-md py-12">
        <h1 className="text-3xl">マイページ</h1>
        {error === 'login' && <p role="alert" className="mt-4 rounded-md bg-rose-soft p-4 text-sm text-rose-deep">ログインできませんでした。時間をおいて、もう一度お試しください。</p>}
        <p className="mt-4 text-sm leading-loose">ログインすると、注文履歴（届いたフレーバー）の確認や、同じ内容での再注文ができます。メールアドレスに届くワンタイムコードでログインします。</p>
        {accountMode() === 'unavailable' ? (
          <p className="mt-6 rounded-md bg-rose-soft p-4 text-sm text-rose-deep">会員ログインは準備中です。</p>
        ) : (
          <p className="mt-6"><a href="/account/login" className="btn w-full">ログイン・会員登録</a></p>
        )}
        <p className="note mt-4">会員にならなくても、ご購入いただけます。</p>
      </div>
    );
  }
  return (
    <div className="wrap max-w-3xl py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl">マイページ</h1>
        <form action="/account/logout" method="post"><button className="text-sm underline">ログアウト</button></form>
      </div>
      <p className="mt-2">{customer.lastName} {customer.firstName} 様</p>

      <section className="mt-10" aria-labelledby="orders-title">
        <h2 id="orders-title" className="text-xl">注文履歴</h2>
        {orders.length === 0 ? (
          <p className="mt-3 text-sm">まだご注文はありません。</p>
        ) : (
          <ul className="mt-4 space-y-3" role="list">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={orderPath(o.id)} prefetch={false} className="card block p-4 no-underline hover:border-rose" data-testid="order-row">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{o.name}</span>
                    <span className="note">{new Date(o.processedAt).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' })}</span>
                  </div>
                  <p className="mt-1 text-sm">{(o.lines.some((l) => l.flavors.length) ? o.lines.filter((l) => l.flavors.length) : o.lines).map((l) => l.title).join('、')}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="tag">{o.fulfillmentStatus}</span>
                    {o.isGift && <span className="tag tag-rose">ギフト</span>}
                    <span className="tag">{yen(o.total)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {next && <p className="mt-4 text-center"><Link href={`/account?after=${encodeURIComponent(next)}`} className="btn btn-ghost btn-sm">前の注文を見る</Link></p>}
        {after && <p className="mt-2 text-center text-sm"><Link href="/account">最新の注文に戻る</Link></p>}
      </section>

      <section className="mt-10" aria-labelledby="profile-title">
        <h2 id="profile-title" className="text-xl">会員情報</h2>
        <dl className="mt-3 grid grid-cols-[7em_1fr] gap-y-1 text-sm">
          <dt className="text-ink-soft">メール</dt><dd>{customer.email}</dd>
          {customer.phone && <><dt className="text-ink-soft">電話番号</dt><dd>{customer.phone}</dd></>}
        </dl>
        <h3 className="mt-6 text-lg">お届け先（住所帳）</h3>
        <ul className="mt-2 space-y-2 text-sm" role="list">
          {customer.addresses.map((a) => (
            <li key={a.id} className="card p-3">{a.formatted}{a.isDefault && <span className="tag ml-2">いつもの住所</span>}</li>
          ))}
        </ul>
        {shopifyAccountUrl() ? (
          <p className="mt-4"><a href={shopifyAccountUrl()!} className="btn btn-ghost btn-sm">住所帳・お支払い方法・領収書（アカウント画面）</a></p>
        ) : (
          <p className="note mt-3">会員情報・住所帳の変更、保存したカードの変更、領収書の発行は、Shopify のアカウント画面で行えます（Shopify につなぐとここにリンクが出ます）。</p>
        )}
      </section>
    </div>
  );
}
