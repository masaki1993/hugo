// Shopify の API バージョン（Storefront・Admin 共通）。
// Shopify は四半期ごとに新しい版を出し、各版のサポートは約12か月。期限が切れると、いちばん古いサポート版に読み替えられる。
// 四半期に一度ここを上げ、テストと docs/shopify-setup.md の 9章の確認をやり直す（extensions/ の api_version も同じ値に）。
export const DEFAULT_API_VERSION = '2026-10';

export function apiVersion(): string {
  return process.env.SHOPIFY_API_VERSION || DEFAULT_API_VERSION;
}
