/* ---------- прогноз остатка ---------- */
function forecast(days) {
  const t0 = todayStr(), end = addDays(t0, days), ev = [];
  const add = (date, acc, delta, label) => { if (date <= end && accById(acc)) ev.push({ date: date < t0 ? t0 : date, acc, delta, label }); };
  const each = (start, step, fn) => { let d = start, n = 0; while (d <= end && n++ < 400) { fn(d); const nx = step(d); if (!nx || nx <= d) break; d = nx; } };
  state.plans.forEach(p => each(p.date, d => p.repeat === 'none' ? null : nextDate(d, p.repeat, p.anchor), d => {
    const label = opTitle(p);
    if (p.type === 'income') add(d, p.acc, p.amount, label);
    else if (p.type === 'expense') add(d, p.acc, -p.amount, label);
    else { add(d, p.acc, -p.amount, label); add(d, p.toAcc, p.toAmount || p.amount, label); }
  }));
  state.subs.forEach(s => each(s.next, d => nextDate(d, s.period, s.anchor), d => add(d, s.acc, -s.amount, 'Подписка: ' + s.name)));
  state.loans.forEach(l => {
    let bal = l.balance;
    each(l.next, d => bal > 0 ? nextDate(d, 'month', l.anchor) : null, d => {
      if (bal <= 0) return;
      const i = Math.round(bal * l.rate / 120000), pay = Math.min(l.payment, bal + i);
      bal -= pay - i;
      add(d, l.acc, -pay, 'Кредит: ' + l.name);
    });
  });
  ev.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : b.delta - a.delta);
  const bal = balances(), dates = [], total = [], warn = [], warned = {};
  const okNow = {};
  state.accounts.forEach(a => { okNow[a.id] = a.type !== 'credit' && !a.archived && bal[a.id] >= 0; });
  let k = 0, min = null, minDate = t0;
  for (let i = 0; i <= days; i++) {
    const d = addDays(t0, i);
    while (k < ev.length && ev[k].date === d) {
      const e = ev[k++];
      bal[e.acc] += e.delta;
      if (okNow[e.acc] && bal[e.acc] < 0 && !warned[e.acc]) {
        warned[e.acc] = 1;
        const a = accById(e.acc);
        warn.push('«' + a.name + '» уйдёт в минус ' + dayLabel(d).toLowerCase() + ' — после «' + e.label + '» не хватит ' + fmt(-bal[e.acc], a.cur));
      }
    }
    const t = totalNow(bal);
    dates.push(d); total.push(t);
    if (min === null || t < min) { min = t; minDate = d; }
  }
  return { dates, total, min, minDate, warn, events: ev };
}
let fcDays = 90;
screens.forecast = view => {
  view.appendChild(header('Прогноз'));
  view.appendChild(seg([30, 60, 90, 180].map(n => ({ value: n, label: n + ' дней' })), fcDays, v => { fcDays = v; render(); }));
  const f = forecast(fcDays), last = f.total[f.total.length - 1];
  if (!f.events.length) { view.appendChild(el('div', { class: 'card empty' }, 'Прогноз строится по запланированным операциям, подпискам и платежам по кредитам. Добавьте зарплату и регулярные платежи в «Планы» — и здесь появится график.')); return; }
  f.warn.forEach(w => view.appendChild(el('div', { class: 'banner bad' }, '⚠️ ' + w)));
  view.appendChild(el('div', { class: 'kpis' },
    el('div', { class: 'card kpi' }, el('div', { class: 'muted' }, 'Сейчас'), el('b', { class: 'num' }, fmt(f.total[0]))),
    el('div', { class: 'card kpi' }, el('div', { class: 'muted' }, 'Через ' + fcDays + ' дней'), el('b', { class: 'num' + (last < 0 ? ' exp' : '') }, fmt(last))),
    el('div', { class: 'card kpi' }, el('div', { class: 'muted' }, 'Самая низкая точка'), el('b', { class: 'num' + (f.min < 0 ? ' exp' : '') }, fmt(f.min)), el('small', { class: 'muted' }, fmtDate(f.minDate))),
    el('div', { class: 'card kpi' }, el('div', { class: 'muted' }, 'Изменение'), el('b', { class: 'num ' + (last < f.total[0] ? 'exp' : 'inc') }, (last >= f.total[0] ? '+' : '−') + num(last - f.total[0])))));
  view.appendChild(chartCard('Сколько денег будет на счетах', 'Нажмите на день', say => [
    lineChart({ title: 'Прогноз остатка', labels: f.dates.map(d => +d.slice(8, 10) + '.' + d.slice(5, 7)), step: Math.ceil(fcDays / 6), series: [{ name: 'Все счета', color: 'var(--s1)', values: f.total }],
      say: i => say(fmtDate(f.dates[i]) + ': ' + fmt(f.total[i])) })]));
  const c = el('div', { class: 'card' }, el('h2', null, 'Что учтено'));
  f.events.slice(0, 40).forEach(e => { const a = accById(e.acc); c.appendChild(el('div', { class: 'item' }, el('span', { class: 't' }, el('b', null, e.label), el('small', null, dayLabel(e.date) + ' · ' + a.name)),
    el('span', { class: 'a num ' + (e.delta < 0 ? 'exp' : 'inc') }, (e.delta < 0 ? '−' : '+') + fmt(Math.abs(e.delta), a.cur)))); });
  if (f.events.length > 40) c.appendChild(el('div', { class: 'muted', style: 'padding-top:8px' }, 'и ещё ' + (f.events.length - 40)));
  view.appendChild(c);
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Обычные повседневные траты в прогноз не входят — только то, что запланировано.'));
};

