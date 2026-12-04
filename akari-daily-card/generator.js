/*
 * 生成ロジック（本番ではサーバー側：カード選定 → Claude API → TTS）
 * ------------------------------------------------------------
 * デモでは API キーをブラウザに置けないため、同じ入出力の形を保った
 * ローカル生成器で代替しています。
 *   入力 : { userId, dateJst, profile }
 *   出力 : { cardId, interpretation:{morning,night}, action, affirmations, lucky, reflected, checks }
 * 本番へ移すときは generateDaily() を「サーバーの /api/daily を叩く関数」に
 * 差し替えるだけで、画面側は変更不要です。
 */
(function (global) {
  'use strict';

  const CFG = global.AKARI_CONFIG;
  const { CARDS, REL } = global.AKARI_CARDS;

  /* ---------- 日本時間 ---------- */
  function jstParts(date) {
    const f = new Intl.DateTimeFormat('en-CA', {
      timeZone: CFG.time.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'
    });
    const o = {};
    f.formatToParts(date).forEach((p) => { o[p.type] = p.value; });
    return {
      date: `${o.year}-${o.month}-${o.day}`,
      year: +o.year, month: +o.month, day: +o.day,
      hour: +o.hour % 24, minute: +o.minute,
      weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday)
    };
  }
  const WD = ['日', '月', '火', '水', '木', '金', '土'];
  function formatDateJa(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return `${m}月${d}日（${WD[wd]}）`;
  }
  function addDays(dateStr, n) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d + n));
    return t.toISOString().slice(0, 10);
  }

  /* ---------- シード付き乱数 ---------- */
  function hash32(str) {
    // FNV-1a
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seedFor(userId, dateJst) {
    return CFG.draw.seedFormat.replace('{userId}', userId).replace('{dateJst}', dateJst);
  }

  /* ---------- カード選定（恋愛状況で重み付け） ---------- */
  function pickCard(userId, dateJst, relationship, previousCardId) {
    const relIdx = Math.max(0, REL.indexOf(relationship));
    const rnd = mulberry32(hash32(seedFor(userId, dateJst)));
    const weights = CARDS.map((c) => {
      let w = c.weights[relIdx];
      // 前日と同じカードは選ばれにくく（連続で同じだと体験として弱いため）
      if (previousCardId && c.id === previousCardId) w *= 0.15;
      return w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rnd() * total;
    for (let i = 0; i < CARDS.length; i++) {
      r -= weights[i];
      if (r <= 0) return { card: CARDS[i], rnd };
    }
    return { card: CARDS[CARDS.length - 1], rnd };
  }

  /* ---------- 自由記述の読み取り（文面は引用せず、カテゴリだけ使う） ---------- */
  const WORRY = [
    { id: 'waiting', re: /返事|返信|既読|未読|連絡|LINE|ライン|ﾗｲﾝ|メッセージ|DM|メール|電話/i,
      text: '返事が気になる{tw}は、何度も画面を見てしまうことがあります。', label: '連絡・返事を待つ気持ち' },
    { id: 'jealousy', re: /嫉妬|やきもち|ヤキモチ|浮気|他の(女|男|人)|ライバル|元カノ|元カレの影/,
      text: '誰かと比べてしまう気持ちは、それだけ大切に思っている証でもあります。', label: '比べてしまう気持ち' },
    { id: 'conflict', re: /喧嘩|けんか|ケンカ|すれ違|言い合い|怒|冷た|そっけな|イライラ/,
      text: 'すれ違いのあとは、どちらから歩み寄ればいいのか迷ってしまいますね。', label: 'すれ違い・言い合い' },
    { id: 'past', re: /元彼|元カレ|元恋人|元夫|別れ|振られ|ふられ|フラれ|ブロック|復縁/,
      text: '終わった形を思い出すたびに、胸がぎゅっとなる日もありますね。', label: '過去の別れ' },
    { id: 'distance', re: /会えない|遠距離|距離|忙し|時間がない|すれちがい/,
      text: '会えない時間が続くと、心の距離まで遠く感じることがあります。', label: '会えない・距離' },
    { id: 'feelings', re: /気持ち|本音|脈|どう思|好きなのか|好きかどうか|興味/,
      text: '相手の気持ちが見えないと、小さなしぐさにも意味を探してしまいますね。', label: '相手の気持ちが見えない' },
    { id: 'future', re: /結婚|将来|未来|このまま|先が|年齢|親/,
      text: 'この先がはっきりしないと、今の幸せまで揺らいで感じることがあります。', label: 'この先への迷い' },
    { id: 'meeting', re: /出会い|出会え|いい人|マッチング|アプリ|紹介|お見合い/,
      text: 'なかなか縁が見えないと、焦りが少しずつたまっていきますね。', label: '出会いへの焦り' },
    { id: 'confidence', re: /自信|自分なんて|私なんて|可愛く|かわいく|魅力|容姿|太|ブス/,
      text: '自分に自信が持てない日は、自分のいいところを見落としがちです。', label: '自分への自信' },
    { id: 'anxiety', re: /不安|怖|こわ|心配|モヤモヤ|もやもや|寂し|さみし|つら|辛|苦し/,
      text: '言葉にしにくい不安を抱えたまま、{tw}を迎えることもありますね。', label: '言葉にしにくい不安' }
  ];
  const WORRY_DEFAULT = {
    kataomoi: { text: '想いを胸にしまったまま過ごす{tw}は、少しだけ心が忙しくなりますね。', label: '片思い（回答なし）' },
    kosai: { text: '大切な人がいるからこそ、小さなことで心が揺れる{tw}もありますね。', label: '交際中（回答なし）' },
    fukuen: { text: 'あの人を想う気持ちが、ふと戻ってくる{tw}もありますね。', label: '復縁希望（回答なし）' },
    konkatsu: { text: 'これからの出会いを思うと、期待と迷いが一緒にやってきますね。', label: '婚活中（回答なし）' },
    kaizen: { text: '近くにいるからこそ、伝えきれない思いがたまっていくこともありますね。', label: '関係改善（回答なし）' }
  };

  const WISH = [
    { id: 'marriage', re: /結婚|プロポーズ|入籍|家族|夫婦/, phrase: '一緒に未来を歩ける関係', aff: '私は、大切な人と未来を育てていく力を持っています。' },
    { id: 'reunion', re: /復縁|やり直|戻り|戻れ|もう一度|より戻/, phrase: 'もう一度向き合える関係', aff: '私は、どんな形の未来も受けとめられる私でいます。' },
    { id: 'together', re: /付き合|両想い|両思い|恋人|彼女に|彼氏に|告白/, phrase: '想いが通じ合う関係', aff: '私は、想いを通わせる力を持っています。' },
    { id: 'peace', re: /穏やか|安心|喧嘩しない|仲良く|笑顔|笑い合|大切にされ|優しく/, phrase: '穏やかに笑い合える関係', aff: '私は、穏やかな愛を育てる力を持っています。' },
    { id: 'contact', re: /連絡|LINE|ライン|話したい|会話|電話/i, phrase: '気軽に言葉を交わせる関係', aff: '私の言葉は、やさしく相手に届いていきます。' },
    { id: 'date', re: /デート|旅行|会いたい|一緒に過ご|一緒にいたい|週末/, phrase: '一緒に過ごす時間が増えること', aff: '私は、大切な人と過ごす時間を心から味わえます。' },
    { id: 'meet', re: /出会|運命の人|いい人|素敵な人/, phrase: '心から大切にし合える人との出会い', aff: '私は、大切にし合える縁を迎える準備ができています。' }
  ];
  const WISH_DEFAULT = {
    kataomoi: 'この想いを大切にしながら',
    kosai: '二人の時間を大切にしながら',
    fukuen: '今の自分を大切にしながら',
    konkatsu: '自分らしいご縁を信じながら',
    kaizen: '二人の関係を思うあなただからこそ'
  };

  function classifyWorry(profile) {
    const src = [profile.worry, profile.situation].filter(Boolean).join(' ');
    if (src.trim()) {
      for (const w of WORRY) if (w.re.test(src)) return { ...w, from: profile.worry && w.re.test(profile.worry) ? 'worry' : 'situation' };
    }
    const d = WORRY_DEFAULT[profile.relationship] || WORRY_DEFAULT.kataomoi;
    return { id: 'default', text: d.text, label: d.label, from: null };
  }
  function classifyWish(profile) {
    const src = [profile.wish, profile.idealDay].filter(Boolean).join(' ');
    if (src.trim()) {
      for (const w of WISH) if (w.re.test(src)) return { ...w, from: profile.wish && w.re.test(profile.wish) ? 'wish' : 'idealDay' };
      // キーワードが拾えなくても願いの入力はある → 汎用の言い換え
      return { id: 'generic', phrase: 'あなたが思い描く恋のかたち', from: profile.wish ? 'wish' : 'idealDay' };
    }
    return null;
  }

  /* ---------- 文字数（サロゲートペア対応） ---------- */
  const len = (s) => Array.from(s).length;

  /* ---------- 解釈文の組み立て（200〜300字に収める） ---------- */
  function composeInterpretation(card, profile, mode, rnd) {
    const tw = mode === 'night' ? '夜' : '朝';
    const rel = profile.relationship || 'kataomoi';
    const worry = classifyWorry(profile);
    const wish = classifyWish(profile);
    const action = card.actions[rel];

    const empathy = worry.text.replace('{tw}', tw);
    const cardIntro = `今日のカードは「${card.name}」。`;
    const bridge = wish ? `${wish.phrase}を願う気持ちを大切にしながら、` : `${WISH_DEFAULT[rel]}、`;
    // 夜は「今日のカード」を受け取りつつ、行動は眠る前か明日の朝に置く
    const actionSentence = mode === 'night' ? `眠る前のひとときか明日の朝に、${action}。` : `今日は、${action}。`;
    const fillers = [
      '小さな一歩で、十分です。',
      'できなかった日も、自分を責めなくて大丈夫。',
      'あなたのペースで、ゆっくりいきましょう。'
    ];

    let parts = [empathy, cardIntro + card.love, bridge + actionSentence];
    const extras = [];
    let text = parts.join('');
    const { min, max } = CFG.method.interpretationLength;
    let fi = Math.floor(rnd() * fillers.length);
    let guard = 0;
    // 下限ぎりぎりを避け、220字前後を目安に一文ずつ足す
    while ((len(text) < min + 20 && guard < 2) || (len(text) < min && guard < fillers.length)) {
      guard++;
      const f = fillers[fi % fillers.length];
      parts.push(f);
      extras.push(f);
      fi++;
      text = parts.join('');
    }
    if (len(text) > max) {
      // 橋渡しを短くする → それでも超えるなら共感文を外す
      parts[2] = actionSentence;
      text = parts.join('');
      if (len(text) > max) { parts.shift(); text = parts.join(''); }
    }
    return { text, action, worry, wish, empathy, cardLove: card.love, bridge, actionSentence, extras };
  }

  function pickAffirmations(card, wish, rnd) {
    const idx = [0, 1, 2].sort(() => rnd() - 0.5).slice(0, 2);
    const list = idx.sort().map((i) => card.affirmations[i]);
    if (wish && wish.aff) list.push(wish.aff);
    return list.slice(0, CFG.method.affirmationCount.max);
  }

  /* ---------- 呼び名 ---------- */
  function callName(name) {
    const n = (name || '').trim();
    if (!n) return '';
    if (/(さん|ちゃん|くん|君|様|さま|たん|氏)$/.test(n)) return n;
    return n + 'さん';
  }

  function sentences(text) {
    // 古い iOS Safari は後読み正規表現に未対応のため match で分割
    return (text.match(/[^。！？]+[。！？]?/g) || []).map((s) => s.trim()).filter(Boolean);
  }

  /* ---------- 今日のラッキー（カードのスート・日付で決まる、遊びの要素） ---------- */
  const LUCKY = {
    major: {
      colors: [['藤色', '#B39DDB'], ['ローズピンク', '#E39AAE'], ['ミッドナイトブルー', '#3A3160'], ['月白', '#EDEAF4']],
      items: ['星のモチーフの小物', '月のチャーム', 'お気に入りのリボン', '白いハンカチ', 'ハーブティー']
    },
    wands: {
      colors: [['夕焼けオレンジ', '#E8894A'], ['ひまわりイエロー', '#E9B949'], ['テラコッタ', '#C8664B']],
      items: ['キャンドル', '花の種', '歩きやすいスニーカー', '赤いペン']
    },
    cups: {
      colors: [['ミルキーブルー', '#8FB8DE'], ['ラベンダー', '#B39DDB'], ['パールホワイト', '#EDE7DE']],
      items: ['マグカップ', 'ハンカチ', 'いい香りのハンドクリーム', '手書きのメモ']
    },
    swords: {
      colors: [['シルバーグレー', '#A8AEB8'], ['ミントグリーン', '#9CCFB8'], ['ペールブルー', '#B5CBE6']],
      items: ['ノートとペン', 'しおり', '手鏡', 'ヘアピン']
    },
    pentacles: {
      colors: [['ゴールド', '#C9A24E'], ['オリーブグリーン', '#8E9B5A'], ['キャメル', '#C49A6C']],
      items: ['小さながま口', '観葉植物', 'パン屋さんのパン', 'お気に入りのアクセサリー']
    }
  };
  const LUCKY_TIMES = ['朝7時ごろ', '朝9時ごろ', 'お昼どき', '14時ごろ', '15時のおやつどき', '夕方5時ごろ', '夜8時ごろ', '寝る前のひととき'];
  function pickLucky(card, seed) {
    const r = mulberry32(hash32(seed + ':lucky'));
    const t = LUCKY[card.arcana === 'minor' ? card.suit : 'major'] || LUCKY.major;
    const c = t.colors[Math.floor(r() * t.colors.length)];
    return { color: c[0], colorHex: c[1], item: t.items[Math.floor(r() * t.items.length)], time: LUCKY_TIMES[Math.floor(r() * LUCKY_TIMES.length)] };
  }

  /* ---------- 監修ルールの自己チェック ---------- */
  function checkRules(texts, affirmations) {
    const all = texts.concat(affirmations).join('\n');
    const hits = CFG.method.avoidPhrases.filter((p) => all.includes(p));
    const n = len(texts[0]);
    const { min, max } = CFG.method.interpretationLength;
    return {
      avoidPhraseHits: hits,
      interpretationChars: n,
      interpretationLengthOk: n >= min && n <= max,
      affirmationCountOk: affirmations.length >= CFG.method.affirmationCount.min && affirmations.length <= CFG.method.affirmationCount.max
    };
  }

  /* ---------- 1日分の生成 ---------- */
  function generateDaily({ userId, dateJst, profile, previousCardId }) {
    const { card, rnd } = pickCard(userId, dateJst, profile.relationship, previousCardId);
    const seed = seedFor(userId, dateJst);
    const interpMorning = composeInterpretation(card, profile, 'morning', mulberry32(hash32(seed + ':text')));
    const interpNight = composeInterpretation(card, profile, 'night', mulberry32(hash32(seed + ':text')));
    const affirmations = pickAffirmations(card, interpMorning.wish, rnd);
    const checks = checkRules([interpMorning.text, interpNight.text, interpMorning.action], affirmations);
    return {
      cardId: card.id,
      interpretation: { morning: interpMorning.text, night: interpNight.text },
      action: interpMorning.action,
      affirmations,
      lucky: pickLucky(card, seed),
      reflected: {
        relationship: profile.relationship,
        worry: { category: interpMorning.worry.id, label: interpMorning.worry.label, from: interpMorning.worry.from },
        wish: interpMorning.wish ? { category: interpMorning.wish.id, phrase: interpMorning.wish.phrase, from: interpMorning.wish.from } : null,
        nameCalled: !!profile.name
      },
      checks,
      generatedAt: new Date().toISOString(),
      generator: 'local-template@' + CFG.appVersion
    };
  }

  global.AKARI_GEN = {
    jstParts, formatDateJa, addDays, hash32, mulberry32, seedFor, pickCard,
    classifyWorry, classifyWish, composeInterpretation, pickLucky,
    checkRules, generateDaily, callName, len, sentences,
    WORRY, WISH, LUCKY
  };
})(window);
