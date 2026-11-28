import type { Image, Tone } from '@/lib/types';

/** 商品画像。Shopify に画像があればそれを、なければ撮影前の枠を出す */
export function Media({ image, tone, alt, ratio = '4/5', className = '', label }: { image?: Image | null; tone: Tone; alt: string; ratio?: string; className?: string; label?: string }) {
  if (image?.url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image.url} alt={image.altText ?? alt} width={image.width} height={image.height} loading="lazy" decoding="async" className={`w-full object-cover ${className}`} style={{ aspectRatio: ratio }} />
    );
  }
  return (
    <div role="img" aria-label={`${alt}（写真は撮影予定）`} className={`ph tone-${tone} w-full ${className}`} style={{ aspectRatio: ratio }}>
      {label && <span className="absolute bottom-2 left-2 z-10 rounded-sm bg-white/85 px-2 text-[0.6875rem] tracking-widest text-ink" aria-hidden="true">{label}</span>}
    </div>
  );
}
