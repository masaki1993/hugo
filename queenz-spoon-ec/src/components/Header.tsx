import Link from 'next/link';
import { LogoMark, Wordmark } from './Logo';
import { Drawer, type DrawerGroup } from './Drawer';
import { getCart } from '@/app/actions';
import { collections, sizeCollections } from '@/lib/collections';
import { PREFECTURES, deliveryDateOptions } from '@/lib/delivery';
import { site } from '@/lib/site';

/** きょう注文した場合の、いちばん早いお届け日（配達日数がいちばん短い地域） */
function earliestDelivery(): string | null {
  const now = new Date();
  let best: { date: string; label: string } | null = null;
  const seen = new Set<string>();
  for (const p of PREFECTURES) {
    if (seen.has(p.region)) continue;
    seen.add(p.region);
    const o = deliveryDateOptions(now, p.name)[0];
    if (o && (!best || o.date < best.date)) best = o;
  }
  return best?.label ?? null;
}

export async function Header() {
  const cart = await getCart();
  const count = cart?.totalQuantity ?? 0;
  const earliest = earliestDelivery();
  const groups: DrawerGroup[] = [
    { title: 'Products', links: collections.map((c) => ({ href: `/collections/${c.handle}`, label: c.title })) },
    {
      links: [
        { href: '/flavors', label: 'フレーバーについて' },
        { href: '/about', label: 'お店について' },
        { href: '/news', label: 'お知らせ' },
        { href: '/guide', label: 'ご利用ガイド' },
        { href: '/faq', label: 'よくある質問' },
        { href: '/contact', label: 'お問い合わせ' },
      ],
    },
    {
      links: [
        { href: '/account', label: 'ログイン・マイページ' },
        { href: '/policies/legal-notice', label: '特定商取引法に基づく表記' },
        { href: '/policies/privacy-policy', label: 'プライバシーポリシー' },
        ...(site.instagramUrl ? [{ href: site.instagramUrl, label: 'Instagram', external: true }] : []),
      ],
    },
  ];
  return (
    <header className="sticky top-0 z-40">
      {earliest && (
        <p className="bg-rose-soft px-4 py-1.5 text-center text-xs text-rose-deep" data-testid="earliest-bar">
          本日のご注文の最短お届け日 <strong className="font-bold">{earliest}</strong>
        </p>
      )}
      <div className="bg-ink text-cream">
        <div className="wrap grid h-16 grid-cols-[1fr_auto_1fr] items-center">
          <div className="flex items-center"><Drawer groups={groups} /></div>
          <Link href="/" className="flex flex-col items-center no-underline" aria-label="Queen'z Spoon オンラインショップ トップ">
            <span className="flex items-center gap-2"><LogoMark className="h-7 w-[18px] text-rose-soft" /><Wordmark light /></span>
            <span className="font-[family-name:var(--font-latin)] text-[0.6875rem] italic tracking-[0.2em] opacity-80" aria-hidden="true">Gelato</span>
          </Link>
          <div className="flex items-center justify-end">
            <Link href="/account" className="flex min-h-11 min-w-11 items-center justify-center no-underline hover:opacity-70" aria-label="マイページ">
              <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
            </Link>
            <Link href="/cart" className="relative flex min-h-11 min-w-11 items-center justify-center no-underline hover:opacity-70" aria-label={`カート（${count}点）`}>
              <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
              {count > 0 && <span className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1 text-[0.6875rem] font-bold text-white" aria-hidden="true" data-testid="cart-count">{count}</span>}
            </Link>
          </div>
        </div>
      </div>
      <nav aria-label="セットの大きさ" className="border-b border-line bg-white">
        <ul className="wrap grid grid-cols-3 text-center text-sm">
          {sizeCollections.map((c) => (
            <li key={c.handle}>
              <Link href={`/collections/${c.handle}`} className="flex min-h-11 items-center justify-center gap-2 no-underline hover:text-rose" lang="en">
                <span aria-hidden="true" className="text-ink-soft">⁘</span>
                <span className="tracking-[0.12em]">{c.en}</span>
                <span className="sr-only" lang="ja">（{c.title}）</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
