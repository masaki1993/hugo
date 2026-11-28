import Link from 'next/link';
import { LogoMark, Wordmark } from './Logo';
import { getCart } from '@/app/actions';

const NAV = [
  { href: '/products', label: 'セットを選ぶ' },
  { href: '/flavors', label: 'フレーバー' },
  { href: '/about', label: 'ブランドについて' },
  { href: '/faq', label: 'よくある質問' },
];

export async function Header() {
  const cart = await getCart();
  const count = cart?.totalQuantity ?? 0;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur">
      <div className="wrap flex h-16 items-center gap-4">
        <Link href="/" className="flex items-center gap-2 no-underline" aria-label="Queen'z Spoon オンラインショップ トップ">
          <LogoMark className="h-8 w-5 text-rose" />
          <Wordmark />
        </Link>
        <nav aria-label="メインメニュー" className="ml-auto hidden items-center gap-6 text-sm md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="no-underline hover:text-rose">{n.label}</Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 md:ml-4">
          <Link href="/account" className="flex min-h-11 min-w-11 items-center justify-center rounded-full no-underline hover:text-rose" aria-label="マイページ">
            <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </Link>
          <Link href="/cart" className="relative flex min-h-11 min-w-11 items-center justify-center rounded-full no-underline hover:text-rose" aria-label={`カート（${count}点）`}>
            <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
            {count > 0 && <span className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1 text-[0.6875rem] font-bold text-white" aria-hidden="true" data-testid="cart-count">{count}</span>}
          </Link>
          <details className="relative md:hidden">
            <summary className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-full [&::-webkit-details-marker]:hidden" aria-label="ページ一覧">
              <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </summary>
            <nav aria-label="ページ一覧" className="card absolute right-0 top-12 w-56 p-2 shadow-lg">
              <ul>
                {NAV.map((n) => (
                  <li key={n.href}><Link href={n.href} className="block rounded-md px-3 py-3 no-underline hover:bg-paper">{n.label}</Link></li>
                ))}
                <li><Link href="/account" className="block rounded-md px-3 py-3 no-underline hover:bg-paper">マイページ</Link></li>
              </ul>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
