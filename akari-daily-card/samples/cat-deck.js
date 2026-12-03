/*
 * 猫のタロット（ご提案用サンプル）
 * ------------------------------------------------------------
 * 朱里様の既存カード（ライダー版を猫でアレンジした手描き）とは被らないよう、
 * 次の方針でゼロから描いたオリジナル図案です。
 *   - 人物の構図をなぞらず、象徴を「小さな猫の線画＋紋章」で表す
 *   - 小アルカナの4スートを猫らしい道具に読み替える
 *       ワンド → ねこじゃらし / カップ → ミルクのカップ / ソード → 羽ペン / ペンタクル → 肉球のコイン
 *   - 季節の飾り（12月はクリスマス）は「重ねるレイヤー」なので、78枚 × 12か月を個別に描かずに済む
 * viewBox 0 0 240 400 / 図案の中心 (120,190)
 */
(function (global) {
  'use strict';

  const INK = '#4F4069';
  const GOLD = '#B7975A';
  const SOFT = '#EEE6F6';
  const PALE = '#FBF8FD';
  const CREAM = '#FFF9EE';
  const RED = '#B8473A';
  const GREEN = '#4E7A5C';

  let uid = 0;

  /* ---------- 小さな部品 ---------- */
  function starPts(cx, cy, R, r, n) {
    const p = [];
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const rad = i % 2 ? r : R;
      p.push((cx + rad * Math.cos(a)).toFixed(1) + ',' + (cy + rad * Math.sin(a)).toFixed(1));
    }
    return p.join(' ');
  }
  const star = (cx, cy, R, fill, n) => `<polygon points="${starPts(cx, cy, R, R * 0.42, n || 5)}" fill="${fill || GOLD}"/>`;
  const sparkle = (cx, cy, s, fill) =>
    `<path d="M${cx},${cy - s} Q${cx},${cy} ${cx + s},${cy} Q${cx},${cy} ${cx},${cy + s} Q${cx},${cy} ${cx - s},${cy} Q${cx},${cy} ${cx},${cy - s}Z" fill="${fill || GOLD}"/>`;
  const L = (d, w, c, extra) => `<path d="${d}" fill="none" stroke="${c || INK}" stroke-width="${w || 1.8}" stroke-linecap="round" stroke-linejoin="round" ${extra || ''}/>`;
  const leaf = (x, y, len, deg, fill) =>
    `<ellipse cx="${x}" cy="${y}" rx="${len / 2}" ry="${len / 5.2}" transform="rotate(${deg} ${x} ${y})" fill="${fill || 'none'}" stroke="${INK}" stroke-width="1.3"/>`;
  const heart = (cx, cy, s, fill, stroke) =>
    `<path d="M${cx},${cy + s * 0.9} C${cx - s * 1.4},${cy - s * 0.1} ${cx - s * 0.7},${cy - s * 1.2} ${cx},${cy - s * 0.45} C${cx + s * 0.7},${cy - s * 1.2} ${cx + s * 1.4},${cy - s * 0.1} ${cx},${cy + s * 0.9}Z" fill="${fill || 'none'}" stroke="${stroke || INK}" stroke-width="1.6" stroke-linejoin="round"/>`;

  /* 肉球（コインやワンポイントに） */
  function paw(cx, cy, s, fill) {
    const f = fill || INK;
    return `<g fill="${f}"><ellipse cx="${cx}" cy="${cy + s * 0.35}" rx="${s * 0.62}" ry="${s * 0.5}"/>` +
      [[-0.62, -0.28], [-0.22, -0.62], [0.22, -0.62], [0.62, -0.28]].map(([dx, dy]) => `<ellipse cx="${cx + dx * s}" cy="${cy + dy * s}" rx="${s * 0.21}" ry="${s * 0.27}"/>`).join('') + '</g>';
  }

  /*
   * 猫（おすわり）。(x,y) は足元の中心、s は大きさ
   * opt: flip（左右反転）, eyes: 'open'|'closed'|'up', tail: 'right'|'left'|'none', scarf（12月）, tabby（しま模様）
   */
  function cat(x, y, s, opt) {
    opt = opt || {};
    const eyes = opt.eyes || 'open';
    const ey = eyes === 'up' ? -61 : -58;
    const tailD = opt.tailD || 'M18,-8 C40,-6 46,-30 34,-40 C30,-43 26,-40 29,-36';
    let g = '';
    if (opt.tail !== 'none') g += L(tailD, 2.4);
    // 体
    g += `<path d="M-20,0 C-25,-18 -19,-40 0,-43 C19,-40 25,-18 20,0Z" fill="${opt.fill || CREAM}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
    g += L('M-6,-30 C-4,-22 4,-22 6,-30', 1.2, '#C9B9DE'); // 胸元のふわふわ
    // 耳
    g += `<path d="M-17,-64 L-15,-81 L-4,-72Z M17,-64 L15,-81 L4,-72Z" fill="${opt.fill || CREAM}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
    g += `<path d="M-14,-67 L-13.5,-76 L-8,-71Z M14,-67 L13.5,-76 L8,-71Z" fill="#F1C9CF"/>`;
    // 頭
    g += `<ellipse cx="0" cy="-58" rx="20" ry="16.5" fill="${opt.fill || CREAM}" stroke="${INK}" stroke-width="1.8"/>`;
    if (opt.tabby) g += L('M-4,-73 L-3,-68 M0,-74.5 L0,-69 M4,-73 L3,-68', 1.3, '#B79F7A');
    // 目
    if (eyes === 'closed') g += L(`M-11,${ey} Q-7.5,${ey + 3.5} -4,${ey} M4,${ey} Q7.5,${ey + 3.5} 11,${ey}`, 1.6);
    else g += `<ellipse cx="-7.5" cy="${ey}" rx="2.3" ry="2.9" fill="${INK}"/><ellipse cx="7.5" cy="${ey}" rx="2.3" ry="2.9" fill="${INK}"/><circle cx="-6.8" cy="${ey - 1}" r=".8" fill="#fff"/><circle cx="8.2" cy="${ey - 1}" r=".8" fill="#fff"/>`;
    // 鼻・口・ひげ・ほっぺ
    g += `<path d="M-2,-53.5 L2,-53.5 L0,-51Z" fill="#D98C97"/>`;
    g += L('M-3.5,-48.5 Q-1.5,-46.5 0,-49.5 Q1.5,-46.5 3.5,-48.5', 1.2);
    g += L('M-9,-51 L-21,-53 M-9,-49 L-21,-48 M9,-51 L21,-53 M9,-49 L21,-48', 0.9, '#8C80A2');
    g += `<ellipse cx="-12" cy="-51" rx="3" ry="1.6" fill="#F1C9CF" opacity=".8"/><ellipse cx="12" cy="-51" rx="3" ry="1.6" fill="#F1C9CF" opacity=".8"/>`;
    // 前足
    g += `<ellipse cx="-7.5" cy="-1" rx="6" ry="3.6" fill="${opt.fill || CREAM}" stroke="${INK}" stroke-width="1.6"/><ellipse cx="7.5" cy="-1" rx="6" ry="3.6" fill="${opt.fill || CREAM}" stroke="${INK}" stroke-width="1.6"/>`;
    // 12月：赤いマフラー
    if (opt.scarf) {
      g += `<path d="M-15,-44 C-6,-39 6,-39 15,-44 L16,-38 C6,-33 -6,-33 -16,-38Z" fill="${RED}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;
      g += `<path d="M8,-37 L13,-22 L7,-23 L4,-36Z" fill="${RED}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;
      g += L('M8.5,-24 L8,-21 M11,-24.5 L11.5,-21.5', 1, INK);
    }
    const tf = `translate(${x} ${y}) scale(${opt.flip ? -s : s} ${s})`;
    return `<g transform="${tf}">${g}</g>`;
  }

  /* 顔と前足だけ（テーブルの縁からのぞく） */
  function peekCat(x, y, s, opt) {
    opt = opt || {};
    let g = '';
    g += `<path d="M-17,-8 L-15,-25 L-4,-16Z M17,-8 L15,-25 L4,-16Z" fill="${CREAM}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
    g += `<path d="M-14,-11 L-13.5,-20 L-8,-15Z M14,-11 L13.5,-20 L8,-15Z" fill="#F1C9CF"/>`;
    g += `<path d="M-20,4 C-20,-12 -10,-18 0,-18 C10,-18 20,-12 20,4Z" fill="${CREAM}" stroke="${INK}" stroke-width="1.8"/>`;
    g += opt.closed ? L('M-11,-3 Q-7.5,0.5 -4,-3 M4,-3 Q7.5,0.5 11,-3', 1.6) : `<ellipse cx="-7.5" cy="-3" rx="2.3" ry="2.9" fill="${INK}"/><ellipse cx="7.5" cy="-3" rx="2.3" ry="2.9" fill="${INK}"/><circle cx="-6.8" cy="-4" r=".8" fill="#fff"/><circle cx="8.2" cy="-4" r=".8" fill="#fff"/>`;
    g += `<path d="M-2,1.5 L2,1.5 L0,4Z" fill="#D98C97"/>`;
    g += `<ellipse cx="-12" cy="3" rx="3" ry="1.6" fill="#F1C9CF" opacity=".8"/><ellipse cx="12" cy="3" rx="3" ry="1.6" fill="#F1C9CF" opacity=".8"/>`;
    g += `<ellipse cx="-10" cy="5" rx="5.5" ry="3.4" fill="${CREAM}" stroke="${INK}" stroke-width="1.5"/><ellipse cx="10" cy="5" rx="5.5" ry="3.4" fill="${CREAM}" stroke="${INK}" stroke-width="1.5"/>`;
    if (opt.scarf) g += `<path d="M-16,4 C-6,8 6,8 16,4 L16,8 C6,12 -6,12 -16,8Z" fill="${RED}" stroke="${INK}" stroke-width="1"/>`;
    return `<g transform="translate(${x} ${y}) scale(${opt.flip ? -s : s} ${s})">${g}</g>`;
  }

  /* ねこじゃらし（ワンド）：しなる茎の先に、ふさふさの穂 */
  function foxtail(x0, y0, tx, ty) {
    // 茎：根元 (x0,y0) から上へ伸び、先端 (tx,ty) へしなだれる
    const cx = x0 + 6, cy = ty - 30;
    let s = L(`M${x0},${y0} C${x0 - 4},${y0 - 60} ${cx},${cy} ${tx},${ty}`, 1.8);
    s += leaf(x0 - 6, y0 - 34, 18, 230, SOFT) + leaf(x0 + 5, y0 - 52, 16, -60, SOFT);
    // 穂：先端からさらに垂れる、毛羽立ったしずく形
    const ang = Math.atan2(ty - cy, tx - cx) * 180 / Math.PI;
    s += `<g transform="translate(${tx} ${ty}) rotate(${ang})">` +
      `<path d="M0,0 C6,-6 20,-7 30,-2 C34,0 34,2 30,4 C20,9 6,7 0,0Z" fill="#F3E7C9" stroke="${GOLD}" stroke-width="1.2"/>` +
      [6, 11, 16, 21, 26].map((x) => L(`M${x},-4.5 L${x + 2},-9 M${x},5 L${x + 2},9.5`, 0.9, GOLD)).join('') + '</g>';
    return s;
  }
  /* ミルクのカップ（カップ） */
  function cup(x, y, s, fill) {
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14,-18 L14,-18 L11,2 C10,6 -10,6 -11,2Z" fill="${fill || PALE}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>` +
      L('M14,-13 C22,-13 22,-3 12,-3', 1.8) + `<ellipse cx="0" cy="-18" rx="14" ry="3.2" fill="#FFFFFF" stroke="${INK}" stroke-width="1.5"/>` +
      paw(0, -7, 5, '#C9B9DE') + '</g>';
  }
  /* 羽ペン（ソード） */
  function quill(x, y, len, deg) {
    return `<g transform="translate(${x} ${y}) rotate(${deg})"><path d="M0,0 C-12,-${len * 0.35} -10,-${len * 0.8} 0,-${len} C10,-${len * 0.8} 12,-${len * 0.35} 0,0Z" fill="${PALE}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>` +
      L(`M0,8 L0,-${len - 6}`, 1.4) + [0.25, 0.4, 0.55, 0.7].map((t) => L(`M0,-${len * t} L-7,-${len * t + 6} M0,-${len * t} L7,-${len * t + 6}`, 0.9, '#B3A6C8')).join('') +
      `<path d="M-2,8 L2,8 L0,16Z" fill="${GOLD}"/></g>`;
  }
  /* 肉球のコイン（ペンタクル） */
  function coin(x, y, r) {
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#F6EBD2" stroke="${GOLD}" stroke-width="2.2"/><circle cx="${x}" cy="${y}" r="${r - 5}" fill="none" stroke="${GOLD}" stroke-width="0.9" stroke-dasharray="2 3"/>` + paw(x, y + 1, r * 0.42, GOLD);
  }

  /* ---------- カードのデータ（サンプル8枚） ---------- */
  const SAMPLES = [
    {
      id: 'fool', arcana: 'major', top: '0', name: '愚者', en: 'THE FOOL',
      motif: '風呂敷包みを横に置き、蝶を見上げる子猫。点線の小道が星へ続く',
      meaning: '始まり、自由、まだ形の決まっていない可能性',
      art: (o) => L('M118,206 C130,190 136,170 150,156 C158,148 164,136 170,126', 1.6, INK, 'stroke-dasharray="2 6"') +
        star(172, 120, 11) + sparkle(144, 140, 4) + sparkle(74, 160, 3.5) + sparkle(86, 128, 2.5) +
        `<g transform="translate(134 176) rotate(-12)">${leaf(-6, -4, 15, 210, SOFT)}${leaf(6, -4, 15, -30, SOFT)}${leaf(-4, 5, 10, 150, SOFT)}${leaf(4, 5, 10, 30, SOFT)}${L('M0,-9 L0,9', 1.4)}${L('M0,-9 C-2,-14 -5,-15 -7,-15 M0,-9 C2,-14 5,-15 7,-15', 1)}</g>` +
        `<path d="M132,254 C128,240 138,232 150,234 C162,232 170,240 166,254Z" fill="${SOFT}" stroke="${INK}" stroke-width="1.6"/>` + L('M144,234 L150,226 L156,234', 1.6) + paw(149, 245, 4, '#C9B9DE') +
        cat(96, 266, 1, { eyes: 'up', tabby: true, scarf: o.season === 'dec' })
    },
    {
      id: 'lovers', arcana: 'major', top: 'VI', name: '恋人', en: 'THE LOVERS',
      motif: '寄りそう二匹。前足をつなぐ赤い糸が、まんなかでハートを結ぶ',
      meaning: '選択、調和、心の通い合い',
      art: (o) => L('M94,132 A28,28 0 0 1 146,132', 1.6, GOLD) + L('M120,118 L120,108 M102,124 L96,116 M138,124 L144,116 M88,136 L80,132 M152,136 L160,132', 1.4, GOLD) +
        cat(90, 262, 0.92, { eyes: 'closed', scarf: o.season === 'dec', tailD: 'M-18,-8 C-36,-8 -42,-28 -32,-38' }) +
        cat(150, 262, 0.92, { eyes: 'closed', flip: true, tabby: true, scarf: o.season === 'dec', tailD: 'M-18,-8 C-36,-8 -42,-28 -32,-38' }) +
        L('M97,260 C108,258 116,246 112,234 C106,222 120,216 120,228 C120,216 134,222 128,234 C124,246 132,258 143,260', 1.7, '#C0574A') +
        sparkle(120, 168, 6) + sparkle(104, 176, 2.5) + sparkle(136, 176, 2.5)
    },
    {
      id: 'star', arcana: 'major', top: 'XVII', name: '星', en: 'THE STAR',
      motif: '泉のほとりで、大きな星に目を閉じて願う猫',
      meaning: '希望、癒し、願いを持ち続けること',
      art: (o) => `<polygon points="${starPts(120, 150, 30, 11, 8)}" fill="${PALE}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><polygon points="${starPts(120, 150, 16, 6.5, 8)}" fill="${GOLD}"/>` +
        [[74, 128], [166, 128], [64, 168], [176, 168], [84, 200], [156, 200], [120, 110]].map(([x, y]) => star(x, y, 5, GOLD, 8)).join('') +
        `<ellipse cx="120" cy="262" rx="48" ry="7" fill="none" stroke="${INK}" stroke-width="1.3"/><ellipse cx="120" cy="262" rx="30" ry="4.4" fill="none" stroke="${GOLD}" stroke-width="1.1"/>` +
        cat(120, 258, 0.95, { eyes: 'closed', scarf: o.season === 'dec' })
    },
    {
      id: 'sun', arcana: 'major', top: 'XIX', name: '太陽', en: 'THE SUN',
      motif: 'ひまわりの横で、ひなたぼっこをする猫',
      meaning: '喜び、素直さ、明るい生命力',
      art: (o) => {
        let rays = '';
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8, r1 = 28, r2 = i % 2 ? 36 : 43;
          rays += L(`M${(120 + r1 * Math.cos(a)).toFixed(1)},${(148 + r1 * Math.sin(a)).toFixed(1)} L${(120 + r2 * Math.cos(a)).toFixed(1)},${(148 + r2 * Math.sin(a)).toFixed(1)}`, i % 2 ? 1.2 : 1.8, i % 2 ? INK : GOLD);
        }
        let petals = '';
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5, px = 164 + 10 * Math.cos(a), py = 214 + 10 * Math.sin(a);
          petals += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="5.5" ry="2.8" transform="rotate(${i * 36} ${px.toFixed(1)} ${py.toFixed(1)})" fill="${GOLD}"/>`;
        }
        return rays + `<circle cx="120" cy="148" r="23" fill="${PALE}" stroke="${INK}" stroke-width="1.8"/><circle cx="120" cy="148" r="13" fill="#F6EBD2" stroke="${GOLD}" stroke-width="1.2"/>` +
          L('M164,266 C164,248 166,236 164,222', 1.6) + leaf(156, 246, 13, 210, SOFT) + petals + `<circle cx="164" cy="214" r="5" fill="${SOFT}" stroke="${INK}" stroke-width="1.3"/>` +
          cat(104, 266, 0.95, { eyes: 'closed', tabby: true, scarf: o.season === 'dec' });
      }
    },
    {
      id: 'wands-ace', arcana: 'minor', suit: 'wands', top: 'ACE · WANDS', name: 'ワンドのエース', en: 'ACE OF WANDS',
      motif: 'ワンド＝ねこじゃらし。一本のねこじゃらしに、猫がそっと手をのばす',
      meaning: '情熱の始まり、ひらめき、行動のきっかけ',
      art: (o) => foxtail(158, 266, 128, 150) + sparkle(168, 128, 5) + sparkle(98, 138, 3.5) + sparkle(152, 204, 2.5) +
        cat(102, 266, 0.98, { eyes: 'up', scarf: o.season === 'dec' })
    },
    {
      id: 'cups-2', arcana: 'minor', suit: 'cups', top: 'II · CUPS', name: 'カップの2', en: 'TWO OF CUPS',
      motif: 'カップ＝ミルクのカップ。テーブル越しにのぞく二匹、湯気がハートに',
      meaning: '心の通い合い、パートナーシップ、歩み寄り',
      art: (o) => L('M120,180 C108,170 112,156 120,162 C128,156 132,170 120,180', 1.6, GOLD) +
        L('M100,196 C96,186 104,180 100,170', 1.2, '#B3A6C8') + L('M140,196 C144,186 136,180 140,170', 1.2, '#B3A6C8') +
        peekCat(76, 232, 1.22, { scarf: o.season === 'dec' }) + peekCat(164, 232, 1.22, { flip: true, closed: true, scarf: o.season === 'dec' }) +
        `<rect x="44" y="236" width="152" height="10" rx="5" fill="${SOFT}" stroke="${INK}" stroke-width="1.6"/>` +
        cup(103, 234, 1) + cup(137, 234, 1) + sparkle(120, 140, 4)
    },
    {
      id: 'swords-ace', arcana: 'minor', suit: 'swords', top: 'ACE · SWORDS', name: 'ソードのエース', en: 'ACE OF SWORDS',
      motif: 'ソード＝羽ペン。まっすぐ立つ一本の羽ペンと、それを見つめる猫',
      meaning: '明晰さ、決断、本当の気持ちを言葉にする',
      art: (o) => quill(144, 238, 104, 6) + sparkle(150, 116, 6) + sparkle(116, 150, 3) + sparkle(166, 160, 3) +
        cat(98, 266, 0.92, { eyes: 'up', tabby: true, scarf: o.season === 'dec' })
    },
    {
      id: 'pentacles-ace', arcana: 'minor', suit: 'pentacles', top: 'ACE · PENTACLES', name: 'ペンタクルのエース', en: 'ACE OF PENTACLES',
      motif: 'ペンタクル＝肉球のコイン。ふかふかのクッションに座る猫と、浮かぶコイン',
      meaning: '実り、安定、目に見える形になっていくこと',
      art: (o) => coin(120, 146, 26) + sparkle(84, 132, 4) + sparkle(156, 128, 4) +
        `<path d="M70,262 C64,248 78,240 120,240 C162,240 176,248 170,262Z" fill="${SOFT}" stroke="${INK}" stroke-width="1.6"/>` + `<circle cx="72" cy="258" r="3" fill="${GOLD}"/><circle cx="168" cy="258" r="3" fill="${GOLD}"/>` +
        cat(120, 248, 0.9, { eyes: 'up', scarf: o.season === 'dec' })
    }
  ];

  /* ---------- 季節のレイヤー（12月：クリスマス） ---------- */
  function holly(x, y, flip) {
    const f = flip ? -1 : 1;
    return `<g transform="translate(${x} ${y}) scale(${f} 1)">` +
      `<path d="M0,0 C6,-3 10,-10 18,-9 C15,-5 18,-1 14,2 C18,5 14,8 10,7 C6,9 3,4 0,0Z" fill="${GREEN}" stroke="${INK}" stroke-width="1"/>` +
      `<path d="M0,0 C-1,6 3,12 1,19 C5,16 9,18 9,13 C13,13 12,8 9,6 C10,2 4,1 0,0Z" fill="${GREEN}" stroke="${INK}" stroke-width="1"/>` +
      `<circle cx="2" cy="-1" r="3.2" fill="${RED}"/><circle cx="-3" cy="2" r="3" fill="${RED}"/><circle cx="3" cy="4" r="2.8" fill="${RED}"/></g>`;
  }
  function seasonLayer(season, id) {
    if (season !== 'dec') return { bg: '', fg: '', halo: [ '#FFFFFF', SOFT ] };
    let snow = '';
    const r = mulberry(id.length * 97 + 13);
    for (let i = 0; i < 26; i++) {
      const x = 22 + r() * 196, y = 60 + r() * 230;
      if (Math.hypot(x - 120, y - 190) < 84) continue;
      snow += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.9 + r() * 1.6).toFixed(1)}" fill="#FFFFFF" stroke="#D5DDEA" stroke-width=".5"/>`;
    }
    return {
      bg: snow,
      fg: holly(28, 30) + holly(212, 30, true) + holly(28, 370) + holly(212, 370, true),
      halo: ['#FFFFFF', '#E9EEF6']
    };
  }
  function mulberry(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function renderCatCard(card, opts) {
    opts = opts || {};
    const id = 'k' + (++uid);
    const S = seasonLayer(opts.season, card.id);
    const dec = opts.season === 'dec';
    const nameSize = card.name.length > 7 ? 15 : card.name.length > 4 ? 17 : 22;
    const topSize = card.top.length > 4 ? 10.5 : 16;
    const h = card.top.length * (card.top.length > 4 ? 3.6 : 6.2) + 9;
    return `<svg class="card-svg" viewBox="0 0 240 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${card.name}（${dec ? '12月版' : '通常版'}）">
      <defs>
        <linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dec ? '#FBFBFD' : '#FDFAF4'}"/><stop offset="1" stop-color="${dec ? '#EEF1F7' : '#F4EDDF'}"/></linearGradient>
        <radialGradient id="${id}halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${S.halo[0]}"/><stop offset="1" stop-color="${S.halo[1]}"/></radialGradient>
        <clipPath id="${id}clip"><circle cx="120" cy="190" r="80"/></clipPath>
      </defs>
      <rect width="240" height="400" rx="16" fill="url(#${id}bg)"/>
      ${S.bg}
      <rect x="7" y="7" width="226" height="386" rx="12" fill="none" stroke="${dec ? RED : GOLD}" stroke-width="1.4"/>
      <rect x="14" y="14" width="212" height="372" rx="8" fill="none" stroke="${GOLD}" stroke-width="0.7"/>
      ${dec ? '' : sparkle(26, 26, 4) + sparkle(214, 26, 4) + sparkle(26, 374, 4) + sparkle(214, 374, 4)}
      <text x="120" y="49" text-anchor="middle" font-family="'Shippori Mincho','Hiragino Mincho ProN',serif" font-size="${topSize}" letter-spacing="${card.top.length > 4 ? 1.6 : 3}" fill="${INK}">${card.top}</text>
      <path d="M${120 - h - 14},44.5 L${120 - h},44.5 M${120 + h},44.5 L${120 + h + 14},44.5" stroke="${GOLD}" stroke-width="1"/>
      <circle cx="120" cy="190" r="80" fill="url(#${id}halo)" stroke="#DCCDEC" stroke-width="1.2"/>
      <circle cx="120" cy="190" r="86" fill="none" stroke="${GOLD}" stroke-width="0.6" stroke-dasharray="1 5"/>
      <g clip-path="url(#${id}clip)">${card.art({ season: opts.season })}</g>
      ${paw(120, 300, 5.5, dec ? RED : '#C9B9DE')}
      <text x="120" y="330" text-anchor="middle" font-family="'Shippori Mincho','Hiragino Mincho ProN',serif" font-size="${nameSize}" font-weight="600" letter-spacing="${nameSize < 18 ? 1 : 2}" fill="${INK}">${card.name}</text>
      <text x="120" y="354" text-anchor="middle" font-family="'Cormorant Garamond','Times New Roman',serif" font-size="9" letter-spacing="2.2" fill="#86682F">${card.en}</text>
      ${S.fg}
    </svg>`;
  }

  function renderCatBack(opts) {
    opts = opts || {};
    const id = 'kb' + (++uid);
    const dec = opts.season === 'dec';
    // 三日月の上で丸くなって眠る猫
    return `<svg class="card-svg" viewBox="0 0 240 400" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9B5E0"/><stop offset=".55" stop-color="#A68BC7"/><stop offset="1" stop-color="#8A6DAF"/></linearGradient></defs>
      <rect width="240" height="400" rx="16" fill="url(#${id})"/>
      <rect x="8" y="8" width="224" height="384" rx="12" fill="none" stroke="${dec ? '#F3D7D2' : '#F1E3C2'}" stroke-width="1.4"/>
      <rect x="15" y="15" width="210" height="370" rx="8" fill="none" stroke="#F1E3C2" stroke-width="0.6"/>
      <circle cx="120" cy="200" r="74" fill="none" stroke="#F1E3C2" stroke-width="1.2"/>
      <path d="M86,214 A44,44 0 1 0 170,186 A36,40 0 1 1 86,214Z" fill="#F6EBD2" transform="rotate(-10 120 200)"/>
      <g transform="translate(122 196)">
        <path d="M-30,6 C-32,-12 -14,-22 4,-20 C22,-18 32,-6 28,6Z" fill="#FFF9EE" stroke="${INK}" stroke-width="1.6"/>
        <path d="M-30,6 C-36,-6 -30,-18 -20,-16" fill="none" stroke="${INK}" stroke-width="1.6"/>
        <path d="M14,-18 L18,-30 L24,-19Z M24,-14 L32,-24 L32,-12Z" fill="#FFF9EE" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M16,-8 Q19,-6 22,-8" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M28,6 C10,14 -14,14 -30,6" fill="none" stroke="${INK}" stroke-width="1.6"/>
        <path d="M-26,8 C-10,20 20,18 30,4" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
        ${dec ? `<path d="M10,-20 C14,-16 26,-14 30,-18 L30,-14 C26,-10 14,-12 10,-16Z" fill="${RED}"/>` : ''}
      </g>
      ${sparkle(158, 150, 6, '#FFFFFF')}${sparkle(80, 160, 4, '#FFFFFF')}${sparkle(160, 246, 4, '#FFFFFF')}
      ${paw(120, 316, 6, '#D0563E')}
      ${sparkle(120, 40, 6, '#F6EBD2')}${sparkle(120, 360, 6, '#F6EBD2')}
      ${dec ? holly(30, 32) + holly(210, 32, true) : ''}
    </svg>`;
  }

  global.AKARI_CAT_DECK = { SAMPLES, renderCatCard, renderCatBack };
})(window);
