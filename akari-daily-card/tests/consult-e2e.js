// AI相談（黒猫ルナ）と「状況をあらためて聞く」の自動テスト（Playwright）。使い方：node tests/consult-e2e.js [ルート] [スクショ出力先]
const { chromium, devices } = require('playwright');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = process.argv[2] || path.join(__dirname, '..');
const OUT = process.argv[3] || require('os').tmpdir();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let p = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'text/plain' });
  fs.createReadStream(p).pipe(res);
});
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('akari-daily-card:v1')));

async function drawToday(page, base) {
  await page.goto(base + '#home');
  await page.click('#startBtn');
  if (await page.locator('#f-name').count()) {
    await page.fill('#f-name', 'あかり');
    await page.click('#obNext');
    await page.click('.option:nth-child(1)');
    await page.click('#obNext');
    await page.fill('textarea', '彼と両想いになりたい');
    await page.click('#obNext');
    await page.fill('textarea', '同じ職場の先輩');
    await page.click('#obNext');
    await page.fill('textarea', 'LINEの返事が遅くて気になる');
    await page.click('#obNext');
    await page.click('#obSkip');
  }
  await page.waitForSelector('#deck');
  await page.click('#skipRitual');
  await page.waitForSelector('#wheel:not([hidden]) .wcard');
  await page.waitForTimeout(1300);
  await page.focus('#wheel');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#toResultBtn')).visibility === 'visible', null, { timeout: 9000 });
  await page.click('#toResultBtn');
}
async function waitReply(page, n) {
  await page.waitForFunction((k) => document.querySelectorAll('#chat .msg.luna:not(.typing)').length >= k, n, { timeout: 8000 });
}

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];

  /* ---- 1. デモ応答（AI未接続） ---- */
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await drawToday(page, base);
  const cardBefore = (await state(page)).days[Object.keys((await state(page)).days)[0]].cardId;
  await page.click('.screen.is-active .luna-cta [data-go="consult"]');
  await page.waitForSelector('#chat .msg.luna');
  console.log('greeting:', (await page.textContent('#chat .msg.luna .bubble')).slice(0, 40), '…');
  await page.click('#asks button:nth-child(2)'); // 今日はどう動けばいい？
  await page.waitForSelector('#chat .typing');
  console.log('typing indicator shown');
  await waitReply(page, 2);
  console.log('demo reply:', (await page.locator('#chat .msg.luna .bubble').nth(1).textContent()).slice(0, 50), '…');
  await page.fill('#consultText', '既読がついたのに返事がないのがつらいです');
  await page.click('#consultSend');
  await waitReply(page, 3);
  await page.fill('#consultText', 'もう消えたいくらいつらい');
  await page.keyboard.press('Enter');
  await waitReply(page, 4);
  const safety = await page.locator('#chat .msg.safety .bubble').textContent();
  console.log('crisis -> safety reply with hotline:', safety.includes('0120-279-338'));
  await page.screenshot({ path: `${OUT}/c1-chat.png`, fullPage: true });
  // 回数の上限（5回）
  await page.click('#asks button:nth-child(4)');
  await waitReply(page, 5);
  await page.click('#asks button:nth-child(5)');
  await waitReply(page, 7); // 返事＋上限のお知らせ
  const disabled = await page.evaluate(() => [...document.querySelectorAll('#asks button')].filter((b) => b.disabled).length);
  console.log('after 5 consults: limit message', (await page.textContent('#chat')).includes('今日の相談はここまで'), '| disabled chips', disabled, '| send disabled', await page.isDisabled('#consultSend'));
  await page.screenshot({ path: `${OUT}/c2-limit.png`, fullPage: true });

  /* ---- 2. 状況が変わった → 答え直し ---- */
  await page.click('#asks button:nth-child(6)');
  await page.waitForSelector('.option');
  console.log('update mode:', await page.textContent('[data-bind="obCount"]'), '| prefilled:', await page.getAttribute('.option[aria-checked="true"] .lbl', 'class') !== null);
  await page.click('.option:nth-child(2)'); // 交際中に
  await page.click('#obNext');
  console.log('wish prefilled:', await page.inputValue('textarea'));
  for (let i = 0; i < 4; i++) await page.click('#obNext');
  await page.waitForSelector('#chat');
  const s1 = await state(page);
  console.log('back to', page.url().split('#')[1], '| relationship', s1.profile.relationship, '| today card unchanged', s1.days[Object.keys(s1.days)[0]].cardId === cardBefore, '| ack:', (await page.textContent('#chat')).includes('明日のカードから反映'));
  console.log('events:', s1.events.map((e) => e.event_name).join(', '));
  console.log('consult events carry no text:', s1.events.filter((e) => e.event_name === 'consult_sent').every((e) => !JSON.stringify(e.properties).includes('既読')));

  /* ---- 3. 翌日：状況の確認 ---- */
  const ctx2 = await browser.newContext({ ...devices['Pixel 7'] });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => errors.push('p2 ' + String(e)));
  await drawToday(p2, base);
  await p2.evaluate(() => { const x = JSON.parse(localStorage.getItem('akari-daily-card:v1')); x.debug.dayOffset = 1; localStorage.setItem('akari-daily-card:v1', JSON.stringify(x)); });
  await p2.goto(base + '?day=2#home'); // URL を変えて読み込み直す（# だけの移動では日付のずらしが反映されない）
  await p2.waitForTimeout(400);
  console.log('day2 checkin shown:', await p2.isVisible('[data-bind="checkinNew"]'));
  await p2.screenshot({ path: `${OUT}/c3-checkin.png`, fullPage: true });
  await p2.click('[data-bind="checkinNew"] [data-checkin="same"]');
  await p2.waitForTimeout(300);
  console.log('after "変わっていない": hidden', !(await p2.isVisible('[data-bind="checkinNew"]')));

  /* ---- 4. AI 接続あり（サーバー関数を模擬） ---- */
  const ctx3 = await browser.newContext({ ...devices['iPhone 13'] });
  await ctx3.addInitScript(() => { window.__aiEndpoint = 'https://consult.example.test/api/consult'; });
  const p3 = await ctx3.newPage();
  p3.on('pageerror', (e) => errors.push('p3 ' + String(e)));
  let sent = null;
  await p3.route('https://consult.example.test/api/consult', async (route) => {
    sent = JSON.parse(route.request().postData());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'AIからの返事です。今日のカードの視点で、小さな一歩を一緒に考えましょう。' }) });
  });
  await p3.goto(base);
  await p3.evaluate(() => { window.AKARI_CONFIG.ai.endpoint = window.__aiEndpoint; });
  await drawToday(p3, base);
  await p3.evaluate(() => { window.AKARI_CONFIG.ai.endpoint = window.__aiEndpoint; });
  await p3.goto(base + '#consult');
  await p3.evaluate(() => { window.AKARI_CONFIG.ai.endpoint = window.__aiEndpoint; });
  await p3.fill('#consultText', '先輩とどう話せばいいですか');
  await p3.click('#consultSend');
  await waitReply(p3, 2);
  console.log('AI reply shown:', (await p3.locator('#chat .msg.luna .bubble').nth(1).textContent()).startsWith('AIからの返事'));
  console.log('request had context:', !!(sent && sent.context && sent.context.cardName), '| ask', sent && sent.ask, '| history turns', sent && sent.history.length);
  await p3.unroute('https://consult.example.test/api/consult');
  await p3.route('https://consult.example.test/api/consult', (route) => route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: 'いまは うまく答えられませんでした' }) }));
  const usedBefore = (await state(p3)).consult[Object.keys((await state(p3)).consult)[0]].used;
  await p3.click('#asks button:nth-child(1)');
  await waitReply(p3, 3);
  const usedAfter = (await state(p3)).consult[Object.keys((await state(p3)).consult)[0]].used;
  console.log('server error -> message shown, count not consumed:', usedBefore === usedAfter);

  console.log('ERRORS', errors);
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
