/* ---------- экстренная медкарта и курс лечения ----------
   Медкарта — для себя и близких: группа крови, аллергии, болезни, лекарства, кому звонить.
   По желанию карта видна на экране входа без пароля: тогда её копия лежит на устройстве незашифрованной (только она).
   Курс лечения — «по таблетке 2 раза в день, 10 дней»: напоминания и галочки «выпил», остаток в аптечке убывает сам. */
const BLOOD = ['O(I)', 'A(II)', 'B(III)', 'AB(IV)'];
const ICE_KEY = 'my-safe-ice' + (PID ? ':' + PID : ''); // у каждого профиля своя
const mcName = c => c.me ? (c.name || 'Я') : (personById(c.pid) || {}).name || c.name || 'Без имени';
const mcAge = bd => { if (!bd) return null; const t = todayStr(); return +t.slice(0, 4) - +bd.slice(0, 4) - (t.slice(5) < bd.slice(5) ? 1 : 0); };
const bloodText = c => c.blood ? c.blood + (c.rh ? ' Rh' + c.rh : '') : c.rh ? 'Rh' + c.rh : '';

/** Копия медкарт «для экрана входа». Обманный сейф её не трогает. */
function iceSync() {
  if (typeof decoyMode !== 'undefined' && decoyMode) return;
  try {
    const list = state.medcards.filter(c => c.lock).map(c => ({ name: mcName(c), bd: c.bd, blood: c.blood, rh: c.rh, allergy: c.allergy, chronic: c.chronic, meds: c.meds, notes: c.notes, oms: c.oms, contacts: c.contacts }));
    if (list.length) localStorage.setItem(ICE_KEY, JSON.stringify({ v: 1, list }));
    else localStorage.removeItem(ICE_KEY);
  } catch (e) { /* хранилище недоступно */ }
}
function iceRead() {
  try { const r = JSON.parse(localStorage.getItem(ICE_KEY) || 'null'); return r && Array.isArray(r.list) && r.list.length ? r.list : null; } catch (e) { return null; }
}

/** Содержимое медкарты: крупно и по делу — так её прочитает врач. */
function mcBody(c, big) {
  const age = mcAge(c.bd), b = bloodText(c);
  const row = (icon, k, v, cls) => v ? el('div', { class: 'mcrow' + (cls ? ' ' + cls : '') }, el('div', { class: 'mck' }, icon + ' ' + k), el('div', { class: 'mcv' }, v)) : null;
  return el('div', { class: 'mcbody' + (big ? ' mcbig' : '') },
    el('div', { class: 'mchead' }, el('div', { class: 'grow' }, el('div', { class: 'mcname' }, c.name),
      el('div', { class: 'muted' }, [c.bd ? fmtDate(c.bd, true) : '', age !== null ? years(age) : ''].filter(Boolean).join(' · ') || 'Дата рождения не указана')),
      b ? el('div', { class: 'mcblood', 'aria-label': 'Группа крови ' + b }, el('small', null, 'Группа крови'), el('b', null, b)) : null),
    row('⚠️', 'Аллергии', c.allergy || 'не указаны', c.allergy ? 'alert' : 'none'),
    row('🩺', 'Болезни', c.chronic), row('💊', 'Принимает постоянно', c.meds), row('📌', 'Особые отметки', c.notes), row('🪪', 'Полис ОМС', c.oms),
    c.contacts.length ? el('div', { class: 'mcrow' }, el('div', { class: 'mck' }, '📞 Кому звонить'),
      el('div', { class: 'mcv' }, c.contacts.map(x => el('button', { class: 'mccall', onclick: () => openLink('tel:' + x.v.replace(/[^\d+]/g, '')) }, (x.n ? x.n + ': ' : '') + x.v)))) : null);
}
/** На весь экран — показать врачу. */
function mcShow(list) {
  const v = el('div', { class: 'viewer mcfull', role: 'dialog', 'aria-label': 'Экстренная медкарта' });
  const close = () => v.remove();
  v.appendChild(el('div', { class: 'vbar' }, el('b', { class: 'grow' }, '🚑 Экстренная медкарта'), el('button', { onclick: close }, 'Закрыть')));
  v.appendChild(el('div', { class: 'mcscroll' }, list.map(c => mcBody(c, true))));
  document.body.appendChild(v);
}
/** Экран входа: медкарта без пароля (если её туда вынесли). */
function lockIceButton(box, back) {
  const list = iceRead();
  if (!list) return null;
  return el('button', { type: 'button', class: 'icebtn', onclick: () => {
    box.textContent = '';
    box.classList.add('ice');
    box.appendChild(el('div', { class: 'icebox' }, el('h1', null, '🚑 Экстренная медкарта'),
      el('p', { class: 'muted', style: 'margin-top:0' }, 'Владелец телефона разрешил показывать эти сведения без пароля.'),
      list.map(c => mcBody(c, true)),
      el('button', { type: 'button', onclick: () => { box.classList.remove('ice'); back(); } }, '← Назад к входу')));
  } }, '🚑 Экстренная медкарта');
}

