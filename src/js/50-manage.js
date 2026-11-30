/* ---------- «Ещё» ---------- */
screens.more = view => {
  view.appendChild(header('Ещё'));
  const items = [['goals', '🎯', 'Цели', 'На что копим'], ['debts', '🤝', 'Долги', 'Кому должен я и кто должен мне'],
    ['accounts', '👛', 'Счета', 'Наличные, карты, кредитки, вклады'], ['cats', '🗂️', 'Категории и лимиты', 'Статьи доходов и расходов'],
    ['tags', '🏷️', 'Метки', 'Импульсивные покупки, нежданные траты…'], ['year', '📊', 'Год по месяцам', 'Доходы и расходы за год'],
    ['settings', '⚙️', 'Настройки', 'Темы, формат сумм, пароль, копии']];
  const c = el('div', { class: 'card' });
  items.forEach(i => c.appendChild(el('button', { class: 'item', onclick: () => go(i[0]) }, el('span', { class: 'ic' }, i[1]),
    el('span', { class: 't' }, el('b', null, i[2]), el('small', null, i[3])), el('span', { class: 'muted' }, '›'))));
  view.appendChild(c);
};

/* ---------- счета ---------- */
function openAccountForm(a) {
  const f = a ? clone(a) : { name: '', icon: ACC_ICONS.card, type: 'card', initial: 0, archived: false };
  let iconTouched = !!a;
  openSheet(a ? 'Изменить счёт' : 'Новый счёт', (body, close) => {
    const name = el('input', { maxLength: 40, placeholder: 'Например: Сбер, Тинькофф, Заначка', value: f.name });
    const initial = el('input', { inputMode: 'text', placeholder: '0', value: f.initial ? toInput(f.initial) : '' });
    const icon = iconField(f.icon, v => { f.icon = v; iconTouched = true; });
    const arch = el('input', { type: 'checkbox', checked: f.archived });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const init = initial.value.trim() ? parseAmount(initial.value, true) : 0;
      if (!name.value.trim()) { toast('Назовите счёт'); return; }
      if (init === null) { toast('Не получилось разобрать начальный остаток'); return; }
      const r = { name: name.value.trim(), icon: f.icon, type: f.type, initial: init, archived: arch.checked };
      if (a) Object.assign(a, r); else state.accounts.push(Object.assign({ id: uid() }, r));
      if (!activeAccounts().length) { (a || state.accounts[0]).archived = false; toast('Хотя бы один счёт должен быть открыт'); }
      close(); commit();
    } },
    field('Тип', selectOf(Object.keys(ACC_TYPES).map(k => [k, ACC_ICONS[k] + ' ' + ACC_TYPES[k]]), f.type, v => { f.type = v; if (!iconTouched) { f.icon = ACC_ICONS[v]; icon.textContent = f.icon; } })),
    el('div', { class: 'row' }, icon, el('div', { class: 'grow' }, field('Название', name))),
    field('Сколько на счёте сейчас' + (a ? ' было в начале' : '') + ', ' + state.settings.currency, initial),
    el('p', { class: 'muted', style: 'font-size:13px;margin-top:-6px' }, 'Для кредитки с долгом введите число с минусом, например -15000.'),
    a ? el('label', { class: 'row', style: 'margin-bottom:12px' }, arch, 'Скрыть счёт (закрыт или не используется)') : null,
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      a ? el('button', { class: 'danger', type: 'button', onclick: () => {
        if (state.accounts.length < 2) { toast('Это единственный счёт — его удалить нельзя'); return; }
        const used = state.tx.some(t => t.acc === a.id || t.toAcc === a.id) || state.plans.some(t => t.acc === a.id || t.toAcc === a.id);
        if (used) { toast('По счёту есть операции. Его можно скрыть галочкой выше.'); return; }
        if (confirm('Удалить счёт «' + a.name + '»?')) { state.accounts = state.accounts.filter(x => x.id !== a.id); close(); commit(); }
      } }, 'Удалить') : null)));
  });
}
screens.accounts = view => {
  view.appendChild(header('Счета', el('button', { class: 'primary small', onclick: () => openAccountForm() }, '＋ Счёт')));
  const bal = balances(), c = el('div', { class: 'card' });
  state.accounts.forEach(a => c.appendChild(el('button', { class: 'item', onclick: () => openAccountForm(a) }, el('span', { class: 'ic' }, a.icon),
    el('span', { class: 't' }, el('b', null, a.name), el('small', null, ACC_TYPES[a.type] + (a.archived ? ' · скрыт' : ''))),
    el('span', { class: 'a num' + (bal[a.id] < 0 ? ' exp' : '') }, fmt(bal[a.id])))));
  view.appendChild(c);
  view.appendChild(el('button', { style: 'width:100%', onclick: () => {
    if (activeAccounts().length < 2) { toast('Для перевода нужно хотя бы два счёта'); return; }
    openTxForm({ preset: { type: 'transfer' } });
  } }, '🔄 Перевод между счетами'));
};

