/* ---------- деньги по-новому: чек и квитанция по QR-коду, цена в часах работы, финансовая погода,
   подушка в днях, машина времени, личная инфляция ---------- */

/* ----- кассовый чек: QR-код внизу чека (t=20261204T1530&s=1234.50&fn=…&i=…&fp=…&n=1) ----- */
function parseFiscal(text) {
  const t = String(text || '').trim().replace(/^\?/, '');
  if (!/(^|&)t=\d{8}T\d{4}/i.test(t) || !/(^|&)fn=\d+/i.test(t)) return null;
  const q = {};
  t.split('&').forEach(p => { const i = p.indexOf('='); if (i > 0) q[p.slice(0, i).toLowerCase()] = decodeURIComponent(p.slice(i + 1)); });
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/i.exec(q.t || ''), s = parseFloat(String(q.s || '').replace(',', '.')), n = +q.n || 1;
  if (!m || !(s > 0) || !/^\d{8,20}$/.test(q.fn || '')) return null;
  const date = m[1] + '-' + m[2] + '-' + m[3];
  if (isNaN(parseDate(date)) || date > addDays(todayStr(), 1)) return null;
  const back = n === 2 || n === 3;
  return { kind: 'check', type: back ? 'income' : 'expense', amount: Math.round(s * 100), date, fn: q.fn, chk: q.fn + '-' + (q.i || '') + '-' + (q.fp || ''),
    note: (n === 2 ? 'Возврат по чеку' : 'Чек') + ' от ' + m[3] + '.' + m[2] + '.' + m[1] + ' ' + m[4] + ':' + m[5] + (q.i ? ' · ФД ' + q.i : '') };
}
/* ----- квитанция ЖКХ: платёжный QR-код по ГОСТ Р 56042 (ST00012|Name=…|PersonalAcc=…|Sum=…) ----- */
function parseBill(text) {
  const t = String(text || '').trim(), m = /^ST0001([123])(.)/.exec(t);
  if (!m) return null;
  const f = {};
  t.slice(8).split(m[2]).forEach(p => { const i = p.indexOf('='); if (i > 0) f[p.slice(0, i).trim().toLowerCase()] = p.slice(i + 1).trim(); });
  if (!f.name && !f.personalacc) return null;
  const per = /^\d{6}$/.test(f.paymperiod || '') ? MONTHS[+f.paymperiod.slice(0, 2) - 1] + ' ' + f.paymperiod.slice(2) : (f.paymperiod || '');
  const note = [f.purpose, f.persacc ? 'Лицевой счёт: ' + f.persacc : '', per ? 'Период: ' + per : '', f.name ? 'Получатель: ' + f.name : '',
    f.payeeinn ? 'ИНН ' + f.payeeinn : '', f.bic ? 'БИК ' + f.bic : '', f.personalacc ? 'Счёт ' + f.personalacc : ''].filter(Boolean).join('\n');
  const short = (f.category || f.name || 'Квитанция').replace(/\s+/g, ' ').slice(0, 60);
  return { kind: 'bill', type: 'expense', amount: Math.max(0, Math.round(+f.sum || 0)), date: todayStr(), title: short, note: note.slice(0, 500),
    who: [f.payeeinn || '', f.persacc || f.personalacc || ''].join(':'), chk: 'bill:' + (f.payeeinn || '') + ':' + (f.persacc || f.personalacc || '') + ':' + (f.paymperiod || ''),
    catRe: /жкх|жку|коммун|квартир|жиль|дом/i };
}
const receiptFromText = text => parseFiscal(text) || parseBill(text);
/** Похожая операция в прошлом: тот же магазин (касса) или та же квитанция — откуда взять название, категорию и счёт. */
function receiptMemory(r) {
  const same = r.kind === 'check' ? t => t.chk && t.chk.indexOf(r.fn + '-') === 0 : t => t.chk && t.chk.indexOf('bill:' + r.who + ':') === 0;
  return state.tx.filter(same).sort((a, b) => a.date < b.date ? 1 : -1)[0] || null;
}

