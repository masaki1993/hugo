// 受け入れ確認の自動テスト（Playwright）。使い方：node tests/e2e.js [ルート] [スクショ出力先]
// 流れ：回答6問 → 長押しで願いを込める → 扇をなぞる → 端のカードを押す（押したカードが抜き出されるか確認）
//       → 結果（スタンプ・唱える・ラッキー・拡大・シェア画像）→ ホーム → 図鑑 → 料金 → 同日の再訪 → 翌日
const { chromium, devices } = require('playwright');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || require('os').tmpdir();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let p = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'text/plain' });
  fs.createReadStream(p).pipe(res);
});

async function onboard(page, name, rel) {
  await page.click('#startBtn');
  await page.fill('#f-name', name);
  await page.click('#obNext');
  await page.click(`.option:nth-child(${rel})`);
  await page.click('#obNext');
  await page.fill('textarea', '彼と両想いになりたい');
  await page.click('#obNext');
  await page.click('#obSkip');
  await page.fill('textarea', 'LINEの返事が遅くて、気になってしまう');
  await page.click('#obNext');
  await page.click('#obSkip');
}
async function ritual(page) {
  const box = await page.locator('#deck').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2300);
  await page.mouse.up();
  await page.waitForSelector('#wheel:not([hidden]) .wcard');
  await page.waitForTimeout(1300); // 扇が広がりきるまで
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (n, full) => { await page.waitForTimeout(350); await page.screenshot({ path: `${OUT}/${n}.png`, fullPage: !!full }); };

  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  await shot('n01-home', true);
  await onboard(page, 'あかり', 1);
  await page.waitForSelector('#deck');
  await shot('n02-hold');
  // 少しだけ押して離す → リングが戻る
  const box = await page.locator('#deck').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.waitForTimeout(700);
  await shot('n03-holding');
  await page.mouse.up(); await page.waitForTimeout(300);
  console.log('after early release:', await page.textContent('[data-bind="drawSub"]'));
  await ritual(page);
  await shot('n04-wheel');

  // なぞって回す
  const st = await page.locator('#stage').boundingBox();
  const hot0 = await page.evaluate(() => document.querySelector('.wcard.hot').dataset.i);
  await page.mouse.move(st.x + st.width * 0.7, st.y + 200);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(st.x + st.width * 0.7 - k * 14, st.y + 200);
  await page.mouse.up();
  await page.waitForTimeout(900);
  const hot1 = await page.evaluate(() => document.querySelector('.wcard.hot').dataset.i);
  console.log('drag rotated the fan:', hot0, '->', hot1);

  // 中央ではない、見えている左寄りのカードを押す
  const target = await page.evaluate(() => {
    const cs = [...document.querySelectorAll('.wcard')].filter((c) => c.style.opacity !== '0');
    const hot = document.querySelector('.wcard.hot');
    const t = cs[Math.max(0, cs.indexOf(hot) - 3)];
    const r = t.getBoundingClientRect();
    return { i: t.dataset.i, x: r.left + r.width / 2, y: r.top + r.height * 0.3, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  });
  await page.mouse.click(target.x, target.y);
  await page.waitForTimeout(60);
  const fly0 = await page.evaluate(() => { const f = document.querySelector('.flyer'); if (!f) return null; const r = f.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
  const hiddenIdx = await page.evaluate(() => [...document.querySelectorAll('.wcard')].filter((c) => c.style.visibility === 'hidden').map((c) => c.dataset.i));
  console.log('picked card', target.i, 'hidden:', hiddenIdx, 'flyer starts at', fly0 && [Math.round(fly0.cx), Math.round(fly0.cy)], 'tapped at', [Math.round(target.cx), Math.round(target.cy)]);
  await page.waitForTimeout(500);
  await shot('n05-flying');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#toResultBtn')).visibility === 'visible', null, { timeout: 8000 });
  await shot('n06-reveal');
  console.log('revealed:', await page.textContent('[data-bind="revealName"]'), '| new:', await page.textContent('[data-bind="revealNew"]'));
  await page.click('#toResultBtn');
  await shot('n07-result', true);

  // ミッション・アファメーション・ラッキー・拡大・シェア
  await page.click('#missionBtn'); await page.waitForTimeout(500);
  const affs = page.locator('.affirm button');
  for (let k = 0; k < await affs.count(); k++) { await affs.nth(k).click(); await page.waitForTimeout(150); }
  console.log('omamori shown:', await page.locator('.omamori.show').count());
  const tiles = page.locator('.tile');
  for (let k = 0; k < 3; k++) await tiles.nth(k).click();
  await page.waitForTimeout(700);
  await shot('n08-result-played', true);
  await page.click('#zoomBtn'); await page.waitForTimeout(400);
  await shot('n09-zoom');
  await page.click('#lightboxClose');
  await page.click('#shareBtn');
  await page.waitForSelector('.share-preview', { timeout: 10000 });
  await page.waitForTimeout(500);
  await shot('n10-share');
  const shareSrc = await page.getAttribute('.share-preview', 'src');
  const b64 = await page.evaluate(async (u) => { const b = await (await fetch(u)).blob(); return await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(b); }); }, shareSrc);
  fs.writeFileSync(`${OUT}/n11-share-image.png`, Buffer.from(b64, 'base64'));
  await page.click('#shareClose');

  await page.click('.screen.is-active [data-go="home"]');
  await shot('n12-home-return', true);
  await page.click('.chip-btn[data-go="collection"]');
  await shot('n13-collection', true);
  await page.goto(base + '#home');
  await page.click('#continueBtn');
  await page.click('#planBtn');
  await page.click('#planBtn').catch(() => {});
  await shot('n14-paywall');

  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('akari-daily-card:v1')));
  console.log('EVENTS', s.events.map((e) => e.event_name).join(', '), '| users:', new Set(s.events.map((e) => e.user_id)).size);
  const card1 = Object.values(s.days)[0].cardId;

  // 同日の再訪：同じカード、日数は増えない、もう一度は引けない
  await page.goto(base + '#draw');
  await page.waitForTimeout(500);
  console.log('same-day revisit ->', page.url().split('#')[1], await page.textContent('[data-bind="resultName"]'), '(was', card1 + ')');
  await page.goto(base + '#home');
  console.log('day count', await page.textContent('[data-bind="dayCount"]'));

  // 翌日
  await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('akari-daily-card:v1')); x.debug.dayOffset = 1; localStorage.setItem('akari-daily-card:v1', JSON.stringify(x)); });
  await page.goto(base + '?debug=1#home');
  await page.click('#startBtn');
  await page.waitForSelector('#deck');
  await page.click('#skipRitual');
  await page.waitForSelector('#wheel:not([hidden]) .wcard');
  await page.waitForTimeout(1300);
  await page.keyboard.press('Tab');
  await page.focus('#wheel');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#toResultBtn')).visibility === 'visible', null, { timeout: 8000 });
  await page.click('#toResultBtn');
  await page.goto(base + '?debug=1#home');
  await page.waitForTimeout(400);
  console.log('day2 count', await page.textContent('[data-bind="dayCount"]'), 'dex', await page.textContent('[data-bind="dexCountChip"]'));
  await shot('n15-day2-home', true);

  console.log('ERRORS', errors);
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
