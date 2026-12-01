'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

export interface DrawerGroup {
  title?: string;
  links: { href: string; label: string; external?: boolean }[];
}

/** 左から開くメニュー（商品カテゴリーとご案内） */
export function Drawer({ groups }: { groups: DrawerGroup[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <button type="button" className="flex min-h-11 min-w-11 items-center justify-center" aria-label="メニューを開く" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 28 24" className="h-6 w-7" aria-hidden="true"><path d="M2 7h24M2 17h24" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      </button>
      <dialog
        ref={ref}
        aria-label="メニュー"
        className="m-0 h-dvh max-h-none w-[min(86vw,360px)] max-w-none bg-cream p-0 text-ink backdrop:bg-ink/50"
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === ref.current) setOpen(false); }}
      >
        <div className="flex h-full flex-col overflow-y-auto p-6">
          <button type="button" className="mb-4 flex min-h-11 items-center gap-2 self-start text-sm" onClick={() => setOpen(false)}>
            <span aria-hidden="true" className="text-xl leading-none">×</span>閉じる
          </button>
          {groups.map((g, i) => (
            <div key={i} className="border-t border-line py-4">
              {g.title && <p className="eyebrow mb-1 text-sm">{g.title}</p>}
              <ul>
                {g.links.map((l) => (
                  <li key={l.href + l.label}>
                    {l.external ? (
                      <a href={l.href} className="block py-2.5 no-underline hover:text-rose">{l.label}</a>
                    ) : (
                      <Link href={l.href} className="block py-2.5 no-underline hover:text-rose" onClick={() => setOpen(false)}>{l.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </dialog>
    </>
  );
}