/* ----- цена покупки в часах работы ----- */
const workMonthHours = () => (state.settings.workWeek || 40) * 52 / 12;
/** Сколько копеек приносит час работы: по доходу из настроек или по средним доходам за последние месяцы. */
function hourRate() {
  let month = state.settings.salary || 0;
  if (!month) {
    const now = todayStr().slice(0, 7), by = {};
    state.tx.forEach(t => { if (t.type === 'income') { const m = t.date.slice(0, 7); by[m] = (by[m] || 0) + bv(t); } });
    let ms = Object.keys(by).filter(m => m < now).sort().slice(-3);
    if (!ms.length) ms = Object.keys(by);
    if (!ms.length) return 0;
    month = ms.reduce((s, m) => s + by[m], 0) / ms.length;
  }
  return month / workMonthHours();
}
function workText(kop, short) {
  if (state.settings.workHours === false || !(kop > 0)) return '';
  const r = hourRate();
  if (!r) return '';
  const min = kop / r * 60, h = min / 60, mh = workMonthHours();
  const d1 = x => String(Math.round(x * 10) / 10).replace('.', ',');
  let s;
  if (min < 1) s = 'меньше минуты';
  else if (min < 60) s = Math.round(min) + ' мин';
  else if (h < 8) { const hh = Math.floor(h), mm = Math.round(min - hh * 60); s = hh + ' ч' + (mm && hh < 4 ? ' ' + mm + ' мин' : ''); }
  else if (h < mh) { const d = h / 8; s = d1(d) + ' ' + (d % 1 ? 'рабочего дня' : plural(d, 'рабочий день', 'рабочих дня', 'рабочих дней')); }
  else { const m = h / mh; s = d1(m) + ' ' + (m % 1 ? 'месяца' : plural(m, 'месяц', 'месяца', 'месяцев')) + ' работы'; return (short ? '' : '≈ ') + s; }
  return (short ? '' : '≈ ') + s + (short ? '' : ' вашей работы');
}

/* ----- обычные траты в день: без подписок и запланированных платежей ----- */
/** Оценки показываем в целых рублях — копейки в прогнозах только мешают. */
const rub = k => Math.round(k / 100) * 100;
const PLAN_PER_MONTH = { none: 0, week: 52 / 12, month: 1, year: 1 / 12 };
function spendPace() {
  const t0 = todayStr(), first = state.tx.reduce((m, t) => t.date < m ? t.date : m, t0);
  const span = Math.max(14, Math.min(60, daysBetween(first, t0) + 1)), from = addDays(t0, -span);
  const spent = state.tx.filter(t => t.type === 'expense' && t.date > from && t.date <= t0).reduce((s, t) => s + bv(t), 0);
  const recurring = state.subs.reduce((s, x) => s + subMonthly(x), 0) + state.plans.filter(p => p.type === 'expense').reduce((s, p) => s + toBase(p.amount, p.acc) * PLAN_PER_MONTH[p.repeat], 0);
  return Math.max(0, spent / span - recurring / 30.4);
}