/* ---------- сводка и необычные траты ---------- */
function digest() {
  const t = todayStr(), out = [], exp = state.tx.filter(x => x.type === 'expense');
  const between = (a, b) => exp.filter(x => x.date >= a && x.date <= b), sum = l => l.reduce((s, x) => s + bv(x), 0);
  const w1 = between(addDays(t, -6), t), w0 = between(addDays(t, -13), addDays(t, -7)), s1 = sum(w1), s0 = sum(w0);
  if (s1 || s0) {
    const d = s0 ? Math.round((s1 - s0) / s0 * 100) : null;
    out.push({ icon: d !== null && d > 10 ? '📈' : d !== null && d < -10 ? '📉' : '🧾', text: 'За 7 дней потрачено ' + fmt(s1) + (d === null ? '.' : d === 0 ? ' — столько же, сколько неделей раньше.' : ' — на ' + Math.abs(d) + '% ' + (d > 0 ? 'больше' : 'меньше') + ', чем неделей раньше.') });
  }
  // категория, которая выросла сильнее всего: этот месяц против тех же дней прошлого
  const m = t.slice(0, 7), pm = prevMonth(m), day = t.slice(8), byM = {}, byP = {};
  exp.forEach(x => { if (x.date.slice(0, 7) === m) byM[x.cat] = (byM[x.cat] || 0) + bv(x); else if (x.date.slice(0, 7) === pm && x.date.slice(8) <= day) byP[x.cat] = (byP[x.cat] || 0) + bv(x); });
  let top = null;
  Object.keys(byM).forEach(id => { const d = byM[id] - (byP[id] || 0); if (byP[id] && d > byP[id] * 0.2 && (!top || d > top.d)) top = { id, d }; });
  if (top && catById(top.id)) out.push({ icon: catById(top.id).icon, text: '«' + catById(top.id).name + '»: уже ' + fmt(byM[top.id]) + ' — на ' + fmt(top.d) + ' больше, чем к этому дню месяц назад.' });
  // необычно крупные траты за две недели
  const since = addDays(t, -13);
  exp.filter(x => x.date >= since).forEach(x => {
    const prior = exp.filter(y => y.cat === x.cat && y.id !== x.id && y.date < x.date).map(bv).sort((a, b) => a - b);
    if (prior.length < 4) return;
    const med = prior[Math.floor(prior.length / 2)];
    if (bv(x) > med * 2.5) out.push({ icon: '⚠️', text: 'Необычно крупная трата: «' + opTitle(x) + '» — ' + fmt(bv(x)) + ' (обычно в этой категории около ' + fmt(med) + ').' });
  });
  state.subs.forEach(s => { if (s.prev && s.amount > s.prev && s.changed && daysBetween(s.changed, t) <= 30) out.push({ icon: '🔺', text: 'Подписка «' + s.name + '» подорожала: было ' + fmt(s.prev, accCur(s.acc)) + ', стало ' + fmt(s.amount, accCur(s.acc)) + '.' }); });
  const imp = state.tags.filter(g => /импульс/i.test(g.name)).map(g => g.id);
  const impSum = sum(exp.filter(x => x.date.slice(0, 7) === m && x.tags.some(id => imp.indexOf(id) >= 0)));
  if (impSum) out.push({ icon: '⚡', text: 'Импульсивные покупки в этом месяце: ' + fmt(impSum) + '.' });
  if (state.tx.length >= 5) {
    let free = 0;
    for (let i = 0; i < 7; i++) if (!exp.some(x => x.date === addDays(t, -i))) free++;
    if (free >= 2) out.push({ icon: '🌿', text: 'Дней без трат за неделю: ' + free + '.' });
  }
  return out;
}

