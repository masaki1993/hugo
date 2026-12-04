/*
 * 朱里「今日のカード」ブラウザデモ：画面と状態
 */
(function () {
  'use strict';

  const CFG = window.AKARI_CONFIG;
  const CARDS = window.AKARI_CARDS;
  const GEN = window.AKARI_GEN;

  const STORE_KEY = 'akari-daily-card:v1';
  let errorShown = false;
  window.addEventListener('error', () => {
    if (errorShown) return;
    errorShown = true;
    const t = document.getElementById('toast');
    if (t) { t.textContent = 'うまく表示できませんでした。再読み込みすると続きから再開できます'; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 5000); }
  });
  const LOCK_PREFIX = 'akari-daily-card:lock:';
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const bind = (name) => $(`[data-bind="${name}"]`);
  const params = new URLSearchParams(location.search);

  /* =========================================================
   * 保存（同じブラウザでは同じデモ用ユーザーIDを維持）
   * ========================================================= */
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = new Uint8Array(16);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => { b[i] = Math.random() * 256; });
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  let memoryStore = null; // localStorage が使えない環境（プライベートモード等）用
  function readStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return memoryStore;
    }
  }
  function writeStore(s) {
    memoryStore = s;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) { /* メモリだけで続行 */ }
  }
  function freshState() {
    return {
      v: 1,
      userId: 'demo_' + uuid(),
      createdAt: new Date().toISOString(),
      profile: null,
      draft: { step: 0 },
      days: {},
      sent: { onboardingCompleted: false, paywallPlanTapped: false, mission: {}, ritual: {}, affirm: {}, lucky: {}, share: {} },
      collection: {},   // 図鑑：cardId → 最初に引いた日
      consult: {},      // AI相談：日付 → { messages, used }
      lastCheckin: null, // 状況を最後に確認した日
      events: [],
      outbox: [],
      supervision: {},   // 打ち合わせで聞いた朱里さんの言葉（カードごと）
      debug: { dayOffset: 0 }
    };
  }

  let S = readStore();
  if (!S || !S.userId || params.get('reset') === '1') {
    S = freshState();
    writeStore(S);
    if (params.get('reset') === '1') history.replaceState(null, '', location.pathname + location.hash);
  }
  // 後から増えた項目の補完（古い保存データでも動くように）
  S.supervision = S.supervision || {};
  S.debug = S.debug || { dayOffset: 0 };
  S.sent = S.sent || { onboardingCompleted: false, paywallPlanTapped: false };
  ['mission', 'ritual', 'affirm', 'lucky', 'share'].forEach((k) => { S.sent[k] = S.sent[k] || {}; });
  S.collection = S.collection || {};
  S.consult = S.consult || {};   // 日付 → { messages, used }
  // 図鑑ができる前に引いたカードも登録しておく
  Object.keys(S.days || {}).forEach((d) => { const x = S.days[d]; if (x.openedAt && x.cardId && !S.collection[x.cardId]) S.collection[x.cardId] = d; });
  function save() { writeStore(S); }

  /* =========================================================
   * 日付（日本時間。デバッグ時は日付を進められる）
   * ========================================================= */
  function nowEff() { return new Date(Date.now() + (S.debug.dayOffset || 0) * 86400000); }
  function todayJst() { return GEN.jstParts(nowEff()).date; }
  function hourJst() { return GEN.jstParts(nowEff()).hour; }
  function greeting() {
    const h = hourJst();
    const h2 = h < 4 ? h + 24 : h;
    const g = CFG.time.greetings.find((x) => h2 >= x.from && h2 < x.to);
    return g ? g.text : 'こんにちは';
  }
  function isNightNow() {
    const h = hourJst();
    return h >= CFG.time.nightFromHour || h < CFG.time.nightUntilHour;
  }

  /* =========================================================
   * 計測（Supabase の events テーブル想定。未設定なら端末内のみ）
   * 呼び名・願望などの本文は、属性に一切含めない
   * ========================================================= */
  function track(eventName, properties) {
    const ev = {
      id: uuid(),
      user_id: S.userId,
      event_name: eventName,
      created_at: new Date().toISOString(),
      properties: Object.assign({
        variant: CFG.variant,
        app_version: CFG.appVersion,
        date_jst: todayJst(),
        ua_mobile: /iPhone|iPad|Android/i.test(navigator.userAgent),
        ua_platform: /iPhone|iPad/i.test(navigator.userAgent) ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : 'other'
      }, properties || {})
    };
    S.events.push(ev);
    S.outbox.push(ev);
    save();
    flushOutbox();
    renderDebug();
    return ev;
  }

  let flushing = false;
  async function flushOutbox() {
    const sb = CFG.analytics.supabase;
    if (!sb.url || !sb.anonKey || flushing || !S.outbox.length) return;
    flushing = true;
    try {
      const batch = S.outbox.slice(0, 20);
      const res = await fetch(`${sb.url.replace(/\/$/, '')}/rest/v1/${sb.table}`, {
        method: 'POST',
        headers: {
          apikey: sb.anonKey,
          Authorization: `Bearer ${sb.anonKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal,resolution=ignore-duplicates'
        },
        body: JSON.stringify(batch),
        keepalive: true
      });
      if (res.ok) {
        const ids = new Set(batch.map((e) => e.id));
        S.outbox = S.outbox.filter((e) => !ids.has(e.id));
        save();
      }
    } catch (e) { /* 次回に再送 */ }
    flushing = false;
    if (S.outbox.length && CFG.analytics.supabase.url) setTimeout(flushOutbox, 5000);
  }

  /* =========================================================
   * 1日分の生成（同日・再読み込み・連打でも重複させない）
   * ========================================================= */
  const inflight = {};
  function previousCardId(date) {
    const prev = S.days[GEN.addDays(date, -1)];
    return prev ? prev.cardId : null;
  }
  function ensureDaily(date) {
    if (S.days[date]) return Promise.resolve(S.days[date]);
    if (inflight[date]) return inflight[date];
    inflight[date] = (async () => {
      // 別タブが生成中なら、少し待って結果を使う
      const lockKey = LOCK_PREFIX + S.userId + ':' + date;
      let lock = null;
      try { lock = JSON.parse(localStorage.getItem(lockKey) || 'null'); } catch (e) { /* noop */ }
      if (lock && Date.now() - lock.at < 8000) {
        for (let t = 0; t < 32; t++) {
          await sleep(250);
          const other = readStore();
          if (other && other.days && other.days[date]) { S.days[date] = other.days[date]; save(); return S.days[date]; }
        }
      }
      try { localStorage.setItem(lockKey, JSON.stringify({ at: Date.now() })); } catch (e) { /* noop */ }
      await sleep(450); // サーバー往復のつもりの待ち（願いを込める時間と重ねる）
      const out = GEN.generateDaily({ userId: S.userId, dateJst: date, profile: S.profile, previousCardId: previousCardId(date) });
      const latest = readStore();
      if (latest && latest.days && latest.days[date]) S.days[date] = latest.days[date];
      else S.days[date] = Object.assign(out, { openedAt: null });
      save();
      try { localStorage.removeItem(lockKey); } catch (e) { /* noop */ }
      return S.days[date];
    })();
    inflight[date].finally(() => { delete inflight[date]; });
    return inflight[date];
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  const RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function haptic(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 対応していない端末は何もしない */ } }

  /* =========================================================
   * 画面遷移（ハッシュでブラウザの戻るにも対応）
   * ========================================================= */
  const SCREENS = ['home', 'onboarding', 'draw', 'result', 'consult', 'collection', 'paywall'];
  let current = null;

  function go(name, opts) {
    opts = opts || {};
    const hash = '#' + name;
    if (location.hash !== hash) {
      if (opts.replace) history.replaceState(null, '', hash);
      else history.pushState(null, '', hash);
    }
    route();
  }

  function resolveRoute() {
    let name = (location.hash || '#home').slice(1).split('?')[0];
    if (!SCREENS.includes(name)) name = 'home';
    const day = S.days[todayJst()];
    const opened = !!(day && day.openedAt);
    if (name === 'onboarding' && S.profile && S.draft.mode !== 'update') name = opened ? 'home' : 'draw';
    if (name === 'consult' && !opened) name = S.profile ? 'draw' : 'home';
    if (name === 'draw' && !S.profile) name = 'onboarding';
    if (name === 'draw' && opened) name = 'result';
    if (name === 'result' && !opened) name = S.profile ? 'draw' : 'home';
    if (name === 'collection' && !S.profile) name = 'home';
    if (name === 'paywall' && !opened) name = 'home';
    return name;
  }

  function route() {
    const name = resolveRoute();
    if (('#' + name) !== location.hash) history.replaceState(null, '', '#' + name);
    if (current === 'draw' && name !== 'draw') cleanupDraw();
    if (current === 'home' && name !== 'home') stopCountdown();
    current = name;
    let screenId = name;
    if (name === 'home') screenId = S.days[todayJst()] && S.days[todayJst()].openedAt ? 'home-return' : 'home-new';
    $$('.screen').forEach((el) => el.classList.toggle('is-active', el.dataset.screen === screenId));
    $('#backBtn').hidden = name === 'home';
    document.body.classList.toggle('is-night', isNightNow());
    const renderers = { home: renderHome, onboarding: renderOnboarding, draw: renderDraw, result: renderResult, consult: renderConsult, collection: renderCollection, paywall: renderPaywall };
    renderers[name]();
    window.scrollTo(0, 0);
    renderDebug();
  }

  window.addEventListener('popstate', route);

  $('#backBtn').addEventListener('click', () => {
    if (current === 'onboarding' && S.draft.mode === 'update') {
      if (S.draft.step > 1) { S.draft.step--; save(); renderOnboarding(); return; }
      const back = S.draft.returnTo || 'home';
      S.draft = { step: 0 }; save();
      go(back, { replace: true });
      return;
    }
    if (current === 'onboarding' && S.draft.step > 0) { S.draft.step--; save(); renderOnboarding(); return; }
    go('home', { replace: true });
  });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go]');
    if (!t) return;
    e.preventDefault();
    go(t.dataset.go);
  });

  /* =========================================================
   * 共通の描画
   * ========================================================= */
  function fillBacks(root) {
    $$('[data-back]', root).forEach((el) => { if (!el.firstChild) el.innerHTML = CARDS.renderCardBack(); });
  }
  function setText(name, text) { $$(`[data-bind="${name}"]`).forEach((el) => { el.textContent = text; }); }
  function relLabel(id) { const r = CFG.onboarding.relationships.find((x) => x.id === id); return r ? r.label : ''; }
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }
  function textMode() { return isNightNow() ? 'night' : 'morning'; }
  const PAW = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><ellipse cx="12" cy="15.5" rx="5" ry="4"/><ellipse cx="6.5" cy="10" rx="1.9" ry="2.4"/><ellipse cx="10" cy="6.8" rx="1.9" ry="2.4"/><ellipse cx="14" cy="6.8" rx="1.9" ry="2.4"/><ellipse cx="17.5" cy="10" rx="1.9" ry="2.4"/></svg>';

  /* 図鑑：引いたカードを集める（cardId → 最初に引いた日） */
  function dexCount() { return Object.keys(S.collection).length; }
  function mdLabel(date) { const [, m, d] = date.split('-').map(Number); return `${m}/${d}`; }

  /* 今日の小さな行動（ミッション）にスタンプ */
  function completeMission(date, source) {
    if (S.sent.mission[date]) return false;
    S.sent.mission[date] = new Date().toISOString();
    save();
    const day = S.days[date];
    track(CFG.analytics.eventNames.missionChecked, { card_id: day ? day.cardId : null, source, hour_jst: hourJst() });
    haptic([14, 40, 22]);
    return true;
  }

  /* =========================================================
   * ホーム
   * ========================================================= */
  function openedDates() { return Object.keys(S.days).filter((d) => S.days[d].openedAt).sort(); }
  function dayCount() { const today = todayJst(); return openedDates().filter((d) => d <= today).length; }

  let countdownTimer = null;
  function stopCountdown() { clearInterval(countdownTimer); countdownTimer = null; }
  function startCountdown() {
    stopCountdown();
    const tick = () => {
      const t = nowEff().getTime() + 9 * 3600000; // 日本時間
      const left = 86400000 - (t % 86400000);
      const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
      setText('countdown', `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  function renderHome() {
    fillBacks(document);
    const today = todayJst();
    setText('today', GEN.formatDateJa(today));
    setText('greeting', greeting());
    const day = S.days[today];

    if (day && day.openedAt) {
      const card = CARDS.byId(day.cardId);
      setText('greetingName', `${greeting()}、${GEN.callName(S.profile.name)}`);
      setText('dayCount', String(dayCount()));
      // この7日間：カードを引いた日（丸）と、行動できた日（肉球スタンプ）
      const box = bind('stamps');
      box.innerHTML = '';
      let drawn = 0, done = 0;
      for (let i = 6; i >= 0; i--) {
        const d = GEN.addDays(today, -i);
        const el = document.createElement('i');
        const isDrawn = !!(S.days[d] && S.days[d].openedAt), isDone = !!S.sent.mission[d];
        if (isDrawn) { el.classList.add('drawn'); drawn++; }
        if (isDone) { el.classList.add('done'); el.innerHTML = PAW; done++; }
        if (i === 0) el.classList.add('today');
        el.title = `${mdLabel(d)}${isDone ? '：スタンプ' : isDrawn ? '：カードを引いた日' : ''}`;
        box.appendChild(el);
      }
      box.setAttribute('aria-label', `この7日間：カードを引いた日 ${drawn}日、肉球スタンプ ${done}個`);
      let streak = 0;
      for (let d = today; S.days[d] && S.days[d].openedAt; d = GEN.addDays(d, -1)) streak++;
      const st = bind('streak');
      st.className = streak >= 2 ? 'streak' : '';
      st.textContent = streak >= 2 ? `${streak}日連続` : '';
      bind('todayMini').innerHTML = CARDS.renderCardFace(card, { size: 'thumb' });
      setText('todayName', card.name);
      setText('todayKw', card.keywords.join('・'));
      setText('dexCountChip', `${dexCount()}/78`);
      const ask = bind('nightAsk');
      const missionDone = !!S.sent.mission[today];
      ask.hidden = missionDone || !isNightNow() || nightAskDismissed === today;
      setText('nightAskText', `今日の小さな行動「${shorten(day.action, 22)}」、できましたか？`);
      bind('checkin').hidden = !needsCheckin();
      const n = (S.consult[today] || { used: 0 }).used;
      setText('lunaHomeSub', n ? `今日は${n}回相談しました（あと${Math.max(0, CFG.ai.dailyLimit - n)}回）` : '今日のカードのこと、聞いてみませんか');
      startCountdown();
    } else {
      bind('checkinNew').hidden = !needsCheckin();
      const n = openedDates().length;
      const lead = bind('homeLead');
      const meta = bind('homeMeta');
      if (S.profile) {
        lead.innerHTML = '';
        lead.append(`${greeting()}、${GEN.callName(S.profile.name)}。`, document.createElement('br'),
          n ? `${n + 1}日目のカードが、山札で待っています。` : '今日の一枚を、受け取りましょう。');
        meta.innerHTML = `<span>質問はありません</span><span>図鑑 ${dexCount()}/78枚</span>`;
      } else {
        lead.innerHTML = '恋のことを少しだけ教えてください。<br>78枚の黒猫のカードから、<br>今日のあなたへの1枚をお届けします。';
        meta.innerHTML = '<span>質問は6つ</span><span>約2分</span>';
      }
    }
  }
  function shorten(s, n) { const a = Array.from(s); return a.length > n ? a.slice(0, n).join('') + '…' : s; }

  let nightAskDismissed = null;
  $('#nightDone').addEventListener('click', () => {
    if (completeMission(todayJst(), 'home_night')) toast('肉球スタンプを押しました。今日もよく頑張りましたね');
    renderHome();
  });
  $('#nightNotYet').addEventListener('click', () => {
    nightAskDismissed = todayJst();
    toast('大丈夫。思い出せただけで、明日の自分へのバトンになります');
    renderHome();
  });
  $('#startBtn').addEventListener('click', () => { if (!S.profile) go('onboarding'); else go('draw'); });
  $('#continueBtn').addEventListener('click', () => go('paywall'));


  /* =========================================================
   * オンボーディング（6問）
   * ========================================================= */
  const EXAMPLES = {
    kataomoi: {
      wish: '例）彼ともっと気軽に話せるようになりたい',
      situation: '例）職場の先輩。挨拶はするけれど、二人で話したことはまだ少ない',
      worry: '例）LINEの返事がいつも遅くて、迷惑かなと気になる',
      idealDay: '例）休みの日に一緒にカフェへ行って、のんびり話したい'
    },
    kosai: {
      wish: '例）喧嘩をしても、すぐ仲直りできる関係でいたい',
      situation: '例）付き合って1年。最近はお互い忙しくて、会う回数が減った',
      worry: '例）会えない日が続いて、気持ちが離れていないか不安',
      idealDay: '例）朝ごはんを一緒に作って、週末の予定をゆっくり話したい'
    },
    fukuen: {
      wish: '例）もう一度、落ち着いて話せる関係に戻りたい',
      situation: '例）半年前に別れて、今はたまに連絡をとる程度',
      worry: '例）連絡していいのか、迷惑にならないか迷っている',
      idealDay: '例）前によく行ったお店に、また二人で行きたい'
    },
    konkatsu: {
      wish: '例）安心して一緒に暮らせる人と出会いたい',
      situation: '例）アプリで何人かと会ったけれど、次につながらない',
      worry: '例）年齢のことを考えると、焦ってしまう',
      idealDay: '例）休日に二人で買い物をして、夜は家でゆっくり過ごしたい'
    },
    kaizen: {
      wish: '例）お互いに「ありがとう」を言い合える関係に戻りたい',
      situation: '例）一緒に暮らして3年。会話が用事の連絡だけになりがち',
      worry: '例）言いたいことを我慢して、すれ違いが増えている',
      idealDay: '例）二人で散歩をして、笑いながら晩ごはんを食べたい'
    }
  };

  const STEPS = [
    { key: 'name', type: 'text', q: 'なんとお呼びしたらいいですか？', help: 'ニックネームで大丈夫です。結果画面で、このお名前でお呼びします。', required: true },
    { key: 'relationship', type: 'choice', q: '今の恋に、いちばん近いものは？', help: 'いちばん近いものを、一つ選んでください。', required: true },
    { key: 'wish', type: 'free', q: 'この恋で、いちばん願っていることは？', help: '思いつかなければ、スキップして大丈夫です。' },
    { key: 'situation', type: 'free', q: '今は、どんな状況ですか？', help: '分かる範囲で、ざっくりで大丈夫です。' },
    { key: 'worry', type: 'free', q: '今、いちばん心に引っかかっていることは？', help: '言葉にしにくければ、スキップして大丈夫です。' },
    { key: 'idealDay', type: 'free', q: '願いが叶ったら、どんな一日を過ごしたいですか？', help: '想像するだけで、少し心がほどけるかもしれません。' }
  ];

  function draftVal(k) { return S.draft[k] == null ? '' : S.draft[k]; }

  function renderOnboarding() {
    const step = Math.min(S.draft.step || 0, STEPS.length - 1);
    const st = STEPS[step];
    const body = bind('obBody');
    const isLast = step === STEPS.length - 1;
    const upd = S.draft.mode === 'update';
    bind('obBar').style.width = upd ? `${(step / (STEPS.length - 1)) * 100}%` : `${((step + 1) / STEPS.length) * 100}%`;
    setText('obCount', upd ? `状況の更新 ${step} / ${STEPS.length - 1}` : `${step + 1} / ${STEPS.length}`);
    $('#backBtn').hidden = false;

    body.innerHTML = '';
    const h = document.createElement('h1');
    h.className = 'ob-q';
    h.textContent = st.q;
    const help = document.createElement('p');
    help.className = 'ob-help';
    help.textContent = st.help;
    body.append(h, help);

    const next = $('#obNext');
    const skip = $('#obSkip');
    skip.style.display = st.type === 'free' ? '' : 'none';
    next.textContent = isLast ? 'カードを引く' : '次へ';

    if (st.type === 'text') {
      const input = document.createElement('input');
      input.className = 'field';
      input.type = 'text';
      input.id = 'f-name';
      input.maxLength = CFG.onboarding.nameMaxLength;
      input.autocomplete = 'nickname';
      input.enterKeyHint = 'next';
      input.placeholder = '例）あかり、みーちゃん';
      input.value = draftVal('name');
      input.setAttribute('aria-label', st.q);
      const meta = document.createElement('div');
      meta.className = 'field-meta';
      meta.innerHTML = `<span>「〇〇さん」とお呼びします</span><span class="count"></span>`;
      const upd = () => {
        S.draft.name = input.value; save();
        meta.querySelector('.count').textContent = `${Array.from(input.value).length} / ${CFG.onboarding.nameMaxLength}`;
        const cn = GEN.callName(input.value);
        meta.firstChild.textContent = cn ? `「${cn}へ、今日の言葉」とお呼びします` : '「〇〇さん」とお呼びします';
        next.disabled = !input.value.trim();
      };
      input.addEventListener('input', upd);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && input.value.trim()) { e.preventDefault(); obNext(); } });
      body.append(input, meta, notice('お相手の実名や連絡先は、どこにも入力する必要はありません。'));
      upd();
      setTimeout(() => { if (!('ontouchstart' in window)) input.focus(); }, 300);
    }

    if (st.type === 'choice') {
      const wrap = document.createElement('div');
      wrap.className = 'options';
      wrap.setAttribute('role', 'radiogroup');
      wrap.setAttribute('aria-label', st.q);
      CFG.onboarding.relationships.forEach((r) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'option';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(S.draft.relationship === r.id));
        b.innerHTML = '<span class="dot"></span><span><span class="lbl"></span><span class="note"></span></span>';
        b.querySelector('.lbl').textContent = r.label;
        b.querySelector('.note').textContent = r.note;
        b.addEventListener('click', () => {
          S.draft.relationship = r.id; save();
          $$('.option', wrap).forEach((o) => o.setAttribute('aria-checked', String(o === b)));
          next.disabled = false;
        });
        wrap.appendChild(b);
      });
      body.appendChild(wrap);
      next.disabled = !S.draft.relationship;
    }

    if (st.type === 'free') {
      const ta = document.createElement('textarea');
      ta.className = 'field';
      ta.maxLength = CFG.onboarding.freeTextMaxLength;
      ta.rows = 5;
      ta.placeholder = (EXAMPLES[S.draft.relationship] || EXAMPLES.kataomoi)[st.key];
      ta.value = draftVal(st.key);
      ta.setAttribute('aria-label', st.q);
      const meta = document.createElement('div');
      meta.className = 'field-meta';
      meta.innerHTML = `<span>例文は「${relLabel(S.draft.relationship)}」向けです</span><span class="count"></span>`;
      const upd = () => {
        S.draft[st.key] = ta.value; save();
        meta.querySelector('.count').textContent = `${Array.from(ta.value).length} / ${CFG.onboarding.freeTextMaxLength}`;
        next.textContent = isLast ? (ta.value.trim() ? 'カードを引く' : '書かずにカードを引く') : (ta.value.trim() ? '次へ' : '書かずに次へ');
      };
      ta.addEventListener('input', upd);
      body.append(ta, meta, notice('お相手のお名前や連絡先は、書かなくて大丈夫です。書いた文章は、そのまま表示されることはありません。'));
      upd();
      next.disabled = false;
    }
  }

  function notice(text) {
    const d = document.createElement('div');
    d.className = 'notice';
    d.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 1.5l5.5 2v4c0 3.4-2.4 5.9-5.5 7-3.1-1.1-5.5-3.6-5.5-7v-4z"/><path d="M5.6 8l1.7 1.7 3.1-3.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>';
    d.lastChild.textContent = text;
    return d;
  }

  function segGroup(label, items, key, hintText) {
    const g = document.createElement('div');
    g.className = 'seg-group';
    const l = document.createElement('p');
    l.className = 'seg-label';
    l.textContent = label;
    const seg = document.createElement('div');
    seg.className = 'segmented';
    seg.setAttribute('role', 'radiogroup');
    seg.setAttribute('aria-label', label);
    items.forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(S.draft[key] === it.id));
      b.textContent = it.label;
      if (it.note) { const sm = document.createElement('small'); sm.textContent = it.note; b.appendChild(sm); }
      b.addEventListener('click', () => {
        S.draft[key] = it.id; save();
        $$('.seg', seg).forEach((o) => o.setAttribute('aria-checked', String(o === b)));
      });
      seg.appendChild(b);
    });
    g.append(l, seg);
    if (hintText) { const p = document.createElement('p'); p.className = 'seg-hint'; p.textContent = hintText; g.appendChild(p); }
    return g;
  }

  function obNext() {
    const step = S.draft.step || 0;
    const st = STEPS[step];
    if (st.key === 'name' && !String(S.draft.name || '').trim()) return;
    if (st.key === 'relationship' && !S.draft.relationship) return;
    if (step >= STEPS.length - 1) { completeOnboarding(); return; }
    S.draft.step = step + 1;
    save();
    renderOnboarding();
    window.scrollTo(0, 0);
  }
  $('#obNext').addEventListener('click', obNext);
  $('#obSkip').addEventListener('click', () => {
    const st = STEPS[S.draft.step || 0];
    if (st.type === 'free') { S.draft[st.key] = ''; save(); }
    obNext();
  });

  function completeOnboarding() {
    if (S.profile && S.draft.mode === 'update') {
      const d = S.draft;
      const clean = (v) => String(v || '').trim().slice(0, CFG.onboarding.freeTextMaxLength);
      const before = S.profile.relationship;
      Object.assign(S.profile, { relationship: d.relationship, wish: clean(d.wish), situation: clean(d.situation), worry: clean(d.worry), idealDay: clean(d.idealDay), updatedAt: new Date().toISOString() });
      S.lastCheckin = todayJst();
      const back = d.returnTo || 'home';
      S.draft = { step: 0 };
      save();
      track(CFG.analytics.eventNames.profileUpdated, { relationship: S.profile.relationship, relationship_changed: before !== S.profile.relationship });
      if (back === 'consult') {
        chatLog().messages.push({ role: 'assistant', text: '教えてくれて、ありがとうございます。新しい状況は、明日のカードから反映しますね。今日のカードのことも、引き続き聞いてください。' });
        save();
      }
      toast('新しい状況を、明日のカードから反映します');
      go(back, { replace: true });
      return;
    }
    if (S.profile) { go('draw', { replace: true }); return; }
    const d = S.draft;
    const clean = (v) => String(v || '').trim().slice(0, CFG.onboarding.freeTextMaxLength);
    S.profile = {
      name: String(d.name || '').trim().slice(0, CFG.onboarding.nameMaxLength),
      relationship: d.relationship,
      wish: clean(d.wish),
      situation: clean(d.situation),
      worry: clean(d.worry),
      idealDay: clean(d.idealDay),
      completedAt: new Date().toISOString()
    };
    save();
    if (!S.sent.onboardingCompleted) {
      const p = S.profile;
      const free = ['wish', 'situation', 'worry', 'idealDay'];
      S.sent.onboardingCompleted = true;
      track(CFG.analytics.eventNames.onboardingCompleted, {
        items_total: 6,
        relationship: p.relationship,
        name_provided: !!p.name,
        wish_provided: !!p.wish,
        situation_provided: !!p.situation,
        worry_provided: !!p.worry,
        ideal_day_provided: !!p.idealDay,
        skipped_count: free.filter((k) => !p[k]).length
      });
    }
    go('draw', { replace: true });
  }


  /* =========================================================
   * カードを引く
   *   1. 山札を長押しして願いを込める（リングが満ちる・星がのぼる・軽い振動）
   *   2. シャッフル
   *   3. 22枚が扇に広がる。左右になぞって回せる
   *   4. 押したカードそのものが扇から抜き出され、中央へ運ばれてめくれる
   * どのカードを押しても、その日のカードはサーバー側のシードで決まる（演出は本人の選択を尊重する形）
   * ========================================================= */
  let D = null;
  const RING_LEN = 741.4;

  function cleanupDraw() {
    document.body.classList.remove('draw-dark');
    const sky = $('#sky');
    sky.style.opacity = '0';
    sky.style.filter = '';
    $$('.flyer, .burst, .fly-mote, .flash, .shock, .rays, .confetti, .trail, .glint').forEach((el) => el.remove());
    if (!D) return;
    D.dead = true;
    cancelAnimationFrame(D.raf);
    cancelAnimationFrame(D.mraf);
    clearInterval(D.trailTimer);
    D.timers.forEach(clearTimeout);
    D = null;
  }
  function later(fn, ms) { const t = setTimeout(fn, ms); if (D) D.timers.push(t); return t; }

  /* 魔法陣（オリジナルの幾何学模様：二重円・八芒星・12の星・三日月） */
  function magicSvg() {
    const G = '#F3D27A';
    let s = `<circle r="138" fill="none" stroke="${G}" stroke-width="1.6"/><circle r="128" fill="none" stroke="${G}" stroke-width=".8" stroke-dasharray="2 6"/>`;
    s += `<circle r="96" fill="none" stroke="${G}" stroke-width="1.2"/><circle r="58" fill="none" stroke="${G}" stroke-width="1"/>`;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, x = Math.cos(a) * 112, y = Math.sin(a) * 112;
      s += `<path d="M${x},${y - 6} Q${x},${y} ${x + 6},${y} Q${x},${y} ${x},${y + 6} Q${x},${y} ${x - 6},${y} Q${x},${y} ${x},${y - 6}Z" fill="${G}"/>`;
    }
    const sq = (rot) => `<rect x="-68" y="-68" width="136" height="136" fill="none" stroke="${G}" stroke-width="1.2" transform="rotate(${rot})"/>`;
    s += sq(0) + sq(45);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 77, y = Math.sin(a) * 77;
      s += `<path d="M${x - 5},${y - 7} A8,8 0 1,0 ${x - 5},${y + 7} A6,8 0 1,1 ${x - 5},${y - 7}Z" fill="${G}" transform="rotate(${i * 90 + 45} ${x} ${y})"/>`;
    }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s += `<circle cx="${(Math.cos(a) * 40).toFixed(1)}" cy="${(Math.sin(a) * 40).toFixed(1)}" r="2.4" fill="${G}"/>`; }
    return s;
  }

  function renderDraw() {
    cleanupDraw();
    const today = todayJst();
    D = { phase: 'hold', gen: ensureDaily(today), raf: 0, mraf: 0, timers: [], prog: 0, holding: false, dead: false, mAngle: 0, glow: 0 };
    const stage = $('#stage');
    stage.classList.remove('holding-on');
    const deck = $('#deck');
    deck.hidden = false;
    deck.classList.remove('holding');
    deck.style.opacity = '';
    $('.ring', stage).style.display = '';
    setRing(0);
    $('#wishLine').style.opacity = '0';
    const magic = $('#magic');
    magic.innerHTML = magicSvg();
    magic.style.display = '';
    magic.style.opacity = '0';
    const wheel = $('#wheel');
    wheel.hidden = true;
    wheel.innerHTML = '';
    wheel.classList.remove('picking', 'dragging');
    $('#swipeHint').hidden = true;
    $('#skipRitual').hidden = false;
    bind('drawReveal').classList.remove('show');
    bind('revealArcana').hidden = true;
    $('#toResultBtn').style.visibility = 'hidden';
    fillBacks(stage);
    bind('drawTitle').innerHTML = isNightNow()
      ? '今日をふり返りながら、<br>山札にそっと触れてください。'
      : '深呼吸をひとつして、<br>山札にそっと触れてください。';
    setText('drawSub', '長押しして、恋の願いを込めましょう');
    if (!RM) magicLoop();
    else { $('#sky').style.opacity = '0.94'; document.body.classList.add('draw-dark'); }
  }

  /* 魔法陣と夜空：溜まるほど速く回り、空が暗くなる */
  function magicLoop() {
    let last = performance.now();
    const magic = $('#magic'), sky = $('#sky');
    sky.style.opacity = '0.94';
    document.body.classList.add('draw-dark');
    const step = (now) => {
      if (!D || D.dead) return;
      const dt = Math.min(50, now - last); last = now;
      if (D.phase === 'hold') {
        D.glow += ((D.holding ? 1 : 0) - D.glow) * 0.08;
        const p = D.prog;
        D.mAngle += (0.15 + p * p * 9) * dt / 16;
        magic.style.opacity = String(Math.min(1, 0.12 + p * 0.95 + D.glow * 0.15));
        magic.style.transform = `rotate(${D.mAngle.toFixed(2)}deg) scale(${(0.82 + p * 0.3).toFixed(3)})`;
        sky.style.filter = `brightness(${(1 + p * 0.45 + D.glow * 0.1).toFixed(3)}) saturate(${(1 + p * 0.3).toFixed(3)})`;
      }
      D.mraf = requestAnimationFrame(step);
    };
    D.mraf = requestAnimationFrame(step);
  }

  function flashAt(x, y) {
    if (RM) return;
    const f = document.createElement('div');
    f.className = 'flash';
    f.style.setProperty('--fx', x + 'px');
    f.style.setProperty('--fy', y + 'px');
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 650);
  }
  function shockAt(x, y, delay) {
    if (RM) return;
    const s = document.createElement('div');
    s.className = 'shock';
    s.style.left = x + 'px';
    s.style.top = y + 'px';
    if (delay) s.style.animationDelay = delay + 'ms';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 1000 + (delay || 0));
  }
  function shake(power) {
    if (RM || !document.body.animate) return;
    const p = power || 6;
    $('#app').animate([
      { transform: 'translate(0,0)' }, { transform: `translate(${p}px,${-p / 2}px)` }, { transform: `translate(${-p}px,${p / 2}px)` },
      { transform: `translate(${p / 2}px,${p}px)` }, { transform: `translate(${-p / 2}px,${-p / 3}px)` }, { transform: 'translate(0,0)' }
    ], { duration: 360, easing: 'ease-out' });
  }
  function confettiAt(x, y, n, rich) {
    if (RM) return;
    const kinds = rich ? ['star', 'star', 'star', 'heart', 'petal', 'dot'] : ['star', 'star', 'heart', 'petal', 'dot', 'dot'];
    for (let k = 0; k < n; k++) {
      const c = document.createElement('div');
      c.className = 'confetti ' + kinds[k % kinds.length];
      c.style.left = x + 'px';
      c.style.top = y + 'px';
      document.body.appendChild(c);
      const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 220;
      const dx = Math.cos(a) * v, dy = Math.sin(a) * v - 120;
      const fall = 260 + Math.random() * 260, spin = (Math.random() * 720 - 360) | 0, dur = 1500 + Math.random() * 900;
      c.animate([
        { transform: 'translate(-50%,-50%) scale(.2) rotate(0deg)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * 0.7}px), calc(-50% + ${dy * 0.7}px)) scale(1.1) rotate(${spin / 3}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy + fall}px)) scale(.9) rotate(${spin}deg)`, opacity: 0 }
      ], { duration: dur, easing: 'cubic-bezier(.15,.7,.35,1)', fill: 'forwards' });
      setTimeout(() => c.remove(), dur + 60);
    }
  }

  function setRing(p) { $('#ringFg').setAttribute('stroke-dashoffset', String(RING_LEN * (1 - p))); }

  /* ---- 1. 長押し ---- */
  function startHold() {
    if (!D || D.phase !== 'hold' || D.holding) return;
    D.holding = true;
    D.holdStart = performance.now() - D.prog * CFG.ritual.holdMs;
    D.lastMote = 0;
    D.half = D.prog >= 0.5;
    $('#deck').classList.add('holding');
    $('#stage').classList.add('holding-on');
    setText('drawSub', 'その調子。願いが満ちていきます…');
    const w = GEN.classifyWish(S.profile);
    $('#wishLine').textContent = w ? `「${w.phrase}」` : `「${relLabel(S.profile.relationship)}の、今のわたし」`;
    haptic(8);
    cancelAnimationFrame(D.raf);
    const tick = (now) => {
      if (!D || !D.holding) return;
      D.prog = Math.min(1, (now - D.holdStart) / CFG.ritual.holdMs);
      setRing(D.prog);
      $('#wishLine').style.opacity = String(Math.min(1, D.prog * 1.6));
      if (now - D.lastMote > 85) { spawnMote(); D.lastMote = now; }
      if (!D.half && D.prog >= 0.5) { D.half = true; haptic(10); setText('drawSub', 'あと少し。指はそのままで…'); }
      if (D.prog >= 1) { finishHold(); return; }
      D.raf = requestAnimationFrame(tick);
    };
    D.raf = requestAnimationFrame(tick);
  }
  function endHold() {
    if (!D || !D.holding) return;
    D.holding = false;
    $('#deck').classList.remove('holding');
    $('#stage').classList.remove('holding-on');
    if (D.phase !== 'hold') return;
    setText('drawSub', 'もう一度、長押ししてみてください');
    // 指を離すと、リングがゆっくり戻る
    cancelAnimationFrame(D.raf);
    let last = performance.now();
    const decay = (now) => {
      if (!D || D.holding || D.phase !== 'hold') return;
      D.prog = Math.max(0, D.prog - (now - last) / 900);
      last = now;
      setRing(D.prog);
      $('#wishLine').style.opacity = String(Math.min(1, D.prog * 1.6));
      if (D.prog > 0) D.raf = requestAnimationFrame(decay);
    };
    D.raf = requestAnimationFrame(decay);
  }
  function spawnMote() {
    const stage = $('#stage');
    const m = document.createElement('span');
    m.className = 'mote';
    const w = stage.clientWidth;
    m.style.left = (w / 2 - 50 + Math.random() * 100) + 'px';
    m.style.top = (150 + Math.random() * 40) + 'px';
    m.style.setProperty('--dx', (Math.random() * 60 - 30).toFixed(0) + 'px');
    m.style.animationDuration = (1.1 + Math.random() * 0.6).toFixed(2) + 's';
    stage.appendChild(m);
    setTimeout(() => m.remove(), 1800);
  }
  function finishHold() {
    if (!D || D.phase !== 'hold') return;
    D.holding = false;
    D.prog = 1;
    D.phase = 'shuffle';
    cancelAnimationFrame(D.raf);
    setRing(1);
    haptic([20, 40, 30, 40, 60]);
    $('#deck').classList.remove('holding');
    $('#stage').classList.remove('holding-on');
    $('#skipRitual').hidden = true;
    $('#sky').style.filter = 'brightness(1.15)';
    const r = $('#deck').getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    flashAt(x, y);
    shockAt(x, y);
    shockAt(x, y, 160);
    burstAt(x, y);
    shake(5);
    // 魔法陣が一気に回って消える
    const magic = $('#magic');
    if (!RM && magic.animate) {
      magic.animate([
        { transform: `rotate(${D.mAngle}deg) scale(1.12)`, opacity: 1 },
        { transform: `rotate(${D.mAngle + 540}deg) scale(1.9)`, opacity: 0 }
      ], { duration: 900, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    } else magic.style.display = 'none';
    later(shuffle, RM ? 0 : 380);
  }

  const deckEl = $('#deck');
  deckEl.addEventListener('pointerdown', (e) => { e.preventDefault(); try { deckEl.setPointerCapture(e.pointerId); } catch (x) { /* noop */ } startHold(); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => deckEl.addEventListener(t, endHold));
  deckEl.addEventListener('contextmenu', (e) => e.preventDefault());
  deckEl.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); startHold(); } });
  deckEl.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') endHold(); });
  $('#skipRitual').addEventListener('click', () => { if (D && D.phase === 'hold') { D.prog = 1; finishHold(); } });

  /* ---- 2. シャッフル：光の尾を引いて渦のように周回 ---- */
  function shuffle() {
    if (!D || D.dead) return;
    const stage = $('#stage');
    bind('drawTitle').textContent = 'カードをまぜています…';
    setText('drawSub', '');
    $('.ring', stage).style.display = 'none';
    $('#magic').style.display = 'none';
    $('#deck').hidden = true;
    $('#wishLine').style.opacity = '0';
    if (RM) { showWheel(); return; }
    const n = 10, els = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'orbit-card';
      c.innerHTML = `<img class="card-svg" src="${backDataUrl()}" alt="" width="96" height="144">`;
      stage.appendChild(c);
      els.push(c);
    }
    const t0 = performance.now(), dur = 1700;
    let lastMote = 0, buzz = 0;
    const orbit = (now) => {
      if (!D || D.dead) { els.forEach((c) => c.remove()); return; }
      const t = Math.min(1, (now - t0) / dur);
      const r = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 118;
      const spin = Math.pow(t, 1.5) * Math.PI * 5;
      els.forEach((c, i) => {
        const a = (i / n) * Math.PI * 2 + spin;
        const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.38;
        const depth = (Math.sin(a) + 1) / 2;
        c.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(Math.cos(a) * 28).toFixed(1)}deg) scale(${(0.78 + depth * 0.3).toFixed(3)})`;
        c.style.zIndex = String(Math.round(depth * 100));
      });
      if (now - lastMote > 60 && t < 0.92) {
        lastMote = now;
        const a = Math.random() * Math.PI * 2;
        const m = document.createElement('span');
        m.className = 'mote';
        m.style.left = (stage.clientWidth / 2 + Math.cos(a) * r) + 'px';
        m.style.top = (110 + Math.sin(a) * r * 0.38) + 'px';
        m.style.setProperty('--dx', (Math.random() * 40 - 20).toFixed(0) + 'px');
        stage.appendChild(m);
        setTimeout(() => m.remove(), 1500);
      }
      if (t > buzz) { haptic(6); buzz += 0.22; }
      if (t < 1) D.raf = requestAnimationFrame(orbit);
      else { els.forEach((c) => c.remove()); showWheel(); }
    };
    D.raf = requestAnimationFrame(orbit);
  }

  /* ---- 3. 扇（なぞって回せる） ---- */
  const W = { cards: [], offset: 0, spread: 0, R: 460, step: 7.2, cw: 92, ch: 138, cx: 0, cy: 0, hot: -1, drag: null, vel: 0 };

  function showWheel() {
    if (!D || D.dead) return;
    D.phase = 'spread';
    const stage = $('#stage'), wheel = $('#wheel');
    wheel.hidden = false;
    wheel.innerHTML = '';
    const N = CFG.ritual.spreadCount;
    const w = stage.clientWidth, h = stage.clientHeight;
    W.R = Math.max(400, Math.min(560, w * 1.25));
    W.cw = w < 350 ? 80 : 92;
    W.ch = W.cw * 1.5;
    W.cx = w / 2;
    W.cy = 150 + W.R;
    W.step = (W.cw * 0.62) / W.R * 180 / Math.PI;
    W.offset = 0;
    W.cards = [];
    const backUrl = backDataUrl();
    for (let i = 0; i < N; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wcard';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-label', `${i + 1}枚目のカード`);
      b.tabIndex = -1;
      b.style.width = W.cw + 'px';
      b.style.height = W.ch + 'px';
      b.innerHTML = `<img class="card-svg" src="${backUrl}" alt="" width="${W.cw}" height="${W.ch}" draggable="false">`;
      b.dataset.i = String(i);
      wheel.appendChild(b);
      W.cards.push({ el: b, base: (i - (N - 1) / 2) * W.step });
    }
    wheel.tabIndex = 0;
    bind('drawTitle').innerHTML = '気になる1枚に、<br>そっと触れてください。';
    setText('drawSub', '');
    // 山から扇へ広がる
    const t0 = performance.now(), dur = RM ? 1 : 900;
    const grow = (now) => {
      if (!D || D.dead) return;
      const p = Math.min(1, (now - t0) / dur);
      W.spread = 1 - Math.pow(1 - p, 3);
      layoutWheel();
      if (p < 1) D.raf = requestAnimationFrame(grow);
      else {
        $('#swipeHint').hidden = false;
        haptic(5);
        if (!RM) {
          const g = document.createElement('div');
          g.className = 'glint';
          stage.appendChild(g);
          g.animate([{ left: '-140px' }, { left: (stage.clientWidth + 20) + 'px' }], { duration: 800, easing: 'ease-in-out', fill: 'forwards' });
          setTimeout(() => g.remove(), 900);
        }
      }
    };
    D.raf = requestAnimationFrame(grow);
  }

  let backUrlCache = null;
  function backDataUrl() {
    if (!backUrlCache) backUrlCache = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CARDS.renderCardBack().replace('<svg ', '<svg xmlns:xlink="http://www.w3.org/1999/xlink" '));
    return backUrlCache;
  }

  function maxOffset() { return ((CFG.ritual.spreadCount - 1) / 2) * W.step - 6; }
  function layoutWheel() {
    let best = -1, bestAbs = 1e9;
    W.cards.forEach((c, i) => {
      const th = c.base * W.spread + W.offset;
      const rad = th * Math.PI / 180;
      const lift = W.spread >= 1 ? Math.max(0, 1 - Math.abs(th) / (W.step * 1.2)) * 16 : 0;
      const x = W.cx + (W.R + lift) * Math.sin(rad) - W.cw / 2;
      const y = W.cy - (W.R + lift) * Math.cos(rad) - W.ch / 2;
      c.th = th;
      c.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${th.toFixed(2)}deg)`;
      c.el.style.zIndex = String(i + 1);
      c.el.style.opacity = Math.abs(th) > 70 ? '0' : '1';
      if (Math.abs(th) < bestAbs) { bestAbs = Math.abs(th); best = i; }
    });
    if (W.spread >= 1 && best !== W.hot) {
      if (W.hot >= 0 && W.cards[W.hot]) { W.cards[W.hot].el.classList.remove('hot'); W.cards[W.hot].el.setAttribute('aria-selected', 'false'); }
      W.hot = best;
      W.cards[best].el.classList.add('hot');
      W.cards[best].el.setAttribute('aria-selected', 'true');
      $('#wheel').setAttribute('aria-activedescendant', '');
    }
  }
  function clampOffset(o) {
    const m = maxOffset();
    if (o > m) return m + (o - m) * 0.25;
    if (o < -m) return -m + (o + m) * 0.25;
    return o;
  }

  const wheelEl = $('#wheel');
  wheelEl.addEventListener('pointerdown', (e) => {
    if (!D || D.phase !== 'spread' || W.spread < 1) return;
    cancelAnimationFrame(D.raf);
    W.drag = { x: e.clientX, y: e.clientY, off: W.offset, moved: 0, lastX: e.clientX, lastT: performance.now(), target: e.target.closest('.wcard'), id: e.pointerId };
    W.vel = 0;
  });
  wheelEl.addEventListener('pointermove', (e) => {
    if (!W.drag || e.pointerId !== W.drag.id) return;
    const dx = e.clientX - W.drag.x;
    W.drag.moved = Math.max(W.drag.moved, Math.abs(dx), Math.abs(e.clientY - W.drag.y));
    if (W.drag.moved > 6) {
      if (!wheelEl.classList.contains('dragging')) { wheelEl.classList.add('dragging'); try { wheelEl.setPointerCapture(e.pointerId); } catch (x) { /* noop */ } $('#swipeHint').hidden = true; }
      const now = performance.now();
      const degPerPx = 180 / (Math.PI * W.R);
      W.offset = clampOffset(W.drag.off + dx * degPerPx);
      W.vel = ((e.clientX - W.drag.lastX) * degPerPx) / Math.max(1, now - W.drag.lastT) * 16;
      W.drag.lastX = e.clientX; W.drag.lastT = now;
      layoutWheel();
    }
  });
  function endDrag(e) {
    if (!W.drag) return;
    const d = W.drag;
    W.drag = null;
    wheelEl.classList.remove('dragging');
    if (d.moved <= 6 && e.type === 'pointerup') {
      const t = d.target || (e.target && e.target.closest && e.target.closest('.wcard'));
      if (t) pickCard(t);
      return;
    }
    // 慣性で少し回り、端では戻る
    const glide = () => {
      if (!D || D.dead || W.drag) return;
      W.vel *= 0.92;
      W.offset = clampOffset(W.offset + W.vel);
      const m = maxOffset();
      if (W.offset > m) W.offset -= (W.offset - m) * 0.2;
      if (W.offset < -m) W.offset -= (W.offset + m) * 0.2;
      layoutWheel();
      if (Math.abs(W.vel) > 0.02 || W.offset > m + 0.1 || W.offset < -m - 0.1) D.raf = requestAnimationFrame(glide);
    };
    D.raf = requestAnimationFrame(glide);
  }
  wheelEl.addEventListener('pointerup', endDrag);
  wheelEl.addEventListener('pointercancel', endDrag);
  // キーボード：左右で回し、Enter で選ぶ
  wheelEl.addEventListener('keydown', (e) => {
    if (!D || D.phase !== 'spread' || W.spread < 1) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      W.offset = clampOffset(W.offset + (e.key === 'ArrowLeft' ? W.step : -W.step));
      W.offset = Math.max(-maxOffset(), Math.min(maxOffset(), W.offset));
      layoutWheel();
    } else if ((e.key === 'Enter' || e.key === ' ') && W.hot >= 0) {
      e.preventDefault();
      pickCard(W.cards[W.hot].el);
    }
  });

  /* ---- 4. 押したカードが抜き出され、回りながら中央へ。めくれる瞬間に閃光と紙吹雪 ---- */
  async function pickCard(el) {
    if (!D || D.phase !== 'spread') return;
    D.phase = 'pick';
    haptic([18, 30, 18]);
    const i = Number(el.dataset.i);
    const c = W.cards[i];
    const th = c.th;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const w = W.cw, h = W.ch;
    const stageRect = $('#stage').getBoundingClientRect();
    const tx = stageRect.left + stageRect.width / 2, ty = stageRect.top + 168;
    const scale = Math.min(1.75, 236 / h);
    const rad = th * Math.PI / 180;
    const nx = Math.sin(rad) * 64, ny = -Math.cos(rad) * 64;

    const fly = document.createElement('div');
    fly.className = 'flyer chosen';
    fly.style.width = w + 'px';
    fly.style.height = h + 'px';
    fly.innerHTML = `<div class="flip"><div class="side back"><img class="card-svg" src="${backDataUrl()}" alt="" width="${w}" height="${h}"></div><div class="side front"></div></div>`;
    const T = (x, y, r, s) => `translate(${(x - w / 2).toFixed(1)}px, ${(y - h / 2).toFixed(1)}px) rotate(${r}deg) scale(${s})`;
    fly.style.transform = T(cx, cy, th, 1);
    document.body.appendChild(fly);
    el.style.visibility = 'hidden';
    $('#swipeHint').hidden = true;
    bind('drawTitle').innerHTML = '';
    setText('drawSub', '');

    // ほかのカードは外へはじけ飛ぶ
    W.cards.forEach((o) => {
      if (o === c) return;
      const r2 = (o.th * Math.PI) / 180;
      const away = (o.th - th) >= 0 ? 1 : -1;
      const dx = Math.sin(r2) * 260 + away * (80 + Math.random() * 120), dy = -Math.cos(r2) * 120 - 60 - Math.random() * 120;
      const base = o.el.style.transform;
      if (!RM && o.el.animate) {
        o.el.animate([
          { transform: base, opacity: 1 },
          { transform: `${base} translate(${dx.toFixed(0)}px, ${dy.toFixed(0)}px) rotate(${(away * (90 + Math.random() * 180)).toFixed(0)}deg) scale(.6)`, opacity: 0 }
        ], { duration: 650 + Math.random() * 250, delay: Math.abs(o.th - th) * 6, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'forwards' });
      } else o.el.style.opacity = '0';
    });

    const ease = 'cubic-bezier(.22,.8,.24,1)';
    const fullMs = RM ? 1 : 1150;
    if (fly.animate) {
      fly.animate([
        { transform: T(cx, cy, th, 1) },
        { transform: T(cx + nx, cy + ny, th, 1.12), offset: 0.22 },
        { transform: T((cx + nx + tx) / 2, ty - 30, th + (RM ? 0 : 200), 1.35), offset: 0.6 },
        { transform: T(tx, ty, RM ? 0 : 360, scale) }
      ], { duration: fullMs, easing: ease, fill: 'forwards' });
    } else {
      fly.style.transform = T(tx, ty, 0, scale);
    }
    // 光の尾
    if (!RM) {
      D.trailTimer = setInterval(() => {
        const r3 = fly.getBoundingClientRect();
        const t = document.createElement('div');
        t.className = 'trail';
        t.style.left = (r3.left + r3.width / 2) + 'px';
        t.style.top = (r3.top + r3.height / 2) + 'px';
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 750);
      }, 34);
      later(() => clearInterval(D.trailTimer), fullMs);
    }

    const day = await D.gen;
    if (!D || D.dead) return;
    const card = CARDS.byId(day.cardId);
    const major = card.arcana === 'major';
    await Promise.race([Promise.all([CARDS.preload(card, 'full'), sleep(fullMs + 60)]), sleep(2600)]);
    if (!D || D.dead) return;
    $('.front', fly).innerHTML = CARDS.renderCardFace(card, { eager: true });

    // 後光
    const rays = document.createElement('div');
    rays.className = 'rays ' + (major ? 'major' : 'minor');
    rays.style.left = tx + 'px';
    rays.style.top = ty + 'px';
    document.body.appendChild(rays);
    requestAnimationFrame(() => rays.classList.add('on'));

    const flip = $('.flip', fly);
    if (flip.animate && !RM) {
      // 2回転半してめくれる
      flip.animate([
        { transform: 'rotateY(0deg) scale(1)' },
        { transform: 'rotateY(540deg) scale(1.08)', offset: 0.6 },
        { transform: 'rotateY(900deg) scale(1)' }
      ], { duration: 1250, easing: 'cubic-bezier(.3,.6,.2,1)', fill: 'forwards' });
      later(() => {
        flashAt(tx, ty);
        shockAt(tx, ty);
        burstAt(tx, ty);
        confettiAt(tx, ty, major ? 64 : 46, major);
        shake(major ? 9 : 6);
        haptic(major ? [30, 40, 30, 40, 80] : [24, 40, 40]);
        if (major) later(() => { shockAt(tx, ty); confettiAt(tx, ty - 40, 28, true); }, 260);
      }, 980);
      later(() => reveal(day, card), 1250);
    } else {
      flip.style.transform = 'rotateY(180deg)';
      rays.classList.add('on');
      reveal(day, card);
    }
  }

  function burstAt(x, y) {
    if (RM) return;
    const b = document.createElement('div');
    b.className = 'burst';
    b.style.left = x + 'px';
    b.style.top = y + 'px';
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 1300);
    for (let k = 0; k < 14; k++) {
      const m = document.createElement('span');
      m.className = 'mote fly-mote';
      m.style.position = 'fixed';
      m.style.zIndex = '32';
      m.style.left = x + 'px';
      m.style.top = y + 'px';
      const a = (k / 14) * Math.PI * 2;
      m.animate([
        { transform: 'translate(0,0) scale(.4)', opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { transform: `translate(${Math.cos(a) * 140}px, ${Math.sin(a) * 140}px) scale(1) rotate(120deg)`, opacity: 0 }
      ], { duration: 1000 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
      m.style.animation = 'none';
      document.body.appendChild(m);
      setTimeout(() => m.remove(), 1400);
    }
  }

  function reveal(day, card) {
    if (!D || D.dead) return;
    D.phase = 'revealed';
    const today = todayJst();
    const isNew = !S.collection[card.id];
    if (!day.openedAt) {
      day.openedAt = new Date().toISOString();
      day.isNew = isNew;
      if (isNew) S.collection[card.id] = today;
      save();
      track(CFG.analytics.eventNames.cardDrawn, { card_id: card.id, arcana: card.arcana, suit: card.suit || null, is_new: isNew, dex_count: dexCount() });
    }
    const nm = bind('revealName');
    nm.innerHTML = '';
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = card.name;
    nm.appendChild(sr);
    Array.from(card.name).forEach((ch, k) => {
      const sp = document.createElement('span');
      sp.className = 'ch';
      sp.setAttribute('aria-hidden', 'true');
      sp.textContent = ch;
      sp.style.animationDelay = (RM ? 0 : k * 70) + 'ms';
      nm.appendChild(sp);
    });
    nm.classList.toggle('long', Array.from(card.name).length > 6);
    bind('revealArcana').hidden = card.arcana !== 'major';
    setText('revealEn', card.en);
    bind('revealNew').hidden = !day.isNew;
    if (day.isNew) {
      const n = dexCount();
      const ms = MILESTONES.find(([k]) => k === n);
      setText('revealNew', ms && n > 1 ? `図鑑 ${ms[1]}達成！（${n}/78）` : `図鑑に新しく登録（${n}/78）`);
    }
    setText('revealTeaser', GEN.sentences(card.love)[0] || '');
    bind('drawReveal').classList.add('show');
    $('#toResultBtn').style.visibility = 'visible';
    $('#toResultBtn').focus({ preventScroll: true });
  }
  $('#toResultBtn').addEventListener('click', () => go('result', { replace: true }));


  /* =========================================================
   * 結果：読む・ふれる・集める
   * ========================================================= */
  function renderResult() {
    const today = todayJst();
    const day = S.days[today];
    const card = CARDS.byId(day.cardId);
    const mode = textMode();
    setText('resultFor', `${GEN.callName(S.profile.name)}の今日のカード`);
    setText('resultDate', GEN.formatDateJa(today));
    bind('resultCard').innerHTML = CARDS.renderCardFace(card, { eager: true });
    bind('resultNew').hidden = !day.isNew;
    setText('resultName', card.name);
    bind('resultName').classList.toggle('long', Array.from(card.name).length > 6);
    setText('resultEn', card.en);
    const kw = bind('resultKw');
    kw.innerHTML = '';
    card.keywords.forEach((k) => { const s = document.createElement('span'); s.textContent = k; kw.appendChild(s); });
    setText('dexLine', `カード図鑑 ${dexCount()} / 78枚を見る`);
    setText('forYou', `${GEN.callName(S.profile.name)}へ、今日の言葉`);
    setText('interp', day.interpretation[mode] || day.interpretation.morning);
    setText('action', day.action + '。');
    renderAkariWord(card);
    renderMission(false);
    renderAffirm();
    renderLucky();
    setText('cardSymbols', card.symbols);
    setText('cardMeaning', card.meaning);

    // 反映した回答（本文は出さず、カテゴリだけ）
    const r = day.reflected;
    const dl = bind('reflected');
    dl.innerHTML = '';
    const row = (k, v) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); };
    row('恋愛の状況', `${relLabel(r.relationship)}（カードの選ばれやすさと、行動の提案に反映）`);
    row('気持ち', r.worry.from ? `「${r.worry.label}」として読み取り、最初の一文に反映` : `回答がなかったため、「${relLabel(r.relationship)}」から言葉を選びました`);
    row('願い', r.wish ? `「${r.wish.phrase}」として読み取り、行動の前置きに反映` : `回答がなかったため、「${relLabel(r.relationship)}」をもとにしています`);
    row('呼び名', r.nameCalled ? '「〇〇さんへ、今日の言葉」としてお呼びしています' : '—');

    const rules = bind('rulesList');
    rules.innerHTML = '';
    CFG.method.rules.forEach((t) => { const li = document.createElement('li'); li.textContent = t; rules.appendChild(li); });
    const ch = bind('checkList');
    ch.innerHTML = '';
    const c = day.checks;
    const item = (ok, t) => { const li = document.createElement('li'); if (!ok) li.className = 'ng'; li.textContent = t; ch.appendChild(li); };
    item(c.interpretationLengthOk, `解釈文 ${c.interpretationChars}字（目安 200〜300字）`);
    item(c.affirmationCountOk, `アファメーション ${day.affirmations.length}文（目安 1〜3文）`);
    item(!c.avoidPhraseHits.length, c.avoidPhraseHits.length ? `避けたい言い回しを検出：${c.avoidPhraseHits.join('、')}` : '避けたい言い回し：検出なし');

    setText('svCardName', card.name);
    const sv = S.supervision[card.id] || {};
    $('#svReading').value = sv.reading || '';
    $('#svMessage').value = sv.message || '';
    $('#svSaved').textContent = sv.updatedAt ? '保存済み' : '';
  }

  /* ---- 今日のミッション ---- */
  function renderMission(animate) {
    const today = todayJst();
    const done = !!S.sent.mission[today];
    $('#mission').classList.toggle('done', done);
    setText('missionLabel', done ? 'スタンプ済み！' : 'できたらスタンプ');
    setText('missionLater', done ? 'よくできました。ホームの肉球スタンプに記録しました。' : isNightNow() ? '眠る前のひとときか、明日の朝でも大丈夫です。' : '夜、ホームでもう一度聞きますね。');
    const st = $('#stamp');
    if (!done) { st.classList.remove('on'); return; }
    if (animate && !RM) { st.classList.remove('on'); void st.offsetWidth; }
    st.classList.add('on');
  }
  $('#missionBtn').addEventListener('click', () => {
    if (completeMission(todayJst(), 'result')) { renderMission(true); toast('肉球スタンプを押しました'); }
    else toast('もうスタンプ済みです。えらい！');
  });

  /* ---- アファメーション：ふれて唱える ---- */
  function renderAffirm() {
    const today = todayJst();
    const day = S.days[today];
    const lit = S.sent.affirm[today] || [];
    const ul = bind('affirm');
    ul.innerHTML = '';
    day.affirmations.forEach((a, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = a;
      b.setAttribute('aria-pressed', String(lit.includes(i)));
      b.addEventListener('click', () => lightAffirm(i, b));
      li.appendChild(b);
      ul.appendChild(li);
    });
    updateAffirmState(false);
  }
  function lightAffirm(i, b) {
    const today = todayJst();
    const lit = S.sent.affirm[today] || (S.sent.affirm[today] = []);
    if (lit.includes(i)) { haptic(5); return; }
    lit.push(i);
    save();
    b.setAttribute('aria-pressed', 'true');
    haptic(10);
    const r = b.getBoundingClientRect();
    if (!RM) sparkleAt(r.left + 22, r.top + r.height / 2, 7);
    updateAffirmState(true);
  }
  function updateAffirmState(justNow) {
    const today = todayJst();
    const day = S.days[today];
    const n = (S.sent.affirm[today] || []).length, total = day.affirmations.length;
    const all = n >= total;
    setText('affirmHint', all ? '3つの言葉を、受け取りました' : `ひとつずつ触れて、心の中で唱えてみましょう（${n}/${total}）`);
    bind('omamori').classList.toggle('show', all);
    if (all && justNow && !S.sent.ritual[today]) {
      S.sent.ritual[today] = true;
      save();
      track(CFG.analytics.eventNames.ritualCompleted, { card_id: day.cardId, affirmations: total });
      haptic([12, 50, 12, 50, 20]);
      const r = bind('omamori').getBoundingClientRect();
      if (!RM) sparkleAt(r.left + r.width / 2, r.top + 20, 16);
    }
  }
  function sparkleAt(x, y, n) {
    for (let k = 0; k < n; k++) {
      const m = document.createElement('span');
      m.className = 'mote fly-mote';
      m.style.position = 'fixed';
      m.style.zIndex = '40';
      m.style.left = x + 'px';
      m.style.top = y + 'px';
      m.style.animation = 'none';
      const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 50;
      document.body.appendChild(m);
      if (m.animate) {
        m.animate([
          { transform: 'translate(0,0) scale(.3)', opacity: 0 },
          { opacity: 1, offset: 0.25 },
          { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 20}px) scale(1) rotate(90deg)`, opacity: 0 }
        ], { duration: 800 + Math.random() * 300, easing: 'ease-out', fill: 'forwards' });
      }
      setTimeout(() => m.remove(), 1200);
    }
  }

  /* ---- 今日のラッキー：めくりタイル ---- */
  function renderLucky() {
    const today = todayJst();
    const day = S.days[today];
    const L = day.lucky || GEN.pickLucky(CARDS.byId(day.cardId), GEN.seedFor(S.userId, today));
    const open = S.sent.lucky[today] || [];
    const box = bind('lucky');
    box.innerHTML = '';
    const tiles = [
      { k: 'color', title: 'COLOR', sub: 'ラッキーカラー', body: `<span class="swatch" style="background:${L.colorHex}"></span><br>${L.color}` },
      { k: 'item', title: 'ITEM', sub: 'ラッキーアイテム', body: L.item },
      { k: 'time', title: 'TIME', sub: 'ラッキータイム', body: L.time }
    ];
    tiles.forEach((t, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tile' + (open.includes(i) ? ' on' : '');
      b.setAttribute('aria-label', open.includes(i) ? `${t.sub}：${t.body.replace(/<[^>]+>/g, ' ')}` : `${t.sub}をめくる`);
      b.innerHTML = `<div class="in"><div class="f"><div><b>${t.title}</b>${t.sub}</div></div><div class="b"><div><small>${t.sub}</small>${t.body}</div></div></div>`;
      b.addEventListener('click', () => {
        const list = S.sent.lucky[today] || (S.sent.lucky[today] = []);
        if (list.includes(i)) return;
        list.push(i);
        save();
        b.classList.add('on');
        b.setAttribute('aria-label', `${t.sub}：${t.body.replace(/<[^>]+>/g, ' ')}`);
        haptic(8);
      });
      box.appendChild(b);
    });
  }

  /* ---- 拡大表示 ---- */
  function openLightbox(card) {
    bind('lightboxImg').innerHTML = CARDS.renderCardFace(card, { eager: true });
    setText('lightboxCap', `${card.name}　${card.en}`);
    $('#lightbox').classList.add('show');
    $('#lightboxClose').focus();
  }
  function closeLightbox() { $('#lightbox').classList.remove('show'); }
  $('#zoomBtn').addEventListener('click', () => { const d = S.days[todayJst()]; if (d) openLightbox(CARDS.byId(d.cardId)); });
  $('#lightbox').addEventListener('click', (e) => { if (e.target.closest('img') === null || e.target.id === 'lightboxClose') closeLightbox(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });

  /* ---- 朱里さんのひと言（監修メモ） ---- */
  function renderAkariWord(card) {
    const msg = ((S.supervision[card.id] || {}).message || '').trim();
    const box = bind('akariWord');
    box.classList.toggle('placeholder', !msg);
    setText('akariWordText', msg || 'ここに、朱里さんご本人のひと言が入ります（監修後）。');
    bind('akariWordSign').hidden = !msg;
  }
  let svTimer = null;
  function saveSupervision() {
    const day = S.days[todayJst()];
    if (!day) return;
    const card = CARDS.byId(day.cardId);
    S.supervision[card.id] = { reading: $('#svReading').value.trim(), message: $('#svMessage').value.trim(), updatedAt: new Date().toISOString() };
    save();
    renderAkariWord(card);
    $('#svSaved').textContent = '保存しました。結果画面とシェア画像に反映されます';
  }
  ['#svReading', '#svMessage'].forEach((sel) => $(sel).addEventListener('input', () => { clearTimeout(svTimer); svTimer = setTimeout(saveSupervision, 400); }));
  $('#svExport').addEventListener('click', () => {
    const ids = Object.keys(S.supervision).filter((id) => S.supervision[id].reading || S.supervision[id].message);
    if (!ids.length) { toast('まだ記録がありません'); return; }
    const lines = ['# 朱里さんの読み方（打ち合わせメモ）', ''];
    ids.forEach((id) => {
      const c = CARDS.byId(id);
      const sv = S.supervision[id];
      const day = Object.values(S.days).find((d) => d.cardId === id);
      lines.push(`## ${c.name}（${c.en}）`, '');
      if (day) lines.push(`- 恋愛状況：${relLabel(day.reflected.relationship)}`, `- デモの解釈文：${day.interpretation.morning}`, `- デモの行動：${day.action}`);
      if (sv.reading) lines.push(`- **朱里さんの読み方**：${sv.reading}`);
      if (sv.message) lines.push(`- **フォロワーへの一言**：${sv.message}`);
      lines.push('');
    });
    const md = lines.join('\n');
    (navigator.clipboard ? navigator.clipboard.writeText(md) : Promise.reject()).then(() => toast('Markdown をコピーしました'), () => { window.prompt('コピーしてください', md); });
  });

  /* ---- シェア画像（ストーリーズ用 1080×1920） ---- */
  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
  function wrapLines(ctx, text, maxW) {
    const out = [];
    let line = '';
    Array.from(text).forEach((ch) => {
      if (ctx.measureText(line + ch).width > maxW && line) {
        // 句読点は行頭に来ないよう前の行にぶら下げる
        if ('、。」』）！？'.includes(ch)) { line += ch; out.push(line); line = ''; return; }
        out.push(line); line = ch;
      } else line += ch;
    });
    if (line) out.push(line);
    return out;
  }
  async function makeShareImage() {
    const today = todayJst();
    const day = S.days[today];
    const card = CARDS.byId(day.cardId);
    try { await document.fonts.ready; } catch (e) { /* noop */ }
    const cv = document.createElement('canvas');
    cv.width = 1080; cv.height = 1920;
    const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 1920);
    g.addColorStop(0, '#E8DDF3'); g.addColorStop(0.55, '#F7F1F8'); g.addColorStop(1, '#FBF7EF');
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
    const rnd = GEN.mulberry32(GEN.hash32(today));
    x.fillStyle = 'rgba(201,162,78,.55)';
    for (let i = 0; i < 40; i++) { const sx = rnd() * 1080, sy = rnd() * 1920, r = 1 + rnd() * 3; x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill(); }
    const serif = "'Shippori Mincho','Hiragino Mincho ProN','Yu Mincho',serif";
    x.textAlign = 'center';
    x.fillStyle = '#3D3350';
    x.font = `600 60px ${serif}`;
    x.fillText('朱 里', 540, 150);
    x.fillStyle = '#D0563E'; x.beginPath(); x.arc(598, 104, 7, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#6F6584';
    x.font = `500 30px ${serif}`;
    x.fillText(`今日のカード ｜ ${GEN.formatDateJa(today)}`, 540, 210);
    const img = await loadImg(CARDS.imageUrl(card, 'full'));
    const cw = 660, chh = 990, cx = 210, cy = 280;
    x.save();
    x.shadowColor = 'rgba(40,30,60,.35)'; x.shadowBlur = 50; x.shadowOffsetY = 24;
    x.fillStyle = '#F3EAD7'; x.fillRect(cx, cy, cw, chh);
    x.restore();
    x.drawImage(img, cx, cy, cw, chh);
    x.fillStyle = '#3D3350';
    x.font = `600 ${Array.from(card.name).length > 6 ? 60 : 72}px ${serif}`;
    x.fillText(card.name, 540, 1370);
    x.fillStyle = '#86682F';
    x.font = "500 28px 'Cormorant Garamond','Times New Roman',serif";
    x.fillText(card.en.split('').join(String.fromCharCode(8202)), 540, 1420);
    x.fillStyle = '#6A4F8F';
    x.font = "500 30px 'Zen Maru Gothic','Hiragino Sans',sans-serif";
    x.fillText(card.keywords.join('　・　'), 540, 1478);
    x.strokeStyle = 'rgba(183,151,90,.7)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(340, 1512); x.lineTo(500, 1512); x.moveTo(580, 1512); x.lineTo(740, 1512); x.stroke();
    x.fillStyle = '#C9A24E'; x.beginPath(); x.moveTo(540, 1500); x.lineTo(548, 1512); x.lineTo(540, 1524); x.lineTo(532, 1512); x.closePath(); x.fill();
    const msg = ((S.supervision[card.id] || {}).message || '').trim();
    const quote = msg || day.affirmations[0];
    x.fillStyle = '#3D3350';
    x.font = `500 42px ${serif}`;
    const lines = wrapLines(x, quote, 860).slice(0, 4);
    lines.forEach((l, i) => x.fillText(l, 540, 1600 + i * 66));
    if (msg) { x.fillStyle = '#6F6584'; x.font = `500 30px ${serif}`; x.fillText('— 朱里', 540, 1600 + lines.length * 66 + 20); }
    x.fillStyle = '#6F6584';
    x.font = "500 28px 'Zen Maru Gothic','Hiragino Sans',sans-serif";
    x.fillText('#今日のカード　#朱里　#黒猫タロット', 540, 1840);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }
  let shareUrl = null;
  $('#shareBtn').addEventListener('click', async () => {
    const btn = $('#shareBtn');
    btn.disabled = true;
    const today = todayJst();
    const day = S.days[today];
    try {
      const blob = await makeShareImage();
      if (shareUrl) URL.revokeObjectURL(shareUrl);
      shareUrl = URL.createObjectURL(blob);
      const file = new File([blob], `kyou-no-card-${today}.png`, { type: 'image/png' });
      const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      if (!S.sent.share[today]) { S.sent.share[today] = true; save(); track(CFG.analytics.eventNames.shareTapped, { card_id: day.cardId, can_share_files: canShare }); }
      openSheet(`<h2 id="sheetTitle">今日のカードの画像</h2>
        <img class="share-preview" src="${shareUrl}" alt="今日のカードのシェア画像">
        ${canShare ? '<button class="btn btn-primary" id="doShare" type="button">シェアする</button>' : ''}
        <a class="btn btn-soft" id="doSave" href="${shareUrl}" download="kyou-no-card-${today}.png">画像を保存</a>
        <p class="small muted center" style="margin:8px 0 0">保存できないときは、画像を長押しして保存してください。</p>
        <button class="btn btn-ghost" id="shareClose" type="button">閉じる</button>`, (root) => {
        $('#shareClose', root).addEventListener('click', closeSheet);
        const s = $('#doShare', root);
        if (s) s.addEventListener('click', () => { navigator.share({ files: [file], title: '今日のカード' }).catch(() => {}); });
      });
    } catch (e) {
      toast('画像を作れませんでした。もう一度お試しください');
    }
    btn.disabled = false;
  });

  /* =========================================================
   * 状況をあらためて聞く（チェックイン・答え直し）
   *   - 2日目以降、前回の確認から一定日数たつと「最近、恋の状況は変わりましたか？」と聞く
   *   - 変わったと答えた人は、質問2〜6を前の答えが入った状態で答え直す
   *   - 答え直した内容は明日のカードから反映（今日のカードと言葉は変えない）
   * ========================================================= */
  function daysBetween(a, b) {
    const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  }
  function needsCheckin() {
    if (!S.profile || openedDates().length < 1) return false;
    const today = todayJst();
    const base = S.lastCheckin || (S.profile.completedAt ? GEN.jstParts(new Date(S.profile.completedAt)).date : today);
    if (S.lastCheckin === today) return false;
    // 初回は2日目から、その後は設定した日数ごと
    return S.lastCheckin ? daysBetween(base, today) >= CFG.ai.checkinEveryDays : daysBetween(base, today) >= 1;
  }
  function startProfileUpdate(returnTo) {
    const p = S.profile;
    S.draft = { step: 1, mode: 'update', returnTo: returnTo || 'home', name: p.name, relationship: p.relationship, wish: p.wish, situation: p.situation, worry: p.worry, idealDay: p.idealDay };
    save();
    go('onboarding');
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-checkin]');
    if (!b) return;
    const v = b.dataset.checkin;
    S.lastCheckin = todayJst();
    save();
    track(CFG.analytics.eventNames.checkinAnswered, { answer: v, relationship: S.profile.relationship });
    if (v === 'same') { toast('ありがとうございます。いまの状況のまま、カードを読んでいきますね'); route(); return; }
    startProfileUpdate(current === 'home' ? 'home' : current);
  });

  /* =========================================================
   * AI相談（黒猫ルナ）
   *   英語タイピングの「キュリー」と同じ形：相談の例はボタンで選べる。自由入力は200字まで。
   *   今日のカードと本人の状況を前提として渡し、その範囲だけで答えてもらう。
   *   AI の接続先（CFG.ai.endpoint）が空なら、端末内のデモ応答で答える。
   * ========================================================= */
  const LUNA_SVG = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M17 44 A20 20 0 1 0 46 22 A16 17 0 1 1 17 44Z" fill="#E9C46A"/><g fill="#0E0B18"><path d="M22 47 C20 37 24 30 31 29 C38 30 42 37 40 47Z"/><ellipse cx="31" cy="25" rx="9" ry="7.6"/><path d="M23.5 21 L23 12.5 L28.5 18Z M38.5 21 L39 12.5 L33.5 18Z"/><path d="M39 45 C47 45 49 36 44 32" fill="none" stroke="#0E0B18" stroke-width="2.4" stroke-linecap="round"/></g><ellipse cx="27.6" cy="25" rx="1.6" ry="2" fill="#E9C46A"/><ellipse cx="34.4" cy="25" rx="1.6" ry="2" fill="#E9C46A"/></svg>';
  const CONSULT_ASKS = [
    ['deeper', 'このカードをもっと詳しく'],
    ['today', '今日はどう動けばいい？'],
    ['contact', '連絡の仕方に迷っている'],
    ['listen', '不安な気持ちを聞いてほしい'],
    ['mission', 'ミッションのコツは？'],
    ['change', '状況が変わった']
  ];
  const CRISIS_RE = /死にたい|しにたい|消えたい|きえたい|自殺|じさつ|自傷|リスカ|殺され|殴られ|なぐられ|暴力|DV|ストーカー|つきまと|脅され|おどされ|監禁/i;
  const CRISIS_TEXT = 'つらい気持ちを話してくれて、ありがとうございます。いまは占いよりも、あなたの安全がいちばん大切です。よりそいホットライン（0120-279-338、24時間）や、DV相談＋（0120-279-889）に、ひとりで抱えずに話してみてください。危険を感じたときは、ためらわず110番を。';
  let consultBusy = false;

  function chatLog() {
    const today = todayJst();
    if (!S.consult[today]) S.consult[today] = { messages: [], used: 0 };
    return S.consult[today];
  }
  function consultLeft() { return Math.max(0, CFG.ai.dailyLimit - chatLog().used); }

  function renderConsult() {
    const day = S.days[todayJst()];
    const card = CARDS.byId(day.cardId);
    setText('lunaName', CFG.ai.characterName);
    const sub = bind('lunaSub');
    sub.innerHTML = '';
    sub.append(`今日のカード「${card.name}」と、あなたの恋について`);
    const left = document.createElement('span');
    left.className = 'left';
    left.textContent = `今日あと${consultLeft()}回`;
    sub.appendChild(left);
    setText('aiNote', CFG.ai.endpoint
      ? '相談の内容はAIに送られます（体験版）。相手の気持ちや未来を言い当てたり、保証したりはしません。'
      : 'いまは体験版のデモ応答です（AIは未接続）。相手の気持ちや未来を言い当てたり、保証したりはしません。');
    const log = chatLog();
    if (!log.messages.length) {
      const night = isNightNow();
      log.messages.push({ role: 'assistant', text: `${GEN.callName(S.profile.name)}、${night ? 'こんばんは' : greeting()}。黒猫の${CFG.ai.characterName.replace(/（仮）/, '')}です。今日は「${card.name}」のカードでしたね。いまの恋のこと、どんなことでも聞かせてください。` });
      save();
    }
    drawChat();
    renderAsks();
    updateComposer();
  }
  function drawChat(typing) {
    const box = $('#chat');
    box.innerHTML = '';
    chatLog().messages.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'msg ' + (m.role === 'assistant' ? 'luna' : 'me') + (m.safety ? ' safety' : '');
      if (m.role === 'assistant') row.innerHTML = `<div class="luna-ava sm">${LUNA_SVG}</div>`;
      const b = document.createElement('div');
      b.className = 'bubble';
      b.textContent = m.text;
      if (m.demo) { const t = document.createElement('span'); t.className = 'tag'; t.textContent = 'デモ応答'; b.appendChild(t); }
      row.appendChild(b);
      box.appendChild(row);
    });
    if (typing) {
      const row = document.createElement('div');
      row.className = 'msg luna typing';
      row.innerHTML = `<div class="luna-ava sm">${LUNA_SVG}</div><div class="bubble" aria-label="ルナが考えています"><i></i><i></i><i></i></div>`;
      box.appendChild(row);
    }
    requestAnimationFrame(() => { const last = box.lastElementChild; if (last) last.scrollIntoView({ block: 'end', behavior: RM ? 'auto' : 'smooth' }); });
  }
  function renderAsks() {
    const box = $('#asks');
    box.innerHTML = '';
    CONSULT_ASKS.forEach(([id, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.disabled = consultBusy || (id !== 'change' && consultLeft() <= 0);
      b.addEventListener('click', () => {
        if (id === 'change') { startProfileUpdate('consult'); return; }
        sendConsult(id, '', label);
      });
      box.appendChild(b);
    });
  }
  function updateComposer() {
    const ta = $('#consultText');
    const n = Array.from(ta.value).length;
    setText('consultCount', `${n} / ${CFG.ai.maxText}`);
    $('#consultSend').disabled = consultBusy || !ta.value.trim() || consultLeft() <= 0;
    ta.style.height = 'auto';
    ta.style.height = Math.min(120, ta.scrollHeight + 2) + 'px';
  }
  $('#consultText').addEventListener('input', updateComposer);
  $('#consultText').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#consultSend').click(); }
  });
  $('#consultSend').addEventListener('click', () => {
    const ta = $('#consultText');
    const text = ta.value.trim();
    if (!text) return;
    ta.value = '';
    updateComposer();
    sendConsult('free', text, text);
  });

  function consultContext() {
    const day = S.days[todayJst()];
    const card = CARDS.byId(day.cardId);
    const r = day.reflected;
    return {
      cardName: card.name, cardEn: card.en, keywords: card.keywords.join('・'), meaning: card.meaning, love: card.love,
      action: day.action, relationship: relLabel(S.profile.relationship),
      wish: r.wish ? r.wish.phrase : '', worry: r.worry && r.worry.from ? r.worry.label : '',
      situation: S.profile.situation || '', timeOfDay: textMode()
    };
  }

  async function sendConsult(ask, text, shown) {
    if (consultBusy) return;
    const log = chatLog();
    if (consultLeft() <= 0) { limitReached(); return; }
    consultBusy = true;
    const history = log.messages.slice(-12).map((m) => ({ role: m.role, text: m.text }));
    log.messages.push({ role: 'user', text: shown });
    log.used++;
    save();
    track(CFG.analytics.eventNames.consultSent, { ask, has_text: !!text, text_length: Array.from(text).length, used_today: log.used, ai_connected: !!CFG.ai.endpoint });
    drawChat(true);
    renderAsks();
    updateComposer();
    let reply = null;
    if (CRISIS_RE.test(text)) {
      reply = { text: CRISIS_TEXT, safety: true };
    } else if (CFG.ai.endpoint) {
      try {
        const res = await fetch(CFG.ai.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ask, text, history, context: consultContext() })
        });
        const j = await res.json().catch(() => ({}));
        reply = res.ok && j.text ? { text: j.text, safety: !!j.safety } : { text: j.error || 'いまは うまく答えられませんでした。少し時間をおいて、もう一度聞かせてください。', error: true };
      } catch (e) {
        reply = { text: '通信がうまくいきませんでした。電波のよいところで、もう一度送ってみてください。', error: true };
      }
    } else {
      await sleep(900 + Math.random() * 700);
      reply = Object.assign(localReply(ask, text), { demo: true });
    }
    if (reply.error) log.used = Math.max(0, log.used - 1); // 失敗した分は回数に数えない
    log.messages.push(Object.assign({ role: 'assistant' }, reply));
    save();
    consultBusy = false;
    if (current !== 'consult') return;
    drawChat(false);
    renderAsks();
    updateComposer();
    renderConsultCount();
    haptic(6);
    if (consultLeft() <= 0) limitReached();
  }
  function renderConsultCount() {
    const el = $('#lunaTitle') && bind('lunaSub').querySelector('.left');
    if (el) el.textContent = `今日あと${consultLeft()}回`;
  }
  function limitReached() {
    const log = chatLog();
    if (log.limitShown) return;
    log.limitShown = true;
    log.messages.push({ role: 'assistant', text: `今日の相談はここまでです。話してくれて、ありがとうございました。また明日、新しいカードと一緒に聞かせてくださいね。` });
    save();
    if (current === 'consult') { drawChat(false); renderAsks(); updateComposer(); }
  }

  /* AI 未接続のときのデモ応答：カードの言葉と、本人の状況（カテゴリ）から組み立てる */
  function localReply(ask, text) {
    const day = S.days[todayJst()];
    const card = CARDS.byId(day.cardId);
    const r = day.reflected;
    const s = GEN.sentences(card.love);
    const night = isNightNow();
    const when = night ? '眠る前のひとときか、明日の朝に' : '今日のうちに';
    const wish = r.wish ? `「${r.wish.phrase}」を願うあなた` : 'いまのあなた';
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    switch (ask) {
      case 'deeper':
        return { text: `「${card.name}」は、${card.keywords.join('、')}のカードです。${s[1] || s[0]}${wish}にとっては、${pick(['焦らずに自分の気持ちを確かめる', '小さな一歩を大切にする', '自分を大事に扱う'])}ことが、このカードからのメッセージだと思います。` };
      case 'today':
        return { text: `${when}、${day.action}。うまくできなくても大丈夫です。思い出せただけで、${card.keywords[0]}のカードの流れに少し近づいていますよ。` };
      case 'contact':
        return { text: `送るかどうかは、あなたが決めて大丈夫です。もし送るなら、返事を求めない「${pick(['おつかれさま、今日はどんな一日だった？', 'このあいだの話、楽しかったよ', '最近どう？'])}」くらいの短いひと言から。送ったあとは、スマホを置いて好きなことをしてみませんか。` };
      case 'listen':
        return { text: `${r.worry && r.worry.from ? `${r.worry.label}を抱えていると、` : ''}心がずっと忙しくなりますよね。そう感じるのは、それだけ大切に思っているからです。いまは答えを急がず、温かい飲みものを一杯、ゆっくり飲んでみませんか。` };
      case 'mission':
        return { text: `コツは、ハードルを思いきり下げることです。「${day.action}」を、${pick(['3分だけ', 'できるところまで', '頭の中で一度だけ'])}やってみる、くらいで十分。できたら、肉球スタンプを押してあげてくださいね。` };
      default:
        return { text: `話してくれて、ありがとうございます。${text.length > 30 ? 'いろいろな気持ちが重なっているのが伝わってきます。' : 'その気持ち、大切にしたいですね。'}今日の「${card.name}」の視点では、${s[1] || s[0]}${when}、自分のためにできることを一つだけ選んでみませんか。` };
    }
  }

  /* =========================================================
   * 図鑑
   * ========================================================= */
  let dexFilter = 'all';
  const DEX_FILTERS = [['all', 'すべて'], ['major', '大アルカナ'], ['wands', 'ワンド'], ['cups', 'カップ'], ['swords', 'ソード'], ['pentacles', 'ペンタクル']];
  const MILESTONES = [[1, 'はじめての1枚'], [7, '7枚'], [22, '22枚'], [39, '半分（39枚）'], [78, 'コンプリート']];
  function renderCollection() {
    const n = dexCount();
    setText('dexCount', String(n));
    bind('dexBar').style.width = `${(n / 78) * 100}%`;
    const badges = bind('badges');
    badges.innerHTML = '';
    MILESTONES.forEach(([k, label]) => { const s = document.createElement('span'); s.textContent = label; if (n >= k) s.className = 'got'; s.title = n >= k ? '達成' : `あと${k - n}枚`; badges.appendChild(s); });
    const f = bind('dexFilters');
    f.innerHTML = '';
    DEX_FILTERS.forEach(([id, label]) => {
      const list = dexList(id);
      const got = list.filter((c) => S.collection[c.id]).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = id === 'all' ? label : `${label} ${got}/${list.length}`;
      b.setAttribute('aria-pressed', String(id === dexFilter));
      b.addEventListener('click', () => { dexFilter = id; renderCollection(); });
      f.appendChild(b);
    });
    const recent = Object.keys(S.collection).sort((a, b) => (S.collection[b] > S.collection[a] ? 1 : S.collection[b] < S.collection[a] ? -1 : 0)).slice(0, 8);
    bind('recentWrap').hidden = !recent.length;
    const rr = bind('recent');
    rr.innerHTML = '';
    recent.forEach((id) => {
      const c = CARDS.byId(id);
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `${c.name}（${mdLabel(S.collection[id])}）`);
      b.innerHTML = `${CARDS.renderCardFace(c, { size: 'thumb' })}${mdLabel(S.collection[id])}`;
      b.addEventListener('click', () => openDexCard(c, S.collection[id]));
      rr.appendChild(b);
    });
    const grid = bind('dex');
    grid.innerHTML = '';
    const back = backDataUrl();
    dexList(dexFilter).forEach((c) => {
      const date = S.collection[c.id];
      if (date) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', `${c.name}（${mdLabel(date)}に引いたカード）`);
        b.innerHTML = `<div class="slot">${CARDS.renderCardFace(c, { size: 'thumb' })}</div><div class="cap"><b></b>${mdLabel(date)}</div>`;
        $('.cap b', b).textContent = c.name;
        b.addEventListener('click', () => openDexCard(c, date));
        grid.appendChild(b);
      } else {
        const d = document.createElement('div');
        d.setAttribute('role', 'img');
        d.setAttribute('aria-label', 'まだ引いていないカード');
        d.innerHTML = `<div class="slot locked"><img class="card-svg" src="${back}" alt="" width="200" height="300"></div><div class="cap"><b>？？？</b>&nbsp;</div>`;
        grid.appendChild(d);
      }
    });
  }
  function dexList(id) {
    if (id === 'all') return CARDS.CARDS;
    if (id === 'major') return CARDS.MAJOR;
    return CARDS.CARDS.filter((c) => c.suit === id);
  }
  function openDexCard(c, date) {
    openSheet(`<h2 id="sheetTitle"></h2>
      <div style="width:56%;margin:0 auto 10px">${CARDS.renderCardFace(c, { size: 'full' })}</div>
      <p class="small muted center" style="margin:0" id="dexWhen"></p>
      <p style="margin:10px 0 0;font-size:14px" id="dexLove"></p>
      <p class="small muted" style="margin:8px 0 0" id="dexMeaning"></p>
      <button class="btn btn-ghost" id="dexClose" type="button">閉じる</button>`, (root) => {
      $('#sheetTitle', root).textContent = c.name;
      $('#dexWhen', root).textContent = `${GEN.formatDateJa(date)}に引いたカード`;
      $('#dexLove', root).textContent = c.love;
      $('#dexMeaning', root).textContent = `一般的な意味：${c.meaning}`;
      $('#dexClose', root).addEventListener('click', closeSheet);
    });
  }

  /* =========================================================
   * ペイウォール
   * ========================================================= */
  let planSending = false;
  function renderPaywall() {
    fillBacks(document);
    const day = S.days[todayJst()];
    $('[data-pw-face]').innerHTML = CARDS.renderCardFace(CARDS.byId(day.cardId), { size: 'thumb' });
    const tapped = S.sent.paywallPlanTapped;
    $('#pwThanks').classList.toggle('show', !!tapped);
    $('#planBtn').style.display = tapped ? 'none' : '';
  }
  $('#planBtn').addEventListener('click', () => {
    if (planSending) return;
    planSending = true;
    $('#planBtn').disabled = true;
    if (!S.sent.paywallPlanTapped) {
      S.sent.paywallPlanTapped = true;
      save();
      const today = todayJst();
      track(CFG.analytics.eventNames.paywallPlanTapped, {
        plan: 'monthly_1200_trial_7d',
        source: 'home_continue',
        day_count: dayCount(),
        dex_count: dexCount(),
        mission_done_today: !!S.sent.mission[today],
        ritual_done_today: !!S.sent.ritual[today]
      });
    }
    $('#planBtn').style.display = 'none';
    $('#pwThanks').classList.add('show');
    setTimeout(() => { planSending = false; $('#planBtn').disabled = false; }, 800);
  });

  /* =========================================================
   * 設定シート
   * ========================================================= */
  function openSheet(html, after) {
    $('#sheetBody').innerHTML = html;
    $('#sheet').classList.add('show');
    $('#sheetBackdrop').classList.add('show');
    if (after) after($('#sheetBody'));
  }
  function closeSheet() {
    $('#sheet').classList.remove('show');
    $('#sheetBackdrop').classList.remove('show');
  }
  $('#sheetBackdrop').addEventListener('click', closeSheet);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

  $('#menuBtn').addEventListener('click', () => {
    const p = S.profile;
    openSheet(`
      <h2 id="sheetTitle">設定</h2>
      ${p ? `
      <div class="row"><span>呼び名</span><span class="muted" id="sName"></span></div>
      <div class="row"><span>恋の状況</span><span class="muted">${relLabel(p.relationship)}</span></div>
      <div class="row"><span>カード図鑑</span><span class="muted">${dexCount()} / 78枚</span></div>` : '<p class="small muted">まだ質問に答えていません。</p>'}
      <div style="margin-top:18px">
        ${p ? '<button class="btn btn-soft" id="sUpdate">恋の状況を答え直す</button><button class="btn btn-soft" id="sDex">カード図鑑を見る</button>' : ''}
        <button class="btn btn-soft" id="sAbout">この体験版について</button>
        <button class="btn btn-ghost" id="sReset" style="color:var(--warn)">入力内容をすべて消す</button>
        <button class="btn btn-ghost" id="sClose">閉じる</button>
      </div>`, (root) => {
      if (p) {
        $('#sName', root).textContent = GEN.callName(p.name);
        $('#sDex', root).addEventListener('click', () => { closeSheet(); go('collection'); });
        $('#sUpdate', root).addEventListener('click', () => { closeSheet(); startProfileUpdate(current === 'onboarding' ? 'home' : current); });
      }
      $('#sClose', root).addEventListener('click', closeSheet);
      $('#sAbout', root).addEventListener('click', () => openSheet(`
        <h2 id="sheetTitle">この体験版について</h2>
        <p class="small">朱里さんのフォロワーが、朝にスマホで恋愛のカードを1枚引き、その日の自分に向けた言葉を受け取る体験を確かめるためのデモです。</p>
        <ul class="small" style="padding-left:1.2em">
          <li>カードの解釈の文言は監修前の仮のものです。</li>
          <li>カードは78枚（大アルカナ22枚・小アルカナ56枚）の黒猫のデッキです。タロットの名称・象徴・一般的な意味をもとに読んでいます。</li>
          <li>「今日のラッキー」は遊びの要素です。</li>
          <li>占いの結果は、相手の気持ちや未来を言い当てたり、保証したりするものではありません。</li>
          <li>入力内容はこの端末の中だけに保存されます。お申し込みや請求は発生しません。</li>
        </ul>
        <button class="btn btn-soft" id="sBack">戻る</button>`, (r2) => { $('#sBack', r2).addEventListener('click', () => $('#menuBtn').click()); }));
      $('#sReset', root).addEventListener('click', () => {
        if (!confirm('入力内容とカードの記録を、この端末からすべて消します。よろしいですか？')) return;
        cleanupDraw();
        try { localStorage.removeItem(STORE_KEY); } catch (e) { /* noop */ }
        S = freshState(); save();
        closeSheet();
        go('home', { replace: true });
        toast('入力内容を消しました');
      });
    });
  });


  /* =========================================================
   * デバッグ／受け入れ確認パネル（?debug=1 またはロゴを5回タップ）
   * ========================================================= */
  let debugOn = params.get('debug') === '1';
  let brandTaps = [];
  $('#brand').addEventListener('click', () => {
    const now = Date.now();
    brandTaps = brandTaps.filter((t) => now - t < 1500).concat(now);
    if (brandTaps.length >= 5) { debugOn = true; brandTaps = []; renderDebug(); openDebug(); }
  });
  function renderDebug() {
    let pill = $('#debugPill');
    if (!debugOn) { if (pill) pill.remove(); return; }
    if (!pill) {
      pill = document.createElement('button');
      pill.id = 'debugPill';
      pill.className = 'debug-pill';
      pill.addEventListener('click', openDebug);
      document.body.appendChild(pill);
    }
    pill.textContent = `debug · ${S.userId.slice(5, 13)} · ${todayJst()} · ev ${S.events.length}`;
  }
  function openDebug() {
    const names = CFG.analytics.eventNames;
    const has = (n) => S.events.some((e) => e.event_name === n);
    const today = todayJst();
    const day = S.days[today];
    const rows = S.events.slice().reverse().map((e) => `<tr><td>${e.created_at.slice(5, 19).replace('T', ' ')}</td><td>${e.event_name}</td><td><code>${escapeHtml(JSON.stringify(e.properties))}</code></td></tr>`).join('');
    openSheet(`
      <h2 id="sheetTitle">受け入れ確認パネル</h2>
      <div class="debug">
        <div>user_id：<code>${S.userId}</code></div>
        <div>今日（日本時間）：<code>${today}</code>（日付ずらし ${S.debug.dayOffset || 0} 日）・時刻 ${hourJst()}時</div>
        <div>今日のカード：<code>${day ? day.cardId : '—'}</code>・日数：<code>${dayCount()}</code>・図鑑：<code>${dexCount()}/78</code></div>
        <div>Supabase：<code>${CFG.analytics.supabase.url ? '送信あり（未送信 ' + S.outbox.length + '件）' : '未設定（端末内のみ）'}</code></div>
        <p style="margin:10px 0 4px"><b>受け入れ条件</b></p>
        <ul class="check-list">
          <li class="${has(names.onboardingCompleted) ? '' : 'ng'}">${names.onboardingCompleted}</li>
          <li class="${has(names.cardDrawn) ? '' : 'ng'}">${names.cardDrawn}（カードがめくれたとき、1日1回）</li>
          <li class="${has(names.ritualCompleted) ? '' : 'ng'}">${names.ritualCompleted}（アファメーション3つに触れたとき）</li>
          <li class="${has(names.missionChecked) ? '' : 'ng'}">${names.missionChecked}（小さな行動にスタンプ）</li>
          <li class="${has(names.paywallPlanTapped) ? '' : 'ng'}">${names.paywallPlanTapped}（連打しても1回）</li>
          <li class="${new Set(S.events.map((e) => e.user_id)).size <= 1 ? '' : 'ng'}">すべて同じ user_id</li>
        </ul>
        <div class="btns">
          <button data-dbg="prev">−1日</button>
          <button data-dbg="next">＋1日（翌日の再訪を試す）</button>
          <button data-dbg="today">今日に戻す</button>
          <button data-dbg="copy">イベントJSONをコピー</button>
          <button data-dbg="newuser">新規ユーザーでやり直す</button>
          <button data-dbg="qr">打ち合わせ用QRを表示</button>
        </div>
        <div id="qrBox" style="text-align:center"></div>
        <table><thead><tr><th>時刻(UTC)</th><th>イベント</th><th>属性</th></tr></thead><tbody>${rows || '<tr><td colspan="3">まだありません</td></tr>'}</tbody></table>
        <button class="btn btn-ghost" id="dbgClose">閉じる</button>
      </div>`, (root) => {
      $('#dbgClose', root).addEventListener('click', closeSheet);
      $$('[data-dbg]', root).forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.dbg;
        if (a === 'prev') S.debug.dayOffset = (S.debug.dayOffset || 0) - 1;
        if (a === 'next') S.debug.dayOffset = (S.debug.dayOffset || 0) + 1;
        if (a === 'today') S.debug.dayOffset = 0;
        if (a === 'copy') {
          const txt = JSON.stringify(S.events, null, 2);
          (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('コピーしました'), () => toast('コピーできませんでした'));
          return;
        }
        if (a === 'qr') { showQr($('#qrBox', root)); return; }
        if (a === 'newuser') {
          cleanupDraw();
          S = freshState(); save();
          closeSheet(); go('home', { replace: true });
          toast('新規ユーザーになりました');
          return;
        }
        save();
        cleanupDraw();
        route();
        openDebug();
      }));
    });
  }
  // 朱里さんのスマホで読み取ってもらう共有URL（?debug などは外す）
  function showQr(box) {
    const url = location.origin + location.pathname;
    const draw = () => {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true }) + `<div class="small muted" style="word-break:break-all">${escapeHtml(url)}</div>`;
      const svg = box.querySelector('svg');
      if (svg) { svg.style.width = '220px'; svg.style.height = '220px'; }
    };
    if (window.qrcode) { draw(); return; }
    box.textContent = '読み込み中…';
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
    sc.onload = draw;
    sc.onerror = () => { box.textContent = 'QRを読み込めませんでした（オフライン）。URL：' + url; };
    document.head.appendChild(sc);
  }
  function escapeHtml(s) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  /* =========================================================
   * 起動
   * ========================================================= */
  // 日付が変わったらホームを描き直す（開きっぱなし対策）
  let lastDate = todayJst();
  setInterval(() => {
    const d = todayJst();
    if (d !== lastDate) { lastDate = d; if (current === 'home') route(); }
  }, 60000);

  // ラジオグループ（恋愛状況）を矢印キーでも選べるように
  document.addEventListener('keydown', (e) => {
    const group = e.target.closest && e.target.closest('[role="radiogroup"]');
    if (!group || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const items = $$('[role="radio"]', group);
    const i = items.indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    const next = items[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length];
    next.focus();
    next.click();
  });

  // ホーム画面に追加したときにオフラインでも開けるように（https のときだけ）
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }

  fillBacks(document);
  route();
  flushOutbox();
})();
