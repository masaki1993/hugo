'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Tone } from '@/lib/types';

export interface Slide {
  tone: Tone;
  eyebrow: string;
  title: string;
  text: string;
  href: string;
  cta: string;
  alt: string;
}

/** トップのスライド。自動で切り替わり、止めるボタンと手動の切り替えがある */
export function HeroSlider({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [paused, slides.length]);
  const go = (n: number) => setI((n + slides.length) % slides.length);
  return (
    <section aria-roledescription="carousel" aria-label="おすすめ" className="relative overflow-hidden">
      <div className="relative aspect-[4/5] sm:aspect-[16/9] lg:aspect-[1920/800]">
        {slides.map((s, n) => (
          <div key={n} role="group" aria-roledescription="slide" aria-label={`${n + 1} / ${slides.length}`} aria-hidden={n !== i} className={`absolute inset-0 transition-opacity duration-700 ${n === i ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            <div role="img" aria-label={`${s.alt}（写真は撮影予定）`} className={`ph tone-${s.tone} absolute inset-0`} />
            <div className="absolute inset-0 bg-gradient-to-r from-ink/60 via-ink/25 to-transparent" aria-hidden="true" />
            <div className="wrap relative flex h-full flex-col justify-end pb-14 text-white sm:justify-center sm:pb-0">
              <p className="eyebrow !text-white">{s.eyebrow}</p>
              {n === 0 ? <h1 className="mt-1 whitespace-pre-line text-3xl drop-shadow md:text-5xl">{s.title}</h1> : <p className="mt-1 whitespace-pre-line font-[family-name:var(--font-serif)] text-3xl font-semibold leading-snug tracking-wider drop-shadow md:text-5xl">{s.title}</p>}
              <p className="mt-3 max-w-md text-sm drop-shadow md:text-base">{s.text}</p>
              <p className="mt-6"><Link href={s.href} tabIndex={n === i ? 0 : -1} className="btn">{s.cta}</Link></p>
            </div>
          </div>
        ))}
      </div>
      <div className="absolute bottom-3 left-0 right-0 flex items-center justify-center gap-2">
        <button type="button" className="grid h-11 w-11 place-items-center text-white" aria-label="前のスライド" onClick={() => go(i - 1)}>‹</button>
        {slides.map((_, n) => (
          <button key={n} type="button" aria-label={`スライド ${n + 1}`} aria-current={n === i} onClick={() => setI(n)} className="grid h-11 w-6 place-items-center">
            <span className={`h-2 w-2 rounded-full ${n === i ? 'bg-white' : 'bg-white/50'}`} />
          </button>
        ))}
        <button type="button" className="grid h-11 w-11 place-items-center text-white" aria-label="次のスライド" onClick={() => go(i + 1)}>›</button>
        <button type="button" className="grid h-11 min-w-11 place-items-center px-2 text-xs text-white" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>{paused ? '再生' : '停止'}</button>
      </div>
    </section>
  );
}
