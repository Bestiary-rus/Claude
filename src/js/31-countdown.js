/* ---------- свои отсчёты: «До отпуска 23 дня» на главной ---------- */
/** Ближайший день отсчёта: разовый — сама дата, ежегодный — следующая годовщина (сегодня тоже считается). */
const cdNext = c => (!c.y || c.d >= todayStr()) ? c.d : nextOccur(c.d.slice(5));
const cdDays = c => daysBetween(todayStr(), cdNext(c));
/** «До отпуска 23 дня», «Отпуск — через 23 дня», «Отпуск — сегодня!». */
function cdText(c) {
  const n = cdDays(c);
  if (n === 0) return c.t.replace(/^до\s+/i, '') + ' — сегодня!';
  if (n < 0) return c.t + ' — ' + daysWord(-n) + ' назад';
  return /^до\s/i.test(c.t) ? c.t + ' ' + daysWord(n) : c.t + ' — через ' + daysWord(n);
}
const cdSorted = () => state.countdowns.slice().sort((a, b) => cdNext(a) < cdNext(b) ? -1 : cdNext(a) > cdNext(b) ? 1 : 0);
/** Полоска отсчётов под карточкой баланса. */
function cdStrip(view) {
  const list = cdSorted().filter(c => c.home && cdDays(c) >= 0);
  if (!list.length) return;
  view.appendChild(el('div', { class: 'cdstrip' }, list.map(c => {
    const n = cdDays(c);
    return el('button', { class: 'cdpill' + (n === 0 ? ' today' : n <= 7 ? ' soon' : ''), title: fmtDate(cdNext(c), true), onclick: () => cdForm(c) },
      el('span', { class: 'cde', 'aria-hidden': 'true' }, c.e), el('span', { class: 'cdt' }, n === 0 ? el('b', null, cdText(c)) : [/^до\s/i.test(c.t) ? c.t : c.t + ' — через', ' ', el('b', null, daysWord(n))]));
  })));
}
screens.countdowns = view => {
  view.appendChild(header('⏳ Отсчёты'));
  if (!state.countdowns.length) {
    view.appendChild(el('div', { class: 'card empty' }, el('div', { style: 'font-size:44px' }, '⏳'),
      el('p', null, '«До отпуска 23 дня», «До свадьбы 120 дней», «До ДР Маши 5 дней» — отсчёты видны на главной, под балансом.'),
      el('button', { class: 'primary', onclick: () => cdForm() }, '＋ Новый отсчёт')));
    return;
  }
  const list = cdSorted(), next = list.filter(c => cdDays(c) >= 0), past = list.filter(c => cdDays(c) < 0);
  const row = c => el('button', { class: 'item', onclick: () => cdForm(c) }, el('span', { class: 'ic' }, c.e),
    el('span', { class: 't' }, el('b', null, cdText(c)), el('small', null, fmtDate(cdNext(c), true) + (c.y ? ' · каждый год' : '') + (c.home ? '' : ' · не на главной'))),
    el('span', { class: 'muted' }, '›'));
  if (next.length) { const c = el('div', { class: 'card' }); next.forEach(x => c.appendChild(row(x))); view.appendChild(c); }
  view.appendChild(el('button', { class: 'primary', style: 'width:100%;margin:4px 0 14px', onclick: () => cdForm() }, '＋ Новый отсчёт'));
  if (past.length) {
    const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Прошли'),
      el('button', { class: 'small ghost', onclick: () => { if (confirm('Убрать прошедшие отсчёты?')) { state.countdowns = state.countdowns.filter(x => cdDays(x) >= 0); commit(); } } }, 'Очистить')));
    past.forEach(x => c.appendChild(row(x)));
    view.appendChild(c);
  }
};
function cdForm(c) {
  const f = c ? clone(c) : { t: '', e: '🏖️', d: addDays(todayStr(), 30), y: false, home: true };
  openSheet(c ? 'Отсчёт' : 'Новый отсчёт', (body, close) => {
    const t = el('input', { maxLength: 60, value: f.t, placeholder: 'Например: До отпуска', autocomplete: 'off' });
    const y = el('input', { type: 'checkbox', checked: f.y }), home = el('input', { type: 'checkbox', checked: f.home });
    const prev = el('div', { class: 'muted cdprev' });
    const dd = dateInput(f.d, () => upd());
    const upd = () => { const tmp = { t: t.value.trim() || 'До события', d: dd.value || todayStr(), y: y.checked }; prev.textContent = 'На главной: ' + f.e + ' ' + cdText(tmp); };
    t.addEventListener('input', upd); y.addEventListener('change', upd);
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      if (!t.value.trim()) { toast('Что ждём? Например: «До отпуска»'); t.focus(); return; }
      const r = { t: t.value.trim(), e: f.e, d: dd.value || todayStr(), y: y.checked, home: home.checked };
      if (c) touch(Object.assign(c, r)); else state.countdowns.push(touch(Object.assign({ id: uid() }, r)));
      close(); commit();
      if (!c) toast('⏳ ' + cdText(r));
    } },
    el('div', { class: 'row' }, iconField(f.e, v => { f.e = v; upd(); }), el('div', { class: 'grow' }, field('Что ждём', t))),
    field('Когда', dd), prev,
    el('label', { class: 'row', style: 'margin-bottom:8px' }, y, '🔁 Каждый год — годовщина, день рождения'),
    el('label', { class: 'row', style: 'margin-bottom:14px' }, home, '🏠 Показывать на главной'),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      c ? el('button', { type: 'button', class: 'danger', onclick: () => { if (confirm('Удалить отсчёт «' + c.t + '»?')) { state.countdowns = state.countdowns.filter(x => x !== c); close(); commit(); } } }, 'Удалить') : null)));
    upd();
    if (!c) setTimeout(() => t.focus(), 50);
  });
}
