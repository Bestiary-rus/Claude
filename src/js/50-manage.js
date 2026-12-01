/* ---------- «Ещё» ---------- */
screens.more = view => {
  view.appendChild(header('Ещё'));
  const all = [['calendar', '📅', 'Календарь', 'Дни рождения, праздники, памятные даты, напоминания'], ['plans', '🗓️', 'Планы', 'Запланированные и повторяющиеся операции'], ['vault', '🔑', 'Пароли', 'Логины, пароли, коды 2FA, заметки'], ['people', '👥', 'Люди', 'Личная база знакомых: контакты, увлечения, подарки, встречи'],
    ['cloud', '☁️', 'Облако', syncLabel()], ['stats', '📊', 'Аналитика', 'Графики, диаграммы, отчёт по категориям'], ['forecast', '🔮', 'Прогноз', 'Сколько денег будет через 1–6 месяцев'],
    ['whatif', '🧮', 'Что будет, если…', 'Калькулятор целей, подписок, экономии, кредита'],
    ['subs', '🔁', 'Подписки', 'Что списывается регулярно'], ['goals', '🎯', 'Цели', 'На что копим'], ['debts', '🤝', 'Долги', 'Кому должен я и кто должен мне'],
    ['loans', '🏦', 'Кредиты и вклады', 'График платежей, переплата, проценты'], ['worth', '🏛️', 'Капитал', 'Счета, вклады, имущество минус долги'],
    ['cards', '💳', 'Мои карты', 'Бонусные со штрихкодом и банковские под паролем'], ['splits', '🍕', 'Раздел счёта', 'Кто кому должен после поездки или ужина'],
    ['ach', '🏆', 'Достижения и челленджи', 'Открыто ' + Object.keys(state.ach).length + ' из ' + ACH.length],
    ['accounts', '👛', 'Счета', 'Наличные, карты, кредитки, вклады'], ['cats', '🗂️', 'Категории и лимиты', 'Статьи доходов и расходов'],
    ['tags', '🏷️', 'Метки', 'Импульсивные покупки, нежданные траты…'], ['report', '🖨️', 'Отчёт за месяц', 'Напечатать или сохранить в PDF'],
    ['trash', '🗑️', 'Корзина', state.trash.length ? 'Операций: ' + state.trash.length : 'Удалённые операции за 30 дней'],
    ['profiles', '👥', 'Профили', 'Личный, семейный, детский — отдельные бюджеты'],
    ['journal', '📜', 'Журнал входов', 'Когда и с какого устройства открывали базу'],
    ['settings', '⚙️', 'Настройки', 'Темы, главный экран, формат сумм, пароль, копии'], ['feedback', '✉️', 'Обратная связь', 'Предложить идею или сообщить об ошибке'], ['about', 'ℹ️', 'О приложении', '' + APP_NAME + ' ' + APP_VERSION + ' · Wandemin Company'], ['changelog', '🆕', 'История версий', 'Что нового в версии ' + APP_VERSION]];
  const kidOnly = ['about', 'feedback', 'privacy', 'terms', 'changelog', 'cloud', 'calendar', 'goals', 'ach', 'cats', 'trash', 'profiles', 'settings'];
  const items = curProfile.kid ? all.filter(i => kidOnly.indexOf(i[0]) >= 0) : all;
  const c = el('div', { class: 'card' });
  items.forEach(i => c.appendChild(el('button', { class: 'item', onclick: () => go(i[0]) }, el('span', { class: 'ic' }, i[1]),
    el('span', { class: 't' }, el('b', null, i[2]), el('small', null, i[3])), el('span', { class: 'muted' }, '›'))));
  view.appendChild(c);
};

