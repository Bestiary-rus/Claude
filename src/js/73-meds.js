/* ---------- аптечка: лекарства со сроком годности, остатком и списком покупок ---------- */

/** Срок годности так, как его пишут на упаковке: «03.2027», «3/27», «2027-03», «15.03.2027». Без числа — до конца месяца. */
function parseExp(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  const yr = y => (y.length === 2 ? 2000 + +y : +y);
  let m = /^(\d{1,2})\s*[./\-\s]\s*(\d{2}|\d{4})$/.exec(s) || /^(\d{2})(\d{2})$/.exec(s), y, mo, d = 0;
  if (m) { mo = +m[1]; y = yr(m[2]); }
  else if ((m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(s))) { y = +m[1]; mo = +m[2]; d = m[3] ? +m[3] : 0; }
  else if ((m = /^(\d{1,2})\s*[./\-\s]\s*(\d{1,2})\s*[./\-\s]\s*(\d{2}|\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = yr(m[3]); }
  else return null;
  if (mo < 1 || mo > 12 || y < 2000 || y > 2100) return null;
  const last = new Date(y, mo, 0).getDate();
  if (d > last) return null;
  return y + '-' + pad(mo) + '-' + pad(d || last);
}
/** Срок для показа: «03.2027», если годен до конца месяца, иначе «15.03.2027». */
function fmtExp(exp) {
  if (!exp) return '';
  const y = +exp.slice(0, 4), mo = +exp.slice(5, 7), d = +exp.slice(8, 10);
  return (d === new Date(y, mo, 0).getDate() ? '' : pad(d) + '.') + pad(mo) + '.' + y;
}
function medStatus(m) {
  if (m.buy) return 'buy';
  if (!m.exp) return 'ok';
  const d = daysBetween(todayStr(), m.exp);
  return d < 0 ? 'expired' : d <= 30 ? 'soon' : 'ok';
}
const medNeedsBuy = m => m.buy || (m.min > 0 && m.qty <= m.min);
const medQty = m => String(m.qty).replace('.', ',') + ' ' + (m.unit === 'уп' ? 'уп.' : m.unit);
const medIcon = m => (MED_FORMS[m.form] || MED_FORMS.other)[0];
const medNorm = s => String(s || '').toLowerCase().replace(/ё/g, 'е');
/** Поиск по названию и «от чего»: «голова» найдёт «от головной боли» — сравнивается начало слова. */
function medMatch(m, q) {
  const hay = medNorm([m.name, m.for, m.note, m.who, m.place, (MED_FORMS[m.form] || [])[1]].join(' '));
  return medNorm(q).split(/[\s,]+/).filter(Boolean).every(w => hay.indexOf(w.length > 4 ? w.slice(0, Math.max(4, w.length - 2)) : w) >= 0);
}

/** Что обычно держат в домашней аптечке — чтобы подсказать, чего не хватает. Не медицинский совет. */
const MED_KIT = [
  ['Жаропонижающее', /жар|температ|парацетамол|панадол|ибупро|нурофен|эффералган|цефекон/],
  ['Обезболивающее', /бол|анальг|ибупро|нурофен|кеторол|кетанов|найз|нимесул|спазм|шпа|пенталгин|цитрамон|парацетамол/],
  ['От аллергии', /аллерг|антигистамин|супрастин|зиртек|зодак|цетрин|лоратадин|эриус|кларитин|тавегил|фенистил/],
  ['При отравлении (сорбент)', /отравл|сорбент|уголь|смекта|энтеросгель|полисорб|фильтрум|диаре|понос/],
  ['Антисептик для ран', /антисепт|хлоргексидин|мирамистин|перекис|йод|зелен|бетадин|ран[аыу]?\b|порез|ссадин/],
  ['Пластырь и бинт', /пластыр|бинт|перевяз|салфетк|вата/, 'band'],
  ['Термометр', /термометр|градусник/],
  ['От изжоги и для желудка', /изжог|желуд|живот|ренни|гевискон|фосфалюгел|омепразол|мезим|панкреатин|фестал/],
  ['Средство от насморка', /нос|насморк|ринит|називин|отривин|ксилометазолин|снуп|тизин|маример|аква ?марис|аквалор/],
  ['Средство для горла', /горл|ангин|стрепсил|тантум|гексорал|лизобакт|граммидин|фарингосепт/]
];
function medKitMissing() {
  return MED_KIT.filter(k => !state.meds.some(m => (k[2] && m.form === k[2]) || k[1].test(medNorm(m.name + ' ' + m.for))));
}

function openMedForm(m, preset) {
  const f = m ? clone(m) : Object.assign({ name: '', form: 'pill', qty: 0, unit: 'шт', exp: '', for: '', who: '', place: '', note: '', min: 0, buy: false }, preset || {});
  const bought = !!(m && m.buy);
  openSheet(m ? (bought ? 'Купить: ' + m.name : m.name) : 'Новое лекарство', (body, close) => {
    const name = el('input', { maxLength: 80, placeholder: 'Например: Нурофен 200 мг', value: f.name });
    const forms = el('div', { class: 'chips' });
    Object.keys(MED_FORMS).forEach(k => forms.appendChild(el('button', { type: 'button', class: 'chip' + (f.form === k ? ' on' : ''), onclick: e => {
      f.form = k; [].forEach.call(forms.children, b => b.classList.remove('on')); e.currentTarget.classList.add('on');
    } }, MED_FORMS[k][0] + ' ' + MED_FORMS[k][1])));
    const forIn = el('input', { maxLength: 120, placeholder: 'Температура, голова, аллергия…', value: f.for });
    const hint = el('small', { class: 'muted exphint' });
    const showHint = () => {
      const v = parseExp(exp.value);
      hint.className = 'muted exphint';
      if (v === null) { hint.textContent = 'Не понял дату — напишите как на упаковке: 03.2027'; hint.className = 'exp exphint'; return; }
      if (!v) { hint.textContent = 'Можно не указывать'; return; }
      const d = daysBetween(todayStr(), v);
      hint.textContent = 'Годен до ' + fmtDate(v) + (d < 0 ? ' — уже просрочен' : d <= 30 ? ' — осталось ' + daysWord(d) : '');
      if (d < 0) hint.className = 'exp exphint';
    };
    const exp = el('input', { inputMode: 'numeric', maxLength: 10, placeholder: 'ММ.ГГГГ — как на упаковке', value: fmtExp(f.exp), oninput: showHint });
    showHint();
    const qty = el('input', { inputMode: 'decimal', value: f.qty ? String(f.qty).replace('.', ',') : '', placeholder: '0', style: 'text-align:center' });
    const num = v => Math.max(0, Math.round((parseFloat(String(v).replace(',', '.')) || 0) * 10) / 10);
    const step = n => { qty.value = String(Math.max(0, num(qty.value) + n)).replace('.', ','); };
    let unit = f.unit;
    const min = el('input', { inputMode: 'numeric', value: f.min ? String(f.min) : '', placeholder: 'не следить' });
    const who = el('input', { maxLength: 60, placeholder: 'Для всех', value: f.who });
    const place = el('input', { maxLength: 60, placeholder: 'Например: шкафчик в ванной', value: f.place });
    const note = el('textarea', { maxLength: 1000, placeholder: 'Как принимать, дозировка, что сказал врач', value: f.note });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const nm = name.value.trim(), ex = parseExp(exp.value);
      if (!nm) { toast('Как называется лекарство?'); name.focus(); return; }
      if (ex === null) { toast('Срок годности — как на упаковке, например 03.2027'); exp.focus(); return; }
      const r = { name: nm, form: f.form, qty: num(qty.value), unit, exp: ex, for: forIn.value.trim(), who: who.value.trim(), place: place.value.trim(), note: note.value.trim(),
        min: Math.max(0, Math.round(+min.value) || 0), buy: false };
      if (m) touch(Object.assign(m, r)); else state.meds.push(touch(Object.assign({ id: uid() }, r)));
      close(); commit(); scheduleRemindersSoon();
      toast(bought ? '✓ Куплено — убрано из списка покупок' : m ? 'Сохранено' : 'Лекарство добавлено');
    } },
    field('Название', name),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Что это'), forms),
    field('От чего', forIn),
    el('label', { class: 'f' }, el('span', { class: 'lbl' }, 'Срок годности'), exp, hint),
    el('div', { class: 'two' },
      el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Осталось'), el('div', { class: 'row qtyrow' },
        el('button', { type: 'button', class: 'small', 'aria-label': 'Меньше', onclick: () => step(-1) }, '−'), qty,
        el('button', { type: 'button', class: 'small', 'aria-label': 'Больше', onclick: () => step(1) }, '＋'))),
      field('Единицы', selectOf(MED_UNITS.map(u => [u, u === 'уп' ? 'упаковок' : u === 'шт' ? 'штук' : u === 'доз' ? 'доз' : u]), unit, v => { unit = v; }, 'Единицы'))),
    field('Напомнить купить, когда останется', min),
    el('div', { class: 'two' }, field('Для кого', who), field('Где лежит', place)),
    field('Заметка', note),
    el('div', { class: 'row', style: 'flex-wrap:wrap' },
      el('button', { class: 'primary grow' }, bought ? '✓ Купил — сохранить' : m ? 'Сохранить' : 'Добавить'),
      m && !bought && m.qty > 0 ? el('button', { type: 'button', onclick: () => {
        m.qty = Math.max(0, Math.round((m.qty - 1) * 10) / 10); touch(m); close(); commit();
        toast('Осталось: ' + medQty(m) + (medNeedsBuy(m) ? ' — пора купить, добавлено в список' : ''));
      } }, '−1 Принял') : null,
      m ? el('button', { type: 'button', class: 'danger', onclick: () => { close(); medDiscard([m], medStatus(m) === 'expired'); } }, bought ? 'Убрать' : medStatus(m) === 'expired' ? 'Выбросить' : 'Закончилось') : null)));
    if (bought) setTimeout(() => exp.focus(), 50); else if (!m) setTimeout(() => name.focus(), 50);
  });
}
/** Закончилось или выбросили: купить снова или убрать совсем. */
function medDiscard(list, expired) {
  const one = list.length === 1, what = one ? '«' + list[0].name + '»' : list.length + ' ' + plural(list.length, 'лекарство', 'лекарства', 'лекарств');
  const gone = () => { const ids = list.map(m => m.id); state.meds = state.meds.filter(m => ids.indexOf(m.id) < 0); };
  if (one && list[0].buy) { if (confirm('Убрать ' + what + ' из списка покупок?')) { gone(); commit(); scheduleRemindersSoon(); } return; }
  openSheet(expired ? 'Просрочено: ' + (one ? list[0].name : list.length) : list[0].name, (body, close) => {
    body.appendChild(el('p', { class: 'muted', style: 'margin-top:0' }, expired ? 'Просроченные лекарства лучше не принимать. Что сделать с ' + (one ? 'ним' : 'ними') + '?' : 'Лекарство закончилось или его выбросили?'));
    body.appendChild(el('div', { class: 'card', style: 'margin:0' },
      el('button', { class: 'item', onclick: () => {
        list.forEach(m => touch(Object.assign(m, { buy: true, qty: 0, exp: '' }))); close(); commit(); scheduleRemindersSoon();
        toast('🛒 В списке покупок: ' + what);
      } }, el('span', { class: 'ic' }, '🛒'), el('span', { class: 't' }, el('b', null, expired ? 'Выбросить и купить снова' : 'Купить снова'), el('small', null, 'Останется в аптечке — в списке покупок'))),
      el('button', { class: 'item', onclick: () => { gone(); close(); commit(); scheduleRemindersSoon(); toast('Убрано из аптечки: ' + what); } },
        el('span', { class: 'ic' }, '🗑️'), el('span', { class: 't' }, el('b', null, expired ? 'Выбросить совсем' : 'Убрать совсем'), el('small', null, 'Больше не нужно')))));
  });
}

