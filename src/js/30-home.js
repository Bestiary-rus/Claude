/* ---------- главная ---------- */
let homeType = 'expense';
function duePlans(days) {
  const lim = addDays(todayStr(), days);
  return state.plans.filter(p => p.date <= lim).sort((a, b) => a.date < b.date ? -1 : 1);
}
function monthTx() { return state.tx.filter(t => t.date.slice(0, 7) === cur); }
const sumType = (list, type) => list.reduce((s, t) => t.type === type ? s + bv(t) : s, 0);
const totalNow = bal => activeAccounts().reduce((s, a) => s + toBase(bal[a.id], a.id), 0);
const openTxWith = f => { Object.assign(flt, { acc: '', tag: '', type: '', q: '' }, f); go('tx', true); };

/** Блоки главного экрана; порядок и видимость настраиваются. */
const homeBlocks = {
  quick(view) {
    const b = (cls, icon, label, fn, aria) => el('button', { class: 'qact ' + cls, 'aria-label': aria || label, onclick: fn },
      el('span', { class: 'qi', 'aria-hidden': 'true' }, icon), el('span', { class: 'ql' }, label));
    view.appendChild(el('div', { class: 'qacts' },
      b('exp', '−', 'Расход', () => openTxForm({ preset: { type: 'expense' } }), 'Записать расход'),
      b('inc', '＋', 'Доход', () => openTxForm({ preset: { type: 'income' } }), 'Записать доход'),
      b('trf', '⇄', 'Перевод', () => openTxForm({ preset: { type: 'transfer' } }), 'Перевод между счетами'),
      b('scan', '🧾', 'Чек по QR', () => openTxForm({ scan: true }), 'Сканировать чек или квитанцию')));
  },
  accounts(view, c) {
    view.appendChild(el('div', { class: 'hscroll' },
      activeAccounts().map(a => el('button', { class: 'acc', onclick: () => accountMenu(a) },
        el('div', { class: 'i' }, a.icon), el('div', { class: 'n' }, a.name),
        el('div', { class: 'v num' + (c.bal[a.id] < 0 ? ' exp' : '') }, fmt(c.bal[a.id], a.cur)))),
      el('button', { class: 'acc add', 'aria-label': 'Добавить счёт', onclick: () => openAccountForm() }, '＋')));
  },
  due(view) {
    const due = duePlans(7).map(p => planRow(p)).concat(state.loans.filter(l => l.balance > 0 && l.next <= addDays(todayStr(), 7)).map(l => loanDueRow(l)));
    if (!due.length) return;
    const card = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Ближайшие платежи'),
      el('button', { class: 'small ghost', onclick: () => go('plans', true) }, 'Все')));
    due.slice(0, 5).forEach(r => card.appendChild(r));
    view.appendChild(card);
  },
  subs(view) {
    const sm = subsSummary();
    if (sm.list.length) view.appendChild(el('button', { class: 'card subcard', onclick: () => go('subs') },
      el('div', { class: 'cardhead' }, el('h2', null, '🔁 Подписки'), el('b', { class: 'num' }, fmt(sm.monthly) + ' в месяц')),
      el('div', { class: 'muted' }, 'Сервисов: ' + sm.list.length + ' · ближайшая оплата: '),
      el('div', null, sm.nearest.icon + ' ' + sm.nearest.name + ' — ' + fmt(sm.nearest.amount, accCur(sm.nearest.acc)) + ', ' + subWhen(sm.nearest))));
  },
  digest(view) {
    const lines = digest();
    if (!lines.length) return;
    const card = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, '🗞️ Сводка'),
      el('button', { class: 'small ghost', onclick: () => go('stats') }, 'Аналитика')));
    lines.slice(0, 4).forEach(l => card.appendChild(el('div', { class: 'dline' }, el('span', null, l.icon), el('div', null, l.text))));
    view.appendChild(card);
  },
  month(view, c) {
    view.appendChild(monthNav());
    const card = el('div', { class: 'card' });
    card.appendChild(seg([{ value: 'expense', label: 'Расходы', cls: 'e' }, { value: 'income', label: 'Доходы', cls: 'i' }], homeType, v => { homeType = v; render(); }));
    const by = {};
    c.mtx.forEach(t => { if (t.type === homeType) by[t.cat] = (by[t.cat] || 0) + bv(t); });
    if (homeType === 'expense') state.cats.forEach(x => { if (x.type === 'expense' && x.limit && !(x.id in by)) by[x.id] = 0; });
    const ids = Object.keys(by).sort((a, b) => by[b] - by[a]);
    const totalType = ids.reduce((s, id) => s + by[id], 0), max = Math.max.apply(null, ids.map(id => by[id]).concat(1));
    if (!ids.length) card.appendChild(el('div', { class: 'empty' }, homeType === 'expense' ? 'Расходов в этом месяце пока нет' : 'Доходов в этом месяце пока нет'));
    ids.forEach(id => {
      const x = catById(id) || { icon: '❔', name: 'Без категории', limit: 0 }, v = by[id], lim = homeType === 'expense' ? x.limit : 0;
      const share = lim ? v / lim : v / max;
      let right = fmt(v) + (lim ? ' из ' + fmt(lim) : (totalType ? ' · ' + Math.round(v / totalType * 100) + '%' : ''));
      if (lim && v > lim) right += ' · перерасход ' + fmt(v - lim);
      card.appendChild(el('div', { class: 'bar' },
        el('div', { class: 'top' }, el('span', null, x.icon + ' ' + x.name), el('span', { class: 'num' }, right)),
        el('div', { class: 'track' }, el('div', { class: 'fill' + (lim ? (share > 1 ? ' over' : share >= 0.85 ? ' near' : '') : (homeType === 'income' ? ' good' : '')),
          style: 'width:' + Math.min(100, Math.max(share * 100, v ? 2 : 0)) + '%' }))));
    });
    view.appendChild(card);
  },
  tags(view, c) {
    const byTag = {};
    c.mtx.forEach(t => { if (t.type === 'expense') t.tags.forEach(id => { byTag[id] = byTag[id] || { sum: 0, n: 0 }; byTag[id].sum += bv(t); byTag[id].n++; }); });
    const tagIds = Object.keys(byTag).filter(tagById).sort((a, b) => byTag[b].sum - byTag[a].sum);
    if (!tagIds.length) return;
    const card = el('div', { class: 'card' }, el('h2', null, 'Расходы по меткам'));
    tagIds.forEach(id => { const g = tagById(id); card.appendChild(el('button', { class: 'item', onclick: () => openTxWith({ tag: id }) },
      el('span', { class: 'ic' }, g.icon), el('span', { class: 't' }, el('b', null, g.name), el('small', null, 'Операций: ' + byTag[id].n)),
      el('span', { class: 'a num exp' }, fmt(byTag[id].sum)))); });
    view.appendChild(card);
  },
  people(view) { peopleHomeBlock(view); },
  tiles(view) {
    const owe = state.debts.filter(d => d.dir === 'owe').reduce((s, d) => s + debtLeft(d), 0) + state.loans.reduce((s, l) => s + l.balance, 0);
    const lent = state.debts.filter(d => d.dir === 'lent').reduce((s, d) => s + debtLeft(d), 0);
    const saved = state.goals.reduce((s, g) => s + goalSaved(g), 0), sm = subsSummary();
    const tile = (to, icon, name, sub) => el('button', { class: 'tile', onclick: () => go(to) }, el('div', { class: 'i' }, icon), el('b', null, name), el('small', null, sub));
    view.appendChild(el('div', { class: 'tiles' },
      tile('stats', '📊', 'Аналитика', 'Графики и прогноз'),
      tile('goals', '🎯', 'Цели', state.goals.length ? 'Накоплено ' + fmt(saved) : 'На что копим?'),
      tile('debts', '🤝', 'Долги', owe || lent ? 'Я должен ' + fmt(owe) + ' · мне ' + fmt(lent) : 'Долгов нет'),
      tile('subs', '🔁', 'Подписки', sm.list.length ? fmt(sm.monthly) + ' в месяц' : 'Что списывается само?'),
      tile('vault', '🔑', 'Пароли', dek ? (state.logins.length ? 'Записей: ' + state.logins.length : 'Логины, 2FA, заметки') : 'Под мастер-паролем'),
      tile('people', '👥', 'Люди', state.people.length ? 'В базе: ' + state.people.length : 'Знакомые, увлечения, подарки'),
      tile('calendar', '📅', 'Календарь', (function () { const u = upcoming(14)[0]; return u ? u.items[0].title.slice(0, 22) : 'Даты и напоминания'; })()),
      tile('meds', '💊', 'Аптечка', (function () { const e = state.meds.filter(m => medStatus(m) === 'expired').length; return e ? '⚠️ Просрочено: ' + e : state.meds.length ? 'Лекарств: ' + state.meds.filter(m => !m.buy).length : 'Сроки годности'; })()),
      tile('cards', '💳', 'Мои карты', state.cards.length + state.loyalty.length ? 'Карт: ' + (state.cards.length + state.loyalty.length) : 'Банковские и бонусные'),
      tile('worth', '🏛️', 'Капитал', 'Всё, что есть: ' + fmt(netWorth().total)),
      tile('loans', '🏦', 'Кредиты и вклады', state.loans.length || state.deposits.length ? 'Кредитов: ' + state.loans.length + ' · вкладов: ' + state.deposits.length : 'Графики и проценты'),
      tile('ach', '🏆', 'Достижения', Object.keys(state.ach).length + ' из ' + ACH.length)));
  },
  recent(view) {
    const recent = state.tx.slice().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1)).slice(0, 5);
    if (!recent.length) { view.appendChild(el('div', { class: 'card empty' }, 'Нажмите ＋ внизу, чтобы записать первую трату или доход.')); return; }
    const card = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Последние операции'),
      el('button', { class: 'small ghost', onclick: () => openTxWith({}) }, 'Все')));
    recent.forEach(t => card.appendChild(txRow(t)));
    view.appendChild(card);
  }
};
function draftBanner(view) {
  const draft = loadDraft();
  if (draft) view.appendChild(el('div', { class: 'banner' },
    el('div', { class: 'grow' }, el('b', null, '📝 Незавершённая операция'),
      el('div', { class: 'muted' }, [draft.amountStr ? draft.amountStr + ' ' + state.settings.currency : '', draft.title || (draft.note || '').split('\n')[0]].filter(Boolean).join(' · ') || 'Черновик с фото')),
    el('button', { class: 'small primary', onclick: () => openTxForm() }, 'Продолжить'),
    el('button', { class: 'small', onclick: () => { clearDraft(); cleanReceipts(); render(); } }, 'Удалить')));
}