screens.medcard = view => {
  view.appendChild(header('🚑 Медкарта'));
  if (!state.medcards.length) {
    view.appendChild(el('div', { class: 'card empty' }, el('div', { style: 'font-size:44px' }, '🚑'),
      el('p', null, 'Группа крови, аллергии, болезни, лекарства и кому звонить — для себя и близких. Если что-то случится, врачу не придётся гадать.'),
      el('button', { class: 'primary', onclick: () => mcForm() }, '＋ Заполнить медкарту')));
    if (!dek) view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, '🔐 Поставьте мастер-пароль в настройках, чтобы медкарты хранились зашифрованными.'));
    return;
  }
  state.medcards.slice().sort((a, b) => (b.me - a.me) || mcName(a).localeCompare(mcName(b), 'ru')).forEach(c => {
    const data = Object.assign({}, c, { name: mcName(c) });
    view.appendChild(el('div', { class: 'card mccard' }, mcBody(data),
      el('div', { class: 'row', style: 'flex-wrap:wrap;margin-top:10px' },
        el('button', { class: 'primary', onclick: () => mcShow([data]) }, '🩺 Показать врачу'),
        el('button', { onclick: () => mcForm(c) }, '✎ Изменить')),
      el('div', { class: 'muted', style: 'font-size:13px;margin-top:8px' }, c.lock ? '🔓 Видна на экране входа без пароля' : '🔒 Только после входа')));
  });
  view.appendChild(el('button', { class: 'primary', style: 'width:100%;margin:4px 0 14px', onclick: () => mcForm() }, '＋ Медкарта близкого'));
  view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Карту, у которой включено «Показывать на экране входа», увидит любой, кто возьмёт телефон: на экране входа будет кнопка «🚑 Экстренная медкарта». Остальное по-прежнему закрыто паролем.'));
};

