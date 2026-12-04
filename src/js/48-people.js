/* ---------- люди ----------
   Личная база знакомых: контакты, дни рождения, увлечения, привычки, идеи подарков, история общения.
   Лежит в той же базе, что бюджет и пароли: шифруется мастер-паролем и синхронизируется через облако. */
const GROUPS = ['Семья', 'Друзья', 'Коллеги', 'Знакомые', 'Соседи', 'Учёба', 'Врачи и мастера'];
const ZODIAC = [[120, '♑ Козерог'], [219, '♒ Водолей'], [320, '♓ Рыбы'], [420, '♈ Овен'], [521, '♉ Телец'], [621, '♊ Близнецы'], [722, '♋ Рак'], [823, '♌ Лев'], [923, '♍ Дева'], [1023, '♎ Весы'], [1122, '♏ Скорпион'], [1221, '♐ Стрелец'], [1231, '♑ Козерог']];
const zodiac = md => { const n = +md.slice(0, 2) * 100 + +md.slice(3); return ZODIAC.find(z => n <= z[0])[1]; };
const plural = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k >= 2 && k <= 4 ? b : c; };
const years = n => n + ' ' + plural(n, 'год', 'года', 'лет');
const daysWord = n => n + ' ' + plural(n, 'день', 'дня', 'дней');

/** «05.03.1990», «5.3», «1990-03-05» → { bd: 'ММ-ДД', by: год или 0 }; пусто → { bd: '', by: 0 }; ошибка → null. */
function parseBday(s) {
  s = String(s || '').trim();
  if (!s) return { bd: '', by: 0 };
  let m = /^(\d{1,2})[.\/-](\d{1,2})(?:[.\/-](\d{4}))?\.?$/.exec(s), d, mo, y = 0;
  if (m) { d = +m[1]; mo = +m[2]; y = +m[3] || 0; }
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(2024, mo, 0).getDate()) return null;
  if (y && (y < 1900 || y > new Date().getFullYear())) return null;
  return { bd: pad(mo) + '-' + pad(d), by: y };
}
const bdInput = (md, y) => md ? md.slice(3) + '.' + md.slice(0, 2) + (y ? '.' + y : '') : '';
const fmtMd = (md, y) => md ? +md.slice(3) + ' ' + MONTHS_GEN[+md.slice(0, 2) - 1] + (y ? ' ' + y : '') : '';
/** Ближайшая дата (сегодня или позже), когда наступит день ММ-ДД. 29 февраля в обычный год — 28-го. */
function nextOccur(md, from) {
  from = from || todayStr();
  for (let y = +from.slice(0, 4); ; y++) {
    const mo = +md.slice(0, 2), d = Math.min(+md.slice(3), new Date(y, mo, 0).getDate()), s = y + '-' + pad(mo) + '-' + pad(d);
    if (s >= from) return s;
  }
}
const personAge = p => { if (!p.bd || !p.by) return null; const t = todayStr(); return +t.slice(0, 4) - p.by - (t.slice(5) < p.bd ? 1 : 0); };
const lastContact = p => p.log.filter(o => o.k !== 'note').reduce((m, o) => o.d > m ? o.d : m, '');
/** Сколько дней назад пора было связаться (>= 0 — пора), либо null, если напоминание не нужно. */
function contactDue(p) {
  if (!p.every) return null;
  return daysBetween(lastContact(p) || p.created, todayStr()) - p.every;
}
/** Ближайшие дни рождения и важные даты всех людей: [{ p, date, title, turns }], по возрастанию даты. */
function peopleEvents(days) {
  const t = todayStr(), lim = addDays(t, days), out = [];
  state.people.forEach(p => {
    if (p.bd) { const d = nextOccur(p.bd); if (d <= lim) out.push({ p, date: d, title: 'День рождения', icon: '🎂', turns: p.by ? +d.slice(0, 4) - p.by : 0 }); }
    p.dates.forEach(x => { const d = nextOccur(x.d); if (d <= lim) out.push({ p, date: d, title: x.t, icon: '📅', turns: x.y ? +d.slice(0, 4) - x.y : 0 }); });
    if (p.since && p.since.length === 10) { const d = nextOccur(p.since.slice(5)), n = +d.slice(0, 4) - +p.since.slice(0, 4); if (d <= lim && n >= 1) out.push({ p, date: d, title: 'Годовщина знакомства', icon: '🤝', turns: n }); }
  });
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.p.name.localeCompare(b.p.name, 'ru'));
}
const whenWord = d => { const n = daysBetween(todayStr(), d); return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : 'через ' + daysWord(n); };

/* ----- фото ----- */
const avatarCache = {};
const AV_COLORS = ['#3b6cf6', '#2f8f55', '#9b5de5', '#d6453d', '#e2962b', '#35a3b8', '#d6457c', '#6b7385'];
function avatar(p, size) {
  const ini = p.name.trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
  let h = 0;
  for (let i = 0; i < p.name.length; i++) h = (h * 31 + p.name.charCodeAt(i)) >>> 0;
  const a = el('span', { class: 'av', style: 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.38) + 'px;background:' + AV_COLORS[h % AV_COLORS.length] }, ini);
  if (p.photo) {
    const put = url => { if (url && IMG_RE.test(url)) { a.textContent = ''; a.appendChild(el('img', { src: url, alt: '' })); } };
    if (avatarCache[p.photo]) put(avatarCache[p.photo]);
    else rget(p.photo).then(url => { if (url) { avatarCache[p.photo] = url; put(url); } });
  }
  return a;
}
/** Квадратная миниатюра из выбранного фото. */
function squareImage(file, side) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height), c = document.createElement('canvas');
      c.width = c.height = Math.min(side, s);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
    img.src = url;
  });
}

