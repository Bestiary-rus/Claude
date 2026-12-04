/* ---------- календарь, памятные даты и напоминания ----------
   Показывает дни рождения (из «Людей»), праздники и ваши памятные даты с гибким повтором.
   По отмеченным датам шлёт уведомления (на телефоне — системные push). */
const WEEKD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const WEEKD_FULL = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];
const REPEATS_EV = { none: 'Один раз', year: 'Каждый год', month: 'Каждый месяц этого числа', week: 'По дням недели', day: 'Каждые N дней' };
const LEADS = { 0: 'В этот день', 1: 'За день', 3: 'За 3 дня', 7: 'За неделю' };
const HOLIDAYS = [
  ['01-01', 'Новый год', '🎄'], ['01-07', 'Рождество Христово', '⛪'], ['01-14', 'Старый Новый год', '🎅'],
  ['02-14', 'День всех влюблённых', '💘'], ['02-23', 'День защитника Отечества', '🎖️'], ['03-08', 'Международный женский день', '🌷'],
  ['04-01', 'День смеха', '🤡'], ['05-01', 'Праздник Весны и Труда', '🌱'], ['05-09', 'День Победы', '🎆'],
  ['06-01', 'День защиты детей', '🧒'], ['06-12', 'День России', '🇷🇺'], ['07-08', 'День семьи, любви и верности', '💞'],
  ['09-01', 'День знаний', '📚'], ['10-05', 'День учителя', '🍎'], ['11-04', 'День народного единства', '🤝'],
  ['12-31', 'Канун Нового года', '🎇']
];
/** Номер дня недели, 0 = понедельник. */
const weekdayOf = s => (parseDate(s).getDay() + 6) % 7;
const mondayOf = s => addDays(s, -weekdayOf(s));
const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Наступает ли событие в день s (с учётом повтора). */
function eventOn(ev, s) {
  if (ev.repeat === 'none') return s === ev.date;
  if (s < ev.date) return false;
  if (ev.repeat === 'year') return s.slice(5) === ev.date.slice(5) || (ev.date.slice(5) === '02-29' && s.slice(5) === '02-28' && !isLeap(+s.slice(0, 4)));
  if (ev.repeat === 'month') { const day = +ev.date.slice(8), last = new Date(+s.slice(0, 4), +s.slice(5, 7), 0).getDate(); return +s.slice(8) === Math.min(day, last); }
  if (ev.repeat === 'week') {
    const wds = ev.weekdays.length ? ev.weekdays : [weekdayOf(ev.date)];
    if (wds.indexOf(weekdayOf(s)) < 0) return false;
    if (ev.every <= 1) return true;
    return Math.floor(daysBetween(mondayOf(ev.date), mondayOf(s)) / 7) % ev.every === 0;
  }
  if (ev.repeat === 'day') { const n = daysBetween(ev.date, s); return n >= 0 && n % Math.max(1, ev.every) === 0; }
  return false;
}
/** Все события дня s: праздники, дни рождения и даты людей, ваши памятные даты. */
function dayItems(s) {
  const items = [];
  const hidden = state.settings.hiddenHolidays || [];
  if (state.settings.holidays !== false) HOLIDAYS.forEach(h => { if (s.slice(5) === h[0] && hidden.indexOf(h[0]) < 0) items.push({ icon: h[2], title: h[1], kind: 'holiday', md: h[0] }); });
  state.people.forEach(p => {
    if (p.bd && (s.slice(5) === p.bd || (p.bd === '02-29' && s.slice(5) === '02-28' && !isLeap(+s.slice(0, 4))))) {
      const age = p.by ? +s.slice(0, 4) - p.by : 0;
      items.push({ icon: '🎂', title: 'День рождения: ' + p.name + (age ? ' (' + age + ')' : ''), kind: 'bday', pid: p.id });
    }
    p.dates.forEach(x => { if (s.slice(5) === x.d) items.push({ icon: '📅', title: x.t + ' — ' + p.name, kind: 'pdate', pid: p.id }); });
    if (p.since && p.since.length === 10 && s > p.since && s.slice(5) === p.since.slice(5)) items.push({ icon: '🤝', title: 'Знакомы ' + years(+s.slice(0, 4) - +p.since.slice(0, 4)) + ' — ' + p.name, kind: 'pdate', pid: p.id });
  });
  state.events.forEach(ev => { if (eventOn(ev, s)) items.push({ icon: ev.icon, title: ev.title, kind: 'event', ev }); });
  state.meds.forEach(m => { if (m.exp === s && !m.buy) items.push({ icon: '💊', title: 'Истекает срок: ' + m.name, kind: 'med', med: m }); });
  return items;
}
/** Ближайшие события на days вперёд: [{ date, items }]. */
function upcoming(days) {
  const t = todayStr(), out = [];
  for (let i = 0; i <= days; i++) { const s = addDays(t, i), it = dayItems(s); if (it.length) out.push({ date: s, items: it }); }
  return out;
}

