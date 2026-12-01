import { redirect } from 'next/navigation';

/** 以前の一覧ページ。コレクション「すべての商品」に統合 */
export default function Products() {
  redirect('/collections/all');
}