/* ----- ссылки ----- */
function openLink(u) {
  if (/^https?:/i.test(u)) { openUrl(u); return; }
  try { if (bridge && bridge.openUrl) { bridge.openUrl(u); return; } } catch (e) { /* ниже */ }
  location.href = u;
}
/** Адрес, который откроет контакт: звонилку, почту, мессенджер, карту. '' — открыть нечем. */
function contactLink(c) {
  const v = c.v.trim(), digits = v.replace(/[^\d+]/g, ''), nick = v.replace(/^@/, '').replace(/^https?:\/\/[^/]+\//i, '').replace(/[/?#].*$/, '');
  if (/^https?:\/\//i.test(v)) return v;
  if (c.k === 'phone') return digits.length >= 3 ? 'tel:' + digits : '';
  if (c.k === 'email') return /^[^\s@]+@[^\s@]+$/.test(v) ? 'mailto:' + v : '';
  if (c.k === 'tg') return /^\+?\d[\d\s()-]{6,}$/.test(v) ? 'https://t.me/' + (digits[0] === '+' ? digits : '+' + digits) : /^[\w.]{3,}$/.test(nick) ? 'https://t.me/' + nick : '';
  if (c.k === 'wa') return digits.replace(/\D/g, '').length >= 7 ? 'https://wa.me/' + digits.replace(/\D/g, '') : '';
  if (c.k === 'vk') return /^[\w.]{2,}$/.test(nick) ? 'https://vk.com/' + nick : '';
  if (c.k === 'ig') return /^[\w.]{2,}$/.test(nick) ? 'https://instagram.com/' + nick : '';
  if (c.k === 'web') return webUrl(v);
  if (c.k === 'addr') return 'https://yandex.ru/maps/?text=' + encodeURIComponent(v);
  return '';
}

/* ----- список ----- */
let pq = '', pfilter = 'all', psort = 'name', curPerson = '';
const personById = id => state.people.find(p => p.id === id);
function personSub(p) {
  const parts = [p.group], tm = personTime(p);
  if (tm) parts.push((tm.night ? '🌙 ' : '🕑 ') + tm.text);
  if (p.bd) { const d = nextOccur(p.bd), n = daysBetween(todayStr(), d); if (n <= 30) parts.push('🎂 ' + whenWord(d)); }
  const due = contactDue(p);
  if (due !== null && due >= 0) parts.push('⏰ пора связаться');
  if (parts.filter(Boolean).length < 2) parts.push(p.work || p.city || (p.skills.length ? '🛠 ' + p.skills.slice(0, 2).join(', ') : '') || p.likes.slice(0, 3).join(', '));
  return parts.filter(Boolean).join(' · ') || '—';
}
function deletePerson(p) {
  state.people = state.people.filter(i => i !== p);
  state.peopleTrash.push(Object.assign({}, p, { deletedAt: todayStr() }));
  commit(); toast('Перенесено в корзину на 30 дней');
}
function eventRow(e, withName) {
  return el('button', { class: 'item', onclick: () => { curPerson = e.p.id; go('person'); } }, avatar(e.p, 40),
    el('span', { class: 't' }, el('b', null, withName ? e.p.name : e.title), el('small', null, (withName ? e.icon + ' ' + e.title : fmtDate(e.date)) + (e.turns > 0 ? ' · ' + (e.title === 'День рождения' ? 'исполнится ' + e.turns : years(e.turns)) : ''))),
    el('span', { class: 'a' + (e.date === todayStr() ? ' inc' : '') }, whenWord(e.date), withName ? el('small', null, fmtDate(e.date)) : null));
}
function peopleHomeBlock(view) {
  const ev = peopleEvents(14), due = state.people.filter(p => { const d = contactDue(p); return d !== null && d >= 0; });
  if (!ev.length && !due.length) return;
  const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, '👥 Люди'), el('button', { class: 'small ghost', onclick: () => go('people', true) }, 'Все')));
  ev.slice(0, 4).forEach(e => c.appendChild(eventRow(e, true)));
  if (due.length) c.appendChild(el('button', { class: 'item', onclick: () => { pfilter = 'due'; go('people', true); } }, el('span', { class: 'ic' }, '⏰'),
    el('span', { class: 't' }, el('b', null, 'Пора связаться: ' + due.length), el('small', null, due.slice(0, 4).map(p => p.name).join(', '))), el('span', { class: 'muted' }, '›')));
  view.appendChild(c);
}
screens.people = view => {
  view.appendChild(header('Люди', [
    el('button', { class: 'ghost', 'aria-label': 'Кто что умеет', title: 'Кто что умеет', onclick: () => go('skills') }, '🛠'),
    el('button', { class: 'ghost', 'aria-label': 'Календарь дат', title: 'Дни рождения и важные даты', onclick: () => go('pdates') }, '🎂'),
    el('button', { class: 'ghost', 'aria-label': 'Импорт, экспорт, корзина', title: 'Импорт, экспорт, корзина', onclick: peopleMenu }, '⋯')]));
  if (!state.people.length) {
    view.appendChild(el('div', { class: 'card empty' }, el('div', { style: 'font-size:44px' }, '👥'),
      el('p', null, 'Здесь будет ваша личная база людей: кто чем увлекается, что любит и не любит, когда день рождения, что подарить и о чём вы говорили в прошлый раз.'),
      el('div', { class: 'row', style: 'justify-content:center;flex-wrap:wrap' }, el('button', { class: 'primary', onclick: () => openPersonForm() }, '＋ Добавить человека'), el('button', { onclick: peopleMenu }, '📥 Импорт контактов'))));
    if (!dek) view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, '🔐 Чтобы сведения о людях хранились зашифрованными, поставьте мастер-пароль в настройках.'));
    return;
  }
  const ev = peopleEvents(7);
  if (ev.length) view.appendChild(el('div', { class: 'hscroll' }, ev.map(e => el('button', { class: 'acc', onclick: () => { curPerson = e.p.id; go('person'); } },
    el('div', { class: 'row', style: 'gap:6px' }, avatar(e.p, 28), el('b', { style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:120px' }, e.p.name.split(' ')[0])),
    el('div', { class: 'n' }, e.icon + ' ' + e.title), el('div', { class: 'v' + (e.date === todayStr() ? ' inc' : '') }, whenWord(e.date))))));
  const list = el('div');
  const draw = () => {
    list.textContent = '';
    const q = pq.trim().toLowerCase();
    let items = state.people.filter(p => {
      if (pfilter === 'fav' && !p.fav) return false;
      if (pfilter === 'due') { const d = contactDue(p); if (d === null || d < 0) return false; }
      if (pfilter[0] === '/' && p.group !== pfilter.slice(1)) return false;
      if (pfilter[0] === '#' && p.tags.indexOf(pfilter.slice(1)) < 0) return false;
      return !q || [p.name, p.nick, p.group, p.city, p.work, p.met, p.habits, p.character, p.food, p.note, p.tags.join(' '), p.likes.join(' '), p.dislikes.join(' '), p.skills.join(' '), p.contacts.map(c => c.v).join(' '), p.gifts.map(g => g.t).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0
        || (p.skills.length && skillHits(p, skillStems(q))[0] > 0);
    });
    const key = psort === 'bday' ? p => (p.bd ? nextOccur(p.bd) : '9') : psort === 'seen' ? p => lastContact(p) || '0' : null;
    items.sort((a, b) => key ? (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) : (b.fav - a.fav) || a.name.localeCompare(b.name, 'ru'));
    if (!items.length) { list.appendChild(el('div', { class: 'card empty' }, pfilter === 'due' ? 'Со всеми на связи 👍' : 'Никого не найдено')); return; }
    const c = el('div', { class: 'card' });
    items.forEach(p => c.appendChild(el('button', { class: 'item', onclick: () => { curPerson = p.id; go('person'); } }, avatar(p, 40),
      el('span', { class: 't' }, el('b', null, (p.fav ? '⭐ ' : '') + p.name + (p.nick ? ' «' + p.nick + '»' : '')), el('small', null, psort === 'seen' ? (lastContact(p) ? 'общались ' + dayLabel(lastContact(p)).toLowerCase() : 'общение не отмечено') : personSub(p))),
      el('span', { class: 'muted' }, '›'))));
    list.appendChild(c);
  };
  const groups = Array.from(new Set(state.people.map(p => p.group).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ru'));
  const tags = Array.from(new Set([].concat.apply([], state.people.map(p => p.tags)))).sort((a, b) => a.localeCompare(b, 'ru'));
  const dueN = state.people.filter(p => { const d = contactDue(p); return d !== null && d >= 0; }).length;
  if ((pfilter[0] === '/' && groups.indexOf(pfilter.slice(1)) < 0) || (pfilter[0] === '#' && tags.indexOf(pfilter.slice(1)) < 0) || (pfilter === 'due' && !dueN)) pfilter = 'all';
  const chips = el('div', { class: 'chips', style: 'margin-bottom:10px' });
  [['all', 'Все ' + state.people.length], ['fav', '⭐ Близкие']].concat(dueN ? [['due', '⏰ Пора связаться ' + dueN]] : [], groups.map(g => ['/' + g, g]), tags.map(t => ['#' + t, '#' + t])).forEach(p =>
    chips.appendChild(el('button', { class: 'chip' + (pfilter === p[0] ? ' on' : ''), onclick: e => { pfilter = p[0]; [].forEach.call(chips.children, b => b.classList.remove('on')); e.currentTarget.classList.add('on'); draw(); } }, p[1])));
  view.appendChild(el('div', { class: 'row', style: 'margin-bottom:10px' },
    el('div', { class: 'grow' }, el('input', { type: 'search', placeholder: '🔍 Имя, увлечение, город, телефон…', value: pq, 'aria-label': 'Поиск', oninput: e => { pq = e.target.value; draw(); } })),
    el('div', { style: 'flex:none;width:132px' }, selectOf([['name', 'По имени'], ['bday', 'По дню рождения'], ['seen', 'Давно не общались']], psort, v => { psort = v; draw(); }))));
  view.appendChild(chips);
  view.appendChild(list);
  draw();
};
function peopleMenu() {
  openSheet('Люди', (body, close) => {
    const file = el('input', { type: 'file', accept: '.vcf,text/vcard,text/x-vcard', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) { close(); importVcards(f); } } });
    const item = (ic, t, s, fn) => el('button', { class: 'item', onclick: fn }, el('span', { class: 'ic' }, ic), el('span', { class: 't' }, el('b', null, t), el('small', null, s)));
    body.appendChild(el('div', null,
      item('📥', 'Импорт контактов', 'Файл .vcf: в «Контактах» телефона — Экспорт, в Google Контактах — «Экспортировать → vCard»', () => file.click()),
      item('📤', 'Экспорт контактов', 'Файл .vcf для телефонной книги: имена, телефоны, почта, дни рождения', () => { close(); exportVcards(); }),
      item('🎂', 'Календарь дат', 'Дни рождения и важные даты на год вперёд', () => { close(); go('pdates'); }),
      item('🛠', 'Кто что умеет', 'Кто поможет с машиной, ремонтом, налогами', () => { close(); go('skills'); }),
      item('⏳', 'Отсчёты', '«До отпуска 23 дня» — видно на главной', () => { close(); go('countdowns'); }),
      item('🗑️', 'Корзина', state.peopleTrash.length ? 'Записей: ' + state.peopleTrash.length : 'Удалённые карточки за 30 дней', () => { close(); go('ptrash'); }), file));
  });
}

/* ----- карточка человека ----- */
function addMeet(p, kind) {
  openSheet('Отметить общение', (body, close) => {
    const f = { k: kind || 'meet' };
    const d = dateInput(todayStr(), null, { max: todayStr() }), t = el('textarea', { rows: 3, maxLength: 1000, placeholder: 'О чём говорили, что узнали нового, о чём договорились' });
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      p.log.push({ id: uid(), d: d.value || todayStr(), k: f.k, t: t.value.trim() });
      touch(p); close(); commit();
    } }, seg(Object.keys(MEET_KINDS).map(k => ({ value: k, label: MEET_KINDS[k][0] + ' ' + MEET_KINDS[k][1] })), f.k, v => { f.k = v; }),
    field('Когда', d), field('Заметка', t), el('button', { class: 'primary', style: 'width:100%' }, 'Сохранить')));
    setTimeout(() => t.focus(), 50);
  });
}
screens.person = view => {
  const p = personById(curPerson);
  if (!p) { view.appendChild(header('Люди')); view.appendChild(el('div', { class: 'card empty' }, 'Карточка не найдена — возможно, её удалили на другом устройстве.')); return; }
  view.appendChild(header('', [
    el('button', { class: 'ghost', 'aria-label': 'Избранное', onclick: () => { p.fav = !p.fav; touch(p); commit(); } }, p.fav ? '★' : '☆'),
    el('button', { class: 'ghost', 'aria-label': 'Изменить', onclick: () => openPersonForm(p) }, '✎')]));
  const age = personAge(p), lc = lastContact(p), due = contactDue(p);
  const av = avatar(p, 76);
  if (p.photo) { av.style.cursor = 'pointer'; av.onclick = () => rget(p.photo).then(u => { if (u) viewImage(u); }); }
  view.appendChild(el('div', { class: 'card', style: 'text-align:center' }, el('div', { style: 'display:flex;justify-content:center;margin-bottom:8px' }, av),
    el('h1', null, p.name), p.nick ? el('div', { class: 'muted' }, '«' + p.nick + '»') : null,
    el('div', { class: 'muted', style: 'margin-top:4px' }, [p.group, p.work, p.city].filter(Boolean).join(' · ')), personTimeLine(p),
    p.tags.length ? el('div', { class: 'chips', style: 'justify-content:center;margin-top:8px' }, p.tags.map(t => el('span', { class: 'chip tagchip' }, '#' + t))) : null,
    el('div', { class: 'row', style: 'justify-content:center;flex-wrap:wrap;margin-top:12px' },
      p.contacts.filter(c => contactLink(c)).slice(0, 4).map(c => el('button', { title: CONTACT_KINDS[c.k][1] + ': ' + c.v, 'aria-label': CONTACT_KINDS[c.k][1], onclick: () => callGuard(p, c, () => openLink(contactLink(c))) }, CONTACT_KINDS[c.k][0] + ' ' + CONTACT_KINDS[c.k][1])),
      el('button', { class: 'primary', onclick: () => addMeet(p) }, '＋ Общались'))));
  if (due !== null && due >= 0) view.appendChild(el('div', { class: 'banner' }, el('div', { class: 'grow' }, el('b', null, '⏰ Пора связаться'),
    el('div', null, lc ? 'Последний раз общались ' + daysWord(daysBetween(lc, todayStr())) + ' назад' : 'Общение ещё не отмечено')), el('button', { class: 'small primary', onclick: () => addMeet(p, 'call') }, 'Отметить')));
  const card = (title, ...kids) => { const c = el('div', { class: 'card' }, el('h2', null, title), kids); view.appendChild(c); return c; };
  const kv = (k, v) => v ? el('div', { class: 'kv' }, el('span', null, k), el('b', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, v)) : null;

  // даты
  const evs = peopleEvents(366).filter(e => e.p === p);
  if (p.bd || p.dates.length || p.since) card('🎂 Даты',
    p.bd ? el('div', { class: 'kv' }, el('span', null, 'День рождения'), el('b', null, fmtMd(p.bd, p.by) + (age !== null ? ' · ' + years(age) : ''))) : null,
    p.bd ? el('div', { class: 'kv' }, el('span', null, 'Знак зодиака'), el('b', null, zodiac(p.bd))) : null,
    p.since ? el('div', { class: 'kv' }, el('span', null, '🤝 Знакомы'), el('b', { class: 'since' }, sinceText(p.since))) : null,
    evs.map(e => el('div', { class: 'kv' }, el('span', null, e.icon + ' ' + e.title + (e.turns > 0 ? ' (' + (e.title === 'День рождения' ? 'исполнится ' + e.turns : years(e.turns)) + ')' : '')),
      el('b', { class: daysBetween(todayStr(), e.date) <= 14 ? 'warn' : '' }, whenWord(e.date) + ', ' + fmtDate(e.date)))));

  // контакты
  if (p.contacts.length) card('📇 Контакты', p.contacts.map(c => el('div', { class: 'srow' },
    el('div', { class: 'grow' }, el('small', { class: 'muted' }, CONTACT_KINDS[c.k][0] + ' ' + CONTACT_KINDS[c.k][1]), el('div', { class: 'sv tap', title: contactLink(c) ? 'Нажмите, чтобы открыть' : 'Нажмите, чтобы скопировать', onclick: () => contactLink(c) ? callGuard(p, c, () => openLink(contactLink(c))) : copyText(c.v, CONTACT_KINDS[c.k][1]) }, c.v)),
    contactLink(c) ? el('button', { class: 'small', 'aria-label': 'Открыть', onclick: () => callGuard(p, c, () => openLink(contactLink(c))) }, '↗') : null,
    el('button', { class: 'small', 'aria-label': 'Скопировать', onclick: () => copyText(c.v, CONTACT_KINDS[c.k][1]) }, '📋'))));

  // о человеке
  const chipsOf = (list, cls) => el('div', { class: 'chips', style: 'margin-bottom:10px' }, list.map(t => el('span', { class: 'chip ' + cls }, t)));
  if (p.likes.length || p.dislikes.length || p.skills.length || p.habits || p.character || p.food || p.sizes || p.met || p.fields.length) card('💡 О человеке',
    p.skills.length ? el('div', null, el('div', { class: 'lbl' }, 'Умеет, может помочь'), chipsOf(p.skills.map(s => '🛠 ' + s), 'skillchip')) : null,
    p.likes.length ? el('div', null, el('div', { class: 'lbl' }, 'Увлечения и что любит'), chipsOf(p.likes, 'likechip')) : null,
    p.dislikes.length ? el('div', null, el('div', { class: 'lbl' }, 'Не любит, нельзя'), chipsOf(p.dislikes, 'nochip')) : null,
    kv('Привычки', p.habits), kv('Характер', p.character), kv('Еда и напитки', p.food), kv('Размеры', p.sizes), kv('Как познакомились', p.met),
    p.fields.map(f => kv(f.k || 'Поле', f.v)));

  // подарки
  const gin = el('input', { maxLength: 120, placeholder: 'Идея подарка — запишите, пока не забыли', 'aria-label': 'Идея подарка' });
  card('🎁 Идеи подарков',
    p.gifts.map(g => el('div', { class: 'row', style: 'padding:5px 0' },
      el('input', { type: 'checkbox', checked: g.done, 'aria-label': 'Подарено', onchange: e => { g.done = e.target.checked; if (g.done) p.log.push({ id: uid(), d: todayStr(), k: 'gift', t: g.t }); touch(p); commit(); } }),
      el('span', { class: 'grow', style: g.done ? 'text-decoration:line-through;color:var(--muted)' : '' }, g.t),
      el('button', { class: 'small ghost', 'aria-label': 'Убрать идею', onclick: () => { p.gifts = p.gifts.filter(x => x !== g); touch(p); commit(); } }, '✕'))),
    el('form', { class: 'row', style: 'margin-top:8px', onsubmit: e => { e.preventDefault(); const v = gin.value.trim(); if (!v) return; p.gifts.push({ id: uid(), t: v, done: false }); touch(p); commit(); } },
      el('div', { class: 'grow' }, gin), el('button', { class: 'small' }, '＋')),
    p.gifts.some(g => g.done) ? null : el('p', { class: 'muted', style: 'font-size:13px;margin-bottom:0' }, 'Отметьте галочкой, когда подарите, — подарок запишется в историю.'));

  // связи
  const rels = p.rel.map(r => ({ r, o: personById(r.p) })).filter(x => x.o);
  const back = state.people.filter(o => o !== p && o.rel.some(r => r.p === p.id) && !rels.some(x => x.o === o));
  if (rels.length || back.length) card('🔗 Связи',
    rels.map(x => el('button', { class: 'item', onclick: () => { curPerson = x.o.id; go('person'); } }, avatar(x.o, 36), el('span', { class: 't' }, el('b', null, x.o.name), el('small', null, x.r.t || 'знакомы')), el('span', { class: 'muted' }, '›'))),
    back.map(o => el('button', { class: 'item', onclick: () => { curPerson = o.id; go('person'); } }, avatar(o, 36), el('span', { class: 't' }, el('b', null, o.name), el('small', null, 'указан(а) в его карточке')), el('span', { class: 'muted' }, '›'))));

  // деньги: долги из бюджета с тем же именем
  const nm = p.name.trim().toLowerCase(), first = nm.split(/\s+/)[0];
  const debts = state.debts.filter(d => { const n = d.person.trim().toLowerCase(); return debtLeft(d) > 0 && (n === nm || n === first || (p.nick && n === p.nick.toLowerCase())); });
  if (debts.length && !curProfile.kid) card('💰 Деньги', debts.map(d => el('div', { class: 'kv' }, el('span', null, d.dir === 'lent' ? 'Должен(на) мне' : 'Я должен'), el('b', { class: 'num ' + (d.dir === 'lent' ? 'inc' : 'exp') }, fmt(debtLeft(d))))),
    el('button', { class: 'small', style: 'margin-top:8px', onclick: () => go('debts') }, 'Открыть долги'));

  if (p.note) card('📝 Заметки', el('div', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, p.note));
  if (p.files.length) card('📎 Вложения', p.files.map(f => el('div', { class: 'srow' }, el('div', { class: 'grow' }, el('small', { class: 'muted' }, fileSize(f.size)), el('div', { class: 'sv' }, f.name)),
    el('button', { class: 'small', 'aria-label': 'Открыть вложение', onclick: () => openAttachment(f) }, /^image\/(jpeg|png|webp)$/.test(f.mime) ? '👁' : '⬇'))));

  // история
  const hist = card('🕓 История общения');
  hist.firstChild.replaceWith(el('div', { class: 'cardhead' }, el('h2', null, '🕓 История общения'), el('button', { class: 'small primary', onclick: () => addMeet(p) }, '＋ Запись')));
  hist.appendChild(el('div', { class: 'kv' }, el('span', null, 'Напоминать связаться'), el('b', null, EVERY_OPTS[p.every])));
  if (!p.log.length) hist.appendChild(el('div', { class: 'empty' }, 'Отмечайте встречи и звонки — будет видно, когда общались и о чём.'));
  p.log.slice().sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0).forEach(o => hist.appendChild(el('div', { class: 'item' }, el('span', { class: 'ic' }, MEET_KINDS[o.k][0]),
    el('span', { class: 't' }, el('b', null, MEET_KINDS[o.k][1] + ' · ' + dayLabel(o.d).toLowerCase()), o.t ? el('small', { style: 'white-space:pre-wrap;overflow:visible' }, o.t) : null),
    el('button', { class: 'small ghost', 'aria-label': 'Удалить запись', onclick: () => { if (confirm('Удалить эту запись из истории?')) { p.log = p.log.filter(x => x !== o); touch(p); commit(); } } }, '✕'))));

  view.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap' },
    el('button', { class: 'grow', onclick: () => openPersonForm(p) }, '✎ Изменить'),
    el('button', { class: 'danger', onclick: () => { if (confirm('Удалить карточку «' + p.name + '»? Она 30 дней пролежит в корзине.')) { navStack.pop(); deletePerson(p); } } }, 'Удалить')));
  view.appendChild(el('p', { class: 'muted', style: 'font-size:12px;text-align:center' }, 'В базе с ' + fmtDate(p.created, true)));
};