/* ---------- экран календаря ---------- */
let calYm = todayStr().slice(0, 7);
function calEventForm(dateStr, ev) {
  const f = ev ? clone(ev) : { title: '', icon: '📌', date: dateStr || todayStr(), repeat: 'none', every: 1, weekdays: [], remind: true, lead: 0, time: '09:00', note: '' };
  openSheet(ev ? 'Изменить дату' : 'Новая памятная дата', (body, close) => {
    const title = el('input', { maxLength: 80, placeholder: 'Например: годовщина, оплатить налог, зарплата', value: f.title });
    const date = dateInput(f.date);
    const every = el('input', { type: 'number', min: 1, max: 365, value: f.every, style: 'width:80px' });
    const time = timeInput(f.time);
    const remind = el('input', { type: 'checkbox', checked: f.remind });
    const note = el('input', { maxLength: 500, placeholder: 'Необязательно', value: f.note });
    const extra = el('div');
    const wdBox = el('div', { class: 'chips' });
    WEEKD.forEach((w, i) => wdBox.appendChild(el('button', { type: 'button', class: 'chip' + (f.weekdays.indexOf(i) >= 0 ? ' on' : ''), onclick: e => {
      const k = f.weekdays.indexOf(i); if (k >= 0) f.weekdays.splice(k, 1); else f.weekdays.push(i); e.currentTarget.classList.toggle('on');
    } }, w)));
    const drawExtra = () => {
      extra.textContent = '';
      if (f.repeat === 'week') extra.appendChild(el('div', null, el('div', { class: 'lbl' }, 'По каким дням (не выбрано — по дню начала: ' + WEEKD[weekdayOf(f.date)] + ')'), wdBox,
        el('label', { class: 'f', style: 'margin-top:8px' }, el('span', null, 'Каждую N-ю неделю (1 — каждую)'), every)));
      else if (f.repeat === 'day') extra.appendChild(field('Повторять каждые N дней', every));
      else if (f.repeat === 'month') extra.appendChild(el('p', { class: 'muted', style: 'font-size:13px;margin:0' }, 'Будет повторяться ' + (+f.date.slice(8)) + '-го числа каждого месяца.'));
      else if (f.repeat === 'year') extra.appendChild(el('p', { class: 'muted', style: 'font-size:13px;margin:0' }, 'Будет повторяться каждый год ' + fmtDate(f.date) + '.'));
    };
    drawExtra();
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      if (!title.value.trim()) { toast('Назовите дату'); return; }
      if (!date.value) { toast('Выберите день'); return; }
      const r = { title: title.value.trim(), icon: f.icon, date: date.value, repeat: f.repeat, every: Math.min(365, Math.max(1, +every.value || 1)),
        weekdays: f.repeat === 'week' ? f.weekdays.slice() : [], remind: remind.checked, lead: f.lead, time: time.value || '09:00', note: note.value.trim() };
      if (ev) touch(Object.assign(ev, r)); else state.events.push(touch(Object.assign({ id: uid() }, r)));
      close(); commit(); scheduleReminders();
    } },
    el('div', { class: 'row' }, iconField(f.icon, v => { f.icon = v; }), el('div', { class: 'grow' }, field('Что за дата', title))),
    field('День', date),
    field('Повтор', selectOf(Object.keys(REPEATS_EV).map(k => [k, REPEATS_EV[k]]), f.repeat, v => { f.repeat = v; drawExtra(); })),
    extra,
    el('label', { class: 'row', style: 'margin:10px 0' }, remind, '🔔 Напоминать'),
    el('div', { class: 'two' }, field('Когда', selectOf(Object.keys(LEADS).map(k => [k, LEADS[k]]), String(f.lead), v => { f.lead = +v; })), field('Во сколько', time)),
    field('Заметка', note),
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      ev ? el('button', { type: 'button', class: 'danger', onclick: () => { if (confirm('Удалить дату «' + ev.title + '»?')) { state.events = state.events.filter(x => x.id !== ev.id); close(); commit(); scheduleReminders(); } } }, 'Удалить') : null)));
    setTimeout(() => title.focus(), 50);
  });
}
function openDay(s) {
  openSheet(fmtDate(s, true) + ', ' + WEEKD_FULL[weekdayOf(s)].replace(/у$|ницу$/, m => m === 'у' ? 'а' : 'ница'), (body, close) => {
    const redraw = () => { close(); openDay(s); };
    const items = dayItems(s);
    if (!items.length) body.appendChild(el('p', { class: 'muted', style: 'margin-top:0' }, 'В этот день ничего не отмечено.'));
    else { const c = el('div', { class: 'card', style: 'margin-top:0' }); items.forEach(it => c.appendChild(dayItemRow(it, close, redraw))); body.appendChild(c); }
    body.appendChild(el('button', { class: 'primary', style: 'width:100%;margin-top:6px', onclick: () => { close(); calEventForm(s); } }, '＋ Добавить памятную дату'));
  });
}
function hideHoliday(md) {
  const h = state.settings.hiddenHolidays = state.settings.hiddenHolidays || [];
  if (h.indexOf(md) < 0) h.push(md);
  commit(); scheduleReminders();
}
function dayItemRow(it, close, redraw) {
  const open = () => {
    if (it.kind === 'event') { close && close(); calEventForm(null, it.ev); }
    else if (it.kind === 'med') { close && close(); openMedForm(it.med); }
    else if (it.pid) { const p = personById(it.pid); if (p) { close && close(); curPerson = p.id; go('person'); } }
  };
  const main = el('button', { class: 'rowbtn', onclick: open }, el('span', { class: 'ic' }, it.icon),
    el('span', { class: 't' }, el('b', null, it.title), el('small', null, it.kind === 'holiday' ? 'Праздник' : it.kind === 'bday' ? 'День рождения' : it.kind === 'event' ? (REPEATS_EV[it.ev.repeat] + (it.ev.remind ? ' · 🔔' : '')) : it.kind === 'med' ? 'Аптечка: срок годности' : 'Памятная дата')));
  let action = null;
  if (it.kind === 'holiday') action = el('button', { class: 'small ghost', 'aria-label': 'Убрать этот праздник', title: 'Убрать из календаря', onclick: () => { hideHoliday(it.md); redraw && redraw(); } }, '🗑');
  else if (it.kind === 'event') action = el('button', { class: 'small ghost', 'aria-label': 'Удалить дату', title: 'Удалить', onclick: () => { if (confirm('Удалить дату «' + it.ev.title + '»?')) { state.events = state.events.filter(x => x.id !== it.ev.id); commit(); scheduleReminders(); redraw && redraw(); } } }, '🗑');
  else if (it.pid || it.kind === 'med') action = el('span', { class: 'muted' }, '›');
  return el('div', { class: 'item' }, main, action);
}
screens.calendar = view => {
  view.appendChild(header('Календарь', el('button', { class: 'ghost', 'aria-label': 'Настройки уведомлений', title: 'Напоминания', onclick: () => go('remind') }, '🔔')));
  // переключатель месяца
  const shift = n => { let y = +calYm.slice(0, 4), m = +calYm.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; calYm = y + '-' + pad(m + 1); render(); };
  view.appendChild(el('div', { class: 'month' },
    el('button', { 'aria-label': 'Предыдущий месяц', onclick: () => shift(-1) }, '‹'),
    el('b', null, MONTHS[+calYm.slice(5, 7) - 1] + ' ' + calYm.slice(0, 4)),
    el('button', { 'aria-label': 'Следующий месяц', onclick: () => shift(1) }, '›')));
  // сетка
  const grid = el('div', { class: 'cal' });
  WEEKD.forEach(w => grid.appendChild(el('div', { class: 'cal-h' + (w === 'Сб' || w === 'Вс' ? ' we' : '') }, w)));
  const first = calYm + '-01', start = mondayOf(first), today = todayStr();
  for (let i = 0; i < 42; i++) {
    const s = addDays(start, i), inMonth = s.slice(0, 7) === calYm, items = dayItems(s);
    if (i >= 35 && s.slice(0, 7) !== calYm && !items.length) break;
    const cell = el('button', { class: 'cal-d' + (inMonth ? '' : ' out') + (s === today ? ' today' : '') + (weekdayOf(s) >= 5 ? ' we' : ''), onclick: () => openDay(s) },
      el('span', { class: 'd' }, +s.slice(8)),
      el('span', { class: 'dots' }, items.slice(0, 3).map(it => el('i', { class: 'dot ' + it.kind }))));
    grid.appendChild(cell);
  }
  view.appendChild(grid);
  view.appendChild(el('button', { class: 'primary', style: 'width:100%;margin:4px 0 14px', onclick: () => calEventForm(today) }, '＋ Памятная дата'));
  // ближайшее
  const up = upcoming(45);
  view.appendChild(el('h2', { style: 'margin:4px 2px 8px' }, 'Ближайшие события'));
  if (!up.length) view.appendChild(el('div', { class: 'card empty' }, 'На полтора месяца вперёд пусто. Добавьте памятную дату или укажите дни рождения в «Людях».'));
  else { const c = el('div', { class: 'card' }); up.slice(0, 40).forEach(d => d.items.forEach(it => {
    const n = daysBetween(today, d.date);
    c.appendChild(el('button', { class: 'item', onclick: () => openDay(d.date) }, el('span', { class: 'ic' }, it.icon),
      el('span', { class: 't' }, el('b', null, it.title), el('small', null, fmtDate(d.date))),
      el('span', { class: 'a' + (n === 0 ? ' inc' : '') }, n === 0 ? 'сегодня' : n === 1 ? 'завтра' : 'через ' + daysWord(n))));
  })); view.appendChild(c); }
};

