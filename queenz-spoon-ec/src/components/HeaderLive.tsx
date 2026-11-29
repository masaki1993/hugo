'use client';

// ヘッダーのうち、人や時刻で変わる部分（カートの点数・最短お届け日）。ページ本体を静的に配れるように、ここだけブラウザで更新する。

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { earliestDeliveryLabel } from '@/lib/delivery';

export const CART_CHANGED = 'cart:changed';
/** カートを変えたあとに呼ぶ（ヘッダーの点数を読み直す） */
export function notifyCartChanged() {
  window.dispatchEvent(new Event(CART_CHANGED));
}

export function CartLink() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch('/api/cart', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { count: 0 }))
        .then((d: { count: number }) => alive && setCount(d.count))
        .catch(() => {});
    load();
    window.addEventListener(CART_CHANGED, load);
    return () => {
      alive = false;
      window.removeEventListener(CART_CHANGED, load);
    };
  }, [pathname]);
  return (
    <Link href="/cart" className="relative flex min-h-11 min-w-11 items-center justify-center no-underline hover:opacity-70" aria-label={`カート（${count}点）`}>
      <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
      {count > 0 && <span className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1 text-[0.6875rem] font-bold text-white" aria-hidden="true" data-testid="cart-count">{count}</span>}
    </Link>
  );
}

/** initial はページを作った時点の値。表示後に、いまの時刻で計算し直す（締め時刻をまたいだキャッシュを見せない） */
export function EarliestBar({ initial }: { initial: string | null }) {
  const [label, setLabel] = useState(initial);
  useEffect(() => setLabel(earliestDeliveryLabel(new Date())), []);
  if (!label) return null;
  return (
    <p className="bg-rose-soft px-4 py-1.5 text-center text-xs text-rose-deep" data-testid="earliest-bar">
      本日のご注文の最短お届け日（目安） <strong className="font-bold">{label}</strong>
    </p>
  );
}
