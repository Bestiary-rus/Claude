/* ---------- кредиты ---------- */
const pct = r => String(r / 100).replace('.', NUMFMTS[state.settings.numFmt].d) + '%';
const parsePct = s => { const v = Math.round(parseFloat(String(s).replace(',', '.')) * 100); return isFinite(v) && v >= 0 && v <= 100000 ? v : null; };
/** График погашения: сколько месяцев осталось и сколько уйдёт на проценты. null — платёж не покрывает проценты. */
function loanPlan(balance, rate, payment) {
  const r = rate / 10000 / 12;
  let months = 0, interest = 0;
  while (balance > 0 && months < 1200) {
    const i = Math.round(balance * r), p = payment - i;
    if (p <= 0) return null;
    balance -= Math.min(p, balance); interest += i; months++;
  }
  return balance > 0 ? null : { months, interest };
}
function annuity(balance, rate, months) {
  const r = rate / 10000 / 12;
  return Math.ceil(r ? balance * r / (1 - Math.pow(1 + r, -months)) : balance / months);
}
function addMonths(date, n, anchor) { let d = date; for (let i = 0; i < n; i++) d = nextDate(d, 'month', anchor); return d; }
function payLoan(l, amount, date, early) {
  const interest = early ? 0 : Math.min(amount, Math.round(l.balance * l.rate / 10000 / 12));
  l.balance = Math.max(0, l.balance - (amount - interest));
  l.pays.push({ date, amount, interest });
  if (!early) l.next = nextDate(l.next, 'month', l.anchor);
  const cat = catById(l.cat) ? l.cat : (state.cats.find(c => c.type === 'expense') || {}).id || '';
  state.tx.push({ id: uid(), date, type: 'expense', amount, acc: accById(l.acc) ? l.acc : state.accounts[0].id, toAcc: '', cat,
    title: (early ? 'Досрочно по кредиту: ' : 'Платёж по кредиту: ') + l.name, note: '', tags: [], receipts: [] });
  commit(); toast(l.balance ? 'Платёж записан. Осталось ' + fmt(l.balance) : 'Кредит погашен 🎉');
}
function loanDueRow(l) {
  return el('div', { class: 'item' }, el('span', { class: 'ic' }, '🏦'),
    el('button', { class: 't ghost', style: 'padding:0;text-align:left;color:inherit', onclick: () => go('loans') },
      el('b', null, 'Кредит: ' + l.name), el('small', { class: l.next < todayStr() ? 'exp' : '' }, dayLabel(l.next))),
    el('span', { class: 'a num exp' }, '−' + fmt(Math.min(l.payment, l.balance + Math.round(l.balance * l.rate / 120000)))),
    el('button', { class: 'small primary', title: 'Внести платёж', onclick: () => payLoan(l, Math.min(l.payment, l.balance + Math.round(l.balance * l.rate / 120000)), todayStr()) }, '✓'));
}
function openLoanForm(l) {
  const exp = state.cats.filter(c => c.type === 'expense');
  const f = l ? clone(l) : { name: '', balance: 0, rate: 0, payment: 0, next: todayStr(), acc: activeAccounts()[0].id, cat: exp[0].id };
  openSheet(l ? 'Изменить кредит' : 'Новый кредит', (body, close) => {
    const name = el('input', { maxLength: 60, placeholder: 'Например: ипотека, автокредит, рассрочка', value: f.name });
    const bal = el('input', { inputMode: 'decimal', placeholder: '0', value: f.balance ? toInput(f.balance) : '' });
    const rate = el('input', { inputMode: 'decimal', placeholder: 'Например: 16,5', value: f.rate ? String(f.rate / 100).replace('.', ',') : '' });
    const pay = el('input', { inputMode: 'decimal', placeholder: '0', value: f.payment ? toInput(f.payment) : '' });
    const term = el('input', { inputMode: 'numeric', placeholder: 'месяцев' });
    const next = el('input', { type: 'date', value: f.next });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const b = parseAmount(bal.value), r = parsePct(rate.value || '0'), p = parseAmount(pay.value);
      if (!name.value.trim()) { toast('Назовите кредит'); return; }
      if (!b) { toast('Укажите, сколько осталось выплатить'); return; }
      if (r === null) { toast('Ставка — число, например 16,5'); return; }
      if (!p) { toast('Укажите ежемесячный платёж'); return; }
      if (!loanPlan(b, r, p)) { toast('Такой платёж не покрывает даже проценты — проверьте цифры'); return; }
      const v = { name: name.value.trim(), balance: b, rate: r, payment: p, next: next.value || todayStr(), anchor: +(next.value || todayStr()).slice(8, 10), acc: f.acc, cat: f.cat };
      if (l) Object.assign(l, v); else state.loans.push(Object.assign({ id: uid(), pays: [] }, v));
      close(); commit();
    } },
    field('Название', name),
    el('div', { class: 'two' }, field('Осталось выплатить, ' + state.settings.currency, bal), field('Ставка, % годовых', rate)),
    field('Ежемесячный платёж, ' + state.settings.currency, pay),
    el('div', { class: 'row', style: 'margin:-6px 0 12px' }, el('div', { class: 'grow' }, term),
      el('button', { type: 'button', class: 'small', onclick: () => {
        const b = parseAmount(bal.value), r = parsePct(rate.value || '0'), n = parseInt(term.value, 10);
        if (!b || r === null || !(n > 0)) { toast('Заполните остаток, ставку и срок в месяцах'); return; }
        pay.value = toInput(annuity(b, r, n));
      } }, 'Рассчитать платёж по сроку')),
    field('Следующий платёж', next),
    el('div', { class: 'two' }, field('С какого счёта', selectOf(activeAccounts().map(a => [a.id, a.icon + ' ' + a.name]), f.acc, v => { f.acc = v; })),
      field('Категория', selectOf(exp.map(c => [c.id, c.icon + ' ' + c.name]), f.cat, v => { f.cat = v; }))),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      l ? el('button', { class: 'danger', type: 'button', onclick: () => { if (confirm('Удалить кредит «' + l.name + '»? Уже записанные платежи останутся в операциях.')) { state.loans = state.loans.filter(x => x.id !== l.id); close(); commit(); } } }, 'Удалить') : null)));
  });
}

