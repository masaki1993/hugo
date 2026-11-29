'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Flavor, SetProduct } from '@/lib/types';
import { addSetToCart } from '@/app/actions';
import { maxPickable, totalPicked } from '@/lib/bundle';

export function PurchasePanel({ set, flavors }: { set: SetProduct; flavors: Flavor[] }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const picked = totalPicked(Object.entries(picks).map(([handle, q]) => ({ handle, quantity: q })));
  const remaining = set.size - picked;
  const isGift = set.tags.includes('gift');

  const step = (handle: string, d: number) => {
    setError(null);
    setPicks((p) => {
      const f = flavors.find((x) => x.handle === handle)!;
      if (d > 0 && picked >= set.size) return p;
      return { ...p, [handle]: Math.max(0, Math.min((p[handle] ?? 0) + d, maxPickable(f, set, quantity))) };
    });
  };

  /** セットの数を変えたら、在庫に収まるように選んだ数を合わせ直す */
  const changeQuantity = (q: number) => {
    setQuantity(q);
    setPicks((p) => Object.fromEntries(Object.entries(p).map(([handle, n]) => [handle, Math.min(n, maxPickable(flavors.find((x) => x.handle === handle)!, set, q))])));
  };

  const ready = set.available && (set.type === 'omakase' || remaining === 0);

  const submit = () => {
    setError(null);
    start(async () => {
      const res = await addSetToCart({
        handle: set.handle,
        quantity,
        purpose: isGift ? 'gift' : 'home',
        picks: set.type === 'choose' ? Object.entries(picks).map(([handle, q]) => ({ handle, quantity: q })) : undefined,
      }).catch(() => null);
      if (!res) setError('ただいまカートに入れられません。時間をおいて、もう一度お試しください');
      else if (!res.ok) setError(res.error);
      else router.push('/cart');
    });
  };

  return (
    <div className="space-y-6">
      {set.type === 'choose' && (
        <fieldset>
          <legend className="font-[family-name:var(--font-serif)] text-lg">フレーバーを{set.size}個選ぶ</legend>
          <p className="mt-1 text-sm" aria-live="polite" data-testid="pick-status">
            {remaining > 0 ? <>あと<strong className="text-rose">{remaining}</strong>個選べます</> : <strong className="text-ok">{set.size}個そろいました</strong>}
          </p>
          <ul className="mt-3 divide-y divide-line border border-line bg-white" role="list">
            {flavors.map((f) => {
              const q = picks[f.handle] ?? 0;
              const max = maxPickable(f, set, quantity);
              return (
                <li key={f.handle} className="flex items-center gap-3 p-3" data-testid={`pick-${f.handle}`}>
                  <span className="h-3 w-3 flex-shrink-0 rounded-full" style={{ background: f.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{f.title}{f.seasonal && <span className="tag tag-rose ml-2">季節限定</span>}</span>
                    <span className="note block">{f.available ? (f.quantityAvailable <= 10 ? `残り${f.quantityAvailable}個` : f.titleEn) : '在庫切れ'}</span>
                  </span>
                  <span className="flex items-center">
                    <button type="button" className="grid h-11 w-11 place-items-center border border-line text-xl disabled:opacity-30" onClick={() => step(f.handle, -1)} disabled={q === 0} aria-label={`${f.title}を1つ減らす`}>−</button>
                    <output className="grid h-11 w-10 place-items-center border-y border-line text-lg tabular-nums" aria-label={`${f.title}の数`}>{q}</output>
                    <button type="button" className="grid h-11 w-11 place-items-center border border-line text-xl disabled:opacity-30" onClick={() => step(f.handle, 1)} disabled={!f.available || q >= max || remaining === 0} aria-label={`${f.title}を1つ増やす`}>＋</button>
                  </span>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}

      <div className="flex items-center gap-4">
        <span id="qty-label" className="text-sm">数量</span>
        <div className="flex items-center" role="group" aria-labelledby="qty-label">
          <button type="button" className="grid h-11 w-11 place-items-center border border-line bg-white text-xl disabled:opacity-30" onClick={() => changeQuantity(Math.max(1, quantity - 1))} disabled={quantity <= 1} aria-label="数量を1つ減らす">−</button>
          <output className="grid h-11 w-14 place-items-center border-y border-line bg-white tabular-nums" data-testid="qty" aria-live="polite">{quantity}</output>
          <button type="button" className="grid h-11 w-11 place-items-center border border-line bg-white text-xl disabled:opacity-30" onClick={() => changeQuantity(Math.min(10, quantity + 1))} disabled={quantity >= 10} aria-label="数量を1つ増やす">＋</button>
        </div>
      </div>

      {error && <p role="alert" className="text-sm font-bold text-error">{error}</p>}
      {/* スマホでは画面の下に固定する（味を選んでいる間も、残りの数と追加ボタンが見える） */}
      <div className="fixed inset-x-0 bottom-0 z-30 !m-0 md:!mb-6 border-t border-line bg-cream/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:static md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none" data-testid="add-bar">
        {set.type === 'choose' && (
          <p className="mb-2 text-center text-sm md:hidden" aria-hidden="true">
            {remaining > 0 ? `あと${remaining}個選べます` : `${set.size}個そろいました`}
          </p>
        )}
        <button type="button" className="btn w-full !rounded-none" onClick={submit} disabled={pending || !ready} aria-disabled={!ready}>
          <span>{pending ? 'カートに入れています…' : !set.available ? 'Sold out' : 'カートに追加する'}</span>
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
        </button>
      </div>
      {set.type === 'choose' && remaining > 0 && <p className="note hidden text-center md:block">フレーバーを{set.size}個選ぶと、カートに追加できます</p>}
    </div>
  );
}
