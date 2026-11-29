// サイト全体の自動チェック
//   node tests/check.mjs            … 全ページを PC / スマホ幅で開いて検査
//   SHOTS=dir node tests/check.mjs  … あわせてスクリーンショットを保存
// 必要なもの：playwright（必須）、axe-core（あればアクセシビリティ検査も行う）
//
// 検査すること
//  - ページ内のリンク・画像・CSS・JS がすべて存在するか（404 がないか）
//  - JavaScript のエラーがないか
//  - 横方向のはみ出しがないか（320px / 390px / 1440px）
//  - axe-core（WCAG 2.1 A/AA）の違反がないか
//  - 店内メニュー：言語切り替え・詳細シート・季節フレーバーの期間判定
//  - フォーム：必須チェックとデモ送信
//  - スマホのメニュー開閉とキーボード操作

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = require('playwright');
let axeSource = null;
const skipped = [];
try { axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'); } catch { skipped.push('アクセシビリティ（axe-core 未インストール）'); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webp': 'image/webp', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(ROOT, url.replace(/^\/queenz-spoon\//, '/'));
  if (file.endsWith('/')) file += 'index.html';
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const BASE = `http://127.0.0.1:${server.address().port}/queenz-spoon/`;

const pages = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (['src', 'tools', 'tests', 'content', 'assets', 'node_modules'].includes(f) && dir === ROOT) continue;
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith('.html')) pages.push(path.relative(ROOT, p));
  }
})(ROOT);

const problems = [];
const fail = (page, msg) => problems.push(`${page}: ${msg}`);
const shotsDir = process.env.SHOTS;
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

const browser = await chromium.launch();
const viewports = [
  { name: 'pc', width: 1440, height: 900 },
  { name: 'sp', width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: 'xs', width: 320, height: 640, isMobile: true, hasTouch: true },
];
let axeCount = 0;
for (const vp of viewports) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch, locale: 'ja-JP', reducedMotion: 'reduce' });
  for (const p of pages) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(m.text()); });
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) errors.push(`${r.status()} ${r.url()}`); });
    await page.goto(BASE + p, { waitUntil: 'networkidle' }).catch(() => page.goto(BASE + p, { waitUntil: 'load' }));
    await page.waitForTimeout(150);
    errors.forEach((e) => fail(`${p} [${vp.name}]`, e));
    // スマホの模擬では、はみ出すと innerWidth も一緒に広がるので、設定した画面幅と比べる
    const overflow = (await page.evaluate(() => document.documentElement.scrollWidth)) - vp.width;
    if (overflow > 1) fail(`${p} [${vp.name}]`, `横に ${overflow}px はみ出しています`);
    if (vp.name === 'pc') {
      // 内部リンクの存在確認
      const links = await page.$$eval('a[href]', (as) => as.map((a) => a.href));
      for (const l of links) {
        if (!l.startsWith(BASE)) continue;
        const u = new URL(l);
        let rel = decodeURIComponent(u.pathname).replace(/^\/queenz-spoon\//, '');
        if (rel === '' || rel.endsWith('/')) rel += 'index.html';
        if (!fs.existsSync(path.join(ROOT, rel))) fail(p, `リンク切れ ${rel}`);
        if (u.hash && rel === p) {
          const id = decodeURIComponent(u.hash.slice(1));
          if (!(await page.$(`[id="${id}"]`))) fail(p, `ページ内リンク #${id} の行き先がありません`);
        }
      }
      // 見出しの順番：h1 はちょうど1つ
      const h1 = await page.$$eval('h1', (h) => h.length);
      if (h1 !== 1) fail(p, `h1 が ${h1} 個あります`);
      const title = await page.title();
      if (!title || title.length < 4) fail(p, 'title がありません');
    }
    if (axeSource && (vp.name === 'pc' || vp.name === 'sp')) {
      await page.addScriptTag({ content: axeSource });
      const res = await page.evaluate(async () => await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }, rules: { 'region': { enabled: true } } }));
      axeCount++;
      for (const v of res.violations) fail(`${p} [${vp.name}]`, `axe ${v.id}（${v.impact}）: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    }
    if (shotsDir && vp.name !== 'xs') {
      await page.evaluate(() => document.querySelectorAll('.reveal').forEach((e) => e.classList.add('is-in')));
      await page.screenshot({ path: path.join(shotsDir, `${p.replace(/\//g, '__')}.${vp.name}.png`), fullPage: true });
    }
    await page.close();
  }
  await ctx.close();
}

