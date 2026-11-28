/* Queen'z Spoon — main.js（依存なし） */
(function () {
  'use strict';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できない環境では何もしない */ } },
  };
  var escapeHTML = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---------- ヘッダー ---------- */
  function initHeader() {
    var header = $('[data-header]');
    if (!header) return;
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 40); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    var btn = $('[data-menu-btn]');
    var nav = $('#gnav');
    if (!btn || !nav) return;
    var mq = window.matchMedia('(max-width: 1080px)');
    var label = $('.menu-btn__label', btn);
    var setOpen = function (open) {
      btn.setAttribute('aria-expanded', String(open));
      if (label) label.textContent = open ? '閉じる' : 'メニュー';
      document.body.classList.toggle('nav-open', open);
      if (open) {
        nav.setAttribute('data-open', '');
        var first = $('a', nav);
        if (first) first.focus();
      } else {
        nav.removeAttribute('data-open');
      }
    };
    btn.addEventListener('click', function () { setOpen(btn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { setOpen(false); btn.focus(); }
      // 開いている間は Tab をメニューの中にとどめる
      if (e.key === 'Tab' && btn.getAttribute('aria-expanded') === 'true' && mq.matches) {
        var items = [btn].concat($$('a', nav));
        var i = items.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
      }
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    var onMq = function () { if (!mq.matches) setOpen(false); };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else mq.addListener(onMq);
  }

  /* ---------- スクロールで現れる ---------- */
  function initReveal() {
    var els = $$('.reveal');
    if (!('IntersectionObserver' in window) || reduceMotion) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
    // 印刷やページ内検索のときに隠れたままにならないように
    window.addEventListener('beforeprint', function () { els.forEach(function (el) { el.classList.add('is-in'); }); });
  }

  /* ---------- 動画：画面外では止め、一時停止ボタンをつける ---------- */
  function initVideos() {
    $$('video.media__el:not([data-group-video]):not([controls])').forEach(function (v) {
      var btn = v.parentNode.querySelector('[data-video-toggle]');
      var userPaused = false;
      if (reduceMotion) { v.removeAttribute('autoplay'); v.pause(); userPaused = true; }
      var sync = function () {
        if (!btn) return;
        btn.setAttribute('aria-pressed', String(v.paused));
        btn.setAttribute('aria-label', v.paused ? '動画を再生' : '動画を一時停止');
      };
      if (btn) btn.addEventListener('click', function () {
        if (v.paused) { userPaused = false; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        else { userPaused = true; v.pause(); }
      });
      v.addEventListener('play', sync);
      v.addEventListener('pause', sync);
      sync();
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (en) {
          if (en[0].isIntersecting && !userPaused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
          else if (!en[0].isIntersecting) v.pause();
        }).observe(v);
      }
    });
  }

  /* ---------- ニュースの絞り込み ---------- */
  function initNewsFilter() {
    var box = $('[data-news-filter]');
    if (!box) return;
    var rows = $$('.news-row');
    var status = $('[data-news-status]');
    var apply = function (cat, push) {
      var shown = 0;
      $$('[data-filter]', box).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === cat)); });
      rows.forEach(function (r) {
        var ok = cat === 'all' || r.getAttribute('data-category') === cat;
        r.hidden = !ok;
        if (ok) shown++;
      });
      if (status) status.textContent = shown + '件の記事を表示しています';
      if (push && window.history && history.replaceState) {
        var url = new URL(location.href);
        if (cat === 'all') url.searchParams.delete('category'); else url.searchParams.set('category', cat);
        history.replaceState(null, '', url);
      }
    };
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-filter]');
      if (b) apply(b.getAttribute('data-filter'), true);
    });
    var initial = new URLSearchParams(location.search).get('category');
    if (initial && $('[data-filter="' + initial + '"]', box)) apply(initial, false);
  }

  /* ---------- 店内メニュー（多言語） ---------- */
  function initMenu() {
    var app = $('[data-menu-app]');
    var dataEl = $('#menu-data');
    if (!app || !dataEl) return;
    var data = JSON.parse(dataEl.textContent);
    var codes = data.languages.map(function (l) { return l.code; });
    var sheet = $('[data-sheet]');
    var sheetBody = $('[data-sheet-body]');
    var lastTrigger = null;

    var today = new Date();
    var ymd = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    // ?date=2026-12-20 で日付を変えて確認できる（運用チェック用）
    var forced = new URLSearchParams(location.search).get('date');
    if (forced && /^\d{4}-\d{2}-\d{2}$/.test(forced)) ymd = forced;
    var addDays = function (iso, n) {
      var p = iso.split('-').map(Number);
      var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
      return d.toISOString().slice(0, 10);
    };
    // 日付が確定したものは日付で、未確定のものは menu_active（手動）で出し入れする
    var seasonalNow = data.seasonal.filter(function (s) { return s.confirmed ? (s.start <= ymd && (!s.end || ymd <= s.end)) : s.active; });
    // 日付が確定していない季節フレーバーは「まもなく」に出さず、期間も表示しない
    var seasonalSoon = data.seasonal.filter(function (s) { return s.confirmed && s.start > ymd && s.start <= addDays(ymd, 21); });
    var all = data.signature.concat(data.seasonal);

    var pickLang = function () {
      var q = new URLSearchParams(location.search).get('lang');
      if (q && codes.indexOf(q) >= 0) return q;
      var saved = store.get('qs-lang');
      if (saved && codes.indexOf(saved) >= 0) return saved;
      var navs = (navigator.languages || [navigator.language || 'ja']).map(function (l) {
        l = String(l).toLowerCase();
        if (/^zh-(tw|hk|mo|hant)/.test(l)) return 'tw';
        return l.slice(0, 2);
      });
      for (var i = 0; i < navs.length; i++) if (codes.indexOf(navs[i]) >= 0) return navs[i];
      return 'en';
    };
    var lang = pickLang();

    var fmtMD = function (iso) {
      var p = iso.split('-').map(Number);
      try { return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : lang === 'tw' ? 'zh-TW' : lang, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(p[0], p[1] - 1, p[2]))); }
      catch (e) { return p[1] + '/' + p[2]; }
    };
    var periodText = function (it, ui) {
      if (!it.seasonal || !it.confirmed) return '';
      if (it.start > ymd) {
        return /^(ja|zh|tw|ko)$/.test(lang) ? fmtMD(it.start) + ui.from : ui.from + ' ' + fmtMD(it.start);
      }
      if (!it.end) return '';
      return /^(ja|zh|tw|ko)$/.test(lang) ? fmtMD(it.end) + ui.until : ui.until + ' ' + fmtMD(it.end);
    };
    var t = function (it) { return it[lang] || it.en || it.ja; };

    var card = function (it, soon) {
      var ui = data.ui[lang];
      var tx = t(it);
      var period = periodText(it, ui);
      var badgeText = soon ? ui.soon + (period ? ' · ' + period : '') : period;
      var badge = badgeText ? '<span class="menu-item__badge">' + escapeHTML(badgeText) + '</span>' : '';
      return '<li><button class="menu-item" type="button" data-item="' + escapeHTML(it.id) + '" style="--flavor:' + escapeHTML(it.color) + '">' +
        data.shots[it.shot] +
        '<span class="menu-item__text"><span class="menu-item__name">' + escapeHTML(tx.name) + '</span>' +
        (tx.catch ? '<span class="menu-item__catch">' + escapeHTML(tx.catch) + '</span>' : '') + badge + '</span></button></li>';
    };

    var render = function () {
      var ui = data.ui[lang];
      document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang === 'tw' ? 'zh-Hant' : lang;
      document.title = ui.title + "｜Queen'z Spoon";
      $$('[data-ui]').forEach(function (el) { el.textContent = ui[el.getAttribute('data-ui')]; });
      $$('[data-lang]', app).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang)); });
      $('[data-list="signature"]', app).innerHTML = data.signature.map(function (it) { return card(it, false); }).join('');
      var seasonalHtml = seasonalNow.map(function (it) { return card(it, false); }).join('') +
        seasonalSoon.map(function (it) { return card(it, true); }).join('');
      $('[data-list="seasonal"]', app).innerHTML = seasonalHtml || '<li class="menu-empty">' + escapeHTML(ui.noSeasonal) + '</li>';
      var order = $('[data-order]', app);
      if (order && data.prices && data.prices.length) {
        order.innerHTML = '<h2 class="menu-order__title">' + escapeHTML(ui.prices) + '</h2><dl class="menu-prices">' +
          data.prices.map(function (p) { return '<div><dt>' + escapeHTML(p[lang] || p.en || p.ja) + '</dt><dd>' + escapeHTML(p.price) + '</dd></div>'; }).join('') +
          '</dl><p>' + escapeHTML(ui.order.split(/[。.]\s?/)[0] + (/^(ja|zh|tw)$/.test(lang) ? '。' : '.')) + '</p>';
      }
      var sw = $('[data-lang-switch]', app);
      if (sw) sw.setAttribute('aria-label', ui.lang + ' / Language');
    };

    var meter = function (label, v) {
      var dots = '';
      for (var i = 1; i <= 5; i++) dots += '<i class="' + (i <= v ? 'on' : '') + '"></i>';
      return '<div class="meter" role="img" aria-label="' + escapeHTML(label) + ' ' + v + '/5"><span class="meter__label" aria-hidden="true">' + escapeHTML(label) + '</span><span class="meter__dots" aria-hidden="true">' + dots + '</span></div>';
    };

    var open = function (id, trigger) {
      var it = all.filter(function (x) { return x.id === id; })[0];
      if (!it || !sheet) return;
      var ui = data.ui[lang];
      var tx = t(it);
      var sub = lang === 'ja' ? (it.en && it.en.name) : '';
      var allergens = (it.allergens || []).map(function (a) { var n = data.allergenNames[a]; return n ? (n[lang] || n.en) : a; }).join(lang === 'ja' ? '、' : ', ');
      var period = periodText(it, ui);
      sheetBody.innerHTML =
        '<button class="sheet__close" type="button" data-sheet-close aria-label="' + escapeHTML(ui.close) + '">×</button>' +
        data.shots[it.shot + ':full'] +
        '<div class="sheet__content">' +
        (it.seasonal ? '<p class="tag tag--seasonal">' + escapeHTML(ui.seasonal + (period ? ' · ' + period : '')) + '</p>' : '') +
        '<h2 id="sheet-title">' + escapeHTML(tx.name) + '</h2>' +
        (sub && sub !== tx.name ? '<p class="sheet__sub" lang="' + (lang === 'en' ? 'ja' : 'en') + '">' + escapeHTML(sub) + '</p>' : '') +
        (lang !== 'ja' && it.ja ? '<p class="staff-card"><span>' + escapeHTML(ui.showStaff) + '</span><strong lang="ja">' + escapeHTML(it.ja.name) + '</strong></p>' : '') +
        (tx.catch ? '<p class="sheet__catch">' + escapeHTML(tx.catch) + '</p>' : '') +
        '<p>' + escapeHTML(tx.desc) + '</p>' +
        (it.rich ? '<div class="flavor__meters">' + meter(ui.rich, it.rich) + meter(ui.sweet, it.sweet) + '</div>' : '') +
        ((it.seasonal ? it.verified : data.verified) && (tx.ingredients || allergens) ? '<dl class="flavor__spec">' +
        (tx.ingredients ? '<div><dt>' + escapeHTML(ui.ingredients) + '</dt><dd>' + escapeHTML(tx.ingredients) + '</dd></div>' : '') +
        (allergens ? '<div><dt>' + escapeHTML(ui.allergens) + '</dt><dd>' + escapeHTML(allergens) + '</dd></div>' : '') +
        '</dl>' : '<p class="flavor__pending">' + escapeHTML(ui.pending) + '</p>') +
        '<p class="small" style="margin-top:16px">' + escapeHTML(ui.allergyNote) + '</p>' +
        (it.url ? '<p><a class="link-arrow" href="' + escapeHTML(it.url) + '" hreflang="ja">' + escapeHTML(ui.article) + '</a></p>' : '') +
        '</div>';
      lastTrigger = trigger || null;
      if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
      var close = $('[data-sheet-close]', sheet);
      if (close) close.focus();
    };
    var closeSheet = function () {
      if (typeof sheet.close === 'function' && sheet.open) sheet.close(); else sheet.removeAttribute('open');
    };
    if (sheet) {
      sheet.addEventListener('click', function (e) {
        if (e.target === sheet || e.target.closest('[data-sheet-close]')) closeSheet();
      });
      sheet.addEventListener('close', function () { if (lastTrigger && document.contains(lastTrigger)) lastTrigger.focus(); });
    }

    app.addEventListener('click', function (e) {
      var b = e.target.closest('[data-lang]');
      if (b) {
        lang = b.getAttribute('data-lang');
        store.set('qs-lang', lang);
        render();
        var again = $('[data-lang="' + lang + '"]', app);
        if (again) again.focus();
        return;
      }
      var item = e.target.closest('[data-item]');
      if (item) open(item.getAttribute('data-item'), item);
    });
    render();
  }

  /* ---------- フォーム ---------- */
  function initForms() {
    var cfg = window.QS_FORM || {};
    $$('[data-form]').forEach(function (form) {
      var done = $('[data-form-done]', form);
      var messages = {
        valueMissing: 'この項目を入力してください',
        typeMismatch: 'メールアドレスの形をご確認ください（例：name@example.com）',
        agree: '内容をご確認のうえ、チェックを入れてください',
        select: '選んでください',
      };
      var showError = function (el) {
        var box = $('[data-error-for="' + el.id + '"]', form);
        var msg = '';
        if (!el.validity.valid) {
          if (el.type === 'checkbox') msg = messages.agree;
          else if (el.tagName === 'SELECT') msg = messages.select;
          else if (el.validity.typeMismatch) msg = messages.typeMismatch;
          else msg = messages.valueMissing;
        }
        if (box) { box.textContent = msg; box.hidden = !msg; }
        if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
        return !msg;
      };
      $$('input, select, textarea', form).forEach(function (el) {
        el.addEventListener('blur', function () { if (el.value || el.getAttribute('aria-invalid')) showError(el); });
        el.addEventListener('input', function () { if (el.getAttribute('aria-invalid')) showError(el); });
        el.addEventListener('change', function () { if (el.getAttribute('aria-invalid')) showError(el); });
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var fields = $$('input, select, textarea', form);
        var firstBad = null;
        fields.forEach(function (el) { if (!showError(el) && !firstBad) firstBad = el; });
        if (firstBad) { firstBad.focus(); return; }
        // 見えない欄（hp_url）に入力があるのは自動投稿なので、送ったふりをして何もしない
        var trap = form.querySelector('[name="hp_url"]');
        if (trap && trap.value) { form.reset(); return; }
        var rows = fields.filter(function (el) { return el.name !== 'hp_url' && (el.type === 'checkbox' ? el.id !== 'agree' && el.checked : el.value.trim()); }).map(function (el) {
          var label = $('label[for="' + el.id + '"]', form);
          var name = label ? label.childNodes[0].textContent.trim() : el.name;
          return { key: el.name, name: name, value: el.type === 'checkbox' ? 'はい' : el.value.trim() };
        });
        var endpoint = cfg.endpoint;
        var email = cfg.email;
        var summary = '<dl>' + rows.map(function (r) { return '<dt>' + escapeHTML(r.name) + '</dt><dd>' + escapeHTML(r.value) + '</dd>'; }).join('') + '</dl>';
        var submit = $('[type="submit"]', form);
        var finish = function (html) {
          done.innerHTML = html;
          done.hidden = false;
          done.focus();
        };
        if (endpoint) {
          submit.disabled = true;
          // キーは英字の name（company, email など）。日本語の項目名は labels に添える
          var payload = { form: form.getAttribute('data-form'), fields: {}, labels: {} };
          rows.forEach(function (r) { payload.fields[r.key] = r.value; payload.labels[r.key] = r.name; });
          fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) })
            .then(function (res) {
              if (!res.ok) throw new Error(res.status);
              form.reset();
              finish('<h3>送信しました</h3><p>お問い合わせありがとうございます。内容を確認のうえ、担当者からご連絡します。</p>');
            })
            .catch(function () {
              finish('<h3>送信できませんでした</h3><p>通信の状態をご確認のうえ、もう一度お試しください。</p>');
            })
            .then(function () { submit.disabled = false; });
          return;
        }
        if (email) {
          var body = rows.map(function (r) { return r.name + '：' + r.value; }).join('\n');
          var subject = form.getAttribute('data-form') === 'b2b' ? '【お取り扱いのご相談】' : '【お問い合わせ】';
          finish('<h3>メールで送信します</h3><p>下のボタンを押すと、入力した内容が入ったメールが開きます。そのまま送信してください。</p>' + summary +
            '<a class="btn" href="mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent(subject + "Queen'z Spoon") + '&body=' + encodeURIComponent(body) + '">メールを開く</a>');
          return;
        }
        finish('<h3>入力内容を確認しました（デモ）</h3><p>このページは制作中のデモのため、まだ送信はされません。送信先（フォームの受け口またはメールアドレス）を設定すると、実際に届くようになります。</p>' + summary);
      });
    });
  }

  /* ---------- 画面いっぱいの工程（スクロールで写真が切り替わる） ---------- */
  function initScrolly() {
    $$('[data-scrolly]').forEach(function (box) {
      if (!('IntersectionObserver' in window)) return;
      box.classList.add('scrolly--on');
      var frames = $$('[data-frame]', box);
      var dots = $$('[data-dot]', box);
      var toggle = $('[data-scrolly-toggle]', box);
      var paused = reduceMotion;
      var current = 0;
      var playActive = function () {
        frames.forEach(function (f, i) {
          var v = $('video', f);
          if (!v) return;
          if (i === current && !paused && visible) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
        });
        if (toggle) {
          toggle.setAttribute('aria-pressed', String(paused));
          toggle.setAttribute('aria-label', paused ? '動画を再生' : '動画を一時停止');
        }
      };
      if (toggle) toggle.addEventListener('click', function () { paused = !paused; playActive(); });
      frames.forEach(function (f) { var v = $('video', f); if (v) { v.removeAttribute('autoplay'); v.pause(); } });
      var set = function (n) {
        current = n;
        frames.forEach(function (f, i) { f.classList.toggle('is-active', i === n); });
        dots.forEach(function (d, i) { d.classList.toggle('is-active', i === n); });
        playActive();
      };
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) set(Number(en.target.getAttribute('data-step')));
        });
      }, { rootMargin: '-45% 0px -45% 0px' });
      $$('[data-step]', box).forEach(function (st) { io.observe(st); });
      // セクションが画面から外れたら動画を止め、戻ったら表示中の工程だけ再生する
      var visible = false;
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting;
        if (visible) playActive();
        else frames.forEach(function (f) { var v = $('video', f); if (v) v.pause(); });
      }).observe(box);
    });
  }

  function initDraftBar() {
    var b = $('[data-draft-close]');
    if (!b) return;
    b.addEventListener('click', function () {
      document.documentElement.classList.add('draft-closed');
      try { sessionStorage.setItem('qs-draft-closed', '1'); } catch (e) { /* noop */ }
      var main = $('#main');
      if (main) main.focus({ preventScroll: true });
    });
  }

  var start = function () {
    initDraftBar();
    initScrolly();
    initHeader();
    initReveal();
    initVideos();
    initNewsFilter();
    initMenu();
    initForms();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
