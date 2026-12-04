/* ---------- раздел счёта с друзьями ---------- */
let splitOpen = '';
function splitResult(sp) {
  const net = sp.people.map(() => 0);
  sp.items.forEach(i => {
    net[i.payer] += i.amount;
    const share = Math.floor(i.amount / i.who.length);
    i.who.forEach((k, n) => { net[k] -= share + (n < i.amount - share * i.who.length ? 1 : 0); });
  });
  const left = net.slice(), pays = [];
  for (let guard = 0; guard < 400; guard++) {
    let d = -1, c = -1;
    left.forEach((v, k) => { if (v < 0 && (d < 0 || v < left[d])) d = k; if (v > 0 && (c < 0 || v > left[c])) c = k; });
    if (d < 0 || c < 0) break;
    const x = Math.min(-left[d], left[c]);
    left[d] += x; left[c] -= x;
    pays.push({ from: d, to: c, amount: x });
  }
  return { net, pays, total: sp.items.reduce((s, i) => s + i.amount, 0) };
}
function openSplitForm() {
  openSheet('Новое событие', (body, close) => {
    const name = el('input', { maxLength: 60, placeholder: 'Например: поездка на дачу, ужин, подарок' });
    const people = el('textarea', { placeholder: 'Имена через запятую или с новой строки. Себя тоже впишите.', value: 'Я, ' });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const list = people.value.split(/[,\n]/).map(x => x.trim().slice(0, 30)).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 20);
      if (!name.value.trim()) { toast('Назовите событие'); return; }
      if (list.length < 2) { toast('Нужно хотя бы два участника'); return; }
      const sp = { id: uid(), name: name.value.trim(), people: list, items: [] };
      state.splits.push(sp); splitOpen = sp.id;
      close(); save(); go('split');
    } }, field('Что делим', name), field('Кто участвует', people), el('button', { class: 'primary', style: 'width:100%' }, 'Создать')));
  });
}
function openSplitItem(sp, item) {
  const f = item ? clone(item) : { title: '', amount: 0, payer: 0, who: sp.people.map((p, i) => i) };
  openSheet(item ? 'Изменить трату' : 'Новая трата', (body, close) => {
    const title = el('input', { maxLength: 60, placeholder: 'Например: продукты, бензин, билеты', value: f.title });
    const amount = el('input', { class: 'amount', inputMode: 'decimal', placeholder: '0 ' + state.settings.currency, value: f.amount ? toInput(f.amount) : '' });
    const chips = el('div', { class: 'chips' });
    sp.people.forEach((p, i) => chips.appendChild(el('button', { type: 'button', class: 'chip' + (f.who.indexOf(i) >= 0 ? ' on' : ''), onclick: e => {
      const k = f.who.indexOf(i);
      if (k >= 0) f.who.splice(k, 1); else f.who.push(i);
      e.currentTarget.classList.toggle('on', k < 0);
    } }, p)));
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const a = parseAmount(amount.value);
      if (!a) { toast('Введите сумму больше нуля'); return; }
      if (!f.who.length) { toast('Отметьте, на кого делить'); return; }
      const r = { title: title.value.trim() || 'Трата', amount: a, payer: +f.payer, who: f.who.slice().sort((x, y) => x - y) };
      if (item) Object.assign(item, r); else sp.items.push(Object.assign({ id: uid() }, r));
      close(); commit();
    } }, el('label', { class: 'f' }, amount), field('За что', title),
    field('Кто заплатил', selectOf(sp.people.map((p, i) => [i, p]), f.payer, v => { f.payer = +v; })),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'На кого делим'), chips),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      item ? el('button', { class: 'danger', type: 'button', onclick: () => { sp.items = sp.items.filter(x => x.id !== item.id); close(); commit(); } }, 'Удалить') : null)));
    if (!item) setTimeout(() => amount.focus(), 50);
  });
}
screens.splits = view => {
  view.appendChild(header('Раздел счёта', el('button', { class: 'primary small', onclick: openSplitForm }, '＋ Событие')));
  if (!state.splits.length) { view.appendChild(el('div', { class: 'card empty' }, 'Поездка, ужин или общий подарок: запишите, кто за что платил, — и приложение посчитает, кто кому сколько должен.')); return; }
  const c = el('div', { class: 'card' });
  state.splits.slice().reverse().forEach(sp => { const r = splitResult(sp); c.appendChild(el('button', { class: 'item', onclick: () => { splitOpen = sp.id; go('split'); } }, el('span', { class: 'ic' }, '🍕'),
    el('span', { class: 't' }, el('b', null, sp.name), el('small', null, sp.people.join(', '))), el('span', { class: 'a num' }, fmt(r.total), el('small', null, r.pays.length ? 'переводов: ' + r.pays.length : 'все в расчёте')))); });
  view.appendChild(c);
};
screens.split = view => {
  const sp = state.splits.find(x => x.id === splitOpen);
  if (!sp) { navStack.pop(); render(); return; }
  view.appendChild(header(sp.name, el('button', { class: 'primary small', onclick: () => openSplitItem(sp) }, '＋ Трата')));
  const r = splitResult(sp);
  const res = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Кто кому должен'), el('span', { class: 'muted num' }, 'всего ' + fmt(r.total))));
  if (!sp.items.length) res.appendChild(el('div', { class: 'empty' }, 'Добавьте первую трату'));
  else if (!r.pays.length) res.appendChild(el('div', { class: 'empty' }, 'Все в расчёте 🎉'));
  r.pays.forEach(p => res.appendChild(el('div', { class: 'item' }, el('span', { class: 't' }, el('b', null, sp.people[p.from] + ' → ' + sp.people[p.to])), el('span', { class: 'a num' }, fmt(p.amount)))));
  if (r.pays.length) res.appendChild(el('button', { class: 'small', style: 'margin-top:8px', onclick: () => copyText(sp.name + ':\n' + r.pays.map(p => sp.people[p.from] + ' → ' + sp.people[p.to] + ': ' + fmt(p.amount)).join('\n'), 'Расчёт') }, '📋 Скопировать, чтобы отправить'));
  view.appendChild(res);
  const bal = el('div', { class: 'card' }, el('h2', null, 'Баланс участников'));
  sp.people.forEach((p, i) => bal.appendChild(el('div', { class: 'kv' }, el('span', null, p), el('b', { class: 'num ' + (r.net[i] < 0 ? 'exp' : r.net[i] > 0 ? 'inc' : '') }, r.net[i] > 0 ? 'ему должны ' + fmt(r.net[i]) : r.net[i] < 0 ? 'должен ' + fmt(-r.net[i]) : 'в расчёте'))));
  view.appendChild(bal);
  if (sp.items.length) {
    const c = el('div', { class: 'card' }, el('h2', null, 'Траты'));
    sp.items.forEach(i => c.appendChild(el('button', { class: 'item', onclick: () => openSplitItem(sp, i) }, el('span', { class: 't' }, el('b', null, i.title),
      el('small', null, 'Платил: ' + sp.people[i.payer] + ' · делим на ' + (i.who.length === sp.people.length ? 'всех' : i.who.map(k => sp.people[k]).join(', ')))), el('span', { class: 'a num' }, fmt(i.amount)))));
    view.appendChild(c);
  }
  view.appendChild(el('button', { class: 'danger', onclick: () => { if (confirm('Удалить событие «' + sp.name + '»?')) { state.splits = state.splits.filter(x => x.id !== sp.id); navStack.pop(); commit(); } } }, 'Удалить событие'));
};

