import Link from 'next/link';
import type { SetProduct } from '@/lib/types';
import { yen } from '@/lib/money';
import { Media } from './Media';

export function SetCard({ set }: { set: SetProduct }) {
  return (
    <Link href={`/products/${set.handle}`} className="group block no-underline" data-testid={`set-${set.handle}`}>
      <div className="relative overflow-hidden">
        <Media image={set.image} tone={set.tone} alt={set.title} ratio="1/1" sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw" className="transition duration-500 group-hover:scale-[1.03]" />
        {!set.available && <span className="absolute left-2 top-2 bg-ink px-2 py-0.5 text-xs text-white">Sold out</span>}
      </div>
      <h3 className="mt-3 text-base leading-snug group-hover:text-rose">{set.title}</h3>
      <p className="mt-1 text-sm">{yen(set.price)}<span className="note">（税込）</span></p>
    </Link>
  );
}