/* ---------- счета ---------- */
/** Удаляет счёт. Его операции уходят в корзину на 30 дней, планы по нему убираются. true — удалён. */
function deleteAccount(a) {
  if (state.accounts.length < 2) { toast('Это единственный счёт — сначала добавьте другой, потом удалите этот'); return false; }
  const of = t => t.acc === a.id || t.toAcc === a.id;
  const ops = state.tx.filter(of), plans = state.plans.filter(of);
  const what = [ops.length ? 'операций: ' + ops.length + ' (30 дней пролежат в корзине)' : '', plans.length ? 'запланированных: ' + plans.length : ''].filter(Boolean).join(', ');
  if (!confirm('Удалить счёт «' + a.name + '»?' + (what ? ' Вместе с ним удалятся ' + what + '. Если счёт просто больше не нужен, а историю жалко — лучше скройте его в «Изменить».' : ''))) return false;
  const t = todayStr();
  ops.forEach(o => state.trash.push(Object.assign({}, o, { deletedAt: t })));
  state.tx = state.tx.filter(o => !of(o));
  state.plans = state.plans.filter(o => !of(o));
  state.accounts = state.accounts.filter(x => x.id !== a.id);
  const rest = activeAccounts()[0] || state.accounts[0];
  rest.archived = false;
  state.subs.concat(state.loans).forEach(x => { if (x.acc === a.id) x.acc = rest.id; });
  state.cards.forEach(c => { if (c.acc === a.id) c.acc = ''; });
  if (flt.acc === a.id) flt.acc = '';
  commit(); toast('Счёт «' + a.name + '» удалён');
  return true;
}
/** Меню счёта на главном экране. */
function accountMenu(a) {
  openSheet(a.icon + ' ' + a.name, (body, close) => {
    const item = (ic, t, s, fn, cls) => el('button', { class: 'item', onclick: () => { close(); fn(); } }, el('span', { class: 'ic' }, ic), el('span', { class: 't' }, el('b', { class: cls || '' }, t), el('small', null, s)));
    body.appendChild(el('div', null,
      item('📋', 'Операции по счёту', 'Что приходило и уходило', () => openTxWith({ acc: a.id })),
      item('＋', 'Новая операция', 'Расход, доход или перевод с этого счёта', () => openTxForm({ preset: { acc: a.id } })),
      item('✎', 'Изменить', 'Название, значок, валюта, начальный остаток, скрыть', () => openAccountForm(a)),
      item('🗑️', 'Удалить счёт', state.accounts.length < 2 ? 'Это единственный счёт' : 'Если он вам не нужен', () => deleteAccount(a), 'exp')));
  });
}
function openAccountForm(a) {
  const f = a ? clone(a) : { name: '', icon: ACC_ICONS.card, type: 'card', initial: 0, archived: false, cur: '' };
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
      const r = { name: name.value.trim(), icon: f.icon, type: f.type, initial: init, archived: arch.checked, cur: f.cur };
      if (a) Object.assign(a, r); else state.accounts.push(Object.assign({ id: uid() }, r));
      if (!activeAccounts().length) { (a || state.accounts[0]).archived = false; toast('Хотя бы один счёт должен быть открыт'); }
      close(); commit();
    } },
    field('Тип', selectOf(Object.keys(ACC_TYPES).map(k => [k, ACC_ICONS[k] + ' ' + ACC_TYPES[k]]), f.type, v => { f.type = v; if (!iconTouched) { f.icon = ACC_ICONS[v]; icon.textContent = f.icon; } })),
    el('div', { class: 'row' }, icon, el('div', { class: 'grow' }, field('Название', name))),
    field('Валюта счёта', selectOf([['', state.settings.currency + ' — основная']].concat(CURRENCIES.filter(c => c !== state.settings.currency).map(c => [c, c])), f.cur, v => { f.cur = v; })),
    field('Сколько на счёте сейчас' + (a ? ' было в начале' : ''), initial),
    el('p', { class: 'muted', style: 'font-size:13px;margin-top:-6px' }, 'Для кредитки с долгом введите число с минусом, например -15000.'),
    a ? el('label', { class: 'row', style: 'margin-bottom:12px' }, arch, 'Скрыть счёт (закрыт или не используется)') : null,
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      a ? el('button', { class: 'danger', type: 'button', onclick: () => { if (deleteAccount(a)) close(); } }, 'Удалить') : null)));
  });
}
screens.accounts = view => {
  view.appendChild(header('Счета', el('button', { class: 'primary small', onclick: () => openAccountForm() }, '＋ Счёт')));
  const bal = balances(), c = el('div', { class: 'card' });
  state.accounts.forEach(a => c.appendChild(el('button', { class: 'item', onclick: () => openAccountForm(a) }, el('span', { class: 'ic' }, a.icon),
    el('span', { class: 't' }, el('b', null, a.name), el('small', null, ACC_TYPES[a.type] + (a.archived ? ' · скрыт' : ''))),
    el('span', { class: 'a num' + (bal[a.id] < 0 ? ' exp' : '') }, fmt(bal[a.id], a.cur)))));
  view.appendChild(c);
  view.appendChild(el('button', { style: 'width:100%', onclick: () => {
    if (activeAccounts().length < 2) { toast('Для перевода нужно хотя бы два счёта'); return; }
    openTxForm({ preset: { type: 'transfer' } });
  } }, '🔄 Перевод между счетами'));
};

/* ---------- категории ---------- */
function openCatForm(c, type, onSaved) {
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
      let saved = c;
      if (c) Object.assign(c, r); else { saved = Object.assign({ id: uid(), type: f.type }, r); state.cats.push(saved); }
      close(); commit();
      if (onSaved) onSaved(saved);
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

