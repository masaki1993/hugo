// Queen'z Spoon サイトのビルド（依存パッケージなし・Node 18 以上）
//   node tools/build.mjs
// src/pages/*.mjs と content/ のデータから、このフォルダ直下に HTML を書き出します。
// 書き出した HTML もリポジトリに含めるので、GitHub Pages などでそのまま表示できます。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readJSON = (p) => JSON.parse(read(p));

export const site = readJSON('content/site.json');
export const media = readJSON('content/media.json');
export const flavors = readJSON('content/flavors.json');
export const craft = readJSON('content/craft.json');

// ---------- helpers ----------
export const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
export function fmtDate(iso, withWeek = false) {
  const [y, m, d] = iso.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${y}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}` + (withWeek ? `（${WEEK[w]}）` : '');
}

// とても小さな Markdown 変換（見出し・段落・箇条書き・リンク・太字）
export function markdown(src) {
  const inline = (t) =>
    esc(t)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\[(.+?)\]\((.+?)\)/g, (m, txt, href) => `<a href="${href}">${txt}</a>`);
  const out = [];
  let list = null;
  for (const raw of src.split('\n')) {
    const line = raw.trimEnd();
    if (/^- /.test(line)) {
      list = list || [];
      list.push(`<li>${inline(line.slice(2))}</li>`);
      continue;
    }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (!line.trim()) continue;
    const h = line.match(/^(#{2,3}) (.+)$/);
    if (h) out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    else out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('\n');
}

export function parseFrontMatter(text) {
  text = text.replace(/\r\n/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error('front matter がありません');
  const data = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    // 行末の「  # コメント」は取り除く（# のあとに空白があるものだけ。色の #D9BFA0 は残る）
    data[line.slice(0, i).trim()] = line.slice(i + 1).replace(/\s+#\s.*$/, '').trim();
  }
  return { data, body: m[2] };
}

export const news = fs
  .readdirSync(path.join(ROOT, 'content/news'))
  .filter((f) => f.endsWith('.md'))
  .map((f) => {
    const { data, body } = parseFrontMatter(read(`content/news/${f}`));
    const slug = f.replace(/\.md$/, '');
    if (!data.title || !data.date) throw new Error(`${f}: title と date は必須です`);
    if (data.shot && !media[data.shot]) throw new Error(`${f}: shot ${data.shot} が media.json にありません`);
    return { ...data, slug, html: markdown(body) };
  })
  .filter((p) => p.draft !== 'true')
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

export const CATEGORY = { seasonal: '季節のフレーバー', info: 'お知らせ' };

// 季節フレーバー（ニュースから自動で作る。店内メニューの QR ページで使う）
export function seasonalMenu() {
  for (const p of news) if (p.category === 'seasonal' && !p.shot) console.warn(`⚠ ${p.slug}: shot（写真枠）がないため、tone の色の枠で表示します`);
  return news
    .filter((p) => p.category === 'seasonal' && p.menu_start)
    .map((p) => {
      const lang = (code, key) => p[`${key}_${code}`] || (code === 'ja' ? '' : p[`${key}_en`]) || '';
      const entry = {
        id: p.slug, shot: p.shot || '', tone: p.tone || 'milk', color: p.color || '#E9DFCF',
        rich: Number(p.rich || 0), sweet: Number(p.sweet || 0),
        allergens: (p.allergens || '').split(',').map((s) => s.trim()).filter(Boolean),
        start: p.menu_start, end: p.menu_end || '', confirmed: p.menu_confirmed === 'true', active: p.menu_active === 'true', verified: p.details_verified === 'true', url: `news/${p.slug}.html`, seasonal: true,
      };
      for (const { code } of flavors.languages) {
        entry[code] = {
          name: code === 'ja' ? p.title.replace(/^.*「(.+?)」.*$/, '$1') : lang(code, 'name'),
          desc: lang(code, 'desc') || p.excerpt,
          catch: lang(code, 'catch'),
          ingredients: lang(code, 'ingredients'),
        };
      }
      return entry;
    });
}

// ---------- 写真・動画の枠 ----------
// src が空の枠は「撮影予定」のプレースホルダーとして描画します（AI 生成の絵は使わない方針）。
const KIND_LABEL = { photo: 'PHOTO', video: 'MOVIE' };
export function makeMedia(root) {
  return function mediaSlot(id, opt = {}) {
    const m = media[id];
    if (!m) throw new Error(`media.json に ${id} がありません`);
    const [w, h] = m.ratio.split(':').map(Number);
    const shape = w / h < 0.95 ? 'is-portrait' : w / h > 1.3 ? 'is-landscape' : 'is-square';
    const cls = ['media', `media--${m.kind}`, `tone-${m.tone}`, shape, opt.fill ? 'media--fill' : '', opt.cls || '']
      .filter(Boolean).join(' ');
    const style = opt.fill ? '' : ` style="--ratio:${w}/${h}"`;
    const alt = opt.decorative ? '' : (opt.alt ?? m.title);
    let inner;
    if (m.src) {
      const src = `${root}assets/media/${m.src}`;
      if (m.kind === 'video') {
        const poster = m.poster ? ` poster="${root}assets/media/${esc(m.poster)}"` : '';
        // 全画面の枠では、縦横比が画面と大きく違うとき切らずに収め、まわりを同じ素材のぼかしで埋める
        const backdrop = opt.fill && m.poster ? `<span class="media__backdrop" aria-hidden="true" style="background-image:url('${root}assets/media/${esc(m.poster)}')"></span>` : '';
        inner = `${backdrop}<video class="media__el" src="${esc(src)}"${poster} muted loop playsinline ${opt.passive ? 'preload="none" controls' : 'autoplay preload="metadata"'} aria-label="${esc(alt)}"${opt.decorative ? ' data-group-video' : ''}></video>
