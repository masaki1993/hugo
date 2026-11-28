// サイトの設定（ブランドのホームページとのつなぎ方は保留事項。いまはリンクでつなぐ）
export const site = {
  name: "Queen'z Spoon",
  tagline: '頑張るクイーンに、ひとさじの元気を。',
  homepageUrl: process.env.NEXT_PUBLIC_HOMEPAGE_URL || 'https://masaki1993.github.io/hugo/queenz-spoon/',
  instagramUrl: process.env.NEXT_PUBLIC_INSTAGRAM_URL || '',
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || '',
};
