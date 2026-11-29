// サイトの設定（ブランドのホームページとのつなぎ方は保留事項。いまはリンクでつなぐ）
export const site = {
  name: "Queen'z Spoon",
  /** このショップの公開 URL（サイトマップ・構造化データ・OGP に使う） */
  url: (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  tagline: '頑張るクイーンに、ひとさじの元気を。',
  /** ブランドのホームページ。末尾は必ず「/」にそろえる（下のページへのリンクを作るため。設定値はどちらの書き方でもよい） */
  homepageUrl: (process.env.NEXT_PUBLIC_HOMEPAGE_URL || 'https://masaki1993.github.io/hugo/queenz-spoon/').replace(/\/*$/, '/'),
  instagramUrl: process.env.NEXT_PUBLIC_INSTAGRAM_URL || '',
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || '',
};

/**
 * ログインの戻り先などに使う、このサイトのオリジン（末尾のスラッシュなし）。
 * NEXT_PUBLIC_SITE_URL に「https://shop.example/」のように末尾のスラッシュが付いていても、
 * 戻り先が「//account/callback」になって登録した URL と食い違わないようにそろえる
 */
export function siteOrigin(fallback: string): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || fallback).replace(/\/+$/, '');
}
