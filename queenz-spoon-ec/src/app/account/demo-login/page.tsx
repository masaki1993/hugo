import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { SESSION_COOKIE, accountMode, demoCustomers, sealSession } from '@/lib/customer';

export const metadata: Metadata = { title: 'ログイン（デモ）', robots: { index: false } };

async function login(formData: FormData) {
  'use server';
  const id = String(formData.get('customer'));
  if (!demoCustomers.some((c) => c.id === id)) return;
  (await cookies()).set(SESSION_COOKIE, sealSession({ kind: 'demo', customerId: id }), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 });
  redirect('/account');
}

export default function DemoLogin() {
  if (accountMode() !== 'demo') notFound(); // 実ストアにつないでいるときは出さない
  return (
    <div className="wrap max-w-md py-12">
      <p className="tag tag-rose">デモ</p>
      <h1 className="mt-2 text-2xl">ログイン</h1>
      <p className="mt-3 text-sm leading-loose">本番では、Shopify の新顧客アカウントの画面でメールアドレスを入れ、届いたワンタイムコードでログインします（パスワードは使いません）。デモでは、サンプルの会員を選んでください。</p>
      <form action={login} className="mt-6 space-y-3">
        {demoCustomers.map((c, i) => (
          <label key={c.id} className="card flex cursor-pointer items-center gap-3 p-4">
            <input type="radio" name="customer" value={c.id} defaultChecked={i === 0} className="h-5 w-5 accent-rose" />
            <span><span className="block font-bold">{c.name} 様</span><span className="note">{c.email}</span></span>
          </label>
        ))}
        <button className="btn w-full">ログイン</button>
      </form>
    </div>
  );
}