function mcForm(c) {
  const f = c ? clone(c) : { me: !state.medcards.some(x => x.me), pid: '', name: '', bd: '', blood: '', rh: '', allergy: '', chronic: '', meds: '', notes: '', oms: '', contacts: [], lock: false };
  openSheet(c ? 'Медкарта: ' + mcName(c) : 'Новая медкарта', (body, close) => {
    const who = { v: f.me ? 'me' : f.pid ? 'person' : 'other' };
    const others = state.people.slice().sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const name = el('input', { maxLength: 80, value: f.name, placeholder: 'Фамилия, имя, отчество', autocomplete: 'off' });
    const bd = el('input', { maxLength: 10, inputMode: 'numeric', value: f.bd ? f.bd.slice(8) + '.' + f.bd.slice(5, 7) + '.' + f.bd.slice(0, 4) : '', placeholder: 'ДД.ММ.ГГГГ', autocomplete: 'off' });
    let pid = f.pid || (others[0] ? others[0].id : '');
    const fillFromPerson = () => { const p = personById(pid); if (p && p.bd && p.by && !bd.value.trim()) bd.value = p.bd.slice(3) + '.' + p.bd.slice(0, 2) + '.' + p.by; };
    const psel = others.length ? selectOf(others.map(p => [p.id, p.name]), pid, v => { pid = v; fillFromPerson(); }) : el('p', { class: 'muted' }, 'В «Людях» пока никого нет.');
    const nameF = field('ФИО', name), pF = el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Кто'), psel);
    const drawWho = () => { nameF.hidden = who.v === 'person'; pF.hidden = who.v !== 'person'; name.placeholder = who.v === 'me' ? 'Ваши фамилия, имя, отчество' : 'Фамилия, имя, отчество'; };
    const area = (v, ph) => el('textarea', { rows: 2, maxLength: 1000, value: v, placeholder: ph });
    const allergy = area(f.allergy, 'Пенициллин, орехи, укусы пчёл — или «нет»'), chronic = area(f.chronic, 'Астма, диабет 2 типа, гипертония');
    const meds = area(f.meds, 'Что и в какой дозе: инсулин, эналаприл 10 мг утром'), notes = area(f.notes, 'Кардиостимулятор, беременность, линзы, отказ от переливания');
    const oms = el('input', { maxLength: 40, value: f.oms, placeholder: '16 цифр', inputMode: 'numeric', autocomplete: 'off' });
    const lock = el('input', { type: 'checkbox', checked: f.lock });
    let blood = f.blood, rh = f.rh;
    const cbox = el('div');
    const addC = x => {
      const n = el('input', { maxLength: 60, value: x.n, placeholder: 'Кто: мама, муж' }), v = el('input', { maxLength: 40, value: x.v, placeholder: '+7 900 000-00-00', inputMode: 'tel' });
      const r = el('div', { class: 'row', style: 'margin-bottom:8px' }, el('div', { style: 'flex:1;min-width:0' }, n), el('div', { style: 'flex:1.2;min-width:0' }, v),
        el('button', { type: 'button', class: 'small ghost', 'aria-label': 'Убрать', onclick: () => r.remove() }, '✕'));
      r.read = () => ({ n: n.value.trim(), v: v.value.trim() });
      cbox.appendChild(r);
    };
    f.contacts.forEach(addC);
    if (!f.contacts.length) addC({ n: '', v: '' });
    body.appendChild(el('form', { autocomplete: 'off', onsubmit: e => {
      e.preventDefault();
      let d = '';
      if (bd.value.trim()) {
        const b = parseBday(bd.value);
        if (!b || !b.by) { toast('Дата рождения — в виде 05.03.1990'); bd.focus(); return; }
        d = b.by + '-' + b.bd;
      }
      const p = who.v === 'person' ? personById(pid) : null;
      if (who.v === 'person' && !p) { toast('Выберите человека'); return; }
      if (who.v === 'other' && !name.value.trim()) { toast('Чья это медкарта? Впишите имя'); name.focus(); return; }
      const r = { me: who.v === 'me', pid: p ? p.id : '', name: p ? p.name : name.value.trim(), bd: d, blood, rh, allergy: allergy.value.trim(), chronic: chronic.value.trim(), meds: meds.value.trim(),
        notes: notes.value.trim(), oms: oms.value.trim(), contacts: [].map.call(cbox.children, x => x.read()).filter(x => x.v).slice(0, 4), lock: lock.checked };
      const was = !!(c && c.lock);
      if (r.me) state.medcards.forEach(x => { if (x !== c && x.me) { x.me = false; touch(x); } });
      if (c) touch(Object.assign(c, r)); else state.medcards.push(touch(Object.assign({ id: uid() }, r)));
      close(); commit(); iceSync();
      if (r.lock && !was) toast('🚑 Медкарта будет видна на экране входа');
    } },
    seg([{ value: 'me', label: '🙋 Моя' }, { value: 'person', label: '👥 Из «Людей»' }, { value: 'other', label: '✍️ Другой' }], who.v, v => { who.v = v; drawWho(); if (v === 'person') fillFromPerson(); }),
    nameF, pF, field('Дата рождения', bd),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Группа крови'), seg([{ value: '', label: '—' }].concat(BLOOD.map(x => ({ value: x, label: x }))), blood, v => { blood = v; })),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Резус-фактор'), seg([{ value: '', label: '—' }, { value: '+', label: 'Rh+' }, { value: '−', label: 'Rh−' }], rh, v => { rh = v; })),
    field('Аллергии', allergy), field('Хронические болезни', chronic), field('Принимает постоянно', meds), field('Особые отметки', notes), field('Полис ОМС', oms),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Кому звонить, если что-то случится'), cbox, el('button', { type: 'button', class: 'small', onclick: () => { if (cbox.children.length < 4) addC({ n: '', v: '' }); } }, '＋ Телефон')),
    el('label', { class: 'row', style: 'margin:6px 0 4px;align-items:flex-start' }, lock, el('span', null, el('b', null, '🚑 Показывать на экране входа'),
      el('small', { class: 'muted', style: 'display:block' }, 'Без пароля: врач или прохожий увидит её кнопкой «Экстренная медкарта». Эта карта будет храниться на устройстве незашифрованной.'))),
    el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      c ? el('button', { type: 'button', class: 'danger', onclick: () => { if (confirm('Удалить медкарту «' + mcName(c) + '»?')) { state.medcards = state.medcards.filter(x => x !== c); close(); commit(); iceSync(); } } }, 'Удалить') : null)));
    drawWho();
  });
}

