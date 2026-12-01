import 'server-only';
import local from '@content/news.json';
import { storefront, storefrontConfig } from './shopify/storefront';

// 運営担当が管理画面から直す内容。Shopify につないでいるときはメタオブジェクトから読み、
// まだ登録がない（または読めない）ときは、このリポジトリの content/ を出す。定義は docs/shopify-setup.md の 8章。

export interface NewsItem {
  date: string;
  title: string;
  body: string;
}

const NEWS_QUERY = `query News { metaobjects(type: "news_article", first: 50) { nodes { handle fields { key value } } } }`;

export function mapNews(nodes: { handle: string; fields: { key: string; value: string | null }[] }[]): NewsItem[] {
  return nodes
    .map((n) => {
      const f = Object.fromEntries(n.fields.map((x) => [x.key, x.value ?? '']));
      return { date: (f.published_at ?? '').slice(0, 10), title: f.title ?? '', body: f.body ?? '' };
    })
    .filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n.date) && n.title)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export async function getNews(): Promise<NewsItem[]> {
  if (storefrontConfig()) {
    try {
      const d = await storefront<{ metaobjects: { nodes: { handle: string; fields: { key: string; value: string | null }[] }[] } }>(NEWS_QUERY, {}, { revalidate: 300, tags: ['content'] });
      const items = mapNews(d.metaobjects.nodes);
      if (items.length) return items;
    } catch (e) {
      // お知らせはトップページにも出る。読めないだけでトップを止めないよう、リポジトリの内容を出す（ポリシーと違い、古い内容が出ても害が小さい）
      console.error('お知らせ（メタオブジェクト news_article）を読めませんでした。リポジトリの内容を表示します', e);
    }
  }
  return local.items;
}

/** お知らせのページ内リンク用の ID。同じ日のお知らせが複数あっても重ならないように、その日の何件目かを付ける */
export function newsAnchor(items: NewsItem[], index: number): string {
  const n = items[index];
  const nth = items.slice(0, index).filter((x) => x.date === n.date).length;
  return nth ? `n-${n.date}-${nth + 1}` : `n-${n.date}`;
}