let medQ = '', medF = 'all';
screens.meds = view => {
  view.appendChild(header('💊 Аптечка', [
    el('button', { class: 'ghost', 'aria-label': 'Курс лечения', title: 'Курс лечения', onclick: () => go('courses') }, '⏰'),
    el('button', { class: 'ghost', 'aria-label': 'Экстренная медкарта', title: 'Экстренная медкарта', onclick: () => go('medcard') }, '🚑')]));
  const act = activeCourses();
  if (act.length) { const cc = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, '⏰ Курс лечения'), el('button', { class: 'small ghost', onclick: () => go('courses') }, 'Все'))); act.forEach(x => cc.appendChild(courseRow(x))); view.appendChild(cc); }
  const all = state.meds, by = { expired: [], soon: [], buy: [] };
  all.forEach(m => { const s = medStatus(m); if (by[s]) by[s].push(m); if (s !== 'buy' && medNeedsBuy(m)) by.buy.push(m); });
  if (!all.length) {
    view.appendChild(el('div', { class: 'card empty' }, el('div', { style: 'font-size:44px' }, '💊'),
      el('p', null, 'Запишите лекарства из домашней аптечки — приложение напомнит, когда истекает срок годности, подскажет, что закончилось, и найдёт нужное по симптому: «голова», «аллергия», «живот».'),
      el('button', { class: 'primary', onclick: () => openMedForm() }, '＋ Добавить лекарство')));
    view.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap;margin-bottom:12px' },
      el('button', { class: 'grow', onclick: () => courseForm() }, '⏰ Курс лечения'), el('button', { class: 'grow', onclick: () => go('medcard') }, '🚑 Медкарта')));
    medKitCard(view);
    return;
  }
  if (by.expired.length) view.appendChild(el('div', { class: 'banner bad' },
    el('div', { class: 'grow' }, el('b', null, '⚠️ Просрочено: ' + by.expired.length), el('div', null, by.expired.map(m => m.name).join(', '))),
    el('button', { class: 'small', onclick: () => medDiscard(by.expired, true) }, 'Разобрать')));
  const counts = { all: all.filter(m => !m.buy).length, expired: by.expired.length, soon: by.soon.length, buy: by.buy.length };
  if (!counts[medF]) medF = 'all';
  const chips = el('div', { class: 'chips medf' });
  [['all', 'Все'], ['expired', '⚠️ Просрочено'], ['soon', '⏳ Скоро истекает'], ['buy', '🛒 Купить']].forEach(c => {
    if (c[0] !== 'all' && !counts[c[0]]) return;
    chips.appendChild(el('button', { class: 'chip' + (medF === c[0] ? ' on' : ''), onclick: () => { medF = c[0]; render(); } }, c[1] + ' · ' + counts[c[0]]));
  });
  view.appendChild(chips);
  const q = el('input', { type: 'search', class: 'medq', placeholder: 'Поиск: название или симптом', value: medQ, 'aria-label': 'Поиск в аптечке',
    oninput: () => { medQ = q.value; draw(); } });
  view.appendChild(q);
  const box = el('div');
  view.appendChild(box);
  const order = { expired: 0, soon: 1, ok: 2, buy: 3 };
  function draw() {
    box.textContent = '';
    let list = medF === 'buy' ? by.buy : medF === 'all' ? all.filter(m => !m.buy) : by[medF];
    if (medQ.trim()) list = all.filter(m => medMatch(m, medQ));
    list = list.slice().sort((a, b) => (order[medStatus(a)] - order[medStatus(b)]) || ((a.exp || '9') < (b.exp || '9') ? -1 : (a.exp || '9') > (b.exp || '9') ? 1 : 0));
    if (!list.length) { box.appendChild(el('div', { class: 'card empty' }, medQ.trim() ? 'Ничего не нашлось. Попробуйте другое слово или добавьте «от чего» в карточку лекарства.' : 'Пусто.')); return; }
    const c = el('div', { class: 'card' });
    list.forEach(m => c.appendChild(medRow(m)));
    if (medF === 'buy' && !medQ.trim()) c.appendChild(el('button', { class: 'small', style: 'margin-top:10px', onclick: () => copyText('Купить в аптеке:\n' + list.map(m => '— ' + m.name).join('\n'), 'Список покупок') }, '📋 Скопировать список для аптеки'));
    box.appendChild(c);
  }
  draw();
  view.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap;margin:4px 0 14px' },
    el('button', { class: 'primary grow', onclick: () => openMedForm() }, '＋ Лекарство'),
    el('button', { class: 'grow', onclick: () => courseForm() }, '⏰ Курс лечения'),
    el('button', { class: 'grow', onclick: () => go('medcard') }, '🚑 Медкарта')));
  medKitCard(view);
  if (notifCan()) {
    const cb = el('input', { type: 'checkbox', checked: state.settings.medPush !== false, onchange: () => { if (cb.checked) delete state.settings.medPush; else state.settings.medPush = false; commit(); scheduleReminders(); } });
    view.appendChild(el('div', { class: 'card' }, el('label', { class: 'row' }, cb, '🔔 Напоминать о сроках годности'),
      el('p', { class: 'muted', style: 'font-size:13px;margin:6px 0 0 28px' }, 'За месяц до конца срока и в последний день.')));
  }
};
function medRow(m) {
  const st = medStatus(m), d = m.exp ? daysBetween(todayStr(), m.exp) : 0;
  const bits = [m.for, m.who ? 'для: ' + m.who : '', m.place ? '📍 ' + m.place : '', st === 'buy' ? '' : m.qty ? 'осталось ' + medQty(m) : ''].filter(Boolean);
  const right = st === 'buy' ? el('span', { class: 'a' }, '🛒', el('small', null, 'купить'))
    : st === 'expired' ? el('span', { class: 'a exp' }, 'просрочен', el('small', null, 'с ' + fmtExp(m.exp)))
    : st === 'soon' ? el('span', { class: 'a warn' }, d ? 'ещё ' + daysWord(d) : 'последний день', el('small', null, 'до ' + fmtExp(m.exp)))
    : el('span', { class: 'a muted' }, m.exp ? 'до ' + fmtExp(m.exp) : '', medNeedsBuy(m) ? el('small', { class: 'warn' }, 'пора купить') : null);
  return el('button', { class: 'item med ' + st, onclick: () => openMedForm(m) }, el('span', { class: 'ic' }, medIcon(m)),
    el('span', { class: 't' }, el('b', null, m.name), bits.length ? el('small', null, bits.join(' · ')) : null), right);
}
function medKitCard(view) {
  const miss = medKitMissing();
  if (!miss.length) return;
  const c = el('div', { class: 'card' }, el('h2', null, '🧰 Чего нет в аптечке'),
    el('p', { class: 'muted', style: 'margin-top:0' }, 'Что обычно держат дома на всякий случай. Нажмите ＋, чтобы добавить в список покупок.'));
  miss.forEach(k => c.appendChild(el('div', { class: 'item' }, el('span', { class: 'ic' }, k[2] === 'band' ? '🩹' : k[0] === 'Термометр' ? '🌡️' : '💊'),
    el('span', { class: 't' }, el('b', null, k[0])),
    el('button', { class: 'small', 'aria-label': 'В список покупок: ' + k[0], onclick: () => {
      state.meds.push(touch({ id: uid(), name: k[0], form: k[2] || (k[0] === 'Термометр' ? 'device' : 'pill'), qty: 0, unit: 'шт', exp: '', for: '', who: '', place: '', note: '', min: 0, buy: true }));
      commit(); toast('🛒 В списке покупок: ' + k[0]);
    } }, '＋'))));
  c.appendChild(el('p', { class: 'muted', style: 'font-size:12px;margin-bottom:0' }, 'Это не медицинский совет: что держать дома и как принимать — лучше спросить у врача или фармацевта.'));
  view.appendChild(c);
}

