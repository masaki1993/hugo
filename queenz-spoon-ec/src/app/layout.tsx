import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Shippori_Mincho, Zen_Kaku_Gothic_New } from 'next/font/google';
import './globals.css';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { isDemo } from '@/lib/commerce';
import { site } from '@/lib/site';

const shippori = Shippori_Mincho({ weight: ['500', '600'], subsets: ['latin'], variable: '--font-shippori', display: 'swap', preload: false });
const zen = Zen_Kaku_Gothic_New({ weight: ['400', '500', '700'], subsets: ['latin'], variable: '--font-zen', display: 'swap', preload: false });
const cormorant = Cormorant_Garamond({ weight: ['500', '600'], style: ['normal', 'italic'], subsets: ['latin'], variable: '--font-cormorant', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: "Queen'z Spoon オンラインショップ", template: "%s｜Queen'z Spoon オンラインショップ" },
  description: '産地から届く素材を手間ひまかけて仕込んだジェラートを、冷凍便でご自宅へ。選べるセット、季節のおまかせセット、ギフトにも。',
  robots: isDemo() ? { index: false, follow: false } : undefined,
};

export const viewport: Viewport = { themeColor: '#faf6f0', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={`${shippori.variable} ${zen.variable} ${cormorant.variable}`}>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:text-white">本文へ移動</a>
        {isDemo() && (
          <aside aria-label="デモモードのお知らせ" className="bg-ink px-4 py-2 text-center text-xs leading-relaxed text-paper">
            デモモードで動いています（Shopify 未接続）。商品・価格・在庫・会員はサンプルで、注文は確定しません。
          </aside>
        )}
        <Header />
        <main id="main" tabIndex={-1} className="outline-none">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