/* ---------- вклады ---------- */
function depValue(d, date) {
  const upto = d.end && d.end < date ? d.end : date, days = Math.max(0, daysBetween(d.start, upto)), r = d.rate / 10000;
  return Math.round(d.cap ? d.amount * Math.pow(1 + r / 12, days / 30.4375) : d.amount * (1 + r * days / 365));
}
function openDepositForm(d) {
  const f = d ? clone(d) : { name: '', amount: 0, rate: 0, start: todayStr(), end: '', cap: true };
  openSheet(d ? 'Изменить вклад' : 'Новый вклад', (body, close) => {
    const name = el('input', { maxLength: 60, placeholder: 'Например: вклад в Сбере, накопительный счёт', value: f.name });
    const amount = el('input', { inputMode: 'decimal', placeholder: '0', value: f.amount ? toInput(f.amount) : '' });
    const rate = el('input', { inputMode: 'decimal', placeholder: 'Например: 18', value: f.rate ? String(f.rate / 100).replace('.', ',') : '' });
    const start = el('input', { type: 'date', value: f.start }), end = el('input', { type: 'date', value: f.end });
    const cap = el('input', { type: 'checkbox', checked: f.cap });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const a = parseAmount(amount.value), r = parsePct(rate.value || '0');
      if (!name.value.trim()) { toast('Назовите вклад'); return; }
      if (!a) { toast('Введите сумму вклада'); return; }
      if (r === null) { toast('Ставка — число, например 18'); return; }
      if (end.value && end.value <= (start.value || todayStr())) { toast('Дата окончания должна быть позже начала'); return; }
      const v = { name: name.value.trim(), amount: a, rate: r, start: start.value || todayStr(), end: end.value, cap: cap.checked };
      if (d) Object.assign(d, v); else state.deposits.push(Object.assign({ id: uid() }, v));
      close(); commit();
    } },
    field('Название', name), el('div', { class: 'two' }, field('Сумма, ' + state.settings.currency, amount), field('Ставка, % годовых', rate)),
    el('div', { class: 'two' }, field('Открыт', start), field('Закрывается (необязательно)', end)),
    el('label', { class: 'row', style: 'margin-bottom:12px' }, cap, 'Проценты прибавляются к вкладу каждый месяц'),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      d ? el('button', { class: 'danger', type: 'button', onclick: () => { if (confirm('Удалить вклад «' + d.name + '»?')) { state.deposits = state.deposits.filter(x => x.id !== d.id); close(); commit(); } } }, 'Удалить') : null)));
  });
}
screens.loans = view => {
  view.appendChild(header('Кредиты и вклады'));
  view.appendChild(el('div', { class: 'cardhead' }, el('h2', null, 'Кредиты'), el('button', { class: 'primary small', onclick: () => openLoanForm() }, '＋ Кредит')));
  if (!state.loans.length) view.appendChild(el('div', { class: 'card empty' }, 'Добавьте кредит или ипотеку — увидите, когда он закончится, сколько уйдёт на проценты и что даст досрочное погашение.'));
  state.loans.forEach(l => {
    const plan = l.balance ? loanPlan(l.balance, l.rate, l.payment) : null, paid = l.pays.reduce((s, p) => s + p.amount, 0);
    const extra = el('input', { inputMode: 'decimal', placeholder: 'например 5000', style: 'max-width:150px' }), out = el('div', { class: 'readout' });
    const calc = () => {
      const x = parseAmount(extra.value), p2 = x && loanPlan(l.balance, l.rate, l.payment + x);
      out.textContent = p2 && plan ? 'Закроете на ' + (plan.months - p2.months) + ' мес. раньше и сэкономите на процентах ' + fmt(plan.interest - p2.interest) : '';
    };
    extra.addEventListener('input', calc);
    view.appendChild(el('div', { class: 'card' },
      el('div', { class: 'row' }, el('span', { class: 'ic' }, '🏦'), el('div', { class: 'grow' }, el('b', null, l.name), el('div', { class: 'muted', style: 'font-size:13px' }, pct(l.rate) + ' годовых · платёж ' + fmt(l.payment))),
        el('button', { class: 'ghost', 'aria-label': 'Изменить кредит', onclick: () => openLoanForm(l) }, '✎')),
      l.balance ? [
        el('div', { class: 'kv' }, el('span', null, 'Осталось долга'), el('b', { class: 'num exp' }, fmt(l.balance))),
        plan ? el('div', { class: 'kv' }, el('span', null, 'Платить ещё'), el('b', null, plan.months + ' мес. — до ' + MONTHS_GEN[+addMonths(l.next, plan.months - 1, l.anchor).slice(5, 7) - 1] + ' ' + addMonths(l.next, plan.months - 1, l.anchor).slice(0, 4))) : null,
        plan ? el('div', { class: 'kv' }, el('span', null, 'Ещё уйдёт на проценты'), el('b', { class: 'num' }, fmt(plan.interest))) : el('p', { class: 'exp' }, 'Платёж не покрывает проценты — проверьте данные.'),
        el('div', { class: 'kv' }, el('span', null, 'Следующий платёж'), el('b', { class: l.next < todayStr() ? 'exp' : '' }, dayLabel(l.next))),
        paid ? el('div', { class: 'kv' }, el('span', null, 'Уже внесено'), el('b', { class: 'num' }, fmt(paid))) : null,
        el('div', { class: 'row', style: 'margin-top:10px' },
          el('button', { class: 'primary grow', onclick: () => payLoan(l, Math.min(l.payment, l.balance + Math.round(l.balance * l.rate / 120000)), todayStr()) }, 'Внести платёж'),
          el('button', { class: 'grow', onclick: () => askAmount('Досрочно: ' + l.name, 'Погасить', (v, d) => payLoan(l, Math.min(v, l.balance), d, true), 'Вся сумма пойдёт в уменьшение долга. Осталось ' + fmt(l.balance)) }, 'Досрочно')),
        el('div', { class: 'row', style: 'margin-top:10px' }, el('span', { class: 'muted grow', style: 'font-size:13px' }, 'А если платить в месяц больше на:'), extra), out
      ] : el('p', { class: 'inc' }, '🎉 Кредит погашен. Всего внесено ' + fmt(paid))));
  });
  view.appendChild(el('div', { class: 'cardhead', style: 'margin-top:18px' }, el('h2', null, 'Вклады и накопления'), el('button', { class: 'primary small', onclick: () => openDepositForm() }, '＋ Вклад')));
  if (!state.deposits.length) view.appendChild(el('div', { class: 'card empty' }, 'Добавьте вклад — посчитаю, сколько набежит процентов. Два вклада сразу видно, какой выгоднее.'));
  const t = todayStr(), yearLater = addDays(t, 365);
  state.deposits.slice().sort((a, b) => (depValue(b, b.end || yearLater) - b.amount) / b.amount - (depValue(a, a.end || yearLater) - a.amount) / a.amount).forEach((d, i) => {
    const fin = d.end || yearLater, now = depValue(d, t), at = depValue(d, fin);
    view.appendChild(el('div', { class: 'card' },
      el('div', { class: 'row' }, el('span', { class: 'ic' }, '🐖'), el('div', { class: 'grow' }, el('b', null, d.name + (i === 0 && state.deposits.length > 1 ? ' · выгоднее всех' : '')),
        el('div', { class: 'muted', style: 'font-size:13px' }, pct(d.rate) + ' годовых' + (d.cap ? ', с капитализацией' : '') + ' · с ' + fmtDate(d.start, true))),
        el('button', { class: 'ghost', 'aria-label': 'Изменить вклад', onclick: () => openDepositForm(d) }, '✎')),
      el('div', { class: 'kv' }, el('span', null, 'Вложено'), el('b', { class: 'num' }, fmt(d.amount))),
      el('div', { class: 'kv' }, el('span', null, 'Сейчас с процентами'), el('b', { class: 'num' }, fmt(now))),
      el('div', { class: 'kv' }, el('span', null, d.end ? 'К закрытию ' + fmtDate(d.end, true) : 'Через год'), el('b', { class: 'num inc' }, fmt(at) + ' (+' + fmt(at - d.amount) + ')'))));
  });
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Расчёт приблизительный: банк может считать проценты чуть иначе. Вклады и кредиты учитываются в разделе «Капитал».'));
};

