/* ---------- корзина ---------- */
function purgeTrash() {
  const t = todayStr(), n = state.trash.length;
  state.trash = state.trash.filter(x => daysBetween(x.deletedAt, t) <= 30);
  const m = state.pwTrash.length;
  state.pwTrash = state.pwTrash.filter(x => daysBetween(x.deletedAt, t) <= 30);
  const k = state.peopleTrash.length;
  state.peopleTrash = state.peopleTrash.filter(x => daysBetween(x.deletedAt, t) <= 30);
  return state.trash.length !== n || state.pwTrash.length !== m || state.peopleTrash.length !== k;
}
screens.trash = view => {
  view.appendChild(header('Корзина', state.trash.length ? el('button', { class: 'small danger', onclick: () => { if (confirm('Удалить всё из корзины навсегда?')) { state.trash = []; commit(); cleanReceipts(); } } }, 'Очистить') : null));
  if (!state.trash.length) { view.appendChild(el('div', { class: 'card empty' }, 'Корзина пуста. Удалённые операции лежат здесь 30 дней — их можно вернуть.')); return; }
  const c = el('div', { class: 'card' });
  state.trash.slice().reverse().forEach(t => c.appendChild(el('div', { class: 'item' }, el('span', { class: 'ic' }, catView(t).icon),
    el('span', { class: 't' }, el('b', null, opTitle(t)), el('small', null, fmtDate(t.date) + ' · удалено ' + dayLabel(t.deletedAt).toLowerCase())),
    el('span', { class: 'a' }, opAmount(t)),
    el('button', { class: 'small primary', onclick: () => {
      state.trash = state.trash.filter(x => x !== t);
      const r = Object.assign({}, t); delete r.deletedAt;
      if (!accById(r.acc)) r.acc = state.accounts[0].id;
      if (r.type === 'transfer' && (!accById(r.toAcc) || r.toAcc === r.acc)) { toast('Счёт этого перевода удалён — вернуть нельзя'); state.trash.push(t); return; }
      state.tx.push(r); commit(); toast('Операция возвращена');
    } }, 'Вернуть'))));
  view.appendChild(c);
};

/* ---------- отчёт для печати и PDF ---------- */
screens.report = view => {
  view.appendChild(header('Отчёт за месяц'));
  view.appendChild(el('div', { class: 'noprint' }, monthNav(),
    el('button', { class: 'primary', style: 'width:100%;margin-bottom:12px', onclick: () => { try { if (bridge && bridge.printPage) bridge.printPage(); else window.print(); } catch (e) { toast('Печать недоступна'); } } }, '🖨️ Напечатать или сохранить в PDF')));
  const mtx = monthTx().slice().sort((a, b) => a.date < b.date ? -1 : 1), inc = sumType(mtx, 'income'), exp = sumType(mtx, 'expense'), bal = balances();
  const doc = el('div', { class: 'card report' });
  doc.appendChild(el('h1', null, 'Отчёт: ' + MONTHS[+cur.slice(5, 7) - 1] + ' ' + cur.slice(0, 4)));
  doc.appendChild(el('p', { class: 'muted' }, (curProfile.id ? curProfile.name + ' · ' : '') + 'составлен ' + fmtDate(todayStr(), true)));
  const table = (heads, rows) => el('table', null, el('thead', null, el('tr', null, heads.map((h, i) => el('th', { class: i ? 'num' : '' }, h)))),
    el('tbody', null, rows.map(r => el('tr', { style: r.bold ? 'font-weight:700' : '' }, r.cells.map((x, i) => el('td', { class: i ? 'num' : '' }, x))))));
  doc.appendChild(el('h2', null, 'Итоги'));
  doc.appendChild(table(['Показатель', 'Сумма'], [{ cells: ['Доходы', fmt(inc)] }, { cells: ['Расходы', fmt(exp)] }, { cells: ['Остаток за месяц', fmt(inc - exp)], bold: 1 },
    { cells: ['Норма сбережений', inc ? Math.round((inc - exp) / inc * 100) + '%' : '—'] }]));
  ['expense', 'income'].forEach(type => {
    const by = {}; mtx.forEach(t => { if (t.type === type) by[t.cat] = (by[t.cat] || 0) + bv(t); });
    const ids = Object.keys(by).sort((a, b) => by[b] - by[a]), tot = type === 'expense' ? exp : inc;
    if (!ids.length) return;
    doc.appendChild(el('h2', null, type === 'expense' ? 'Расходы по категориям' : 'Доходы по категориям'));
    doc.appendChild(table(['Категория', 'Сумма', 'Доля'], ids.map(id => ({ cells: [(catById(id) || { name: 'Без категории' }).name, fmt(by[id]), Math.round(by[id] / tot * 100) + '%'] })).concat([{ cells: ['Итого', fmt(tot), '100%'], bold: 1 }])));
  });
  doc.appendChild(el('h2', null, 'Счета на сегодня'));
  doc.appendChild(table(['Счёт', 'Остаток'], activeAccounts().map(a => ({ cells: [a.name, fmt(bal[a.id], a.cur)] })).concat([{ cells: ['Всего', fmt(totalNow(bal))], bold: 1 }])));
  if (mtx.length) {
    doc.appendChild(el('h2', null, 'Все операции (' + mtx.length + ')'));
    doc.appendChild(table(['Дата и операция', 'Сумма'], mtx.map(t => ({ cells: [t.date.slice(8) + '.' + t.date.slice(5, 7) + ' · ' + opTitle(t) + (t.title && t.type !== 'transfer' ? ' (' + catView(t).name + ')' : ''),
      (t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '') + fmt(t.amount, accCur(t.acc))] }))));
  }
  view.appendChild(doc);
};

