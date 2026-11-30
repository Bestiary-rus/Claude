/* ---------- блокировка ---------- */
let locked = false, hiddenAt = 0;
function bioAvailable() { try { return !!(bridge && bridge.bioAvailable && bridge.bioAvailable()); } catch (e) { return false; } }
function askBio() { try { bridge.bioAuth(); } catch (e) { /* нет оболочки */ } }
window.__bio = ok => { if (ok && locked) unlock(); };
function unlock() {
  locked = false;
  $('lock').hidden = true; $('lock').textContent = '';
  $('app').hidden = false;
  render();
}
function lockNow() {
  if (!state.settings.lock.enabled) return;
  locked = true;
  while (sheets.length) sheets[sheets.length - 1]();
  document.querySelectorAll('.viewer').forEach(v => v.remove());
  $('app').hidden = true; $('view').textContent = '';
  const lock = state.settings.lock, box = $('lock'), useBio = lock.bio && bioAvailable();
  const pass = el('input', { type: 'password', placeholder: 'Пароль', autocomplete: 'current-password', 'aria-label': 'Пароль' });
  const err = el('div', { class: 'err' });
  let fails = 0;
  box.textContent = '';
  box.appendChild(el('form', { class: 'box', onsubmit: e => {
    e.preventDefault();
    if (passHash(pass.value, lock.salt) === lock.hash) { unlock(); return; }
    fails++; pass.value = '';
    err.textContent = 'Неверный пароль' + (fails >= 3 ? ' (попыток: ' + fails + ')' : '');
  } },
  el('div', { class: 'big' }, '🔒'), el('h1', null, 'Мой бюджет'), pass, err,
  el('button', { class: 'primary' }, 'Войти'),
  useBio ? el('button', { type: 'button', onclick: askBio }, '👆 Войти по отпечатку') : null,
  el('button', { type: 'button', class: 'ghost small', onclick: () => {
    if (!confirm('Пароль восстановить нельзя. Можно только стереть ВСЕ данные приложения и начать заново. Стереть?')) return;
    if (!confirm('Точно стереть все счета, операции, цели и долги? Отменить будет нельзя.')) return;
    clearDraft(); files.clear(); state = defaults(); save(); applyTheme(); unlock();
  } }, 'Забыли пароль?')));
  box.hidden = false;
  if (useBio) setTimeout(askBio, 300); else setTimeout(() => pass.focus(), 50);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (state.settings.lock.enabled && !locked && hiddenAt && Date.now() - hiddenAt > 60000) lockNow();
});

function openPasswordForm() {
  const lock = state.settings.lock;
  openSheet(lock.enabled ? 'Сменить пароль' : 'Поставить пароль', (body, close) => {
    const old = el('input', { type: 'password', autocomplete: 'current-password' });
    const p1 = el('input', { type: 'password', autocomplete: 'new-password' }), p2 = el('input', { type: 'password', autocomplete: 'new-password' });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      if (lock.enabled && passHash(old.value, lock.salt) !== lock.hash) { toast('Текущий пароль неверный'); return; }
      if (p1.value.length < 4) { toast('Пароль — минимум 4 символа'); return; }
      if (p1.value !== p2.value) { toast('Пароли не совпадают'); return; }
      const salt = randomHex(16);
      state.settings.lock = { enabled: true, salt, hash: passHash(p1.value, salt), bio: lock.bio };
      close(); commit(); toast('Пароль установлен');
    } },
    lock.enabled ? field('Текущий пароль', old) : null, field('Новый пароль', p1), field('Ещё раз', p2),
    el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, 'Запомните пароль: восстановить его нельзя, можно только стереть все данные.'),
    el('button', { class: 'primary', style: 'width:100%' }, 'Сохранить')));
  });
}
function removePassword() {
  const lock = state.settings.lock;
  openSheet('Убрать пароль', (body, close) => {
    const old = el('input', { type: 'password', autocomplete: 'current-password' });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      if (passHash(old.value, lock.salt) !== lock.hash) { toast('Пароль неверный'); return; }
      state.settings.lock = { enabled: false, salt: '', hash: '', bio: false };
      close(); commit(); toast('Пароль убран');
    } }, field('Текущий пароль', old), el('button', { class: 'danger', style: 'width:100%' }, 'Убрать пароль')));
  });
}

