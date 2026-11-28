import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="wrap max-w-xl py-24 text-center">
      <p className="eyebrow">404</p>
      <h1 className="text-2xl">ページが見つかりません</h1>
      <p className="mt-4"><Link href="/" className="btn">トップページへ</Link></p>
    </div>
  );
}
