'use client';

import { useState, useTransition } from 'react';
import { subscribe } from '@/app/newsletter';

export function Newsletter({ dark = false, id = 'nl' }: { dark?: boolean; id?: string }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const email = String(new FormData(e.currentTarget).get('email') ?? '');
        start(async () => {
          const r = await subscribe(email);
          setMsg(r.ok ? { ok: true, text: '登録しました。ありがとうございます。' } : { ok: false, text: r.error });
        });
      }}
    >
      <label htmlFor={`${id}-email`} className="text-sm">メールマガジン（季節のフレーバーや、お届けのお知らせ）</label>
      <div className="flex gap-2">
        <input id={`${id}-email`} name="email" type="email" required autoComplete="email" placeholder="メールアドレス" className="input" />
        <button className={`btn btn-sm shrink-0 ${dark ? '!border-cream !bg-cream !text-ink' : ''}`} disabled={pending}>登録</button>
      </div>
      <p role="status" className={`min-h-5 text-sm ${msg && !msg.ok ? 'font-bold' : ''}`}>{msg?.text}</p>
    </form>
  );
}
