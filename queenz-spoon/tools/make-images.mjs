// アイコンと SNS 共有用画像（OGP）を書き出します（写真ではなく、ロゴと文字だけの画像）。
//   node tools/make-images.mjs   ※ Playwright が必要
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { MARK, site } from './build.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fonts = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;1,500&family=Shippori+Mincho:wght@600&display=swap">';

const og = `<!doctype html><html lang="ja"><head><meta charset="utf-8">${fonts}<style>
body{margin:0;width:1200px;height:630px;background:#faf6f0;display:flex;align-items:center;justify-content:center;font-family:'Shippori Mincho',serif;color:#2a2420;position:relative;overflow:hidden}
.c{position:absolute;border-radius:50%;filter:blur(2px)}
.c1{width:560px;height:560px;left:-160px;top:-200px;background:radial-gradient(circle,#f1dde0,rgba(241,221,224,0) 70%)}
.c2{width:620px;height:620px;right:-200px;bottom:-260px;background:radial-gradient(circle,#efe0cc,rgba(239,224,204,0) 70%)}
.w{position:relative;text-align:center}
.logo{display:flex;align-items:center;justify-content:center;gap:22px;color:#2a2420}
.logo svg{width:44px;height:66px;color:#9e3b4e}
.word{font-family:'Cormorant Garamond',serif;font-weight:600;font-size:96px;line-height:1}
.z{font-style:italic;color:#9e3b4e}
p{font-size:40px;letter-spacing:.12em;margin:44px 0 0}
small{display:block;font-family:'Cormorant Garamond',serif;font-style:italic;font-size:30px;color:#9e3b4e;margin-top:18px;letter-spacing:.06em}
</style></head><body><div class="c c1"></div><div class="c c2"></div><div class="w"><div class="logo">${MARK}<span class="word">Queen<span class="z">’z</span> Spoon</span></div><p>${site.tagline}</p><small>${site.taglineEn}</small></div></body></html>`;

const icon = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;width:180px;height:180px;background:#9e3b4e;display:grid;place-items:center}svg{width:64px;height:96px;color:#faf6f0}</style></head><body>${MARK}</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(og, { waitUntil: 'networkidle' });
await page.screenshot({ path: path.join(ROOT, 'assets/img/og.png') });
await page.setViewportSize({ width: 180, height: 180 });
await page.setContent(icon);
await page.screenshot({ path: path.join(ROOT, 'assets/img/apple-touch-icon.png') });
await browser.close();
console.log('assets/img/og.png, assets/img/apple-touch-icon.png を書き出しました');