/* ---------- категории ---------- */
function openCatForm(c, type) {
  const f = c ? clone(c) : { name: '', icon: type === 'income' ? '💰' : '📦', type, limit: 0 };
  openSheet(c ? 'Изменить категорию' : 'Новая категория', (body, close) => {
    const name = el('input', { maxLength: 40, value: f.name, placeholder: 'Название' });
    const limit = el('input', { inputMode: 'decimal', placeholder: 'Без лимита', value: f.limit ? toInput(f.limit) : '' });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const n = name.value.trim();
      if (!n) { toast('Введите название'); return; }
      if (state.cats.some(x => x.type === f.type && x.id !== f.id && x.name.toLowerCase() === n.toLowerCase())) { toast('Такая категория уже есть'); return; }
      const r = { name: n, icon: f.icon, limit: f.type === 'expense' ? (parseAmount(limit.value) || 0) : 0 };
      if (c) Object.assign(c, r); else state.cats.push(Object.assign({ id: uid(), type: f.type }, r));
      close(); commit();
    } },
    el('div', { class: 'row' }, iconField(f.icon, v => { f.icon = v; }), el('div', { class: 'grow' }, field('Название', name))),
    f.type === 'expense' ? field('Лимит в месяц, ' + state.settings.currency, limit) : null,
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      c ? el('button', { class: 'danger', type: 'button', onclick: () => {
        if (state.cats.filter(x => x.type === c.type).length < 2) { toast('Должна остаться хотя бы одна категория'); return; }
        if (confirm('Удалить категорию «' + c.name + '»? Операции останутся, но без категории.')) { state.cats = state.cats.filter(x => x.id !== c.id); close(); commit(); }
      } }, 'Удалить') : null)));
  });
}
screens.cats = view => {
  view.appendChild(header('Категории'));
  [['expense', 'Расходы'], ['income', 'Доходы']].forEach(g => {
    const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, g[1]),
      el('button', { class: 'small primary', onclick: () => openCatForm(null, g[0]) }, '＋ Добавить')));
    state.cats.filter(x => x.type === g[0]).forEach(x => c.appendChild(el('button', { class: 'item', onclick: () => openCatForm(x) }, el('span', { class: 'ic' }, x.icon),
      el('span', { class: 't' }, el('b', null, x.name), x.limit ? el('small', null, 'Лимит ' + fmt(x.limit) + ' в месяц') : null), el('span', { class: 'muted' }, '✎'))));
    view.appendChild(c);
  });
};

