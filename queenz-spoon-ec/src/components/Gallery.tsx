'use client';

import { useState } from 'react';
import type { Image, Tone } from '@/lib/types';
import { Media, cdnUrl } from './Media';

export interface GalleryItem {
  image?: Image | null;
  tone: Tone;
  alt: string;
  label: string;
}

/** 商品写真：大きい1枚＋左右の矢印＋サムネイル */
export function Gallery({ items }: { items: GalleryItem[] }) {
  const [i, setI] = useState(0);
  const cur = items[i];
  const go = (n: number) => setI((n + items.length) % items.length);
  return (
    <div>
      <div className="relative">
        {cur.image?.url ? (
          <Media image={cur.image} tone={cur.tone} alt={cur.alt} ratio="1/1" priority={i === 0} />
        ) : (
          <div role="img" aria-label={`${cur.alt}（写真は撮影予定）`} className={`ph tone-${cur.tone} aspect-square w-full`}>
            <span className="absolute bottom-2 left-2 z-10 bg-white/85 px-2 text-xs text-ink" aria-hidden="true">{cur.label}</span>
          </div>
        )}
        <button type="button" onClick={() => go(i - 1)} aria-label="前の写真" className="absolute left-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center bg-white/90 text-xl shadow">‹</button>
        <button type="button" onClick={() => go(i + 1)} aria-label="次の写真" className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center bg-white/90 text-xl shadow">›</button>
      </div>
      <ul className="mt-2 grid grid-cols-4 gap-2" role="list">
        {items.map((it, n) => (
          <li key={n}>
            <button type="button" onClick={() => setI(n)} aria-label={`写真 ${n + 1}：${it.label}`} aria-current={n === i} className={`block w-full border-2 ${n === i ? 'border-ink' : 'border-transparent'}`}>
              {it.image?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cdnUrl(it.image.url, 160)} alt="" loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
              ) : (
                <span className={`ph tone-${it.tone} block aspect-square w-full`} />
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