/* ---------- уведомления ---------- */
const notifCan = () => !!(bridge && bridge.scheduleNotifications);
function notifEnabled() { try { return notifCan() && bridge.notifEnabled && bridge.notifEnabled(); } catch (e) { return false; } }
/** Собирает ближайшие напоминания и, на телефоне, отдаёт их системе. Текст по умолчанию обезличен. */
function scheduleReminders() {
  if (!notifCan()) return;
  try {
    if (!notifEnabled()) { bridge.scheduleNotifications('[]'); return; }
    const t = todayStr(), now = Date.now(), details = !!state.settings.pushDetails, list = [], seen = {};
    for (let i = 0; i <= 60; i++) {
      const s = addDays(t, i);
      dayItems(s).forEach(it => {
        let lead = 0, time = '09:00', remind;
        if (it.kind === 'event') { remind = it.ev.remind; lead = it.ev.lead; time = it.ev.time; }
        else if (it.kind === 'med') { remind = state.settings.medPush !== false; time = '10:00'; }
        else remind = !!state.settings.push; // праздники и дни рождения — по общему переключателю
        if (!remind) return;
        const notifyDay = addDays(s, -lead), at = parseDate(notifyDay).getTime() + (+time.slice(0, 2)) * 3600000 + (+time.slice(3)) * 60000;
        if (at <= now) return;
        const id = (it.kind + '|' + (it.ev ? it.ev.id : it.title) + '|' + s).replace(/[^\w|-]/g, '').slice(0, 60);
        if (seen[id]) return; seen[id] = 1;
        const when = lead ? (lead === 1 ? 'завтра' : 'через ' + daysWord(lead)) : 'сегодня';
        list.push({ id, at, title: details ? it.icon + ' ' + it.title : '🔔 Напоминание', text: details ? (lead ? it.title + ' — ' + when : it.title) : 'Загляните в «' + APP_NAME + '»: есть событие ' + when });
      });
    }
    // аптечка: ещё и за месяц до конца срока годности
    if (state.settings.medPush !== false) state.meds.forEach(m => {
      if (!m.exp || m.buy) return;
      const d = addDays(m.exp, -30), at = parseDate(d).getTime() + 10 * 3600000;
      if (at <= now || d > addDays(t, 60)) return;
      list.push({ id: ('medsoon|' + m.id + '|' + m.exp).replace(/[^\w|-]/g, '').slice(0, 60), at, title: details ? '💊 Через месяц истекает срок' : '🔔 Напоминание',
        text: details ? m.name + ' — годен до ' + fmtExp(m.exp) : 'Загляните в «' + APP_NAME + '»: в аптечке скоро истекает срок годности' });
    });
    if (state.settings.medPush !== false) courseReminders(now, details).forEach(r => list.push(r));
    list.sort((a, b) => a.at - b.at);
    bridge.scheduleNotifications(JSON.stringify(list.slice(0, 50)));
  } catch (e) { /* в другой раз */ }
}
let remindTimer = 0;
function scheduleRemindersSoon() { clearTimeout(remindTimer); remindTimer = setTimeout(scheduleReminders, 1500); }