// ---------- README のニュース雛形がそのまま読めるか ----------
{
  const { parseFrontMatter, media: mediaJson } = await import('../tools/build.mjs');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const block = readme.match(/```markdown\n([\s\S]*?)```/);
  if (!block) fail('README.md', 'ニュースの雛形が見つかりません');
  else {
    const { data } = parseFrontMatter(block[1]);
    if (data.category !== 'seasonal') fail('README.md', `雛形の category が「${data.category}」と読まれます`);
    if (data.shot && !mediaJson[data.shot]) fail('README.md', `雛形の shot ${data.shot} が media.json にありません`);
    if (data.color !== '#C98B9A') fail('README.md', `雛形の color が「${data.color}」と読まれます`);
    if (data.menu_confirmed !== 'true') fail('README.md', '雛形の menu_confirmed が読めません');
  }
}

// ---------- README の雛形で記事を足して、実際にビルドできるか（shot あり／なし） ----------
{
  const os = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const tpl = (readme.match(/```markdown\n([\s\S]*?)```/) || [])[1] || '';
  for (const variant of ['with-shot', 'no-shot']) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-build-'));
    for (const d of ['tools', 'src', 'content', 'assets']) fs.cpSync(path.join(ROOT, d), path.join(tmp, d), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'README.md'), path.join(tmp, 'README.md'));
    const body = variant === 'no-shot' ? tpl.replace(/^shot:.*\n/m, '') : tpl;
    fs.writeFileSync(path.join(tmp, 'content/news/2099-01-01-template.md'), body.replace('date: 2027-08-01', 'date: 2099-01-01'));
    try {
      execFileSync(process.execPath, [path.join(tmp, 'tools/build.mjs')], { stdio: 'pipe' });
      const menu = fs.readFileSync(path.join(tmp, 'menu.html'), 'utf8');
      if (!menu.includes('いちじく')) fail('README.md', `雛形の記事（${variant}）が店内メニューに入りません`);
      if (!fs.existsSync(path.join(tmp, 'news/2099-01-01-template.html'))) fail('README.md', `雛形の記事（${variant}）のページが書き出されません`);
    } catch (e) {
      fail('README.md', `雛形の記事（${variant}）でビルドが失敗します: ${String(e.stderr || e.message).split('\n').find((l) => /Error/.test(l)) || e.message}`);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------- 操作のテスト ----------
async function scenario(name, vp, fn) {
  const ctx = await browser.newContext({ viewport: vp, locale: 'ja-JP', isMobile: vp.width < 500, hasTouch: vp.width < 500 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try { await fn(page); } catch (e) { fail(name, e.message.split('\n')[0]); }
  errs.forEach((e) => fail(name, e));
  await ctx.close();
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const SP = { width: 390, height: 844 };

await scenario('スマホのメニュー', SP, async (page) => {
  await page.goto(BASE + 'index.html');
  const btn = page.locator('[data-menu-btn]');
  await btn.click();
  expect((await btn.getAttribute('aria-expanded')) === 'true', 'メニューが開きません');
  expect(await page.locator('#gnav a').first().isVisible(), 'メニューの項目が見えません');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  expect((await btn.getAttribute('aria-expanded')) === 'false', 'Esc で閉じません');
  expect(!(await page.locator('#gnav a').first().isVisible()), '閉じたあとも項目が見えています');
});

await scenario('店内メニュー：言語', SP, async (page) => {
  await page.goto(BASE + 'menu.html?date=2026-11-28');
  // 端末が日本語なら日本語で開く
  expect((await page.locator('h1').textContent()).trim() === 'メニュー', '日本語で開きません');
  expect((await page.locator('[data-list="signature"] .menu-item').count()) === 5, '定番が5つ並びません');
  const seasonal = await page.locator('[data-list="seasonal"]').textContent();
  expect(seasonal.includes('和栗'), '販売期間中の和栗が出ません');
  expect(!seasonal.includes('あまおう'), '日付が未確定のあまおうが「まもなく」に出ています');
  expect(!/\d+月\d+日/.test(seasonal), '未確定の販売期間の日付が表示されています');
  for (const [code, word] of [['en', 'Menu'], ['zh', '菜单'], ['tw', '菜單'], ['ko', '메뉴'], ['es', 'Carta'], ['fr', 'Carte']]) {
    await page.click(`[data-lang="${code}"]`);
    expect((await page.locator('h1').textContent()).trim() === word, `${code} に切り替わりません`);
  }
  const lang = await page.evaluate(() => document.documentElement.lang);
  expect(lang === 'fr', 'html の lang が変わりません');
  await page.reload();
  expect((await page.locator('h1').textContent()).trim() === 'Carte', '選んだ言語が保存されません');
  await page.goto(BASE + 'menu.html?date=2026-12-20&lang=en');
  const s2 = await page.locator('[data-list="seasonal"]').textContent();
  expect(s2.includes('Waguri') && !s2.includes('Amaou'), '日付が未確定のあいだは menu_active で出し入れするはずです');
});

await scenario('店内メニュー：端末の言語', SP, async (page) => {
  for (const [loc, word] of [['zh-TW', '菜單'], ['ko-KR', '메뉴'], ['zh-CN', '菜单'], ['de-DE', 'Menu']]) {
    const ctx2 = await browser.newContext({ locale: loc, viewport: SP });
    const p2 = await ctx2.newPage();
    await p2.goto(BASE + 'menu.html');
    const h = (await p2.locator('h1').textContent()).trim();
    await ctx2.close();
    expect(h === word, `${loc} の端末で ${word} になりません（${h}）`);
  }
});

await scenario('店内メニュー：詳細', SP, async (page) => {
  await page.goto(BASE + 'menu.html?lang=en&date=2026-11-28');
  const trigger = page.locator('[data-item="pistachio"]');
  await trigger.click();
  const sheet = page.locator('[data-sheet]');
  expect(await sheet.isVisible(), '詳細が開きません');
  const txt = await sheet.textContent();
  expect(txt.includes('Pistachio') && txt.includes('Show this to our staff') && txt.includes('ピスタチオ'), '詳細が英語にならないか、店員に見せる日本語名が出ません');
  expect(txt.includes('being confirmed') && !txt.includes('tree nuts'), '確認前のアレルギー情報が表示されています');
  await page.keyboard.press('Escape');
  expect(!(await sheet.isVisible()), 'Esc で閉じません');
  expect(await trigger.evaluate((el) => el === document.activeElement), '閉じたあとフォーカスが戻りません');
  await page.locator('[data-item="2026-11-28-waguri"]').click();
  expect((await sheet.textContent()).includes('Japanese Chestnut'), '季節フレーバーの詳細が開きません');
  await page.click('[data-sheet-close]');
  expect(!(await sheet.isVisible()), '×で閉じません');
});

await scenario('お問い合わせフォーム', { width: 1280, height: 900 }, async (page) => {
  await page.goto(BASE + 'wholesale.html#inquiry');
  await page.click('form [type="submit"]');
  const invalid = await page.locator('[aria-invalid="true"]').count();
  expect(invalid >= 5, `未入力の項目にエラーが出ません（${invalid}件）`);
  expect(await page.evaluate(() => document.activeElement.id === 'company'), '最初のエラー項目にフォーカスが移りません');
  await page.fill('#company', 'ホテル テスト');
  await page.selectOption('#type', 'ホテル');
  await page.fill('#name', '山田');
  await page.fill('#email', 'bad');
  await page.fill('#message', 'コースで使いたいです');
  await page.check('#agree');
  await page.click('form [type="submit"]');
  expect((await page.locator('#email-error').textContent()).includes('メールアドレス'), 'メールの形のエラーが出ません');
  await page.fill('#email', 'yamada@example.com');
  await page.click('form [type="submit"]');
  const done = page.locator('[data-form-done]');
  expect(await done.isVisible(), '確認の表示が出ません');
  expect((await done.textContent()).includes('ホテル テスト'), '入力内容が確認に出ません');
});

await scenario('ニュースの絞り込み', { width: 1280, height: 900 }, async (page) => {
  await page.goto(BASE + 'news/index.html?category=seasonal');
  const visible = await page.locator('.news-row:visible').count();
  const all = await page.locator('.news-row').count();
  expect(visible > 0 && visible < all, 'URL の category で絞り込まれません');
  await page.click('[data-filter="all"]');
  expect((await page.locator('.news-row:visible').count()) === all, '「すべて」に戻りません');
});

// HTML の文法チェック（html-validate があれば）
try {
  const { HtmlValidate } = require('html-validate');
  const hv = new HtmlValidate({ extends: ['html-validate:recommended'], rules: { 'no-inline-style': 'off', 'void-style': 'off', 'no-trailing-whitespace': 'off', 'long-title': 'off', 'no-redundant-role': 'off', 'prefer-native-element': 'off', 'attribute-boolean-style': 'off', 'doctype-style': 'off', 'wcag/h63': 'off', 'no-implicit-button-type': 'off' } });
  for (const p of pages) {
    const report = await hv.validateFile(path.join(ROOT, p));
    for (const r of report.results) for (const m of r.messages) fail(p, `HTML ${m.ruleId} (${m.line}:${m.column}) ${m.message}`);
  }
  console.log('html-validate: 検査しました');
} catch (e) {
  if (e.code === 'MODULE_NOT_FOUND') skipped.push('HTML の文法（html-validate 未インストール）'); else throw e;
}

await browser.close();
server.close();

console.log(`${pages.length} ページ × ${viewports.length} 画面幅、axe ${axeCount} 回、操作シナリオ 6 本`);
if (skipped.length) { console.log(`\n未検査：${skipped.join('、')}。npm install のあと実行してください。`); if (!problems.length) process.exit(2); }
if (problems.length) {
  console.log(`\n問題 ${problems.length} 件:\n- ` + problems.join('\n- '));
  process.exit(1);
} else {
  console.log('問題 0 件');
}
