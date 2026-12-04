// 文言チェック：78枚 × 5状況 × 7回答パターン × 朝夜（5,460通り）を検査する。使い方：node tests/content-check.js
global.window = global;
const d = process.argv[2] || require('path').join(__dirname, '..');
require(d + '/config.js'); require(d + '/minor-cards.js'); require(d + '/cards.js'); require(d + '/generator.js');
const G = window.AKARI_GEN, { CARDS, REL } = window.AKARI_CARDS, CFG = window.AKARI_CONFIG;
const profiles = [
  { name: 'みき', worry: '', wish: '' },
  { name: 'みき', worry: '返事が来なくて不安', wish: '両想いになりたい' },
  { name: 'あや', worry: '元彼のことが忘れられない', wish: '復縁したい', situation: '別れて3ヶ月' },
  { name: 'ゆう', worry: '結婚の話が進まない', wish: 'プロポーズされたい' },
  { name: 'ゆう', worry: '', wish: '週末デートしたい' },
  { name: 'ゆうちゃん', worry: '自分に自信がない', wish: '大切にされたい', idealDay: '一緒に旅行' },
  { name: 'Ri', worry: 'なんとなくモヤモヤ', wish: 'よく分からない' }
];
const issues = [];
let n = 0, minL = 999, maxL = 0;
for (const c of CARDS) for (const r of REL) for (const p of profiles) for (const mode of ['morning', 'night']) {
  n++;
  const prof = { ...p, relationship: r };
  const it = G.composeInterpretation(c, prof, mode, G.mulberry32(n));
  const L = G.len(it.text); minL = Math.min(minL, L); maxL = Math.max(maxL, L);
  if (L < 200 || L > 300) issues.push(['length', c.id, r, L]);
  const affs = c.affirmations.slice(0, 2);
  const all = [it.text, it.action, ...affs].join('\n');
  CFG.method.avoidPhrases.forEach((ph) => { if (all.includes(ph)) issues.push(['avoid', ph, c.id, r]); });
  if (/今日は、[^。]*今日/.test(it.text)) issues.push(['double-today', c.id, r]);
  if (mode === 'night' && /今日は、/.test(it.actionSentence)) issues.push(['night-today', c.id]);
  // 共感文と前置きで同じ言い回しが繰り返されていないか（8文字以上の共通部分）
  for (let i = 0; i + 8 <= it.empathy.length; i++) { const sub = it.empathy.slice(i, i + 8); if (it.bridge.includes(sub)) { issues.push(['repeat', c.id, r, sub]); break; } }
  if (!/(ましょう|大丈夫です)$/.test(it.action)) issues.push(['action-end', c.id, r, it.action]);
  const lk = G.pickLucky(c, 'seed' + n);
  if (!lk.color || !lk.item || !lk.time || !/^#[0-9A-F]{6}$/i.test(lk.colorHex)) issues.push(['lucky', c.id]);
}
const uniq = {};
issues.forEach((i) => { const k = i[0]; uniq[k] = (uniq[k] || 0) + 1; });
console.log(`combos ${n}  len ${minL}-${maxL}`);
console.log('issues', uniq, issues.slice(0, 5));
