import Link from 'next/link';
import { LogoMark, Wordmark } from './Logo';
import { collections } from '@/lib/collections';
import { site } from '@/lib/site';
import { Newsletter } from './Newsletter';

export function Footer() {
  return (
    <footer className="mt-24 bg-ink py-14 text-cream">
      <div className="wrap grid gap-10 md:grid-cols-[1.2fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="flex items-center gap-2 no-underline"><LogoMark className="h-8 w-5 text-rose-soft" /><Wordmark light /></Link>
          <p className="mt-4 font-[family-name:var(--font-serif)]">{site.tagline}</p>
          <p className="mt-3 text-xs leading-relaxed opacity-80">ジェラートは冷凍便でお届けします。届いたら、すぐに冷凍庫（−18℃以下）へ入れてください。</p>
          <div className="mt-5"><Newsletter dark id="footer-nl" /></div>
          {site.instagramUrl && <p className="mt-4 text-sm"><a href={site.instagramUrl}>Instagram</a></p>}
        </div>
        <nav aria-label="商品">
          <p className="eyebrow !text-rose-soft">Products</p>
          <ul className="mt-2 space-y-1 text-sm">
            {collections.map((c) => <li key={c.handle}><Link href={`/collections/${c.handle}`} className="no-underline hover:underline">{c.title}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label="ご案内">
          <p className="eyebrow !text-rose-soft">Information</p>
          <ul className="mt-2 space-y-1 text-sm">
            <li><Link href="/flavors" className="no-underline hover:underline">フレーバーについて</Link></li>
            <li><Link href="/about" className="no-underline hover:underline">お店について</Link></li>
            <li><Link href="/news" className="no-underline hover:underline">お知らせ</Link></li>
            <li><Link href="/guide" className="no-underline hover:underline">ご利用ガイド</Link></li>
            <li><Link href="/faq" className="no-underline hover:underline">よくある質問</Link></li>
            <li><Link href="/contact" className="no-underline hover:underline">お問い合わせ</Link></li>
            <li><Link href="/policies/legal-notice" className="no-underline hover:underline">特定商取引法に基づく表記</Link></li>
            <li><Link href="/policies/privacy-policy" className="no-underline hover:underline">プライバシーポリシー</Link></li>
          </ul>
        </nav>
        <div>
          <p className="eyebrow !text-rose-soft">Official site</p>
          <ul className="mt-2 space-y-1 text-sm">
            {site.homepageUrl && <li><a href={site.homepageUrl} className="no-underline hover:underline">Queen&apos;z Spoon ホームページ</a></li>}
            {site.homepageUrl && <li><a href={`${site.homepageUrl}wholesale.html`} className="no-underline hover:underline">ホテル・レストランの方へ</a></li>}
          </ul>
          <p className="eyebrow mt-6 !text-rose-soft">Payment</p>
          <p className="mt-2 text-xs leading-relaxed opacity-80">クレジットカード（Visa / Mastercard / JCB / American Express）・Apple Pay・Google Pay・Shop Pay</p>
        </div>
      </div>
      <p className="wrap mt-10 text-xs opacity-70">&copy; {new Date().getFullYear()} Queen&apos;z Spoon</p>
    </footer>
  );
}
