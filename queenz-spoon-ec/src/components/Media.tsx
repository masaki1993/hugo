import type { Image, Tone } from '@/lib/types';

const WIDTHS = [320, 480, 640, 960, 1280, 1600];

/** Shopify の CDN は URL の width で縮小版を返す。画面の幅に合った大きさだけを読み込ませる */
export function cdnUrl(url: string, width: number): string {
  try {
    const u = new URL(url);
    if (u.hostname !== 'cdn.shopify.com') return url;
    u.searchParams.set('width', String(width));
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * 商品画像。Shopify に画像があればそれを、なければ撮影前の枠を出す。
 * priority：最初に見える大きな画像（商品ギャラリーの1枚目など）に付ける。遅延読み込みをやめて優先して読む
 */
export function Media({ image, tone, alt, ratio = '4/5', className = '', label, sizes = '(min-width: 768px) 50vw, 100vw', priority = false }: { image?: Image | null; tone: Tone; alt: string; ratio?: string; className?: string; label?: string; sizes?: string; priority?: boolean }) {
  if (image?.url) {
    const shopify = cdnUrl(image.url, 1) !== image.url;
    return (
      // next/image は使わない：Shopify の CDN が縮小と形式の変換（WebP・AVIF）をするので、Vercel の画像最適化を通す必要がない
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={cdnUrl(image.url, 960)}
        srcSet={shopify ? WIDTHS.map((x) => `${cdnUrl(image.url, x)} ${x}w`).join(', ') : undefined}
        sizes={shopify ? sizes : undefined}
        alt={image.altText ?? alt}
        width={image.width}
        height={image.height}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        className={`w-full object-cover ${className}`}
        style={{ aspectRatio: ratio }}
      />
    );
  }
  return (
    <div role="img" aria-label={`${alt}（写真は撮影予定）`} className={`ph tone-${tone} w-full ${className}`} style={{ aspectRatio: ratio }}>
      {label && <span className="absolute bottom-2 left-2 z-10 rounded-sm bg-white/85 px-2 text-[0.6875rem] tracking-widest text-ink" aria-hidden="true">{label}</span>}
    </div>
  );
}
