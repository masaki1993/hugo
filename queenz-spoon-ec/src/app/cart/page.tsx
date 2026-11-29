import type { Metadata } from 'next';
import Link from 'next/link';
import { getCart } from '@/app/actions';
import { CartView } from '@/components/CartView';
import { bookedShipments } from '@/lib/booked';
import { commerce } from '@/lib/commerce';

export const metadata: Metadata = { title: 'カート' };
export const dynamic = 'force-dynamic';

export default async function CartPage() {
  const [cart, booked, options] = await Promise.all([getCart(), bookedShipments(), commerce().getOptions()]);
  // 包装料は、実際に請求される商品の価格（Shopify）を出す
  const wrapPrice = options.find((o) => o.handle === 'gift-wrapping')?.price ?? null;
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
          <CartView cart={cart} booked={booked} now={Date.now()} wrapPrice={wrapPrice} />
        </div>
      )}
    </div>
  );
}