/* ---------- курс лечения ---------- */
const COURSE_TIMES = { 1: ['09:00'], 2: ['09:00', '21:00'], 3: ['08:00', '14:00', '20:00'], 4: ['08:00', '12:00', '16:00', '20:00'], 5: ['07:00', '10:00', '13:00', '16:00', '19:00'], 6: ['07:00', '10:00', '13:00', '16:00', '19:00', '22:00'] };
const courseEnd = c => addDays(c.start, c.days - 1);
const courseDayN = (c, s) => daysBetween(c.start, s || todayStr());
const courseOn = (c, s) => { const n = courseDayN(c, s); return n >= 0 && n < c.days; };
const doseTaken = (c, s, i) => (c.done[s] || '')[i] === '1';
const doseQty = c => String(c.dose).replace('.', ',') + ' ' + (c.unit === 'уп' ? 'уп.' : c.unit);
const timesWord = n => n === 1 ? 'раз в день' : n + ' ' + plural(n, 'раз', 'раза', 'раз') + ' в день';
const doseAt = (s, tm) => parseDate(s).getTime() + (+tm.slice(0, 2)) * 3600000 + (+tm.slice(3)) * 60000;
/** Сколько приёмов отмечено и сколько пропущено (пропуск — больше часа после времени приёма). */
function courseStats(c) {
  let taken = 0, missed = 0;
  const t = todayStr(), late = Date.now() - 3600000;
  for (let n = 0; n < c.days; n++) {
    const s = addDays(c.start, n);
    if (s > t) break;
    c.times.forEach((tm, i) => { if (doseTaken(c, s, i)) taken++; else if (doseAt(s, tm) < late) missed++; });
  }
  return { taken, missed, total: c.days * c.times.length };
}
/** Отметить приём (или снять отметку). Лекарство из аптечки убывает и возвращается. */
function toggleDose(c, s, i) {
  const cur = (c.done[s] || '').padEnd(c.times.length, '0').split('');
  const on = cur[i] !== '1';
  cur[i] = on ? '1' : '0';
  c.done[s] = cur.join('');
  if (!/1/.test(c.done[s])) delete c.done[s];
  const m = c.med && state.meds.find(x => x.id === c.med);
  if (m && c.dose > 0) { m.qty = Math.max(0, Math.round((m.qty + (on ? -c.dose : c.dose)) * 10) / 10); touch(m); }
  touch(c); commit(); scheduleRemindersSoon();
  if (on) toast('✓ Принято: ' + c.name + (m ? ' · осталось ' + medQty(m) + (medNeedsBuy(m) ? ' — пора купить' : '') : ''));
}
function doseBtns(c, s) {
  return el('div', { class: 'doses' }, c.times.map((tm, i) => {
    const on = doseTaken(c, s, i);
    return el('button', { class: 'dose' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'aria-label': (on ? 'Принято ' : 'Принять ') + tm, onclick: () => toggleDose(c, s, i) }, (on ? '✓ ' : '') + tm);
  }));
}
function courseRow(c) {
  const t = todayStr(), n = courseDayN(c, t), st = courseStats(c), active = courseOn(c, t), done = t > courseEnd(c);
  const sub = [c.who ? 'для: ' + c.who : '', doseQty(c), timesWord(c.times.length), done ? 'курс окончен ' + fmtDate(courseEnd(c)) : n < 0 ? 'начнётся ' + whenWord(c.start) : 'день ' + (n + 1) + ' из ' + c.days].filter(Boolean);
  return el('div', { class: 'course' + (done ? ' over' : '') },
    el('button', { class: 'item', onclick: () => courseForm(c) }, el('span', { class: 'ic' }, '💊'),
      el('span', { class: 't' }, el('b', null, c.name), el('small', null, sub.join(' · ') + (c.note ? ' · ' + c.note : ''))),
      el('span', { class: 'a' + (st.missed ? ' warn' : '') }, st.taken + '/' + st.total, st.missed ? el('small', null, 'пропущено ' + st.missed) : null)),
    el('div', { class: 'track' }, el('div', { class: 'fill good', style: 'width:' + Math.min(100, st.total ? st.taken / st.total * 100 : 0) + '%' })),
    active ? doseBtns(c, t) : null);
}
const activeCourses = () => state.courses.filter(c => todayStr() <= courseEnd(c));
screens.courses = view => {
  view.appendChild(header('💊 Курс лечения'));
  const act = activeCourses(), old = state.courses.filter(c => todayStr() > courseEnd(c));
  if (!state.courses.length) {
    view.appendChild(el('div', { class: 'card empty' }, el('div', { style: 'font-size:44px' }, '💊'),
      el('p', null, '«По таблетке 2 раза в день, 10 дней» — приложение напомнит о каждом приёме, а вы отметите галочкой. Если лекарство есть в аптечке, остаток уменьшится сам.'),
      el('button', { class: 'primary', onclick: () => courseForm() }, '＋ Курс лечения')));
    return;
  }
  if (act.length) { const c = el('div', { class: 'card' }, el('h2', null, 'Сейчас')); act.forEach(x => c.appendChild(courseRow(x))); view.appendChild(c); }
  view.appendChild(el('button', { class: 'primary', style: 'width:100%;margin:4px 0 14px', onclick: () => courseForm() }, '＋ Курс лечения'));
  if (old.length) {
    const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, 'Завершённые'),
      el('button', { class: 'small ghost', onclick: () => { if (confirm('Убрать все завершённые курсы?')) { state.courses = activeCourses(); commit(); } } }, 'Очистить')));
    old.slice().sort((a, b) => courseEnd(a) < courseEnd(b) ? 1 : -1).forEach(x => c.appendChild(courseRow(x)));
    view.appendChild(c);
  }
  view.appendChild(el('p', { class: 'muted', style: 'font-size:12px' }, 'Как принимать лекарство — решает врач. Приложение только напоминает о том, что вы сами записали.'));
};
function courseForm(c, preset) {
  const f = c ? clone(c) : Object.assign({ name: '', med: '', who: '', dose: 1, unit: 'шт', times: COURSE_TIMES[2].slice(), start: todayStr(), days: 7, note: '', remind: true, done: {} }, preset || {});
  openSheet(c ? c.name : 'Курс лечения', (body, close) => {
    const meds = state.meds.filter(m => !m.buy);
    const name = el('input', { maxLength: 80, value: f.name, placeholder: 'Например: Амоксициллин', autocomplete: 'off' });
    name.setAttribute('list', 'coursemeds');
    const dl = el('datalist', { id: 'coursemeds' }, meds.map(m => el('option', { value: m.name })));
    const who = el('input', { maxLength: 60, value: f.who, placeholder: 'Себе, маме, Маше', autocomplete: 'off' });
    const dose = el('input', { type: 'number', min: 0, max: 1000, step: 0.5, value: f.dose, inputMode: 'decimal' });
    let unit = f.unit;
    const days = el('input', { type: 'number', min: 1, max: 365, value: f.days, inputMode: 'numeric' });
    const start = dateInput(f.start);
    const note = el('input', { maxLength: 200, value: f.note, placeholder: 'После еды, запивать водой', autocomplete: 'off' });
    const remind = el('input', { type: 'checkbox', checked: f.remind });
    const tbox = el('div', { class: 'times' });
    let times = f.times.slice();
    const drawTimes = () => { tbox.textContent = ''; times.forEach((t, i) => { const ti = timeInput(t); ti.classList.add('ctime'); ti.read = () => ti.value; tbox.appendChild(ti); }); };
    const readTimes = () => [].map.call(tbox.children, x => x.read());
    drawTimes();
    const linked = el('small', { class: 'muted', style: 'display:block;margin-top:4px' });
    const medOf = () => meds.find(m => m.name.trim().toLowerCase() === name.value.trim().toLowerCase());
    const upd = () => { const m = medOf(); linked.textContent = m ? '🔗 Из аптечки: осталось ' + medQty(m) + ' — будет убывать с каждым приёмом' : meds.length ? 'Если выбрать лекарство из аптечки, остаток будет убывать сам' : ''; };
    name.addEventListener('input', upd); upd();
    body.appendChild(el('form', { autocomplete: 'off', onsubmit: e => {
      e.preventDefault();
      if (!name.value.trim()) { toast('Какое лекарство?'); name.focus(); return; }
      const ts = Array.from(new Set(readTimes())).sort();
      const m = medOf();
      const r = { name: name.value.trim(), med: m ? m.id : '', who: who.value.trim(), dose: Math.max(0, Math.round((+String(dose.value).replace(',', '.') || 0) * 10) / 10), unit: m ? m.unit : unit,
        times: ts, start: start.value || todayStr(), days: Math.min(365, Math.max(1, Math.round(+days.value) || 1)), note: note.value.trim(), remind: remind.checked };
      if (c && J(c.times) !== J(ts)) r.done = {}; // поменяли расписание — старые отметки не сходятся
      if (c) touch(Object.assign(c, r)); else state.courses.push(touch(Object.assign({ id: uid(), done: {} }, r)));
      close(); commit(); scheduleReminders();
      if (!c) toast('💊 Курс добавлен' + (notifCan() && r.remind ? ' — напомню о каждом приёме' : ''));
    } },
    dl, el('label', { class: 'f' }, el('span', null, 'Лекарство'), name, linked),
    el('div', { class: 'two' }, el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'За один приём'), el('div', { class: 'row', style: 'gap:6px' }, el('div', { class: 'grow' }, dose),
      el('div', { style: 'flex:none;width:96px' }, selectOf(MED_UNITS.map(u => [u, u === 'уп' ? 'уп.' : u]), unit, v => { unit = v; }, 'Единицы')))), field('Для кого', who)),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Сколько раз в день'), seg([1, 2, 3, 4, 5, 6].map(n => ({ value: n, label: String(n) })), times.length, n => { const cur = readTimes(); times = cur.length === n ? cur : COURSE_TIMES[n].slice(); drawTimes(); })),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Во сколько'), tbox),
    el('div', { class: 'two' }, field('Начало', start), field('Сколько дней', days)),
    field('Заметка', note),
    notifCan() ? el('label', { class: 'row', style: 'margin:6px 0 12px' }, remind, '🔔 Напоминать о каждом приёме') : null,
    el('div', { class: 'row' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      c ? el('button', { type: 'button', class: 'danger', onclick: () => { if (confirm('Удалить курс «' + c.name + '»?')) { state.courses = state.courses.filter(x => x !== c); close(); commit(); scheduleReminders(); } } }, 'Удалить') : null)));
    if (!c) setTimeout(() => name.focus(), 50);
  });
}
/** Ближайшие приёмы для уведомлений: на три дня вперёд. */
function courseReminders(now, details) {
  const out = [], t = todayStr();
  state.courses.forEach(c => {
    if (!c.remind) return;
    for (let k = 0; k < 3; k++) {
      const s = addDays(t, k);
      if (!courseOn(c, s)) continue;
      c.times.forEach((tm, i) => {
        if (doseTaken(c, s, i)) return;
        const at = doseAt(s, tm);
        if (at <= now) return;
        out.push({ id: ('dose|' + c.id + '|' + s + '|' + i).replace(/[^\w|-]/g, '').slice(0, 60), at,
          title: details ? '💊 Пора принять: ' + c.name : '🔔 Напоминание', text: details ? doseQty(c) + (c.who ? ' · ' + c.who : '') + (c.note ? ' · ' + c.note : '') : 'Загляните в «' + APP_NAME + '»: пора принять лекарство' });
      });
    }
  });
  return out;
}
