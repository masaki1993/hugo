import Link from 'next/link';
import type { SetProduct } from '@/lib/types';
import { yen } from '@/lib/money';
import { Media } from './Media';

export function SetCard({ set, purpose }: { set: SetProduct; purpose?: 'home' | 'gift' }) {
  const href = `/products/${set.handle}${purpose ? `?purpose=${purpose}` : ''}`;
  return (
    <Link href={href} className="group block no-underline" data-testid={`set-${set.handle}`}>
      <Media image={set.image} tone={set.tone} alt={set.title} className="rounded-lg transition group-hover:-translate-y-1" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`tag ${set.type === 'choose' ? 'tag-ok' : 'tag-rose'}`}>{set.type === 'choose' ? '味を選べる' : 'お店におまかせ'}</span>
        {!set.available && <span className="tag">在庫切れ</span>}
      </div>
      <h3 className="mt-1 text-lg group-hover:text-rose">{set.title}</h3>
      <p className="text-sm">
        <span className="font-bold">{yen(set.price)}</span>
        <span className="note">（税込・送料別）</span>
      </p>
    </Link>
  );
}
