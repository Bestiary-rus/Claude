/* ---------- главная ---------- */
let homeType = 'expense';
function duePlans(days) {
  const lim = addDays(todayStr(), days);
  return state.plans.filter(p => p.date <= lim).sort((a, b) => a.date < b.date ? -1 : 1);
}
function monthTx() { return state.tx.filter(t => t.date.slice(0, 7) === cur); }
const sumType = (list, type) => list.reduce((s, t) => t.type === type ? s + t.amount : s, 0);

screens.home = view => {
  const lock = state.settings.lock;
  view.appendChild(header('Мой бюджет', lock.enabled ? el('button', { class: 'ghost', 'aria-label': 'Заблокировать', onclick: () => lockNow() }, '🔒') : null));
  if (!storeOk) view.appendChild(el('div', { class: 'banner bad' }, 'Браузер не даёт сохранять данные — записи пропадут после закрытия. Сохраните копию в «Ещё → Настройки».'));

  const bal = balances(), mtx = monthTx();
  const total = activeAccounts().reduce((s, a) => s + bal[a.id], 0);
  view.appendChild(el('div', { class: 'card hero' },
    el('div', { class: 'l' }, 'Всего на счетах'), el('div', { class: 'big num' }, fmt(total)),
    el('div', { class: 'sub' },
      el('div', null, el('span', { class: 'l' }, 'Доходы за месяц'), el('b', { class: 'num' }, '+' + fmt(sumType(mtx, 'income')))),
      el('div', null, el('span', { class: 'l' }, 'Расходы за месяц'), el('b', { class: 'num' }, '−' + fmt(sumType(mtx, 'expense')))))));

  view.appendChild(el('div', { class: 'hscroll' },
    activeAccounts().map(a => el('button', { class: 'acc', onclick: () => { flt.acc = a.id; flt.type = ''; flt.tag = ''; flt.q = ''; go('tx', true); } },
      el('div', { class: 'i' }, a.icon), el('div', { class: 'n' }, a.name),
      el('div', { class: 'v num' + (bal[a.id] < 0 ? ' exp' : '') }, fmt(bal[a.id])))),
    el('button', { class: 'acc add', 'aria-label': 'Добавить счёт', onclick: () => openAccountForm() }, '＋')));

  const draft = loadDraft();
  if (draft) view.appendChild(el('div', { class: 'banner' },
    el('div', { class: 'grow' }, el('b', null, '📝 Незавершённая операция'),
      el('div', { class: 'muted' }, [draft.amountStr ? draft.amountStr + ' ' + state.settings.currency : '', (draft.note || '').split('\n')[0]].filter(Boolean).join(' · ') || 'Черновик с фото')),
    el('button', { class: 'small primary', onclick: () => openTxForm() }, 'Продолжить'),
    el('button', { class: 'small', onclick: () => { clearDraft(); cleanReceipts(); render(); } }, 'Удалить')));

  const due = duePlans(7);
  if (due.length) {
    const card = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Ближайшие платежи'),
      el('button', { class: 'small ghost', onclick: () => go('plans', true) }, 'Все')));
    due.slice(0, 4).forEach(p => card.appendChild(planRow(p)));
    view.appendChild(card);
  }

  const sm = subsSummary();
  if (sm.list.length) view.appendChild(el('button', { class: 'card subcard', onclick: () => go('subs') },
    el('div', { class: 'cardhead' }, el('h2', null, '🔁 Подписки'), el('b', { class: 'num' }, fmt(sm.monthly) + ' в месяц')),
    el('div', { class: 'muted' }, 'Сервисов: ' + sm.list.length + ' · ближайшая оплата: '),
    el('div', null, sm.nearest.icon + ' ' + sm.nearest.name + ' — ' + fmt(sm.nearest.amount) + ', ' + subWhen(sm.nearest))));

  view.appendChild(monthNav());
  const card = el('div', { class: 'card' });
  card.appendChild(seg([{ value: 'expense', label: 'Расходы', cls: 'e' }, { value: 'income', label: 'Доходы', cls: 'i' }], homeType, v => { homeType = v; render(); }));
  const by = {};
  mtx.forEach(t => { if (t.type === homeType) by[t.cat] = (by[t.cat] || 0) + t.amount; });
  if (homeType === 'expense') state.cats.forEach(c => { if (c.type === 'expense' && c.limit && !(c.id in by)) by[c.id] = 0; });
  const ids = Object.keys(by).sort((a, b) => by[b] - by[a]);
  const totalType = ids.reduce((s, id) => s + by[id], 0), max = Math.max.apply(null, ids.map(id => by[id]).concat(1));
  if (!ids.length) card.appendChild(el('div', { class: 'empty' }, homeType === 'expense' ? 'Расходов в этом месяце пока нет' : 'Доходов в этом месяце пока нет'));
  ids.forEach(id => {
    const c = catById(id) || { icon: '❔', name: 'Без категории', limit: 0 }, v = by[id], lim = homeType === 'expense' ? c.limit : 0;
    const share = lim ? v / lim : v / max;
    let right = fmt(v) + (lim ? ' из ' + fmt(lim) : (totalType ? ' · ' + Math.round(v / totalType * 100) + '%' : ''));
    if (lim && v > lim) right += ' · перерасход ' + fmt(v - lim);
    card.appendChild(el('div', { class: 'bar' },
      el('div', { class: 'top' }, el('span', null, c.icon + ' ' + c.name), el('span', { class: 'num' }, right)),
      el('div', { class: 'track' }, el('div', { class: 'fill' + (lim ? (share > 1 ? ' over' : share >= 0.85 ? ' near' : '') : (homeType === 'income' ? ' good' : '')),
        style: 'width:' + Math.min(100, Math.max(share * 100, v ? 2 : 0)) + '%' }))));
  });
  view.appendChild(card);

  const byTag = {};
  mtx.forEach(t => { if (t.type === 'expense') t.tags.forEach(id => { byTag[id] = byTag[id] || { sum: 0, n: 0 }; byTag[id].sum += t.amount; byTag[id].n++; }); });
  const tagIds = Object.keys(byTag).filter(tagById).sort((a, b) => byTag[b].sum - byTag[a].sum);
  if (tagIds.length) {
    const c = el('div', { class: 'card' }, el('h2', null, 'Расходы по меткам'));
    tagIds.forEach(id => { const g = tagById(id); c.appendChild(el('button', { class: 'item', onclick: () => { flt.tag = id; flt.acc = ''; flt.type = ''; flt.q = ''; go('tx', true); } },
      el('span', { class: 'ic' }, g.icon), el('span', { class: 't' }, el('b', null, g.name), el('small', null, 'Операций: ' + byTag[id].n)),
      el('span', { class: 'a num exp' }, fmt(byTag[id].sum)))); });
    view.appendChild(c);
  }

  const owe = state.debts.filter(d => d.dir === 'owe').reduce((s, d) => s + debtLeft(d), 0);
  const lent = state.debts.filter(d => d.dir === 'lent').reduce((s, d) => s + debtLeft(d), 0);
  const saved = state.goals.reduce((s, g) => s + goalSaved(g), 0);
  const tile = (to, icon, name, sub) => el('button', { class: 'tile', onclick: () => go(to) }, el('div', { class: 'i' }, icon), el('b', null, name), el('small', null, sub));
  view.appendChild(el('div', { class: 'tiles' },
    tile('stats', '📊', 'Аналитика', 'Графики и отчёты'),
    tile('goals', '🎯', 'Цели', state.goals.length ? 'Накоплено ' + fmt(saved) : 'На что копим?'),
    tile('debts', '🤝', 'Долги', owe || lent ? 'Я должен ' + fmt(owe) + ' · мне ' + fmt(lent) : 'Долгов нет'),
    tile('subs', '🔁', 'Подписки', sm.list.length ? fmt(sm.monthly) + ' в месяц' : 'Что списывается само?'),
    tile('cards', '💳', 'Мои карты', state.cards.length + state.loyalty.length ? 'Карт: ' + (state.cards.length + state.loyalty.length) : 'Банковские и бонусные'),
    tile('ach', '🏆', 'Достижения', Object.keys(state.ach).length + ' из ' + ACH.length)));

  const recent = state.tx.slice().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1)).slice(0, 5);
  if (recent.length) {
    const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Последние операции'),
      el('button', { class: 'small ghost', onclick: () => { flt.acc = flt.tag = flt.type = flt.q = ''; go('tx', true); } }, 'Все')));
    recent.forEach(t => c.appendChild(txRow(t)));
    view.appendChild(c);
  } else view.appendChild(el('div', { class: 'card empty' }, 'Нажмите ＋ внизу, чтобы записать первую трату или доход.'));
};

/* ---------- запланированные операции ---------- */
function postPlan(p) {
  const r = { id: uid(), date: p.date, type: p.type, amount: p.amount, acc: p.acc, toAcc: p.toAcc, cat: p.cat, title: p.title || '', note: p.note, tags: p.tags.slice(), receipts: [] };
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
    const sum = g[1].reduce((s, p) => s + (p.type === 'income' ? p.amount : p.type === 'expense' ? -p.amount : 0), 0);
    const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, g[0]), el('span', { class: 'num muted' }, sum ? (sum > 0 ? '+' : '') + fmt(sum) : '')));
    g[1].forEach(p => {
      c.appendChild(planRow(p));
      if (p.repeat !== 'none' && p.date <= t) c.appendChild(el('div', { style: 'text-align:right;margin:-2px 0 4px' },
        el('button', { class: 'small ghost', onclick: () => { advancePlan(p); commit(); } }, 'Пропустить этот раз')));
    });
    view.appendChild(c);
  });
};
