import Link from 'next/link';
import { LogoMark, Wordmark } from './Logo';
import { Drawer, type DrawerGroup } from './Drawer';
import { CartLink, EarliestBar } from './HeaderLive';
import { collections, sizeCollections } from '@/lib/collections';
import { earliestDeliveryLabel } from '@/lib/delivery';
import { site } from '@/lib/site';

export function Header() {
  const earliest = earliestDeliveryLabel(new Date());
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
    <>
      <EarliestBar initial={earliest} />
      {/* スマホでは、黒いヘッダーだけを上に固定する（味を選ぶ画面を広く使う）。PC では大きさのナビも固定 */}
      <header className="sticky top-0 z-40">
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
            <CartLink />
          </div>
        </div>
      </div>
      </header>
      <nav aria-label="セットの大きさ" className="z-30 border-b border-line bg-white md:sticky md:top-16">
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
    </>
  );
}
