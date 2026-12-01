import type { MetadataRoute } from 'next';
import { commerce } from '@/lib/commerce';
import { collections } from '@/lib/collections';
import { site } from '@/lib/site';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sets = await commerce().getSets().catch(() => []);
  const paths = [
    '/', '/flavors', '/guide', '/faq', '/news', '/about', '/contact',
    '/policies/legal-notice', '/policies/privacy-policy', '/policies/terms-of-service', '/policies/shipping-policy', '/policies/refund-policy',
    ...collections.map((c) => `/collections/${c.handle}`),
    ...sets.map((s) => `/products/${s.handle}`),
  ];
  return paths.map((p) => ({ url: `${site.url}${p}`, changeFrequency: p.startsWith('/products') || p === '/' ? 'daily' : 'weekly' }));
}