/* ---------- калькулятор «что будет, если…» ---------- */
screens.whatif = view => {
  view.appendChild(header('Что будет, если…'));
  const cur = state.settings.currency;
  if (state.goals.length) {
    const sel = selectOf(state.goals.map(g => [g.id, g.icon + ' ' + g.name]), state.goals[0].id, () => calc());
    const inp = el('input', { inputMode: 'decimal', placeholder: 'например 10000', oninput: () => calc() }), out = el('div', { class: 'readout' });
    const calc = () => {
      const g = state.goals.find(x => x.id === sel.value), v = parseAmount(inp.value), left = g.target - goalSaved(g);
      if (left <= 0) { out.textContent = 'Эта цель уже достигнута 🎉'; return; }
      if (!v) { out.textContent = 'Осталось накопить ' + fmt(left) + '.'; return; }
      const n = Math.ceil(left / v), d = addMonths(todayStr(), n, +todayStr().slice(8, 10));
      out.textContent = 'Цель закроется через ' + n + ' мес. — в ' + MONTHS[+d.slice(5, 7) - 1].toLowerCase() + ' ' + d.slice(0, 4) + ' года.';
    };
    view.appendChild(el('div', { class: 'card' }, el('h2', null, '🎯 …откладывать каждый месяц'), field('Цель', sel), field('Сколько в месяц, ' + cur, inp), out));
    calc();
  }
  if (state.subs.length) {
    const picked = {}, out = el('div', { class: 'readout' }, 'Отметьте подписки, от которых готовы отказаться.');
    const calc = () => { const m = state.subs.filter(s => picked[s.id]).reduce((a, s) => a + subMonthly(s), 0); out.textContent = m ? 'Сэкономите ' + fmt(m) + ' в месяц — это ' + fmt(m * 12) + ' в год.' : 'Отметьте подписки, от которых готовы отказаться.'; };
    view.appendChild(el('div', { class: 'card' }, el('h2', null, '🔁 …отказаться от подписок'),
      state.subs.map(s => { const cb = el('input', { type: 'checkbox', onchange: () => { picked[s.id] = cb.checked; calc(); } }); return el('label', { class: 'row', style: 'padding:6px 0' }, cb, el('span', { class: 'grow' }, s.icon + ' ' + s.name), el('span', { class: 'num muted' }, fmt(subMonthly(s)) + '/мес')); }), out));
  }
  const exp = state.cats.filter(c => c.type === 'expense');
  if (exp.length) {
    const now = todayStr().slice(0, 7), months = {}, by = {};
    state.tx.forEach(t => { const m = t.date.slice(0, 7); if (t.type === 'expense' && m < now) { months[m] = 1; (by[t.cat] = by[t.cat] || {})[m] = ((by[t.cat] || {})[m] || 0) + bv(t); } });
    const last3 = Object.keys(months).sort().slice(-3);
    const avg = id => last3.length ? Math.round(last3.reduce((s, m) => s + ((by[id] || {})[m] || 0), 0) / last3.length) : state.tx.filter(t => t.type === 'expense' && t.cat === id && t.date.slice(0, 7) === now).reduce((s, t) => s + bv(t), 0);
    const sel = selectOf(exp.map(c => [c.id, c.icon + ' ' + c.name]), exp.slice().sort((a, b) => avg(b.id) - avg(a.id))[0].id, () => calc());
    const share = selectOf([[10, 'на 10%'], [20, 'на 20%'], [30, 'на 30%'], [50, 'вдвое'], [100, 'совсем не тратить']], 20, () => calc()), out = el('div', { class: 'readout' });
    const calc = () => { const a = avg(sel.value), s = Math.round(a * share.value / 100); out.textContent = a ? 'Сейчас уходит около ' + fmt(a) + ' в месяц. Сэкономите ' + fmt(s) + ' в месяц — ' + fmt(s * 12) + ' в год.' : 'По этой категории пока нет трат.'; };
    view.appendChild(el('div', { class: 'card' }, el('h2', null, '✂️ …тратить меньше'), el('div', { class: 'two' }, field('На что', sel), field('Насколько меньше', share)), out));
    calc();
  }
  const loans = state.loans.filter(l => l.balance > 0);
  if (loans.length) {
    const sel = selectOf(loans.map(l => [l.id, '🏦 ' + l.name]), loans[0].id, () => calc());
    const inp = el('input', { inputMode: 'decimal', placeholder: 'например 5000', oninput: () => calc() }), out = el('div', { class: 'readout' });
    const calc = () => {
      const l = loans.find(x => x.id === sel.value), a = loanPlan(l.balance, l.rate, l.payment), x = parseAmount(inp.value), b = x && loanPlan(l.balance, l.rate, l.payment + x);
      out.textContent = !a ? 'Проверьте данные кредита.' : !b ? 'Сейчас осталось ' + a.months + ' мес. и ' + fmt(a.interest) + ' процентов.' : 'Закроете на ' + (a.months - b.months) + ' мес. раньше и сэкономите ' + fmt(a.interest - b.interest) + ' на процентах.';
    };
    view.appendChild(el('div', { class: 'card' }, el('h2', null, '🏦 …платить по кредиту больше'), field('Кредит', sel), field('На сколько больше в месяц, ' + cur, inp), out));
    calc();
  }
  if (view.children.length < 2) view.appendChild(el('div', { class: 'card empty' }, 'Калькулятор считает по вашим целям, подпискам, тратам и кредитам. Добавьте что-нибудь из этого — и он оживёт.'));
};