/* ----- финансовая погода до конца месяца ----- */
function moneyWeather() {
  if (state.tx.length < 3) return null;
  const t0 = todayStr(), y = +t0.slice(0, 4), m = +t0.slice(5, 7);
  let end = ymd(new Date(y, m, 0)), next = false;
  if (daysBetween(t0, end) < 4) { end = ymd(new Date(y, m + 1, 0)); next = true; }
  const left = Math.max(1, daysBetween(t0, end)), fc = forecast(left), pace = spendPace();
  let out = '';
  for (let i = 1; i <= left; i++) if (fc.total[i] - pace * i < 0) { out = fc.dates[i]; break; }
  const endMoney = Math.round((fc.total[left] - pace * left) / 100) * 100, month = Math.max(1, pace * 30.4);
  // сколько можно тратить в день, чтобы ни в один день до конца срока не уйти в минус (с учётом платежей впереди)
  let free = Infinity;
  for (let i = 1; i <= left; i++) free = Math.min(free, fc.total[i] / i);
  free = Math.max(0, Math.floor(free / 100) * 100);
  const pays = fc.events.filter(e => e.delta < 0 && e.date > t0).reduce((s, e) => s + toBase(-e.delta, e.acc), 0);
  const till = next ? 'к концу ' + MONTHS_GEN[m % 12] : 'к концу месяца';
  let w;
  if (fc.total[0] < 0) w = { icon: '⛈️', name: 'Гроза', cls: 'bad', text: 'Денег на счетах уже меньше нуля: ' + fmt(fc.total[0]) + '.' };
  else if (out && daysBetween(t0, out) <= 7) w = { icon: '⛈️', name: 'Гроза', cls: 'bad', text: 'При обычных тратах деньги закончатся уже ' + dayLabel(out).toLowerCase() + '.' };
  else if (out) w = { icon: '🌧️', name: 'Дождь', cls: 'bad', text: 'При обычных тратах деньги закончатся к ' + +out.slice(8, 10) + '-му.' };
  else if (endMoney < month * 0.15) w = { icon: '☁️', name: 'Пасмурно', cls: 'mid', text: 'Впритык: ' + till + ' останется около ' + fmt(endMoney) + '.' };
  else if (endMoney < month * 0.5) w = { icon: '🌤️', name: 'Переменная облачность', cls: 'mid', text: till[0].toUpperCase() + till.slice(1) + ' останется около ' + fmt(endMoney) + ' — крупные покупки лучше отложить.' };
  else w = { icon: '☀️', name: 'Ясно', cls: 'good', text: 'Всё по плану: ' + till + ' останется около ' + fmt(endMoney) + '.' };
  return Object.assign(w, { free, pays, pace: Math.round(pace / 100) * 100, end, left, endMoney, upto: next ? 'до конца ' + MONTHS_GEN[m % 12] : 'до конца месяца' });
}

/* ----- подушка безопасности в днях ----- */
function cushion() {
  const t0 = todayStr(), bal = balances(), first = state.tx.reduce((m, t) => t.date < m ? t.date : m, t0);
  const span = Math.max(14, Math.min(90, daysBetween(first, t0) + 1)), from = addDays(t0, -span);
  const spent = state.tx.filter(t => t.type === 'expense' && t.date > from && t.date <= t0).reduce((s, t) => s + bv(t), 0);
  if (!spent) return null;
  const liquid = state.accounts.filter(a => !a.archived && a.type !== 'credit').reduce((s, a) => s + Math.max(0, toBase(bal[a.id], a.id)), 0)
    + state.deposits.reduce((s, d) => s + depValue(d, t0), 0);
  const daily = spent / span;
  return { days: Math.floor(liquid / daily), liquid, daily: rub(daily) };
}

