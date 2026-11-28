// ニュース一覧と記事ページ。content/news/*.md を1ファイル1記事として書き出します。
import { news, CATEGORY } from '../../tools/build.mjs';

const filters = [['all', 'すべて'], ['seasonal', CATEGORY.seasonal], ['info', CATEGORY.info]];

const list = {
  out: 'news/index.html',
  title: 'ニュース',
  description: "Queen'z Spoon の季節のフレーバーとお知らせ。",
  nav: 'news',
  render: ({ root, news, m, esc, fmtDate, CATEGORY }) => `
<header class="page-hero">
  <div class="wrap">
    <p class="eyebrow" lang="en">News</p>
    <h1 class="page-title">ニュース</h1>
    <p class="page-hero__lead">季節のフレーバーの入れ替わりや、お店からのお知らせ。</p>
    <div class="filter" role="group" aria-label="カテゴリーで絞り込む" data-news-filter>
      ${filters.map(([k, l]) => `<button type="button" class="chip" data-filter="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}
    </div>
  </div>
</header>
<section class="section section--tight" aria-label="記事一覧">
  <div class="wrap">
    <p class="sr-only" aria-live="polite" data-news-status></p>
    <ul class="news-list" role="list">
      ${news.map((p) => `<li class="news-row" data-category="${esc(p.category)}">
        <a href="${root}news/${p.slug}.html">
          ${p.shot ? m(p.shot, { hideLabel: true, alt: p.title }) : ''}
          <span class="news-row__body">
            <span class="news-card__meta"><time datetime="${p.date}">${fmtDate(p.date)}</time><span class="tag tag--${esc(p.category)}">${CATEGORY[p.category] || 'お知らせ'}</span></span>
            <span class="news-row__title">${esc(p.title)}</span>
            ${p.excerpt ? `<span class="news-row__excerpt">${esc(p.excerpt)}</span>` : ''}
          </span>
        </a>
      </li>`).join('')}
    </ul>
  </div>
</section>
`,
};

const posts = news.map((p, i) => ({
  out: `news/${p.slug}.html`,
  title: p.title,
  description: p.excerpt || p.title,
  nav: 'news',
  ogType: 'article',
  render: ({ root, m, esc, fmtDate, CATEGORY }) => {
    const newer = news[i - 1];
    const older = news[i + 1];
    return `
<article class="article">
  <header class="article__head wrap wrap--narrow">
    <p class="news-card__meta"><time datetime="${p.date}">${fmtDate(p.date, true)}</time><a class="tag tag--${esc(p.category)}" href="${root}news/index.html?category=${esc(p.category)}">${CATEGORY[p.category] || 'お知らせ'}</a></p>
    <h1 class="article__title">${esc(p.title)}</h1>
  </header>
  ${p.shot ? `<div class="wrap article__media">${m(p.shot, { eager: true, alt: p.title })}</div>` : ''}
  <div class="wrap wrap--narrow prose article__body">
    ${p.html}
    ${p.category === 'seasonal' ? `<p class="article__menu"><a class="link-arrow" href="${root}menu.html">店内メニュー（多言語）で見る</a></p>` : ''}
  </div>
  <nav class="wrap wrap--narrow pager" aria-label="前後の記事">
    ${newer ? `<a class="pager__prev" href="${root}news/${newer.slug}.html"><small>新しい記事</small>${esc(newer.title)}</a>` : '<span></span>'}
    ${older ? `<a class="pager__next" href="${root}news/${older.slug}.html"><small>前の記事</small>${esc(older.title)}</a>` : '<span></span>'}
  </nav>
  <p class="center"><a class="btn btn--ghost" href="${root}news/index.html">ニュース一覧へ</a></p>
</article>
`;
  },
}));

export default () => [list, ...posts];
