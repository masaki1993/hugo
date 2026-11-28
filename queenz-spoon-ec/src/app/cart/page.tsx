import type { Metadata } from 'next';
import Link from 'next/link';
import { getCart } from '@/app/actions';
import { CartView } from '@/components/CartView';
import { bookedShipments } from '@/lib/booked';

export const metadata: Metadata = { title: 'カート' };
export const dynamic = 'force-dynamic';

export default async function CartPage() {
  const [cart, booked] = await Promise.all([getCart(), bookedShipments()]);
  return (
    <div className="wrap py-10">
      <h1 className="text-3xl">カート</h1>
      {!cart || cart.totalQuantity === 0 ? (
        <div className="mt-10 space-y-4">
          <p>カートは空です。</p>
          <Link href="/collections/all" className="btn">商品を見る</Link>
        </div>
      ) : (
        <div className="mt-8">
          <CartView cart={cart} booked={booked} now={Date.now()} />
        </div>
      )}
    </div>
  );
}