${opt.decorative || opt.passive ? '' : '<button class="media__toggle" type="button" aria-label="動画を一時停止" data-video-toggle><span aria-hidden="true"></span></button>'}`;
      } else {
        const backdrop = opt.fill ? `<span class="media__backdrop" aria-hidden="true" style="background-image:url('${esc(src)}')"></span>` : '';
        inner = `${backdrop}<img class="media__el" src="${esc(src)}" alt="${esc(alt)}" ${opt.eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="${w * 400}" height="${h * 400}">`;
      }
    } else {
      const note = m.kind === 'video' ? '動画' : '写真';
      const box = opt.inline ? 'span' : 'div';
      const a11y = opt.decorative ? '' : ` role="img" aria-label="${esc(`${note}（撮影予定）：${alt}`)}"`;
      inner = `<${box} class="ph"${a11y}>
<span class="ph__id" aria-hidden="true">${KIND_LABEL[m.kind]} ${id}</span>
${opt.hideLabel ? '' : `<span class="ph__title" aria-hidden="true">${esc(m.title)}</span>`}
</${box}>`;
    }
    if (opt.inline) return `<span class="${cls}"${style} data-shot="${id}"${opt.decorative ? ' aria-hidden="true"' : ''}>${inner}</span>`;
    return `<figure class="${cls}"${style} data-shot="${id}">${inner}${opt.caption ? `<figcaption>${opt.caption}</figcaption>` : ''}</figure>`;
  };
}

// ---------- ページの組み立て ----------
const NAV = [
  { href: 'story.html', label: 'ブランドについて', en: 'Story', key: 'story' },
  { href: 'craft.html', label: '素材と手間ひま', en: 'Craft', key: 'craft' },
  { href: 'flavors.html', label: 'フレーバー', en: 'Flavors', key: 'flavors' },
  { href: 'news/index.html', label: 'ニュース', en: 'News', key: 'news' },
  { href: 'wholesale.html', label: 'ホテル・レストランの方へ', en: 'For Hotels & Restaurants', key: 'wholesale' },
];

export const MARK = `<svg class="logo__mark" viewBox="0 0 40 60" aria-hidden="true" focusable="false"><path d="M8 15 11 4l5.5 6L20 2l3.5 8L29 4l3 11z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.5 18.5h23" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><ellipse cx="20" cy="32" rx="9" ry="10.5" fill="currentColor"/><rect x="18.4" y="41" width="3.2" height="17" rx="1.6" fill="currentColor"/></svg>`;
const LOGO = () => MARK;

function layout(page, body, root) {
  const title = page.title ? `${page.title}｜${site.name}` : `${site.name}｜${site.tagline}`;
  const desc = page.description || site.description;
  const canonical = site.baseUrl ? `${site.baseUrl.replace(/\/$/, '')}/${page.out.replace(/index\.html$/, '')}` : '';
  const ogImage = site.baseUrl ? `${site.baseUrl.replace(/\/$/, '')}/assets/img/og.png` : '';
  const navHtml = NAV.map(
    (n) => `<li><a href="${root}${n.href}"${page.nav === n.key ? ' aria-current="page"' : ''}><span>${n.label}</span><small lang="en">${esc(n.en)}</small></a></li>`
  ).join('');
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'IceCreamShop',
    name: site.name,
    alternateName: site.nameKana,
    description: site.description,
    servesCuisine: 'Gelato',
    ...(site.baseUrl ? { url: site.baseUrl } : {}),
    ...(site.store.address ? { address: site.store.address } : {}),
    ...(site.instagramUrl ? { sameAs: [site.instagramUrl] } : {}),
  };
  const insta = site.instagramUrl
    ? `<a href="${esc(site.instagramUrl)}" rel="noopener" target="_blank">Instagram<span class="sr-only">（新しいタブで開きます）</span></a>`
    : site.draft ? `<span class="is-pending">Instagram（アカウント設定後にリンク）</span>` : '';
  const storeLines = [
    site.store.address ? `<p>${esc(site.store.address)}</p>` : '',
    site.store.hours ? `<p>営業時間 ${esc(site.store.hours)}</p>` : '',
    site.store.closed ? `<p>定休日 ${esc(site.store.closed)}</p>` : '',
  ].join('');
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${site.draft ? '<meta name="robots" content="noindex, nofollow">' : ''}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:type" content="${page.ogType || 'website'}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:locale" content="ja_JP">
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#FAF6F0">
<link rel="icon" href="${root}assets/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${root}assets/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Shippori+Mincho:wght@500;600&family=Zen+Kaku+Gothic+New:wght@400;500;700&display=swap">
<link rel="stylesheet" href="${root}assets/css/style.css">
<script>document.documentElement.classList.add('js');try{if(sessionStorage.getItem('qs-draft-closed'))document.documentElement.classList.add('draft-closed')}catch(e){}window.QS_FORM=${JSON.stringify({ endpoint: site.formEndpoint, email: site.contactEmail })}</script>
<script src="${root}assets/js/main.js" defer></script>
<script type="application/ld+json">${JSON.stringify(ld)}</script>
${page.head || ''}
</head>
<body class="${page.bodyClass || ''}">
<a class="skip" href="#main">本文へ移動</a>
${site.draft && !page.bare ? `<aside class="draft-bar" aria-label="制作中のお知らせ">制作中のデモです。写真・動画の枠は撮影予定の素材、文章とフレーバーの内容は仮のものです。<a href="${root}shots.html">撮影リストを見る</a><button class="draft-bar__close" type="button" data-draft-close>閉じる</button></aside>` : ''}
${page.bare ? `<header class="site-header site-header--bare">
  <div class="site-header__inner">
    <a class="logo" href="${root}index.html" aria-label="${esc(site.name)} トップページ">${LOGO(root)}<span class="logo__word">Queen<span class="logo__z">’z</span> Spoon</span></a>
    <a class="bare-link" href="${root}index.html" data-ui="site">ホームページ</a>
  </div>
</header>` : `<header class="site-header${page.heroHeader ? ' site-header--over' : ''}" data-header>
  <div class="site-header__inner">
    <a class="logo" href="${root}index.html" aria-label="${esc(site.name)} トップページ">${LOGO(root)}<span class="logo__word">Queen<span class="logo__z">’z</span> Spoon</span></a>
    <nav class="gnav" id="gnav" aria-label="メインメニュー">
      <ul>${navHtml}<li class="gnav__extra"><a href="${root}menu.html"><span>店内メニュー（多言語）</span><small lang="en">Menu</small></a></li><li class="gnav__extra"><a href="${root}contact.html"><span>お問い合わせ</span><small lang="en">Contact</small></a></li></ul>
      <a class="btn btn--small gnav__shop" href="${root}shop.html"${page.nav === 'shop' ? ' aria-current="page"' : ''}>オンラインショップ</a>
    </nav>
    <button class="menu-btn" type="button" aria-controls="gnav" aria-expanded="false" data-menu-btn><span class="menu-btn__bars" aria-hidden="true"></span><span class="menu-btn__label">ページ一覧</span></button>
  </div>
</header>`}
<main id="main" tabindex="-1">
${body}
</main>
${page.bare ? `<footer class="site-footer site-footer--bare"><p class="site-footer__copy"><small>&copy; ${new Date().getFullYear()} ${esc(site.name)}</small>${site.draft ? '<br><small>制作中のデモです（内容は仮）。</small>' : ''}</p></footer>` : `<footer class="site-footer">
  <div class="site-footer__top">
    <div class="site-footer__brand">
      <a class="logo logo--footer" href="${root}index.html">${LOGO(root)}<span class="logo__word">Queen<span class="logo__z">’z</span> Spoon</span></a>
      <p class="site-footer__tag">${esc(site.tagline)}</p>
      ${storeLines || (site.draft ? '<p class="is-pending">店舗の住所・営業時間は確定後に掲載します。</p>' : '')}
    </div>
    <nav class="site-footer__nav" aria-label="フッターメニュー">
      <ul>
        ${NAV.map((n) => `<li><a href="${root}${n.href}">${n.label}</a></li>`).join('')}
        <li><a href="${root}shop.html">オンラインショップ</a></li>
      </ul>
      <ul>
        <li><a href="${root}menu.html" hreflang="ja">店内メニュー（多言語 / Menu: English・中文・한국어・Español・Français）</a></li>
        <li><a href="${root}contact.html">お問い合わせ</a></li>
        <li><a href="${root}privacy.html">個人情報の取り扱い</a></li>
        ${insta ? `<li>${insta}</li>` : ''}
      </ul>
    </nav>
  </div>
  ${site.instagramUrl || site.draft ? '<p class="site-footer__note">季節のフレーバーの入れ替わりやデリバリーのご案内は Instagram でお知らせしています。</p>' : ''}
  <p class="site-footer__copy"><small>&copy; ${new Date().getFullYear()} ${esc(site.name)}</small></p>
</footer>`}
</body>
</html>
`;
}