/* на главной — только когда есть о чём сказать */
homeBlocks.meds = view => {
  const ex = [], soon = [], buy = [], t = todayStr(), today = state.courses.filter(c => courseOn(c, t));
  state.meds.forEach(m => { const s = medStatus(m); if (s === 'expired') ex.push(m); else if (s === 'soon') soon.push(m); if (medNeedsBuy(m)) buy.push(m); });
  if (!ex.length && !soon.length && !buy.length && !today.length) return;
  const row = (icon, title, list, f) => el('button', { class: 'item', onclick: () => { medF = f; medQ = ''; go('meds'); } }, el('span', { class: 'ic' }, icon),
    el('span', { class: 't' }, el('b', null, title + ': ' + list.length), el('small', null, list.slice(0, 4).map(m => m.name).join(', '))), el('span', { class: 'muted' }, '›'));
  view.appendChild(el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, '💊 Аптечка'), el('button', { class: 'small ghost', onclick: () => { medF = 'all'; go('meds'); } }, 'Открыть')),
    today.map(c => el('div', { class: 'item homedose' }, el('span', { class: 'ic' }, '⏰'),
      el('span', { class: 't' }, el('b', null, c.name), el('small', null, doseQty(c) + ' · день ' + (courseDayN(c, t) + 1) + ' из ' + c.days)), doseBtns(c, t))),
    ex.length ? row('⚠️', 'Просрочено', ex, 'expired') : null,
    soon.length ? row('⏳', 'Скоро истекает срок', soon, 'soon') : null,
    buy.length ? row('🛒', 'Купить', buy, 'buy') : null));
};