homeBlocks.weather = view => {
  const w = moneyWeather();
  if (!w) return;
  view.appendChild(el('button', { class: 'card weather ' + w.cls, onclick: () => go('forecast') },
    el('div', { class: 'wicon', 'aria-hidden': 'true' }, w.icon),
    el('div', { class: 'grow' }, el('small', { class: 'muted' }, 'Финансовая погода'), el('b', null, w.name), el('div', null, w.text),
      el('small', { class: 'muted' }, (w.cls === 'good' ? 'Обычно уходит ≈ ' + fmt(w.pace) + ' в день'
        : w.free ? 'Чтобы дотянуть ' + w.upto + ', тратьте не больше ≈ ' + fmt(w.free) + ' в день' : 'Свободных денег ' + w.upto + ' нет — только самое необходимое') + (w.pays ? ' · впереди платежей на ' + fmt(w.pays) : '')))));
};
homeBlocks.cushion = view => {
  const c = cushion();
  if (!c) return;
  const cls = c.days < 30 ? 'bad' : c.days < 90 ? 'mid' : 'good', d = Math.min(c.days, 999);
  const need = rub(Math.max(0, c.daily * 90 - c.liquid));
  view.appendChild(el('div', { class: 'card cushion ' + cls },
    el('div', { class: 'cardhead' }, el('h2', null, '🛟 Подушка безопасности'), el('b', { class: 'big num' }, (c.days > 999 ? '999+' : d) + ' ' + plural(d, 'день', 'дня', 'дней'))),
    el('div', { class: 'track' }, el('div', { class: 'fill', style: 'width:' + Math.min(100, c.days / 180 * 100) + '%' })),
    el('div', { class: 'cmarks muted' }, el('span', null, '0'), el('span', null, '3 мес.'), el('span', null, '6 мес.')),
    el('p', { class: 'muted', style: 'margin:6px 0 0' }, 'Столько вы продержитесь без дохода, если тратить как обычно — около ' + fmt(c.daily) + ' в день.'
      + (need ? ' Советуют запас на 3–6 месяцев: до трёх не хватает ' + fmt(need) + '.' : c.days >= 180 ? ' Больше полугода — отличный запас!' : ' Три месяца уже есть — хорошо.'))));
};

