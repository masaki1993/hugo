'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { reorder } from '@/app/actions';

export function ReorderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await reorder(orderId).catch(() => null);
            if (!r) setError('ただいま操作できません。時間をおいて、もう一度お試しください');
            else if (r.ok) router.push('/cart');
            else setError(r.error);
          })
        }
      >
        {pending ? 'カートに入れています…' : '同じ内容でもう一度買う'}
      </button>
      {error && <p role="alert" className="mt-2 text-sm font-bold text-error">{error}</p>}
    </div>
  );
}
