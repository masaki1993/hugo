import type { MetadataRoute } from 'next';
import { isDemo } from '@/lib/commerce';
import { site } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  // デモモードは検索に載せない
  if (isDemo()) return { rules: [{ userAgent: '*', disallow: '/' }] };
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/cart', '/account', '/api/', '/demo-checkout'] }],
    sitemap: `${site.url}/sitemap.xml`,
  };
}