/* ----- машина времени: если бы траты шли на вклад ----- */
let tmCat = '', tmAll = true;
function grow(amount, from, to, rate) { return amount * Math.pow(1 + rate / 1200, Math.max(0, daysBetween(from, to)) / 30.4375); }
screens.timemachine = view => {
  view.appendChild(header('🕰️ Машина времени'));
  const cats = state.cats.filter(c => c.type === 'expense'), t0 = todayStr(), yearAgo = addDays(t0, -365);
  const cnt = {};
  state.tx.forEach(t => { if (t.type === 'expense') cnt[t.cat] = (cnt[t.cat] || 0) + 1; });
  const used = cats.filter(c => cnt[c.id]);
  if (!used.length) { view.appendChild(el('div', { class: 'card empty' }, 'Когда появятся расходы, здесь можно будет посмотреть, сколько было бы денег, если бы они шли на вклад.')); return; }
  if (!used.some(c => c.id === tmCat)) tmCat = used.slice().sort((a, b) => cnt[b.id] - cnt[a.id])[0].id;
  const rate = state.settings.tmRate || 16;
  const rateIn = el('input', { inputMode: 'decimal', value: String(rate).replace('.', ','), style: 'max-width:90px', onchange: () => {
    const v = parseFloat(rateIn.value.replace(',', '.'));
    if (v > 0 && v <= 100) { state.settings.tmRate = Math.round(v * 10) / 10; save(); render(); } else rateIn.value = String(rate).replace('.', ',');
  } });
  view.appendChild(el('div', { class: 'card' },
    el('p', { class: 'muted', style: 'margin-top:0' }, 'Что было бы, если бы каждый раз, когда вы тратили деньги на это, они ложились на вклад.'),
    field('На что тратили', selectOf(used.map(c => [c.id, c.icon + ' ' + c.name + ' · ' + cnt[c.id]]), tmCat, v => { tmCat = v; render(); }, 'На что тратили')),
    seg([{ value: 'all', label: 'За всё время' }, { value: 'year', label: 'За год' }], tmAll ? 'all' : 'year', v => { tmAll = v === 'all'; render(); }),
    el('label', { class: 'row', style: 'gap:8px;margin-top:10px' }, 'Вклад под', rateIn, '% годовых')));
  const list = state.tx.filter(t => t.type === 'expense' && t.cat === tmCat && t.date <= t0 && (tmAll || t.date > yearAgo)).sort((a, b) => a.date < b.date ? -1 : 1);
  const c = catById(tmCat);
  if (!list.length) { view.appendChild(el('div', { class: 'card empty' }, 'За этот год трат на «' + c.name + '» не было.')); return; }
  const spent = list.reduce((s, t) => s + bv(t), 0), alt = rub(list.reduce((s, t) => s + grow(bv(t), t.date, t0, rate), 0));
  const months = Math.max(1, Math.min(6, Math.ceil(daysBetween(list[0].date, t0) / 30.4)));
  const per = rub(state.tx.filter(t => t.type === 'expense' && t.cat === tmCat && t.date > addDays(t0, -months * 30.4)).reduce((s, t) => s + bv(t), 0) / months);
  const i = rate / 1200, fv = n => rub(per * (Math.pow(1 + i, n) - 1) / i);
  const wt = workText(spent);
  view.appendChild(el('div', { class: 'card tmcard' },
    el('div', { class: 'muted' }, (tmAll ? 'За всё время' : 'За год') + ' на ' + c.icon + ' ' + c.name + ' ушло'),
    el('div', { class: 'big num' }, fmt(spent)), el('small', { class: 'muted' }, list.length + ' ' + plural(list.length, 'трата', 'траты', 'трат') + (wt ? ' · это ' + wt.replace(/^≈ /, '≈ ') : '')),
    el('div', { class: 'tmarrow', 'aria-hidden': 'true' }, '⇣'),
    el('div', { class: 'muted' }, 'А если бы эти деньги каждый раз шли на вклад под ' + String(rate).replace('.', ',') + '%, сейчас там было бы'),
    el('div', { class: 'big num inc' }, fmt(alt)), el('small', { class: 'muted' }, alt > spent ? 'примерно на ' + fmt(rub(alt - spent)) + ' больше, чем потрачено' : '')));
  // график: потрачено и сколько было бы на вкладе на конец каждого месяца
  const ms = [];
  let mm = list[0].date.slice(0, 7);
  while (mm <= t0.slice(0, 7) && ms.length < 60) { ms.push(mm); mm = addMonths(mm + '-01', 1, 1).slice(0, 7); }
  if (ms.length > 1) {
    const ends = ms.map((x, k) => k === ms.length - 1 ? t0 : ymd(new Date(+x.slice(0, 4), +x.slice(5, 7), 0)));
    const sSpent = ends.map(e => list.filter(t => t.date <= e).reduce((s, t) => s + bv(t), 0));
    const sAlt = ends.map(e => Math.round(list.filter(t => t.date <= e).reduce((s, t) => s + grow(bv(t), t.date, e, rate), 0)));
    const labels = ms.map(x => SHORT[+x.slice(5, 7) - 1]);
    const ser = [{ name: 'Потрачено', color: 'var(--exp)', values: sSpent }, { name: 'Было бы на вкладе', color: 'var(--inc)', values: sAlt }];
    view.appendChild(chartCard('Как росло бы на вкладе', 'Нажмите на месяц', say => [
      lineChart({ title: 'Потрачено и на вкладе', labels, step: Math.max(1, Math.ceil(ms.length / 8)), series: ser,
        say: k => say(MONTHS[+ms[k].slice(5, 7) - 1] + ' ' + ms[k].slice(0, 4) + ': потрачено ' + fmt(sSpent[k]) + ', на вкладе было бы ' + fmt(sAlt[k])) }), legend(ser)]));
  }
  if (per > 0) view.appendChild(el('div', { class: 'card' }, el('h2', null, '🔮 А если с сегодняшнего дня'),
    el('p', null, 'Вы тратите на «' + c.name + '» около ' + fmt(per) + ' в месяц. Если откладывать эти деньги на вклад под ' + String(rate).replace('.', ',') + '%:'),
    el('div', { class: 'kpis' }, [1, 3, 5, 10].map(n => el('div', { class: 'card kpi' }, el('div', { class: 'muted' }, 'Через ' + n + ' ' + plural(n, 'год', 'года', 'лет')), el('b', { class: 'num inc' }, fmt(fv(n * 12))))))));
};

