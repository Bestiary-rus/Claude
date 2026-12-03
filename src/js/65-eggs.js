/* ---------- пасхалки ----------
   Щит на странице «О приложении» (10 нажатий) — привет Альянсу; «Wandemin Company» внизу «О приложении» или «Истории версий» (10 нажатий) —
   открывает секретные достижения. Картинки и звук — свои, нарисованы и синтезированы прямо здесь. */

/** Отметки «открыл приложение в особый момент» — для секретных достижений. true — если появилось что-то новое. */
function eggOnOpen() {
  const d = new Date(), md = todayStr().slice(5), c = state.counters;
  let any = false;
  const hit = k => { if (!c[k]) { c[k] = 1; any = true; } };
  if (d.getHours() === 3) hit('night');
  if (md === '12-31' || md === '01-01') hit('holiday');
  if (d.getDate() === 13 && d.getDay() === 5) hit('f13');
  return any;
}

/** n быстрых нажатий подряд (паузы меньше 1,5 с) — вызвать fn; на последних трёх — подсказка hint(сколько осталось). */
function tapper(n, fn, hint) {
  let k = 0, t = 0;
  return e => {
    const now = Date.now();
    k = now - t < 1500 ? k + 1 : 1; t = now;
    const left = n - k;
    if (hint && left > 0 && left <= 3) toast(hint(left));
    if (left <= 0) { k = 0; fn(e); }
  };
}

