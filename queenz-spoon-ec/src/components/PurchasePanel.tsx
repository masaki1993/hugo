'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Flavor, SetProduct } from '@/lib/types';
import { addSetToCart } from '@/app/actions';
import { maxPickable, totalPicked } from '@/lib/bundle';
import { yen } from '@/lib/money';

export function PurchasePanel({ set, flavors, initialPurpose }: { set: SetProduct; flavors: Flavor[]; initialPurpose: 'home' | 'gift' | null }) {
  const router = useRouter();
  const [purpose, setPurpose] = useState<'home' | 'gift' | null>(initialPurpose);
  const [quantity, setQuantity] = useState(1);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const picked = totalPicked(Object.entries(picks).map(([handle, q]) => ({ handle, quantity: q })));
  const remaining = set.size - picked;
  const fixed = useMemo(() => (set.fixedFlavors ?? []).map((ff) => ({ ...ff, flavor: flavors.find((f) => f.handle === ff.handle) })), [set, flavors]);

  const step = (handle: string, d: number) => {
    setError(null);
    setPicks((p) => {
      const f = flavors.find((x) => x.handle === handle)!;
      const next = Math.max(0, Math.min((p[handle] ?? 0) + d, maxPickable(f, set)));
      if (d > 0 && picked >= set.size) return p;
      return { ...p, [handle]: next };
    });
  };

  const ready = purpose !== null && (set.type === 'omakase' ? set.available : remaining === 0);

  const submit = () => {
    if (!purpose) return setError('自宅用かギフトかを選んでください');
    setError(null);
    start(async () => {
      const res = await addSetToCart({
        handle: set.handle,
        quantity,
        purpose,
        picks: set.type === 'choose' ? Object.entries(picks).map(([handle, q]) => ({ handle, quantity: q })) : undefined,
      });
      if (!res.ok) setError(res.error);
      else router.push('/cart');
    });
  };

  return (
    <div className="space-y-8">
      <fieldset>
        <legend className="font-[family-name:var(--font-serif)] text-lg">1. どちらで買いますか？</legend>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {(
            [
              ['home', '自宅用', 'ご自宅にお届け'],
              ['gift', 'ギフト', '熨斗・包装・メッセージ'],
            ] as const
          ).map(([k, label, sub]) => (
            <label key={k} className={`card flex cursor-pointer flex-col p-4 ${purpose === k ? '!border-rose ring-2 ring-rose/30' : ''}`}>
              <input type="radio" name="purpose" value={k} checked={purpose === k} onChange={() => setPurpose(k)} className="sr-only" />
              <span className="font-bold">{label}</span>
              <span className="note">{sub}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {set.type === 'choose' ? (
        <fieldset>
          <legend className="font-[family-name:var(--font-serif)] text-lg">2. 味を{set.size}個選ぶ</legend>
          <p className="mt-1 text-sm" aria-live="polite" data-testid="pick-status">
            {remaining > 0 ? <>あと<strong className="text-rose">{remaining}</strong>個選べます</> : <strong className="text-ok">{set.size}個そろいました</strong>}
          </p>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-white" role="list">
            {flavors.map((f) => {
              const q = picks[f.handle] ?? 0;
              const max = maxPickable(f, set);
              return (
                <li key={f.handle} className="flex items-center gap-3 p-3" data-testid={`pick-${f.handle}`}>
                  <span className="h-3 w-3 flex-shrink-0 rounded-full" style={{ background: f.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{f.title}{f.seasonal && <span className="tag tag-rose ml-2">季節</span>}</span>
                    <span className="note block">{f.available ? (f.quantityAvailable <= 10 ? `残り${f.quantityAvailable}個` : f.kind) : '在庫切れ'}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <button type="button" className="grid h-11 w-11 place-items-center rounded-full border border-line text-xl disabled:opacity-30" onClick={() => step(f.handle, -1)} disabled={q === 0} aria-label={`${f.title}を1つ減らす`}>−</button>
                    <output className="w-8 text-center text-lg tabular-nums" aria-label={`${f.title}の数`}>{q}</output>
                    <button type="button" className="grid h-11 w-11 place-items-center rounded-full border border-line text-xl disabled:opacity-30" onClick={() => step(f.handle, 1)} disabled={!f.available || q >= max || remaining === 0} aria-label={`${f.title}を1つ増やす`}>＋</button>
                  </span>
                </li>
              );
            })}
          </ul>
        </fieldset>
      ) : (
        <section aria-labelledby="fixed-title">
          <h2 id="fixed-title" className="font-[family-name:var(--font-serif)] text-lg">2. 今回のセットの中身</h2>
          <ul className="mt-3 space-y-1 text-sm" role="list">
            {fixed.map((ff) => (
              <li key={ff.handle} className="flex justify-between border-b border-line py-2">
                <span>{ff.flavor?.title ?? ff.handle}</span>
                <span>× {ff.quantity}</span>
              </li>
            ))}
          </ul>
          <p className="note mt-2">中身は時期によって入れ替わります。届いたセットの中身は、マイページの注文履歴に残ります。</p>
          {!set.available && <p className="mt-2 font-bold text-error">ただいま在庫切れです</p>}
        </section>
      )}

      <div className="field max-w-40">
        <label htmlFor="qty">3. セットの数</label>
        <select id="qty" className="input" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      <div className="card space-y-3 p-4">
        <p className="flex items-baseline justify-between">
          <span>小計</span>
          <span className="text-xl font-bold" data-testid="panel-total">{yen(set.price * quantity)}</span>
        </p>
        <p className="note">税込（軽減税率8%）・送料別。送料とお届け日はカートで確認できます。</p>
        {error && <p role="alert" className="text-sm font-bold text-error">{error}</p>}
        <button type="button" className="btn w-full" onClick={submit} disabled={pending || !ready} aria-disabled={!ready}>
          {pending ? 'カートに入れています…' : 'カートに入れる'}
        </button>
        {!purpose && <p className="note text-center">はじめに「自宅用」か「ギフト」を選んでください</p>}
      </div>
    </div>
  );
}