/* ---------- настройки: главный экран и курсы валют ---------- */
function homeSettingsCard() {
  const c = el('div', { class: 'card' }, el('h2', null, 'Главный экран'), el('p', { class: 'muted', style: 'margin-top:0;font-size:13px' }, 'Что показывать и в каком порядке.'));
  const list = state.settings.home;
  list.forEach((h, i) => {
    const cb = el('input', { type: 'checkbox', checked: h.on, 'aria-label': HOME_SECTIONS[h.id], onchange: () => { h.on = cb.checked; commit(); } });
    const move = d => { const j = i + d; if (j < 0 || j >= list.length) return; list.splice(j, 0, list.splice(i, 1)[0]); commit(); };
    c.appendChild(el('div', { class: 'row', style: 'padding:5px 0' }, cb, el('span', { class: 'grow' }, HOME_SECTIONS[h.id]),
      el('button', { class: 'small', disabled: i === 0, 'aria-label': 'Выше', onclick: () => move(-1) }, '↑'), el('button', { class: 'small', disabled: i === list.length - 1, 'aria-label': 'Ниже', onclick: () => move(1) }, '↓')));
  });
  return c;
}
function ratesCard() {
  const used = state.accounts.map(a => a.cur).filter((x, i, a) => x && a.indexOf(x) === i);
  if (!used.length) return null;
  const c = el('div', { class: 'card' }, el('h2', null, 'Курсы валют'), el('p', { class: 'muted', style: 'margin-top:0;font-size:13px' }, 'Курс вводится вручную и нужен, чтобы посчитать общий итог в основной валюте.'));
  used.forEach(cu => {
    const inp = el('input', { inputMode: 'decimal', style: 'max-width:130px', value: state.settings.rates[cu] ? String(state.settings.rates[cu]).replace('.', ',') : '', placeholder: '1', 'aria-label': 'Курс ' + cu,
      onchange: () => { const v = parseFloat(inp.value.replace(',', '.')); if (v > 0 && isFinite(v)) state.settings.rates[cu] = v; else delete state.settings.rates[cu]; commit(); } });
    c.appendChild(el('div', { class: 'row', style: 'padding:5px 0' }, el('span', { class: 'grow' }, '1 ' + cu + ' ='), inp, el('span', null, state.settings.currency)));
  });
  return c;
}
