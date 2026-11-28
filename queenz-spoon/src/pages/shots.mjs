// 撮影リスト（制作チーム用・検索結果には出しません）。
// サイト内のすべての写真・動画の枠と、その状態・使っているページを一覧にします。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STATUS = { have: '撮影済み', check: '撮影済みから選ぶ', need: '要撮影' };

function usage() {
  const map = {};
  const dir = path.join(ROOT, 'src/pages');
  for (const f of fs.readdirSync(dir)) {
    if (f === 'shots.mjs') continue;
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const [, id] of src.matchAll(/['"`]([A-Z]\d{2})['"`]/g)) (map[id] ||= new Set()).add(f.replace('.mjs', '.html'));
  }
  return map;
}

export default {
  out: 'shots.html',
  title: '撮影リスト（制作チーム用）',
  description: '写真・動画の枠の一覧',
  head: '<meta name="robots" content="noindex, nofollow">',
  render: ({ media, flavors, news, m, esc }) => {
    const used = usage();
    for (const f of flavors.items) (used[f.shot] ||= new Set()).add('flavors.html / menu.html');
    for (const p of news) if (p.shot) (used[p.shot] ||= new Set()).add(`news/${p.slug}.html`);
    const ids = Object.keys(media).filter((k) => !k.startsWith('_'));
    const count = (s) => ids.filter((id) => !media[id].src && media[id].status === s).length;
    const done = ids.filter((id) => media[id].src).length;
    return `
<header class="page-hero">
  <div class="wrap">
    <p class="eyebrow" lang="en">Shot List</p>
    <h1 class="page-title">撮影リスト</h1>
    <p class="page-hero__lead">サイトで使う写真・動画の枠の一覧です（制作チーム用）。<code>content/media.json</code> の <code>src</code> にファイル名を入れると、サイト全体でその枠が本物の素材に置き換わります。AI 生成の画像・動画は使いません。</p>
    <ul class="shot-summary" role="list">
      <li><strong>${ids.length}</strong>枠</li>
      <li><strong>${done}</strong>差し替え済み</li>
      <li><strong>${count('have') + count('check')}</strong>撮影済みから選ぶ</li>
      <li><strong>${count('need')}</strong>要撮影</li>
    </ul>
  </div>
</header>
<section class="section section--tight">
  <div class="wrap">
    <ul class="shot-grid" role="list">
      ${ids.map((id) => {
        const s = media[id];
        return `<li class="shot">
          ${m(id)}
          <div class="shot__body">
            <p class="shot__meta"><strong>${id}</strong>${s.kind === 'video' ? '動画' : '写真'}・${s.ratio}<span class="tag tag--${s.src ? 'done' : s.status}">${s.src ? '差し替え済み' : STATUS[s.status]}</span></p>
            <h2 class="shot__title">${esc(s.title)}</h2>
            <p>${esc(s.desc)}</p>
            <p class="shot__pages">使用ページ：${[...(used[id] || [])].join('、') || '—'}</p>
          </div>
        </li>`;
      }).join('')}
    </ul>
  </div>
</section>
`;
  },
};