/* ----- форма ----- */
function openPersonForm(p) {
  const f = p ? clone(p) : { name: '', nick: '', group: pfilter[0] === '/' ? pfilter.slice(1) : '', tags: [], fav: false, photo: '', bd: '', by: 0, contacts: [], city: '', tz: '', work: '', met: '', since: '', skills: [], likes: [], dislikes: [], habits: '', character: '', food: '', sizes: '', note: '',
    gifts: [], dates: [], rel: [], log: [], every: 0, fields: [], files: [] };
  const added = [];
  openSheet(p ? 'Изменить карточку' : 'Новый человек', (body, close) => {
    const inp = (k, o) => el('input', Object.assign({ value: f[k], autocomplete: 'off' }, o));
    const area = (k, o) => el('textarea', Object.assign({ value: f[k], rows: 2 }, o));
    const name = inp('name', { maxLength: 80, placeholder: 'Имя и фамилия' }), nick = inp('nick', { maxLength: 40, placeholder: 'Как вы его называете' });
    const group = inp('group', { maxLength: 30, placeholder: 'Семья, друзья, коллеги…' });
    group.setAttribute('list', 'pgroups');
    const gl = el('datalist', { id: 'pgroups' }, Array.from(new Set(GROUPS.concat(state.people.map(i => i.group).filter(Boolean)))).map(n => el('option', { value: n })));
    const tags = el('input', { maxLength: 300, value: f.tags.join(', '), placeholder: 'через запятую: спортзал, поход, однокурсник', autocomplete: 'off' });
    const bday = el('input', { maxLength: 10, inputMode: 'numeric', value: bdInput(f.bd, f.by), placeholder: 'ДД.ММ.ГГГГ или ДД.ММ, если год неизвестен' });
    const city = inp('city', { maxLength: 60, placeholder: 'Где живёт' }), work = inp('work', { maxLength: 120, placeholder: 'Кем и где работает или учится' });
    const met = inp('met', { maxLength: 300, placeholder: 'Где, когда, через кого' });
    const since = el('input', { maxLength: 10, inputMode: 'numeric', value: sinceInput(f.since), placeholder: 'ДД.ММ.ГГГГ, ММ.ГГГГ или просто год', autocomplete: 'off' });
    const skills = el('textarea', { rows: 1, maxLength: 1300, value: f.skills.join(', '), placeholder: 'через запятую: электрик, чинит машины, юрист, английский', style: 'min-height:44px' });
    const tzs = tzSelect(f.tz, city);
    const likes = el('textarea', { rows: 2, maxLength: 1600, value: f.likes.join(', '), placeholder: 'через запятую: рыбалка, джаз, настолки, кофе, собаки' });
    const dislikes = el('textarea', { rows: 1, maxLength: 1600, value: f.dislikes.join(', '), placeholder: 'через запятую: опоздания, острое, аллергия на орехи', style: 'min-height:44px' });
    const habits = area('habits', { maxLength: 2000, placeholder: 'Встаёт в шесть, не берёт трубку после девяти, всегда пьёт чай с лимоном…' });
    const character = area('character', { maxLength: 2000, placeholder: 'Какой он: о чём любит говорить, на что обижается, что ценит' });
    const food = inp('food', { maxLength: 1000, placeholder: 'Любимые блюда и напитки, что не ест' }), sizes = inp('sizes', { maxLength: 300, placeholder: 'Одежда 48, обувь 42, кольцо 17' });
    const note = area('note', { maxLength: 5000, rows: 3, placeholder: 'Всё остальное: семья, дети, питомцы, истории, о чём спросить при встрече' });
    const fav = el('input', { type: 'checkbox', checked: f.fav });
    const rows = (list, make) => { const box = el('div'); box.add = x => { const r = make(x); box.appendChild(r); }; list.forEach(box.add); box.read = () => [].map.call(box.children, r => r.read()); return box; };
    const del = r => el('button', { type: 'button', class: 'small ghost', 'aria-label': 'Убрать', onclick: () => r().remove() }, '✕');
    // контакты
    const contacts = rows(f.contacts, c => {
      const k = selectOf(Object.keys(CONTACT_KINDS).map(x => [x, CONTACT_KINDS[x][0] + ' ' + CONTACT_KINDS[x][1]]), c.k, () => {}), v = el('input', { maxLength: 300, value: c.v, placeholder: 'Номер, ник или адрес', autocomplete: 'off', autocapitalize: 'off' });
      const r = el('div', { class: 'row', style: 'margin-bottom:8px' }, el('div', { style: 'flex:none;width:128px' }, k), el('div', { class: 'grow' }, v), del(() => r));
      r.read = () => ({ k: k.value, v: v.value.trim() });
      return r;
    });
    // важные даты
    const dates = rows(f.dates, d => {
      const t = el('input', { maxLength: 60, value: d.t, placeholder: 'Что за дата: свадьба, именины' }), v = el('input', { maxLength: 10, inputMode: 'numeric', value: bdInput(d.d, d.y), placeholder: 'ДД.ММ или ДД.ММ.ГГГГ' });
      const r = el('div', { class: 'row', style: 'margin-bottom:8px' }, el('div', { class: 'grow' }, t), el('div', { style: 'flex:none;width:132px' }, v), del(() => r));
      r.read = () => ({ t: t.value.trim(), raw: v.value.trim() });
      return r;
    });
    // связи с другими людьми
    const others = state.people.filter(o => !p || o.id !== p.id).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const rel = rows(f.rel.filter(r => personById(r.p)), x => {
      const who = selectOf(others.map(o => [o.id, o.name]), x.p, () => {}), t = el('input', { maxLength: 40, value: x.t, placeholder: 'Кто ему: жена, брат, начальник' });
      const r = el('div', { class: 'row', style: 'margin-bottom:8px' }, el('div', { style: 'flex:1;min-width:0' }, who), el('div', { style: 'flex:1;min-width:0' }, t), del(() => r));
      r.read = () => ({ p: who.value, t: t.value.trim() });
      return r;
    });
    const fields = rows(f.fields, x => {
      const k = el('input', { maxLength: 60, value: x.k, placeholder: 'Название', class: 'fkey' }), v = el('input', { maxLength: 1000, value: x.v, placeholder: 'Значение' });
      const r = el('div', { style: 'margin-bottom:8px' }, k, el('div', { class: 'row' }, el('div', { class: 'grow' }, v), del(() => r)));
      r.read = () => ({ k: k.value.trim(), v: v.value.trim() });
      return r;
    });
    // фото
    const avBox = el('div'), drawAv = () => { avBox.textContent = ''; avBox.appendChild(avatar({ name: name.value || '?', photo: f.photo }, 64)); };
    const pin = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const file = pin.files[0]; pin.value = '';
      if (!file) return;
      try {
        const url = await squareImage(file, 480), id = uid();
        pendingFiles[id] = 1; added.push(id);
        await rput(id, url); avatarCache[id] = url; f.photo = id; drawAv();
      } catch (e) { toast('Не получилось прочитать фото'); }
    } });
    drawAv();
    // вложения
    const flist = el('div'), finput = el('input', { type: 'file', multiple: true, hidden: true, onchange: async () => {
      const picked = [].slice.call(finput.files); finput.value = '';
      for (const file of picked) {
        if (f.files.length >= 10) { toast('К одной карточке — не больше 10 файлов'); break; }
        await addAttachment(f, file, added);
      }
      drawFiles();
    } });
    const drawFiles = () => {
      flist.textContent = '';
      f.files.forEach(a => flist.appendChild(el('div', { class: 'row', style: 'margin-bottom:6px' }, el('div', { class: 'grow', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, '📎 ' + a.name + ' · ' + fileSize(a.size)),
        el('button', { type: 'button', class: 'small ghost', 'aria-label': 'Убрать файл', onclick: () => { f.files = f.files.filter(i => i !== a); drawFiles(); } }, '✕'))));
    };
    drawFiles();
    const sect = t => el('h2', { class: 'fsect' }, t);
    const split = s => Array.from(new Set(s.split(/[,;\n]/).map(x => x.trim().replace(/^#/, '')).filter(Boolean)));
    const listOf = (label, box, btn, blank) => el('div', { class: 'f' }, label ? el('span', { class: 'lbl' }, label) : null, box, el('button', { type: 'button', class: 'small', onclick: () => box.add(blank()) }, btn));
    body.appendChild(el('form', { autocomplete: 'off', onsubmit: e => {
      e.preventDefault();
      if (!name.value.trim()) { toast('Как зовут человека?'); name.focus(); return; }
      const bd = parseBday(bday.value);
      if (!bd) { toast('День рождения — в виде 05.03.1990 или 05.03'); bday.focus(); return; }
      const sn = parseSince(since.value);
      if (sn === null) { toast('Знакомы с — в виде 12.05.2016, 05.2016 или 2016, не позже сегодня'); since.focus(); return; }
      const ds = [];
      for (const d of dates.read()) {
        if (!d.t && !d.raw) continue;
        const v = parseBday(d.raw);
        if (!v || !v.bd || !d.t) { toast('Важная дата: нужно название и число в виде 14.06 или 14.06.2015'); return; }
        ds.push({ id: uid(), t: d.t, d: v.bd, y: v.by });
      }
      const r = { name: name.value.trim(), nick: nick.value.trim(), group: group.value.trim(), tags: split(tags.value), fav: fav.checked, photo: f.photo, bd: bd.bd, by: bd.by,
        contacts: contacts.read().filter(c => c.v), city: city.value.trim(), tz: tzs.get(), work: work.value.trim(), met: met.value.trim(), since: sn, skills: split(skills.value).slice(0, 30), likes: split(likes.value), dislikes: split(dislikes.value),
        habits: habits.value.trim(), character: character.value.trim(), food: food.value.trim(), sizes: sizes.value.trim(), note: note.value.trim(), dates: ds,
        rel: rel.read().filter(x => x.p), every: f.every, fields: fields.read().filter(x => x.k || x.v), files: f.files };
      if (p) touch(Object.assign(p, r));
      else { const n = touch(Object.assign({ id: uid(), gifts: [], log: [], created: todayStr() }, r)); state.people.push(n); curPerson = n.id; }
      close(); commit();
      if (!p) go('person');
    } },
    el('div', { class: 'row', style: 'margin-bottom:12px' }, avBox, el('div', { class: 'grow' },
      el('button', { type: 'button', class: 'small', onclick: () => pin.click() }, '📷 Фото'), ' ',
      el('button', { type: 'button', class: 'small ghost', onclick: () => { f.photo = ''; drawAv(); } }, 'Убрать')), pin),
    field('Имя', name), el('div', { class: 'two' }, field('Прозвище', nick), field('Кто он мне', group)), gl,
    field('День рождения', bday), field('Метки', tags),
    sect('Контакты'), listOf('', contacts, '＋ Телефон, почта, соцсеть', () => ({ k: contacts.children.length ? 'tg' : 'phone', v: '' })),
    el('div', { class: 'two' }, field('Город', city), field('Работа, учёба', work)), tzs.box,
    sect('Что за человек'), field('Что умеет, чем может помочь', skills), field('Увлечения и что любит', likes), field('Не любит, нельзя, аллергии', dislikes), field('Привычки', habits), field('Характер', character),
    el('div', { class: 'two' }, field('Еда и напитки', food), field('Размеры', sizes)), field('Как познакомились', met), field('Знакомы с', since),
    sect('Даты и связи'), listOf('Важные даты, кроме дня рождения', dates, '＋ Дата', () => ({ t: '', d: '', y: 0 })),
    others.length ? listOf('Родные и общие знакомые из базы', rel, '＋ Связь', () => ({ p: others[0].id, t: '' })) : null,
    field('Напоминать связаться', selectOf(Object.keys(EVERY_OPTS).map(k => [k, EVERY_OPTS[k]]), String(f.every), v => { f.every = +v; })),
    sect('Остальное'), field('Заметки', note), listOf('Свои поля', fields, '＋ Своё поле', () => ({ k: '', v: '' })),
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Вложения — фото, документы (до 1 ГБ, шифруются)'), flist, el('button', { type: 'button', class: 'small', onclick: () => finput.click() }, '📎 Прикрепить файл'), finput),
    el('label', { class: 'row', style: 'margin-bottom:12px' }, fav, '⭐ Близкий человек — показывать вверху списка'),
    el('button', { class: 'primary', style: 'width:100%' }, 'Сохранить')));
    if (!p) setTimeout(() => name.focus(), 50);
  }, () => { added.forEach(id => { delete pendingFiles[id]; }); cleanReceipts(); });
}

/* ----- календарь дат ----- */
screens.pdates = view => {
  view.appendChild(header('Дни рождения и даты', el('button', { class: 'ghost', 'aria-label': 'Отсчёты', title: 'Свои отсчёты: «До отпуска 23 дня»', onclick: () => go('countdowns') }, '⏳')));
  const ev = peopleEvents(365);
  if (!ev.length) { view.appendChild(el('div', { class: 'card empty' }, 'Укажите в карточках дни рождения и важные даты — здесь появится календарь на год вперёд.')); return; }
  let c = null, month = '';
  ev.forEach(e => {
    const m = e.date.slice(0, 7);
    if (m !== month) { month = m; c = el('div', { class: 'card' }, el('h2', null, MONTHS[+m.slice(5) - 1] + (m.slice(0, 4) !== todayStr().slice(0, 4) ? ' ' + m.slice(0, 4) : ''))); view.appendChild(c); }
    c.appendChild(eventRow(e, true));
  });
  const none = state.people.filter(p => !p.bd).length;
  if (none) view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Без дня рождения в базе: ' + none + '.'));
};
screens.ptrash = view => {
  view.appendChild(header('Корзина людей', state.peopleTrash.length ? el('button', { class: 'small danger', onclick: () => { if (confirm('Удалить всё из корзины навсегда?')) { state.peopleTrash = []; commit(); cleanReceipts(); } } }, 'Очистить') : null));
  if (!state.peopleTrash.length) { view.appendChild(el('div', { class: 'card empty' }, 'Корзина пуста. Удалённые карточки лежат здесь 30 дней — их можно вернуть.')); return; }
  const c = el('div', { class: 'card' });
  state.peopleTrash.slice().reverse().forEach(p => c.appendChild(el('div', { class: 'item' }, avatar(p, 40),
    el('span', { class: 't' }, el('b', null, p.name), el('small', null, (p.group ? p.group + ' · ' : '') + 'удалено ' + dayLabel(p.deletedAt).toLowerCase())),
    el('button', { class: 'small primary', onclick: () => {
      state.peopleTrash = state.peopleTrash.filter(i => i !== p);
      const r = Object.assign({}, p); delete r.deletedAt;
      state.people.push(touch(r)); commit(); toast('Карточка возвращена');
    } }, 'Вернуть'))));
  view.appendChild(c);
};

/* ----- импорт и экспорт контактов (vCard) ----- */
function qpDecode(s) {
  const bytes = [];
  s = s.replace(/=\r?\n/g, '');
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(s.substr(i + 1, 2))) { bytes.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; }
    else { const b = utf8.encode(s[i]); for (let j = 0; j < b.length; j++) bytes.push(b[j]); }
  }
  return utf8d.decode(new Uint8Array(bytes));
}
/** Разбирает файл .vcf в список карточек (photoUrl — data-URL фото, если оно было и небольшое). */
function parseVcards(text) {
  const raw = String(text).replace(/\r\n?/g, '\n').split('\n'), lines = [];
  for (let i = 0; i < raw.length; i++) {
    let l = raw[i];
    while (/ENCODING=QUOTED-PRINTABLE/i.test(l.split(':')[0]) && /=$/.test(l) && i + 1 < raw.length) l = l.slice(0, -1) + raw[++i];
    while (i + 1 < raw.length && /^[ \t]/.test(raw[i + 1])) l += raw[++i].slice(1);
    lines.push(l);
  }
  const un = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  const out = [];
  let c = null;
  lines.forEach(l => {
    const col = l.indexOf(':');
    if (col < 0) return;
    const head = l.slice(0, col).split(';'), prop = head[0].replace(/^[^.]*\./, '').toUpperCase(), params = head.slice(1).join(';').toUpperCase();
    let val = l.slice(col + 1);
    if (prop === 'BEGIN' && /VCARD/i.test(val)) { c = { name: '', nick: '', bd: '', by: 0, contacts: [], city: '', work: '', note: '', photoUrl: '' }; return; }
    if (!c) return;
    if (prop === 'END') { if (!c.name) c.name = c.n || (c.contacts[0] && c.contacts[0].v) || ''; if (c.name) out.push(c); c = null; return; }
    if (prop === 'PHOTO') {
      const b = val.replace(/^data:image\/\w+;base64,/i, '').replace(/\s/g, '');
      if (/BASE64|ENCODING=B/.test(params + (/^data:/i.test(val) ? 'BASE64' : '')) && b.length < 600000 && /^[A-Za-z0-9+/=]+$/.test(b)) c.photoUrl = 'data:image/' + (/PNG/.test(params) ? 'png' : 'jpeg') + ';base64,' + b;
      return;
    }
    if (/QUOTED-PRINTABLE/.test(params)) val = qpDecode(val);
    const parts = val.split(/(?<!\\);/).map(un), v = un(val).trim();
    if (prop === 'FN') c.name = v;
    else if (prop === 'N') c.n = [parts[1], parts[2], parts[0]].map(s => (s || '').trim()).filter(Boolean).join(' ');
    else if (prop === 'NICKNAME') c.nick = v;
    else if (prop === 'TEL' && v) c.contacts.push({ k: 'phone', v });
    else if (prop === 'EMAIL' && v) c.contacts.push({ k: 'email', v });
    else if (prop === 'URL' && v) c.contacts.push({ k: /t\.me\//.test(v) ? 'tg' : /vk\.com\//.test(v) ? 'vk' : /instagram\.com\//.test(v) ? 'ig' : 'web', v });
    else if (prop === 'ADR') { const a = parts.slice(2).map(s => (s || '').trim()).filter(Boolean).join(', '); if (a) c.contacts.push({ k: 'addr', v: a }); if (parts[3] && !c.city) c.city = parts[3].trim(); }
    else if (prop === 'ORG') c.work = [c.work, parts.filter(Boolean).join(', ')].filter(Boolean).join(', ');
    else if (prop === 'TITLE') c.work = [v, c.work].filter(Boolean).join(', ');
    else if (prop === 'NOTE') c.note = [c.note, v].filter(Boolean).join('\n');
    else if (prop === 'BDAY') {
      const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(v) || /^(--)(\d{2})-?(\d{2})/.exec(v);
      if (m) { const b = parseBday(m[3] + '.' + m[2] + (m[1] !== '--' && +m[1] > 1900 ? '.' + m[1] : '')); if (b) { c.bd = b.bd; c.by = b.by; } }
    }
  });
  return out;
}
function importVcards(file) {
  const r = new FileReader();
  r.onload = async () => {
    const list = parseVcards(String(r.result));
    if (!list.length) { alert('В этом файле не нашлось контактов. Нужен файл .vcf (vCard): его делает кнопка «Экспорт» в «Контактах» телефона или в Google Контактах.'); return; }
    const key = p => p.name.trim().toLowerCase() + '|' + ((p.contacts.find(c => c.k === 'phone') || {}).v || '').replace(/\D/g, '').slice(-10), have = new Set(state.people.map(key));
    const fresh = list.filter(c => { if (have.has(key(c))) return false; have.add(key(c)); return true; });
    if (!fresh.length) { toast('Все контакты из файла уже есть'); return; }
    if (!confirm('Добавить людей: ' + fresh.length + (list.length > fresh.length ? ' (остальные ' + (list.length - fresh.length) + ' уже есть)' : '') + '?')) return;
    for (const c of fresh) {
      const p = normalize({ people: [Object.assign({ id: uid(), created: todayStr() }, c)] }).people[0];
      if (!p) continue;
      if (c.photoUrl && IMG_RE.test(c.photoUrl)) { const id = uid(); await rput(id, c.photoUrl); p.photo = id; }
      state.people.push(touch(p));
    }
    commit(); toast('Добавлено: ' + fresh.length);
  };
  r.readAsText(file);
}
function exportVcards() {
  if (!state.people.length) { toast('Пока некого выгружать'); return; }
  const esc = s => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const cards = state.people.map(p => {
    const w = p.name.trim().split(/\s+/), l = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + esc(p.name), 'N:' + esc(w.slice(1).join(' ')) + ';' + esc(w[0]) + ';;;'];
    if (p.nick) l.push('NICKNAME:' + esc(p.nick));
    if (p.bd) l.push('BDAY:' + (p.by ? p.by + '-' : '--') + p.bd);
    p.contacts.forEach(c => {
      if (c.k === 'phone') l.push('TEL;TYPE=CELL:' + esc(c.v));
      else if (c.k === 'email') l.push('EMAIL:' + esc(c.v));
      else if (c.k === 'addr') l.push('ADR:;;' + esc(c.v) + ';;;;');
      else if (contactLink(c)) l.push('URL:' + esc(contactLink(c)));
    });
    if (p.work) l.push('ORG:' + esc(p.work));
    if (p.note) l.push('NOTE:' + esc(p.note));
    l.push('END:VCARD');
    return l.join('\r\n');
  });
  download('people-' + todayStr() + '.vcf', cards.join('\r\n') + '\r\n', 'text/vcard');
}