screens.home = view => {
  const lock = state.settings.lock, kid = curProfile.kid;
  view.appendChild(header(curProfile.id || profs.list.length > 1 ? curProfile.icon + ' ' + curProfile.name : '' + APP_NAME + '', [
    syncCfg ? el('button', { class: 'ghost', 'aria-label': 'Облако', title: syncLabel(), onclick: () => go('cloud') }, syncIcon()) : null,
    profs.list.length > 1 ? el('button', { class: 'ghost', 'aria-label': 'Профили', onclick: () => go('profiles') }, '👥') : null,
    lock.enabled ? el('button', { class: 'ghost', 'aria-label': 'Заблокировать', onclick: () => lockNow() }, '🔒') : null]));
  updateBanner(view);
  recapBanner(view);
  nyBanner(view);
  if (!storeOk) view.appendChild(el('div', { class: 'banner bad' }, 'Браузер не даёт сохранять данные — записи пропадут после закрытия. Сохраните копию: Меню → «Настройки».'));
  const c = { bal: balances(), mtx: monthTx() };
  view.appendChild(el('div', { class: 'card hero' }, nyPill(),
    el('div', { class: 'l' }, kid ? 'В моей копилке' : 'Всего на счетах'), el('div', { class: 'big num' }, fmt(totalNow(c.bal))),
    el('div', { class: 'sub' },
      el('div', null, el('span', { class: 'l' }, kid ? 'Получил за месяц' : 'Доходы за месяц'), el('b', { class: 'num' }, '+' + fmt(sumType(c.mtx, 'income')))),
      el('div', null, el('span', { class: 'l' }, kid ? 'Потратил за месяц' : 'Расходы за месяц'), el('b', { class: 'num' }, '−' + fmt(sumType(c.mtx, 'expense')))))));
  cdStrip(view);
  draftBanner(view);

  if (kid) { // детский режим: только самое простое
    view.appendChild(el('div', { class: 'two', style: 'margin-bottom:12px' },
      el('button', { class: 'kidbtn inc', onclick: () => openTxForm({ preset: { type: 'income' } }) }, '＋ Получил'),
      el('button', { class: 'kidbtn exp', onclick: () => openTxForm({ preset: { type: 'expense' } }) }, '− Потратил')));
    const gc = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, '🎯 Коплю на…'), el('button', { class: 'small ghost', onclick: () => go('goals') }, 'Открыть')));
    if (!state.goals.length) gc.appendChild(el('div', { class: 'empty' }, 'Придумай, на что хочешь накопить!'));
    state.goals.forEach(g => { const sv2 = goalSaved(g); gc.appendChild(el('div', { class: 'bar' }, el('div', { class: 'top' }, el('span', null, g.icon + ' ' + g.name), el('span', { class: 'num' }, fmt(sv2) + ' из ' + fmt(g.target))),
      el('div', { class: 'track', style: 'height:12px' }, el('div', { class: 'fill good', style: 'width:' + Math.min(100, g.target ? sv2 / g.target * 100 : 0) + '%' })))); });
    view.appendChild(gc);
    view.appendChild(el('div', { class: 'tiles' },
      el('button', { class: 'tile', onclick: () => go('ach') }, el('div', { class: 'i' }, '🏆'), el('b', null, 'Мои награды'), el('small', null, Object.keys(state.ach).length + ' из ' + ACH.length)),
      el('button', { class: 'tile', onclick: () => go('goals') }, el('div', { class: 'i' }, '🐖'), el('b', null, 'Копилки'), el('small', null, 'Целей: ' + state.goals.length))));
    homeBlocks.recent(view);
    return;
  }

  const fc = forecast(30);
  if (fc.warn.length) view.appendChild(el('button', { class: 'banner bad', style: 'width:100%;text-align:left', onclick: () => go('forecast') },
    el('div', { class: 'grow' }, el('b', null, '⚠️ Денег может не хватить'), el('div', null, fc.warn[0]))));
  state.settings.home.forEach(h => { if (h.on && homeBlocks[h.id]) homeBlocks[h.id](view, c); });
};