/* ---------- метки ---------- */
function openTagForm(t) {
  const f = t ? clone(t) : { name: '', icon: '🏷️' };
  openSheet(t ? 'Изменить метку' : 'Новая метка', (body, close) => {
    const name = el('input', { maxLength: 40, value: f.name, placeholder: 'Например: импульсивная покупка' });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      if (!name.value.trim()) { toast('Введите название'); return; }
      if (t) Object.assign(t, { name: name.value.trim(), icon: f.icon }); else state.tags.push({ id: uid(), name: name.value.trim(), icon: f.icon });
      close(); commit();
    } },
    el('div', { class: 'row' }, iconField(f.icon, v => { f.icon = v; }), el('div', { class: 'grow' }, field('Название', name))),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      t ? el('button', { class: 'danger', type: 'button', onclick: () => {
        if (!confirm('Удалить метку «' + t.name + '»? С операций она тоже снимется.')) return;
        state.tags = state.tags.filter(x => x.id !== t.id);
        state.tx.concat(state.plans).forEach(x => { x.tags = x.tags.filter(id => id !== t.id); });
        if (flt.tag === t.id) flt.tag = '';
        close(); commit();
      } }, 'Удалить') : null)));
  });
}
screens.tags = view => {
  view.appendChild(header('Метки', el('button', { class: 'primary small', onclick: () => openTagForm() }, '＋ Метка')));
  const c = el('div', { class: 'card' });
  if (!state.tags.length) c.appendChild(el('div', { class: 'empty' }, 'Меток пока нет'));
  state.tags.forEach(t => {
    const n = state.tx.filter(x => x.tags.indexOf(t.id) >= 0).length;
    c.appendChild(el('button', { class: 'item', onclick: () => openTagForm(t) }, el('span', { class: 'ic' }, t.icon),
      el('span', { class: 't' }, el('b', null, t.name), el('small', null, 'Операций: ' + n)), el('span', { class: 'muted' }, '✎')));
  });
  view.appendChild(c);
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Метки ставятся на операцию при добавлении. На главной видно, сколько ушло, например, на импульсивные покупки.'));
};

/* ---------- год ---------- */
let yearShown = 0;
screens.year = view => {
  const y = yearShown || +cur.slice(0, 4);
  view.appendChild(header('Год по месяцам'));
  view.appendChild(el('div', { class: 'month' }, el('button', { 'aria-label': 'Предыдущий год', onclick: () => { yearShown = y - 1; render(); } }, '‹'),
    el('b', null, y + ' год'), el('button', { 'aria-label': 'Следующий год', onclick: () => { yearShown = y + 1; render(); } }, '›')));
  const data = MONTHS.map(() => ({ inc: 0, exp: 0 }));
  state.tx.forEach(t => { if (+t.date.slice(0, 4) === y && t.type !== 'transfer') data[+t.date.slice(5, 7) - 1][t.type === 'income' ? 'inc' : 'exp'] += t.amount; });
  const max = Math.max.apply(null, data.map(d => Math.max(d.inc, d.exp)).concat(1));
  const chart = el('div', { class: 'year' }), tb = el('tbody');
  let ti = 0, te = 0;
  const row = (n, i, e, bold) => el('tr', { style: bold ? 'font-weight:700' : '' }, el('td', null, n), el('td', { class: 'num inc' }, fmt(i)), el('td', { class: 'num exp' }, fmt(e)), el('td', { class: 'num' + (i - e < 0 ? ' exp' : '') }, fmt(i - e)));
  data.forEach((d, i) => {
    chart.appendChild(el('button', { class: 'ym', title: MONTHS[i] + ': доходы ' + fmt(d.inc) + ', расходы ' + fmt(d.exp), onclick: () => { cur = y + '-' + pad(i + 1); go('home', true); } },
      el('div', { class: 'bars' }, el('i', { class: 'a', style: 'height:' + d.inc / max * 100 + '%' }), el('i', { class: 'b', style: 'height:' + d.exp / max * 100 + '%' })),
      el('small', null, SHORT[i])));
    ti += d.inc; te += d.exp;
    if (d.inc || d.exp) tb.appendChild(row(MONTHS[i], d.inc, d.exp));
  });
  tb.appendChild(row('Итого', ti, te, true));
  view.appendChild(el('div', { class: 'card' }, chart, el('div', { class: 'muted', style: 'font-size:13px' }, el('span', { class: 'inc' }, '■'), ' доходы  ', el('span', { class: 'exp' }, '■'), ' расходы')));
  view.appendChild(el('div', { class: 'card' }, el('table', null,
    el('thead', null, el('tr', null, el('th', null, 'Месяц'), el('th', { class: 'num' }, 'Доходы'), el('th', { class: 'num' }, 'Расходы'), el('th', { class: 'num' }, 'Остаток'))), tb)));
};
