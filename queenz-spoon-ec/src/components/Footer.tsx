import Link from 'next/link';
import { LogoMark, Wordmark } from './Logo';
import { site } from '@/lib/site';

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-paper py-14">
      <div className="wrap grid gap-10 md:grid-cols-[1fr_1.4fr]">
        <div>
          <Link href="/" className="flex items-center gap-2 no-underline"><LogoMark className="h-8 w-5 text-rose" /><Wordmark /></Link>
          <p className="mt-4 font-[family-name:var(--font-serif)]">頑張るクイーンに、ひとさじの元気を。</p>
          <p className="note mt-3">ジェラートは冷凍便でお届けします。届いたら、すぐに冷凍庫（−18℃以下）へ入れてください。</p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <ul className="space-y-1 text-sm">
            <li><Link href="/products" className="no-underline hover:underline">セットを選ぶ</Link></li>
            <li><Link href="/flavors" className="no-underline hover:underline">フレーバー</Link></li>
            <li><Link href="/about" className="no-underline hover:underline">ブランドについて</Link></li>
            <li><Link href="/faq" className="no-underline hover:underline">よくある質問</Link></li>
            <li><Link href="/contact" className="no-underline hover:underline">お問い合わせ</Link></li>
            {site.homepageUrl && <li><a href={site.homepageUrl} className="no-underline hover:underline">ホームページ（ホテル・レストランの方へ）</a></li>}
          </ul>
          <ul className="space-y-1 text-sm">
            <li><Link href="/policies/legal-notice" className="no-underline hover:underline">特定商取引法に基づく表記</Link></li>
            <li><Link href="/policies/privacy-policy" className="no-underline hover:underline">プライバシーポリシー</Link></li>
            <li><Link href="/policies/terms-of-service" className="no-underline hover:underline">利用規約</Link></li>
            <li><Link href="/policies/shipping-policy" className="no-underline hover:underline">配送について</Link></li>
          </ul>
        </div>
      </div>
      <p className="wrap note mt-10">&copy; {new Date().getFullYear()} Queen&apos;z Spoon</p>
    </footer>
  );
}