/* ---------- запланированные операции ---------- */
function postPlan(p) {
  const r = { id: uid(), date: p.date, type: p.type, amount: p.amount, acc: p.acc, toAcc: p.toAcc, toAmount: p.toAmount || 0, cat: p.cat, title: p.title || '', note: p.note, tags: p.tags.slice(), receipts: [] };
  state.tx.push(r);
  state.counters.posted++;
  advancePlan(p);
  commit(); toast('Операция проведена');
}
function advancePlan(p) {
  if (p.repeat === 'none') state.plans = state.plans.filter(x => x.id !== p.id);
  else p.date = nextDate(p.date, p.repeat, p.anchor);
}
function planRow(p) {
  const t = todayStr(), late = p.date < t;
  const when = (late ? 'Просрочено · ' : '') + dayLabel(p.date) + (p.repeat !== 'none' ? ' · ' + REPEATS[p.repeat].toLowerCase() : '');
  return el('div', { class: 'item' },
    el('span', { class: 'ic' }, catView(p).icon),
    el('button', { class: 't ghost', style: 'padding:0;text-align:left;color:inherit', onclick: () => openTxForm({ mode: 'plan', rec: p }) },
      el('b', null, opTitle(p) + (!p.title && p.note ? ' · ' + p.note.split('\n')[0] : '')), el('small', { class: late ? 'exp' : '' }, when)),
    el('span', { class: 'a' }, opAmount(p)),
    el('button', { class: 'small primary', title: 'Провести', onclick: () => postPlan(p) }, '✓'));
}
screens.plans = view => {
  view.appendChild(header('Планы', el('button', { class: 'primary small', onclick: () => openTxForm({ mode: 'plan' }) }, '＋ Запланировать')));
  const list = state.plans.slice().sort((a, b) => a.date < b.date ? -1 : 1);
  if (!list.length) {
    view.appendChild(el('div', { class: 'card empty' }, 'Здесь будут будущие платежи и поступления: аренда, кредит, подписки, зарплата. Когда придёт срок, нажмите ✓ — и операция запишется.'));
    return;
  }
  const t = todayStr(), lim = addDays(t, 30);
  const groups = [['Просрочено и сегодня', list.filter(p => p.date <= t)], ['В ближайшие 30 дней', list.filter(p => p.date > t && p.date <= lim)], ['Позже', list.filter(p => p.date > lim)]];
  groups.forEach(g => {
    if (!g[1].length) return;
    const sum = g[1].reduce((s, p) => s + (p.type === 'income' ? bv(p) : p.type === 'expense' ? -bv(p) : 0), 0);
    const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, g[0]), el('span', { class: 'num muted' }, sum ? (sum > 0 ? '+' : '') + fmt(sum) : '')));
    g[1].forEach(p => {
      c.appendChild(planRow(p));
      if (p.repeat !== 'none' && p.date <= t) c.appendChild(el('div', { style: 'text-align:right;margin:-2px 0 4px' },
        el('button', { class: 'small ghost', onclick: () => { advancePlan(p); commit(); } }, 'Пропустить этот раз')));
    });
    view.appendChild(c);
  });
};