/* ----- тайник Wandemin Company ----- */
function wandeminTap() {
  return el('span', { class: 'eggtap', role: 'presentation', onclick: tapper(10, wandeminEgg, n => '🤫 ' + n + '…') }, 'Wandemin Company');
}
function wandeminEgg() {
  const first = !state.settings.eggs;
  state.settings.eggs = true;
  state.counters.wandemin = Math.max(1, state.counters.wandemin || 0);
  commit();
  if (!first) toast('🤫 Секретные достижения уже открыты');
  go('ach');
  setTimeout(() => { const c = document.querySelector('.eggcard'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
}

/* ----- благодарности ----- */
const THANKS = [
  ['Алексей Т', 'За поддержку с самого первого дня, честные советы и веру в то, что из идеи получится настоящее приложение.'],
  ['Сергей Т', 'За помощь на старте, свежий взгляд со стороны и тёплые слова именно тогда, когда они были нужнее всего.']
];
function thanksCard() {
  const c = el('div', { class: 'card thanks' }, el('h2', null, '💛 Спасибо'),
    el('p', { style: 'margin-top:0' }, 'У каждого приложения есть люди, без которых оно бы не случилось. Эти ребята были рядом, когда ' + APP_NAME + ' был ещё парой экранов и большой мечтой.'));
  THANKS.forEach(p => c.appendChild(el('div', { class: 'dline' }, el('span', null, '🤝'), el('div', null, el('b', null, p[0]), ' — ', p[1]))));
  c.appendChild(el('p', { class: 'muted', style: 'margin:10px 0' }, 'Друзья, в этом сейфе есть и ваша частица. Спасибо, что верили. 🛡️'));
  c.appendChild(el('button', { class: 'small', onclick: e => { hearts(e.currentTarget); bump('thanks', 1); } }, '❤️ Сказать спасибо'));
  return c;
}
function hearts(from) {
  const r = from.getBoundingClientRect();
  for (let i = 0; i < 14; i++) {
    const h = el('span', { class: 'heart', 'aria-hidden': 'true', style: 'left:' + (r.left + r.width / 2 + (i - 7) * 9) + 'px;top:' + (r.top - 4) + 'px;animation-delay:' + (i % 7) * 0.07 + 's' }, ['❤️', '💛', '💙'][i % 3]);
    document.body.appendChild(h);
    setTimeout(() => h.remove(), 1900);
  }
}

/* ----- Альянс ----- */
const ALLIANCE_SVG = '<svg viewBox="0 0 200 250" width="168" height="210" aria-hidden="true">' +
  '<defs><linearGradient id="ab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a51c9"/><stop offset="1" stop-color="#0b1a52"/></linearGradient>' +
  '<linearGradient id="ag" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b3"/><stop offset=".5" stop-color="#f2c14e"/><stop offset="1" stop-color="#a8790f"/></linearGradient></defs>' +
  '<rect x="22" y="4" width="156" height="11" rx="5.5" fill="url(#ag)"/><circle cx="22" cy="9.5" r="8" fill="url(#ag)"/><circle cx="178" cy="9.5" r="8" fill="url(#ag)"/>' +
  '<path d="M38 15H162V214L100 186 38 214Z" fill="url(#ab)" stroke="url(#ag)" stroke-width="6" stroke-linejoin="round"/>' +
  '<path d="M50 27H150V198L100 175 50 198Z" fill="none" stroke="#f2c14e" stroke-opacity=".55" stroke-width="1.5"/>' +
  '<g stroke="url(#ag)" stroke-width="6" stroke-linecap="round"><line x1="60" y1="152" x2="140" y2="54"/><line x1="140" y1="152" x2="60" y2="54"/></g>' +
  '<g stroke="#f2c14e" stroke-width="4" stroke-linecap="round"><line x1="52" y1="143" x2="68" y2="159"/><line x1="148" y1="143" x2="132" y2="159"/></g>' +
  '<circle cx="100" cy="100" r="38" fill="#0b1a4a" stroke="url(#ag)" stroke-width="5"/>' +
  '<text x="100" y="115" text-anchor="middle" font-size="42">🦁</text>' +
  '<g fill="#f2c14e"><path d="M100 36l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/><path d="M66 172l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M134 172l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g></svg>';
function allianceEgg() {
  const first = !state.counters.alliance;
  state.counters.alliance = (state.counters.alliance || 0) + 1;
  fanfare();
  const sparks = el('div', { class: 'sparks', 'aria-hidden': 'true' });
  for (let i = 0; i < 40; i++) sparks.appendChild(el('i', { style: 'left:' + (i * 37 + 11) % 100 + '%;animation-delay:' + (i % 13) * 0.23 + 's;animation-duration:' + (2.4 + (i % 5) * 0.55) + 's' }));
  const close = () => { o.classList.add('out'); setTimeout(() => o.remove(), 260); document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') close(); };
  const wear = () => { if (state.settings.theme !== 'alliance') state.counters.themes++; state.settings.theme = 'alliance'; applyTheme(); close(); commit(); toast('🦁 Тема «Альянс» включена — сменить можно в настройках'); };
  const o = el('div', { class: 'egg-alliance', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'За Альянс!' }, sparks,
    el('div', { class: 'eab', innerHTML: ALLIANCE_SVG }),
    el('h1', null, 'ЗА АЛЬЯНС!'),
    el('p', null, 'Сейф под охраной стражи. Ни один разведчик Орды не узнает ваших паролей.'),
    el('p', { class: 'eas' }, 'Свет, честь и AES-256.'),
    first ? el('div', { class: 'eau' }, '🦁 Открыта секретная тема «Альянс»') : null,
    el('div', { class: 'row', style: 'justify-content:center;gap:10px;margin-top:18px;flex-wrap:wrap' },
      el('button', { class: 'primary', onclick: wear }, '🛡️ Надеть цвета Альянса'), el('button', { onclick: close }, 'Закрыть')));
  o.addEventListener('click', e => { if (e.target === o) close(); });
  document.addEventListener('keydown', esc);
  document.body.appendChild(o);
  commit();
}
/** Короткий призыв трубы — синтезируется на лету, без файлов. */
function fanfare() {
  try {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    const ac = new A(), t0 = ac.currentTime + 0.06, out = ac.createGain();
    out.gain.value = 0.14; out.connect(ac.destination);
    const horn = (t, f, d) => [1, 1.5].forEach((k, n) => {
      if (n && d < 0.6) return;                                   // на долгих нотах — квинта сверху, как у пары труб
      const o = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.value = f * k;
      lp.type = 'lowpass'; lp.Q.value = 2;
      lp.frequency.setValueAtTime(500, t0 + t); lp.frequency.linearRampToValueAtTime(2600, t0 + t + 0.08); lp.frequency.exponentialRampToValueAtTime(1100, t0 + t + d);
      g.gain.setValueAtTime(0.0001, t0 + t); g.gain.exponentialRampToValueAtTime(n ? 0.5 : 1, t0 + t + 0.05);
      g.gain.setValueAtTime(n ? 0.5 : 1, t0 + t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t + d);
      o.connect(lp); lp.connect(g); g.connect(out);
      o.start(t0 + t); o.stop(t0 + t + d + 0.05);
    });
    [[0, 392, 0.16], [0.19, 392, 0.12], [0.33, 523.25, 0.42], [0.8, 659.25, 0.26], [1.1, 783.99, 1.2]].forEach(n => horn(n[0], n[1], n[2]));
    setTimeout(() => { try { ac.close(); } catch (e) { /* уже */ } }, 3200);
  } catch (e) { /* без звука — тоже праздник */ }
}