screens.remind = view => {
  view.appendChild(header('Напоминания'));
  const st = state.settings, set = (k, v) => { st[k] = v; commit(); scheduleReminders(); };
  if (!notifCan()) {
    view.appendChild(el('div', { class: 'card' }, el('p', { style: 'margin-top:0' }, '🔔 Системные уведомления работают в приложении на телефоне. ' + (onDesktop ? 'На компьютере' : 'В браузере') + ' приложение напоминает о датах баннером на календаре и главном экране.')));
  } else {
    const on = notifEnabled();
    view.appendChild(el('div', { class: 'card' + (on ? '' : '') }, el('h2', null, '🔔 Push-уведомления'),
      el('p', { class: 'muted', style: 'margin-top:0' }, on ? 'Включены. Приложение напомнит о днях рождения, праздниках и ваших датах.' : 'Разрешите уведомления, чтобы приходили напоминания о датах.'),
      el('button', { class: on ? '' : 'primary', onclick: () => { try { bridge.requestNotifications(); } catch (e) { /* старая оболочка */ } setTimeout(() => { render(); scheduleReminders(); }, 400); } }, on ? 'Настройки уведомлений' : 'Разрешить уведомления')));
  }
  const row = (k, label, hint) => {
    const on = k === 'holidays' ? state.settings.holidays !== false : !!state.settings[k];
    const cb = el('input', { type: 'checkbox', checked: on, onchange: () => set(k, cb.checked) });
    return el('div', null, el('label', { class: 'row', style: 'margin-bottom:4px' }, cb, label), hint ? el('p', { class: 'muted', style: 'font-size:13px;margin:0 0 12px 28px' }, hint) : null);
  };
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Что показывать'),
    row('holidays', '🎉 Праздники в календаре', 'Государственные и популярные праздники.'),
    notifCan() ? row('push', '🎂 Напоминать о праздниках и днях рождения', 'За день рождения и праздники — утром в день события.') : null,
    notifCan() ? row('pushDetails', '📝 Показывать подробности в уведомлении', 'Иначе текст уведомления обезличен («есть событие») — чтобы названия не были видны на экране блокировки.') : null));
  const hid = (state.settings.hiddenHolidays || []).map(md => HOLIDAYS.find(h => h[0] === md)).filter(Boolean);
  if (hid.length) {
    const c = el('div', { class: 'card' }, el('h2', null, 'Убранные праздники'));
    hid.forEach(h => c.appendChild(el('div', { class: 'item' }, el('span', { class: 'ic' }, h[2]),
      el('span', { class: 't' }, el('b', null, h[1]), el('small', null, 'Убран из календаря')),
      el('button', { class: 'small', onclick: () => { state.settings.hiddenHolidays = state.settings.hiddenHolidays.filter(x => x !== h[0]); commit(); scheduleReminders(); render(); } }, 'Вернуть'))));
    view.appendChild(c);
  }
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Памятные даты напоминают каждая по своим настройкам — задаются при создании даты в календаре. Отдельный праздник можно убрать в календаре кнопкой 🗑.'));
};
