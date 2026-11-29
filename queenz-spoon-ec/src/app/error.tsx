'use client';

// ページの表示に失敗したとき（Shopify に一時的につながらない、など）。原因はサーバーのログに残る。
import { useEffect } from 'react';
import Link from 'next/link';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="wrap max-w-xl py-24 text-center">
      <p className="eyebrow">Error</p>
      <h1 className="text-2xl">ただいまページを表示できません</h1>
      <p className="mt-4 text-sm leading-loose">時間をおいて、もう一度お試しください。カートの中身は残っています。</p>
      {error.digest && <p className="note mt-2">お問い合わせ番号：{error.digest}</p>}
      <p className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn" onClick={reset}>もう一度読み込む</button>
        <Link href="/" className="btn btn-ghost">トップページへ</Link>
      </p>
    </div>
  );
}