/* ---------- копии ---------- */
async function exportBackup() {
  const receipts = {};
  for (const k of await files.keys()) receipts[k] = await files.get(k);
  const data = clone(state);
  delete data.settings.lock;
  download('budget-' + todayStr() + '.json', JSON.stringify({ app: 'my-budget', v: 2, data, receipts }), 'application/json');
}
function exportCsv() {
  const q = s => { s = String(s); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const types = { income: 'Доход', expense: 'Расход', transfer: 'Перевод' };
  const name = id => { const a = accById(id); return a ? a.name : ''; };
  const rows = state.tx.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(t => [t.date, types[t.type], q(name(t.acc)), q(name(t.toAcc)),
    q(t.type === 'transfer' ? '' : catView(t).name), String(t.amount / 100).replace('.', ','), q(t.tags.map(id => (tagById(id) || {}).name).filter(Boolean).join(', ')), q(t.note)].join(';'));
  download('budget-' + todayStr() + '.csv', '﻿' + ['Дата;Тип;Счёт;На счёт;Категория;Сумма;Метки;Описание'].concat(rows).join('\r\n'), 'text/csv');
}
function importBackup(file) {
  const r = new FileReader();
  r.onload = async () => {
    let d = null;
    try { d = JSON.parse(r.result); } catch (e) { /* ниже */ }
    let next = null, receipts = {};
    try {
      if (d && d.app === 'my-budget' && d.data) { next = normalize(d.data); receipts = d.receipts || {}; }
      else if (d && Array.isArray(d.tx) && d.cats && Array.isArray(d.cats.expense)) next = normalize(migrateV1(d));
    } catch (e) { next = null; }
    if (!next) { alert('Это не файл копии «Моего бюджета».'); return; }
    if (!confirm('Заменить текущие данные (операций: ' + state.tx.length + ') данными из копии (операций: ' + next.tx.length + ')?')) return;
    next.settings.lock = state.settings.lock;
    state = next; save(); clearDraft();
    await files.clear();
    const used = {};
    state.tx.forEach(t => t.receipts.forEach(id => { used[id] = 1; }));
    for (const k of Object.keys(receipts)) if (used[k] && typeof receipts[k] === 'string' && IMG_RE.test(receipts[k])) await files.put(k, receipts[k]);
    applyTheme(); navStack = ['home']; render(); toast('Данные восстановлены');
  };
  r.readAsText(file);
}

/* ---------- настройки ---------- */
screens.settings = view => {
  const st = state.settings, set = (k, v) => { st[k] = v; applyTheme(); commit(); };
  view.appendChild(header('Настройки'));

  const themes = el('div', { class: 'themes' });
  [['auto', { name: 'Как в системе', bg: '#f3f4f7', accent: '#12151c' }]].concat(Object.keys(THEMES).map(k => [k, THEMES[k]])).forEach(p => {
    themes.appendChild(el('button', { class: st.theme === p[0] ? 'on' : '', onclick: () => set('theme', p[0]) },
      el('i', { style: 'background:linear-gradient(135deg,' + p[1].bg + ' 50%,' + p[1].accent + ' 50%)' }), p[1].name));
  });
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Тема оформления'), themes));

  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Суммы'),
    field('Валюта', selectOf(CURRENCIES.concat(CURRENCIES.indexOf(st.currency) < 0 ? [st.currency] : []).map(c => [c, c]), st.currency, v => set('currency', v))),
    field('Разделители', selectOf(Object.keys(NUMFMTS).map(k => [k, NUMFMTS[k].ex]), st.numFmt, v => set('numFmt', v))),
    field('Копейки', selectOf(Object.keys(KOP).map(k => [k, KOP[k]]), st.kop, v => set('kop', v))),
    el('div', { class: 'muted' }, 'Пример: ', el('b', { class: 'num' }, fmt(123456789)), ' и ', el('b', { class: 'num' }, fmt(50000))),
    el('p', { class: 'muted', style: 'font-size:13px;margin-bottom:0' }, 'При вводе суммы можно ставить и запятую, и точку — приложение поймёт.')));

  const sec = el('div', { class: 'card' }, el('h2', null, 'Безопасность'));
  if (!st.lock.enabled) {
    sec.appendChild(el('p', { class: 'muted', style: 'margin-top:0' }, 'Поставьте пароль, чтобы приложение спрашивало его при входе.'));
    sec.appendChild(el('button', { class: 'primary', onclick: openPasswordForm }, '🔒 Поставить пароль'));
  } else {
    sec.appendChild(el('p', { class: 'muted', style: 'margin-top:0' }, 'Пароль включён. Приложение блокируется при запуске и после минуты в фоне.'));
    if (bridge) {
      const can = bioAvailable();
      const cb = el('input', { type: 'checkbox', checked: st.lock.bio && can, disabled: !can, onchange: () => { st.lock.bio = cb.checked; commit(); } });
      sec.appendChild(el('label', { class: 'row', style: 'margin-bottom:12px' }, cb,
        can ? '👆 Вход по отпечатку пальца' : 'Отпечаток недоступен: нужен Android 9+ и добавленный в телефон отпечаток'));
    } else sec.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Вход по отпечатку работает в приложении на телефоне.'));
    sec.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap' },
      el('button', { onclick: openPasswordForm }, 'Сменить пароль'), el('button', { class: 'danger', onclick: removePassword }, 'Убрать пароль'),
      el('button', { onclick: () => lockNow() }, 'Заблокировать сейчас')));
  }
  view.appendChild(sec);

  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) importBackup(f); } });
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Данные'),
    el('p', { class: 'muted', style: 'margin-top:0' }, 'Всё хранится только на этом устройстве. Сохраняйте копию в файл — из неё можно всё восстановить, в том числе на другом устройстве. Операций: ' + state.tx.length + '.'),
    el('div', { class: 'row', style: 'flex-wrap:wrap' },
      el('button', { class: 'primary', onclick: exportBackup }, 'Сохранить копию'),
      el('button', { onclick: () => file.click() }, 'Восстановить из копии'),
      el('button', { onclick: exportCsv }, 'Выгрузить в Excel (CSV)')), file));
};