/* ---------- имущество и общий капитал ---------- */
function netWorth() {
  const bal = balances(), t = todayStr();
  const parts = [
    ['👛', 'Счета', state.accounts.reduce((s, a) => s + toBase(bal[a.id], a.id), 0)],
    ['🐖', 'Вклады', state.deposits.reduce((s, d) => s + depValue(d, t), 0)],
    ['🏠', 'Имущество', state.assets.reduce((s, a) => s + a.value, 0)],
    ['🤝', 'Мне должны', state.debts.filter(d => d.dir === 'lent').reduce((s, d) => s + debtLeft(d), 0)],
    ['💸', 'Я должен', -state.debts.filter(d => d.dir === 'owe').reduce((s, d) => s + debtLeft(d), 0)],
    ['🏦', 'Кредиты', -state.loans.reduce((s, l) => s + l.balance, 0)]
  ];
  return { parts, total: parts.reduce((s, p) => s + p[2], 0) };
}
function logWorth() { state.worthLog[todayStr().slice(0, 7)] = netWorth().total; }
function openAssetForm(a) {
  const f = a ? clone(a) : { name: '', icon: '🏠', value: 0 };
  openSheet(a ? 'Изменить' : 'Новое имущество', (body, close) => {
    const name = el('input', { maxLength: 60, placeholder: 'Например: квартира, машина, акции, доллары дома', value: f.name });
    const value = el('input', { inputMode: 'decimal', placeholder: '0', value: f.value ? toInput(f.value) : '' });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const v = parseAmount(value.value);
      if (!name.value.trim()) { toast('Введите название'); return; }
      if (!v) { toast('Укажите, сколько это примерно стоит'); return; }
      if (a) Object.assign(a, { name: name.value.trim(), icon: f.icon, value: v }); else state.assets.push({ id: uid(), name: name.value.trim(), icon: f.icon, value: v });
      close(); commit();
    } }, el('div', { class: 'row' }, iconField(f.icon, v => { f.icon = v; }), el('div', { class: 'grow' }, field('Что это', name))),
    field('Сколько стоит сейчас, ' + state.settings.currency, value),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      a ? el('button', { class: 'danger', type: 'button', onclick: () => { if (confirm('Удалить «' + a.name + '»?')) { state.assets = state.assets.filter(x => x.id !== a.id); close(); commit(); } } }, 'Удалить') : null)));
  });
}
screens.worth = view => {
  view.appendChild(header('Капитал'));
  const nw = netWorth(), max = Math.max.apply(null, nw.parts.map(p => Math.abs(p[2])).concat(1));
  view.appendChild(el('div', { class: 'card hero' }, el('div', { class: 'l' }, 'Всё, что у меня есть, минус долги'), el('div', { class: 'big num' }, fmt(nw.total))));
  const c = el('div', { class: 'card' }, el('h2', null, 'Из чего складывается'));
  nw.parts.forEach(p => { if (p[2]) c.appendChild(el('div', { class: 'bar' }, el('div', { class: 'top' }, el('span', null, p[0] + ' ' + p[1]), el('span', { class: 'num' }, fmt(p[2]))),
    el('div', { class: 'track' }, el('div', { class: 'fill ' + (p[2] < 0 ? 'over' : 'good'), style: 'width:' + Math.abs(p[2]) / max * 100 + '%' })))); });
  view.appendChild(c);
  const keys = Object.keys(state.worthLog).sort().slice(-12);
  if (keys.length > 1) view.appendChild(chartCard('Как менялся капитал', 'Нажмите на месяц', say => [
    lineChart({ title: 'Капитал по месяцам', labels: keys.map(k => SHORT[+k.slice(5, 7) - 1]), series: [{ name: 'Капитал', color: 'var(--s1)', values: keys.map(k => state.worthLog[k]) }],
      say: i => say(MONTHS[+keys[i].slice(5, 7) - 1] + ' ' + keys[i].slice(0, 4) + ': ' + fmt(state.worthLog[keys[i]])) })]));
  else view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'График появится со следующего месяца: приложение запоминает капитал на конец каждого месяца.'));
  const ac = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Имущество и вложения'), el('button', { class: 'small primary', onclick: () => openAssetForm() }, '＋ Добавить')));
  if (!state.assets.length) ac.appendChild(el('div', { class: 'empty' }, 'Квартира, машина, акции, валюта дома — всё, что не лежит на счетах.'));
  state.assets.forEach(a => ac.appendChild(el('button', { class: 'item', onclick: () => openAssetForm(a) }, el('span', { class: 'ic' }, a.icon),
    el('span', { class: 't' }, el('b', null, a.name), el('small', null, 'Нажмите, чтобы обновить стоимость')), el('span', { class: 'a num' }, fmt(a.value)))));
  view.appendChild(ac);
  view.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap' }, el('button', { onclick: () => go('loans') }, '🏦 Кредиты и вклады'), el('button', { onclick: () => go('debts') }, '🤝 Долги'), el('button', { onclick: () => go('accounts') }, '👛 Счета')));
};
