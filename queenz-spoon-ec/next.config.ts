import type { NextConfig } from 'next';

// セキュリティヘッダー。チェックアウトと会員ログインは Shopify の画面へ移るので、フォームの送り先と画像の読み込み元だけ外部を許す。
const shop = process.env.SHOPIFY_STORE_DOMAIN;
// 顧客アカウントやチェックアウトに独自ドメインを使う場合は、ここに足す（空白区切り。例：https://account.example.com）
const extraFormHosts = (process.env.CSP_FORM_ACTION_HOSTS || '').split(/\s+/).filter((h) => /^https:\/\/[a-z0-9.-]+$/i.test(h));
const dev = process.env.NODE_ENV !== 'production';
const csp = [
  "default-src 'self'",
  // Next.js が差し込むインラインスクリプトのため 'unsafe-inline' を許す（nonce 方式にすると全ページが動的描画になる）。外部のスクリプトは読み込まない
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://cdn.shopify.com",
  "font-src 'self'",
  `connect-src 'self'${dev ? ' ws:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  `form-action 'self' https://shopify.com https://*.shopify.com https://*.myshopify.com${shop ? ` https://${shop}` : ''}${extraFormHosts.map((h) => ` ${h}`).join('')}`,
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