/* ---------- челленджи ---------- */
function chalStatus(c) {
  const end = addDays(c.start, c.days - 1), t = todayStr();
  const spent = state.tx.reduce((s, x) => x.type === 'expense' && (!c.cat || x.cat === c.cat) && x.date >= c.start && x.date <= end ? s + bv(x) : s, 0);
  const lost = c.kind === 'no' ? spent > 0 : spent > c.limit;
  return { spent, end, state: lost ? 'lost' : t > end ? 'won' : 'active', left: Math.max(0, daysBetween(t, end) + 1), passed: Math.min(c.days, Math.max(0, daysBetween(c.start, t) + (t > end ? 0 : 1))) };
}
function openChallengeForm() {
  const exp = state.cats.filter(c => c.type === 'expense');
  const f = { kind: 'no', cat: exp[0].id, days: 7 };
  openSheet('Новый челлендж', (body, close) => {
    const limit = el('input', { inputMode: 'decimal', placeholder: '0' }), lf = field('Не больше, ' + state.settings.currency, limit);
    lf.hidden = true;
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const lim = f.kind === 'max' ? parseAmount(limit.value) : 0;
      if (f.kind === 'max' && !lim) { toast('Укажите, сколько можно потратить'); return; }
      const c = catById(f.cat), what = c ? c.name : 'всё';
      const name = f.kind === 'no' ? f.days + ' дн. без трат: ' + what : f.days + ' дн.: ' + what + ' не больше ' + fmt(lim);
      state.challenges.push({ id: uid(), name, kind: f.kind, cat: f.cat, limit: lim, days: f.days, start: todayStr() });
      close(); commit(); toast('Челлендж начат. Удачи!');
    } },
    seg([{ value: 'no', label: 'Совсем не тратить' }, { value: 'max', label: 'Уложиться в сумму' }], f.kind, v => { f.kind = v; lf.hidden = v !== 'max'; }),
    field('На что', selectOf([['', '🌐 На всё']].concat(exp.map(c => [c.id, c.icon + ' ' + c.name])), f.cat, v => { f.cat = v; })), lf,
    field('Сколько держаться', selectOf([[3, '3 дня'], [7, 'Неделю'], [14, 'Две недели'], [30, 'Месяц']], f.days, v => { f.days = +v; })),
    el('button', { class: 'primary', style: 'width:100%' }, 'Начать сегодня')));
  });
}
function challengesCard() {
  const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, '💪 Челленджи'), el('button', { class: 'small primary', onclick: openChallengeForm }, '＋ Челлендж')));
  if (!state.challenges.length) c.appendChild(el('div', { class: 'empty' }, 'Бросьте себе вызов: «неделя без кафе», «месяц без такси», «на развлечения не больше 3000».'));
  state.challenges.slice().reverse().forEach(ch => {
    const s = chalStatus(ch), label = s.state === 'won' ? '🏆 Выигран' : s.state === 'lost' ? '💥 Сорвался' : 'Осталось дней: ' + s.left;
    c.appendChild(el('div', { style: 'padding:8px 0;border-bottom:1px solid var(--line)' },
      el('div', { class: 'row' }, el('div', { class: 'grow' }, el('b', null, ch.name), el('div', { class: 'muted', style: 'font-size:13px' }, label + (ch.kind === 'max' ? ' · потрачено ' + fmt(s.spent) + ' из ' + fmt(ch.limit) : s.spent ? ' · потрачено ' + fmt(s.spent) : ''))),
        el('button', { class: 'ghost small', 'aria-label': 'Удалить челлендж', onclick: () => { if (confirm('Удалить челлендж?')) { state.challenges = state.challenges.filter(x => x.id !== ch.id); commit(); } } }, '✕')),
      el('div', { class: 'track' }, el('div', { class: 'fill ' + (s.state === 'lost' ? 'over' : 'good'), style: 'width:' + s.passed / ch.days * 100 + '%' }))));
  });
  return c;
}