/* ----- личная инфляция: как дорожают именно ваши привычные покупки ----- */
const median = a => { const s = a.slice().sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
function personalInflation() {
  const t0 = todayStr(), groups = {};
  state.tx.forEach(t => {
    if (t.type !== 'expense' || !t.title || t.date > t0) return;
    const k = t.title.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
    (groups[k] = groups[k] || { name: t.title, cat: t.cat, list: [] }).list.push(t);
  });
  const items = [];
  Object.keys(groups).forEach(k => {
    const g = groups[k], l = g.list.sort((a, b) => a.date < b.date ? -1 : 1);
    if (l.length < 4) return;
    const n = Math.min(3, l.length >> 1), early = l.slice(0, n), late = l.slice(-n);
    const gap = daysBetween(early[early.length >> 1].date, late[late.length >> 1].date);
    if (gap < 60) return;
    const a = median(early.map(bv)), b = median(late.map(bv));
    const spread = x => { const v = x.map(bv), m = median(v); return m ? Math.max.apply(null, v.map(y => Math.abs(y - m) / m)) : 1; };
    if (spread(early) > 0.35 || spread(late) > 0.35 || !a) return; // суммы скачут — это не одна и та же покупка (например, магазин)
    const yearly = Math.pow(b / a, 365 / gap) - 1;
    const weight = l.filter(t => t.date > addDays(t0, -365)).reduce((s, t) => s + bv(t), 0) || bv(l[l.length - 1]);
    items.push({ name: g.name, cat: g.cat, from: a, to: b, gap, change: b / a - 1, yearly: Math.max(-0.9, Math.min(5, yearly)), weight, n: l.length });
  });
  const w = items.reduce((s, x) => s + x.weight, 0);
  const prices = w ? items.reduce((s, x) => s + x.yearly * x.weight, 0) / w : null;
  // стоимость жизни: средние траты в месяц за последние 3 полных месяца против тех же месяцев год назад
  const by = {};
  state.tx.forEach(t => { if (t.type === 'expense') { const m = t.date.slice(0, 7); by[m] = (by[m] || 0) + bv(t); } });
  const now = t0.slice(0, 7), last3 = [], ago3 = [];
  let mm = prevMonth(now);
  for (let k = 0; k < 3; k++) { last3.push(mm); let a = mm; for (let j = 0; j < 12; j++) a = prevMonth(a); ago3.push(a); mm = prevMonth(mm); }
  const avg = ms => ms.reduce((s, x) => s + (by[x] || 0), 0) / ms.length;
  const life = ago3.every(x => by[x]) && last3.every(x => by[x]) ? { was: rub(avg(ago3)), now: rub(avg(last3)) } : null;
  return { prices, items: items.sort((a, b) => b.yearly - a.yearly), life };
}
screens.inflation = view => {
  view.appendChild(header('📈 Личная инфляция'));
  const r = personalInflation(), pct = x => (x > 0 ? '+' : x < 0 ? '−' : '') + String(Math.abs(Math.round(x * 1000) / 10)).replace('.', ',') + '%';
  if (r.prices === null && !r.life) {
    view.appendChild(el('div', { class: 'card empty' }, 'Пока мало данных. Нужны покупки, которые повторяются под одним названием (кофе, обед, проезд, бензин) хотя бы два месяца — тогда станет видно, как дорожают именно ваши привычки. А через год истории — и вся жизнь целиком.'));
    return;
  }
  if (r.prices !== null) view.appendChild(el('div', { class: 'card hero infl' },
    el('div', { class: 'l' }, 'Ваши привычные покупки дорожают на'), el('div', { class: 'big num' }, pct(r.prices) + ' в год'),
    el('div', { class: 'sub' }, el('div', null, el('span', { class: 'l' }, 'Посчитано по ' + r.items.length + ' ' + plural(r.items.length, 'покупке', 'покупкам', 'покупкам') + ', которые вы делаете регулярно')))));
  if (r.life) {
    const ch = r.life.was ? r.life.now / r.life.was - 1 : 0;
    view.appendChild(el('div', { class: 'card' }, el('h2', null, '🏠 Сколько стоит ваша жизнь'),
      el('p', null, 'В среднем в месяц за последние 3 месяца — ' + fmt(r.life.now) + ', год назад в те же месяцы — ' + fmt(r.life.was) + '.'),
      el('b', { class: 'num ' + (ch > 0 ? 'exp' : 'inc') }, (ch >= 0 ? 'Дороже на ' : 'Дешевле на ') + pct(Math.abs(ch)).replace(/^[+−]/, '')),
      el('p', { class: 'muted', style: 'margin-bottom:0' }, 'Сюда входят и цены, и то, что вы стали покупать больше или меньше.')));
  }
  const row = x => { const c = catById(x.cat); return el('div', { class: 'item' }, el('span', { class: 'ic' }, c ? c.icon : '🛒'),
    el('span', { class: 't' }, el('b', null, x.name), el('small', null, fmt(x.from < 100000 ? Math.round(x.from) : rub(x.from)) + ' → ' + fmt(x.to < 100000 ? Math.round(x.to) : rub(x.to)) + ' · покупок: ' + x.n)),
    el('span', { class: 'a num ' + (x.yearly > 0.005 ? 'exp' : x.yearly < -0.005 ? 'inc' : 'muted') }, pct(x.yearly), el('small', null, 'в год'))); };
  const up = r.items.filter(x => x.yearly > 0.005), down = r.items.filter(x => x.yearly < -0.005);
  if (up.length) view.appendChild(el('div', { class: 'card' }, el('h2', null, '🔺 Дорожает'), up.slice(0, 10).map(row)));
  if (down.length) view.appendChild(el('div', { class: 'card' }, el('h2', null, '🔻 Дешевеет'), down.slice(-10).reverse().map(row)));
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Как считается: для каждой покупки с одним и тем же названием сравниваются обычные суммы в начале и в конце, разница пересчитывается на год. Покупки, где сумма каждый раз сильно разная (например, «Пятёрочка»), не учитываются — это не одна и та же вещь.'));
};

/** Настройки «цены в часах работы». */
function workCard() {
  const st = state.settings, r = hourRate();
  const on = el('input', { type: 'checkbox', checked: st.workHours !== false, onchange: () => { st.workHours = on.checked ? undefined : false; if (on.checked) delete st.workHours; commit(); } });
  const week = el('input', { inputMode: 'numeric', value: String(st.workWeek || 40), style: 'max-width:90px', onchange: () => {
    const v = Math.round(+week.value); if (v >= 1 && v <= 100) { st.workWeek = v; commit(); } else week.value = String(st.workWeek || 40);
  } });
  const sal = el('input', { inputMode: 'decimal', value: st.salary ? toInput(st.salary) : '', placeholder: 'посчитаю по вашим доходам', onchange: () => {
    const v = parseAmount(sal.value); if (v > 0) st.salary = v; else delete st.salary; commit();
  } });
  return el('div', { class: 'card' }, el('h2', null, '⏳ Цена в часах работы'),
    el('label', { class: 'row', style: 'margin-bottom:10px' }, on, 'Показывать, сколько часов работы стоит покупка'),
    el('div', { class: 'two' }, field('Часов работы в неделю', week), field('Доход в месяц, ' + st.currency, sal)),
    el('p', { class: 'muted', style: 'font-size:13px;margin-bottom:0' }, r ? 'Сейчас час вашей работы ≈ ' + fmt(Math.round(r / 100) * 100) + (st.salary ? '' : ' — по средним доходам за последние месяцы') + '.' : 'Запишите доходы или укажите доход в месяц — тогда приложение покажет цену покупок в часах работы.'));
}
