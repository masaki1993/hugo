'use client';

import { cdnUrl } from './Media';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Tone } from '@/lib/types';

interface Item {
  handle: string;
  title: string;
  price: string;
  tone: Tone;
  image?: string;
}

const KEY = 'qs_recent';

/** 最近チェックした商品（この端末の中だけに保存） */
export function RecentlyViewed({ current }: { current: Item }) {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    try {
      const prev: Item[] = JSON.parse(localStorage.getItem(KEY) || '[]');
      setItems(prev.filter((p) => p.handle !== current.handle).slice(0, 4));
      localStorage.setItem(KEY, JSON.stringify([current, ...prev.filter((p) => p.handle !== current.handle)].slice(0, 8)));
    } catch {
      /* 保存できない環境では出さない */
    }
  }, [current]);
  if (!items.length) return null;
  return (
    <section className="mt-16" aria-labelledby="recent-title">
      <h2 id="recent-title" className="text-center text-xl">最近チェックした商品</h2>
      <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4" role="list">
        {items.map((it) => (
          <li key={it.handle}>
            <Link href={`/products/${it.handle}`} className="block no-underline hover:text-rose">
              {it.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cdnUrl(it.image, 480)} alt="" loading="lazy" decoding="async" width={480} height={480} className="aspect-square w-full object-cover" />
              ) : (
                <span className={`ph tone-${it.tone} block aspect-square w-full`} />
              )}
              <span className="mt-2 block text-sm">{it.title}</span>
              <span className="note block">{it.price}（税込）</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