/* ---------- профили ---------- */
function profileTotal(id) {
  if (id === PID) return { text: fmt(totalNow(balances())), cur: state.settings.currency, value: totalNow(balances()) };
  const k = keysOf(id);
  try {
    if (localStorage.getItem(k.enc)) return { text: '🔒 под паролем' };
    const raw = localStorage.getItem(k.key);
    if (!raw) return { text: 'пусто' };
    const st = normalize(JSON.parse(raw)), b = {};
    st.accounts.forEach(a => { b[a.id] = a.initial; });
    st.tx.forEach(t => { if (t.type === 'income') b[t.acc] += t.amount; else if (t.type === 'expense') b[t.acc] -= t.amount; else { b[t.acc] -= t.amount; b[t.toAcc] += t.toAmount || t.amount; } });
    const total = st.accounts.filter(a => !a.archived).reduce((s, a) => s + Math.round(b[a.id] * (a.cur ? st.settings.rates[a.cur] || 1 : 1)), 0);
    const keep = state.settings; // формат чисел — текущий, валюта — того профиля
    return { text: fmt(total, st.settings.currency), cur: st.settings.currency, value: total, keep };
  } catch (e) { return { text: '—' }; }
}
function switchProfile(id) { profs.cur = id; saveProfiles(); saveChain.then(() => location.reload()); }
function openProfileForm() {
  const f = { icon: '👨‍👩‍👧', kid: false };
  openSheet('Новый профиль', (body, close) => {
    const name = el('input', { maxLength: 30, placeholder: 'Например: семейный, подработка, Маша' });
    const kid = el('input', { type: 'checkbox', onchange: () => { f.kid = kid.checked; } });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      if (!name.value.trim()) { toast('Назовите профиль'); return; }
      const id = uid().replace(/[^a-z0-9]/g, '').slice(-10);
      profs.list.push({ id, name: name.value.trim(), icon: f.icon, kid: f.kid });
      if (f.kid) { // детский профиль: копилка, простые категории, яркая тема
        const d = defaults(), c = (n, i, t) => ({ id: uid(), name: n, icon: i, type: t, limit: 0 });
        d.settings.theme = 'kids';
        d.accounts = [{ id: uid(), name: 'Копилка', icon: '🐖', type: 'cash', initial: 0, archived: false, cur: '' }];
        d.cats = [c('Сладости', '🍭', 'expense'), c('Игрушки', '🧸', 'expense'), c('Игры', '🎮', 'expense'), c('Подарки', '🎁', 'expense'), c('Другое', '📦', 'expense'),
          c('Карманные', '💰', 'income'), c('Подарили', '🎁', 'income'), c('Заработал', '🛠️', 'income')];
        d.tags = [];
        try { localStorage.setItem(keysOf(id).key, JSON.stringify(d)); } catch (e2) { /* создастся пустой */ }
      }
      close(); switchProfile(id);
    } }, el('div', { class: 'row' }, iconField(f.icon, v => { f.icon = v; }), el('div', { class: 'grow' }, field('Название', name))),
    el('label', { class: 'row', style: 'margin-bottom:12px' }, kid, 'Детский профиль: копилка, цели и награды, без сложных разделов'),
    el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, 'У каждого профиля свои счета, операции, настройки и свой пароль.'),
    el('button', { class: 'primary', style: 'width:100%' }, 'Создать и перейти')));
  });
}
screens.profiles = view => {
  view.appendChild(header('Профили', el('button', { class: 'primary small', onclick: openProfileForm }, '＋ Профиль')));
  const c = el('div', { class: 'card' }), totals = profs.list.map(p => profileTotal(p.id));
  profs.list.forEach((p, i) => c.appendChild(el('div', { class: 'item' }, el('span', { class: 'ic' }, p.icon),
    el('button', { class: 't ghost', style: 'padding:0;text-align:left;color:inherit', onclick: () => { if (p.id !== PID) switchProfile(p.id); } },
      el('b', null, p.name + (p.id === PID ? ' · сейчас открыт' : '')), el('small', null, (p.kid ? 'Детский · ' : '') + totals[i].text)),
    p.id !== PID ? el('button', { class: 'small', onclick: () => switchProfile(p.id) }, 'Открыть') : null,
    p.id && p.id !== PID ? el('button', { class: 'small ghost', 'aria-label': 'Удалить профиль', onclick: () => {
      if (!confirm('Удалить профиль «' + p.name + '» со всеми его данными? Отменить будет нельзя.')) return;
      const k = keysOf(p.id);
      [k.key, k.enc, k.draft, k.sync, k.draft + '~d', k.sync + '~d', k.sync + '-m', k.sync + '~d-m', 'my-safe-ice:' + p.id].forEach(x => localStorage.removeItem(x));
      try { indexedDB.deleteDatabase(k.db); indexedDB.deleteDatabase(k.kv); indexedDB.deleteDatabase(k.db + '~d'); indexedDB.deleteDatabase(k.kv + '~d'); } catch (e) { /* не страшно */ }
      profs.list = profs.list.filter(x => x.id !== p.id); saveProfiles(); render();
    } }, '✕') : null)));
  view.appendChild(c);
  const open = totals.filter(t => t.value != null);
  if (open.length > 1 && open.every(t => t.cur === open[0].cur))
    view.appendChild(el('div', { class: 'card' }, el('div', { class: 'kv' }, el('span', null, 'Всего по открытым профилям'), el('b', { class: 'num' }, fmt(open.reduce((s, t) => s + t.value, 0), open[0].cur)))));
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Профили — это отдельные бюджеты в одном приложении: личный, семейный, для подработки, детский. Суммы профилей под паролем здесь не видны.'));
};