// ---------- 書き出し ----------
async function build() {
  // 公開モード（draft: false）では、未設定の項目を知らせる。フォームの送信先がなければ止める
  if (!site.draft) {
    const missing = [
      ['instagramUrl', site.instagramUrl], ['store.address', site.store.address], ['store.hours', site.store.hours],
      ['ecUrl', site.ecUrl], ['baseUrl', site.baseUrl], ['chef.name', site.chef.name],
    ].filter(([, v]) => !v).map(([k]) => k);
    if (missing.length) console.warn(`⚠ 公開モードですが、未設定の項目があります（該当の表示は出しません）: ${missing.join(', ')}`);
    if (!flavors.detailsVerified) console.warn('⚠ 定番フレーバーの原材料・アレルギー物質が未確認です（「確認中」と表示します）');
    if (!site.formEndpoint && !site.contactEmail) throw new Error('公開モードでは、フォームの送信先（formEndpoint か contactEmail）が必要です');
  }
  const written = [];
  const write = (out, html) => {
    const file = path.join(ROOT, out);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html.replace(/\n{3,}/g, '\n\n'));
    written.push(out);
  };
  const pageFiles = fs.readdirSync(path.join(ROOT, 'src/pages')).filter((f) => f.endsWith('.mjs')).sort();
  for (const f of pageFiles) {
    const mod = await import(pathToFileURL(path.join(ROOT, 'src/pages', f)).href + `?t=${Date.now()}`);
    const pages = typeof mod.default === 'function' ? mod.default() : [mod.default];
    for (const page of [].concat(pages)) {
      const depth = page.out.split('/').length - 1;
      const root = '../'.repeat(depth);
      const ctx = { root, site, media, flavors, craft, news, esc, fmtDate, CATEGORY, seasonalMenu, m: makeMedia(root) };
      write(page.out, layout(page, page.render(ctx), root));
    }
  }
  // sitemap / robots
  if (site.baseUrl) {
    const base = site.baseUrl.replace(/\/$/, '');
    write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${written.filter((p) => p.endsWith('.html') && !/^(404|shots)\.html$/.test(p)).map((p) => `  <url><loc>${base}/${p.replace(/index\.html$/, '')}</loc></url>`).join('\n')}\n</urlset>\n`);
  }
  write('robots.txt', site.draft ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n${site.baseUrl ? `Sitemap: ${site.baseUrl.replace(/\/$/, '')}/sitemap.xml\n` : ''}`);
  console.log(`built ${written.length} files:\n  ` + written.join('\n  '));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().catch((e) => { console.error(e); process.exit(1); });
}
