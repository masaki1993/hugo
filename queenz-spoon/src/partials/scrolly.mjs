// 画面いっぱいの写真・動画が、スクロールに合わせて工程ごとに切り替わるセクション。
// JS が無い環境や印刷では、各工程の下に写真が並ぶふつうの縦並びになります。
export function scrolly({ m, steps, label, compact = false }) {
  return `<div class="scrolly${compact ? ' scrolly--compact' : ''}" data-scrolly>
  <div class="scrolly__stage" aria-hidden="true">
    ${steps.map((s, i) => `<div class="scrolly__frame${i === 0 ? ' is-active' : ''}" data-frame="${i}">${m(s.id, { fill: true, decorative: true, hideLabel: true })}</div>`).join('')}
    <div class="scrolly__progress">${steps.map((_, i) => `<i data-dot="${i}"${i === 0 ? ' class="is-active"' : ''}></i>`).join('')}</div>
  </div>
  <ol class="scrolly__steps" aria-label="${label}">
    ${steps.map((s, i) => `<li class="scrolly__step" data-step="${i}">
      <div class="scrolly__card">
        <p class="step__num" lang="en"><span>${String(i + 1).padStart(2, '0')}</span>${s.en}</p>
        <h3 class="step__title">${s.title}</h3>
        <p class="scrolly__text">${s.text}</p>
      </div>
      <div class="scrolly__inline">${m(s.id, { hideLabel: true, alt: s.title })}</div>
    </li>`).join('')}
  </ol>
</div>`;
}
