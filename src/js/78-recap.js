/* ---------- «Год в Warden»: итоги года карточками ----------
   По умолчанию без сумм: только проценты и количества. Картинкой для «поделиться» уходят только обезличенные цифры —
   без сумм, имён людей, названий записей и магазинов. */
const recapYear = () => { const t = todayStr(), y = +t.slice(0, 4); return +t.slice(5, 7) === 12 ? y : y - 1; };
function recapData(y) {
  const Y = String(y), inY = d => !!d && String(d).slice(0, 4) === Y, sum = l => l.reduce((s, t) => s + bv(t), 0);
  const tx = state.tx.filter(t => inY(t.date)), exp = tx.filter(t => t.type === 'expense'), inc = tx.filter(t => t.type === 'income');
  const expSum = sum(exp), incSum = sum(inc), r = { y, tx: tx.length, days: new Set(tx.map(t => t.date)).size, expSum, incSum };
  // категории
  const byCat = {};
  exp.forEach(t => { byCat[t.cat] = (byCat[t.cat] || 0) + bv(t); });
  r.cats = Object.keys(byCat).map(id => { const c = catById(id) || { icon: '📦', name: 'Без категории' }; return { icon: c.icon, name: c.name, sum: byCat[id], pct: expSum ? byCat[id] / expSum : 0 }; })
    .sort((a, b) => b.sum - a.sum).slice(0, 3);
  // месяцы
  const byM = Array(12).fill(0), cntM = Array(12).fill(0);
  exp.forEach(t => { byM[+t.date.slice(5, 7) - 1] += bv(t); });
  tx.forEach(t => { cntM[+t.date.slice(5, 7) - 1]++; });
  const nowM = +todayStr().slice(0, 4) === y ? +todayStr().slice(5, 7) - 1 : 12;   // текущий месяц ещё не закончился — не сравниваем
  const used = byM.map((v, i) => [v, i]).filter(x => x[0] > 0 && x[1] < nowM);
  if (used.length >= 3) {
    const avg = used.reduce((s, x) => s + x[0], 0) / used.length, hi = used.slice().sort((a, b) => b[0] - a[0])[0], lo = used.slice().sort((a, b) => a[0] - b[0])[0];
    r.months = { hi: hi[1], hiPct: hi[0] / avg - 1, lo: lo[1], loPct: 1 - lo[0] / avg, hiSum: hi[0], loSum: lo[0] };
  }
  r.busy = cntM.indexOf(Math.max.apply(null, cntM));
  const wd = Array(7).fill(0);
  exp.forEach(t => { wd[parseDate(t.date).getDay()]++; });
  if (exp.length >= 10) r.weekday = wd.indexOf(Math.max.apply(null, wd));
  const titles = {};
  exp.forEach(t => { if (t.title) { const k = t.title.trim().toLowerCase(); (titles[k] = titles[k] || { name: t.title.trim(), n: 0 }).n++; } });
  r.place = Object.keys(titles).map(k => titles[k]).sort((a, b) => b.n - a.n)[0] || null;
  r.save = incSum > 0 && expSum > 0 ? (incSum - expSum) / incSum : null;
  r.goalOps = state.goals.reduce((s, g) => s + g.ops.filter(o => inY(o.date) && o.amount > 0).length, 0);
  r.goalsDone = state.goals.filter(g => g.target > 0 && goalSaved(g) >= g.target && g.ops.some(o => inY(o.date))).length;
  // пароли, люди, файлы, аптечка, достижения, журнал
  const lg = state.logins.filter(x => x.type === 'login' && x.pass);
  r.logins = state.logins.length; r.loginsNew = state.logins.filter(x => inY(x.created)).length;
  r.pwChanged = state.logins.reduce((s, x) => s + x.hist.filter(h => inY(h.d)).length, 0);
  r.totp = state.logins.filter(x => x.totp).length;
  r.strong = lg.length ? lg.filter(x => strength(x.pass).score >= 2).length / lg.length : null;
  r.people = state.people.length; r.peopleNew = state.people.filter(p => inY(p.created)).length;
  r.meets = state.people.reduce((s, p) => s + p.log.filter(o => inY(o.d)).length, 0);
  r.bdays = state.people.filter(p => p.bd).length;
  const docs = state.docs.filter(d => inY(d.added));
  r.files = docs.length; r.filesSize = docs.reduce((s, d) => s + d.size, 0);
  r.meds = state.meds.filter(m => !m.buy).length;
  r.ach = Object.keys(state.ach).filter(k => inY(state.ach[k])).length;
  const lgY = state.log.filter(x => new Date(x.t).getFullYear() === y);
  r.unlocks = lgY.filter(x => x.kind === 'open' || x.kind === 'bio').length;
  r.fails = lgY.filter(x => x.kind === 'fail').reduce((s, x) => s + (x.n || 1), 0);
  r.events = state.events.length;
  return r;
}
const pctS = x => Math.round(x * 100) + '%';
const WEEKD_NAME = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
/** Карточки: { icon, big, title, lines[], share (строка для картинки без сумм и имён) }. money — показывать суммы. */
function recapSlides(r, money) {
  const S = [], m = v => money ? ' (' + fmt(rub(v)) + ')' : '';
  S.push({ cls: 'intro', icon: '🎁', big: String(r.y), title: 'Ваш год в ' + APP_NAME, lines: ['Листайте — здесь всё, что вы успели за год.', r.days ? 'Дней с записями: ' + r.days : ''] });
  if (r.tx) S.push({ icon: '📋', big: r.tx.toLocaleString('ru-RU'), title: plural(r.tx, 'операция', 'операции', 'операций') + ' за год',
    lines: ['В среднем ' + Math.max(1, Math.round(r.tx / 52)) + ' в неделю', 'Самый активный месяц — ' + MONTHS[r.busy].toLowerCase()],
    share: '📋 ' + r.tx.toLocaleString('ru-RU') + ' ' + plural(r.tx, 'операция', 'операции', 'операций') });
  if (r.cats.length) S.push({ icon: r.cats[0].icon, big: pctS(r.cats[0].pct), title: 'всех трат — «' + r.cats[0].name + '»' + m(r.cats[0].sum),
    lines: r.cats.slice(1).map(c => c.icon + ' ' + c.name + ' — ' + pctS(c.pct) + m(c.sum)), share: r.cats[0].icon + ' Главная трата — «' + r.cats[0].name + '» (' + pctS(r.cats[0].pct) + ')' });
  if (r.months) S.push({ icon: '📆', big: MONTHS[r.months.hi], title: 'самый затратный месяц' + m(r.months.hiSum),
    lines: ['На ' + pctS(r.months.hiPct) + ' больше обычного', 'Самый экономный — ' + MONTHS[r.months.lo].toLowerCase() + ': на ' + pctS(r.months.loPct) + ' меньше' + m(r.months.loSum)] });
  if (r.weekday !== undefined) S.push({ icon: '🗓️', big: WEEKD_NAME[r.weekday], title: 'день, когда вы чаще всего тратите',
    lines: [r.place && r.place.n >= 5 ? 'Чаще всего записано: «' + r.place.name + '» — ' + r.place.n + ' ' + plural(r.place.n, 'раз', 'раза', 'раз') : ''] });
  if (r.save !== null) S.push({ icon: r.save > 0 ? '💰' : '🌧️', big: r.save > 0 ? pctS(r.save) : pctS(-r.save), title: r.save > 0 ? 'дохода удалось отложить' : 'расходы превысили доходы',
    lines: [money ? 'Доходы ' + fmt(rub(r.incSum)) + ', расходы ' + fmt(rub(r.expSum)) : '', r.goalOps ? 'Пополнений целей: ' + r.goalOps + (r.goalsDone ? ', достигнуто целей: ' + r.goalsDone : '') : ''],
    share: r.save > 0 ? '💰 Отложено ' + pctS(r.save) + ' дохода' : '' });
  if (r.logins) S.push({ icon: '🔑', big: String(r.logins), title: plural(r.logins, 'запись', 'записи', 'записей') + ' в сейфе',
    lines: [r.loginsNew ? 'Новых за год: ' + r.loginsNew : '', r.pwChanged ? 'Сменили паролей: ' + r.pwChanged : '', r.totp ? 'С кодами 2FA: ' + r.totp : '', r.strong !== null ? 'Надёжных паролей: ' + pctS(r.strong) : ''],
    share: '🔑 ' + r.logins + ' ' + plural(r.logins, 'запись', 'записи', 'записей') + ' в сейфе' + (r.totp ? ' · 2FA: ' + r.totp : '') });
  if (r.people) S.push({ icon: '👥', big: String(r.people), title: plural(r.people, 'человек', 'человека', 'человек') + ' в вашей базе',
    lines: [r.peopleNew ? 'Добавили за год: ' + r.peopleNew : '', r.meets ? 'Записали встреч и разговоров: ' + r.meets : '', r.bdays ? 'Дней рождения в календаре: ' + r.bdays : ''],
    share: '👥 ' + r.people + ' ' + plural(r.people, 'человек', 'человека', 'человек') + ' в базе' });
  if (r.files || r.meds) S.push({ icon: '📁', big: String(r.files || r.meds), title: r.files ? plural(r.files, 'файл добавлен', 'файла добавлено', 'файлов добавлено') + ' в хранилище' : plural(r.meds, 'лекарство', 'лекарства', 'лекарств') + ' в аптечке',
    lines: [r.files ? 'Всего ' + fmtSize(r.filesSize) + ', всё зашифровано' : '', r.files && r.meds ? '💊 В аптечке: ' + r.meds : ''], share: r.files ? '📁 ' + r.files + ' ' + plural(r.files, 'файл', 'файла', 'файлов') + ' под шифрованием' : '' });
  if (r.ach || r.unlocks) S.push({ icon: '🏆', big: String(r.ach || r.unlocks), title: r.ach ? plural(r.ach, 'достижение', 'достижения', 'достижений') + ' за год' : plural(r.unlocks, 'вход', 'входа', 'входов') + ' в сейф',
    lines: [r.ach && r.unlocks ? 'Входов в сейф: ' + r.unlocks : '', r.fails ? '⛔ Неверных паролей: ' + r.fails + ' — сейф устоял' : r.unlocks ? 'Ни одного неверного пароля' : ''],
    share: r.ach ? '🏆 ' + r.ach + ' ' + plural(r.ach, 'достижение', 'достижения', 'достижений') : '' });
  S.push({ cls: 'final', icon: '✨', big: 'Спасибо!', title: 'что этот год был с ' + APP_NAME, lines: ['Поделитесь итогами — на картинке нет сумм, имён и названий.'], final: true });
  S.forEach(s => { s.lines = s.lines.filter(Boolean); });
  return S;
}
function fmtSize(b) { return b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' КБ' : b < 1073741824 ? Math.round(b / 1048576) + ' МБ' : String(Math.round(b / 107374182.4) / 10).replace('.', ',') + ' ГБ'; }
/** Есть ли что показать за год (иначе баннер не нужен). */
const recapWorth = r => r.tx >= 10 || r.logins >= 5 || r.people >= 5;

/** Картинка 1080×1920 для «поделиться»: только обезличенные цифры. */
async function recapImage(r) {
  const c = el('canvas', { width: 1080, height: 1920 }), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 1080, 1920);
  grd.addColorStop(0, '#2b5cff'); grd.addColorStop(0.55, '#7b3cff'); grd.addColorStop(1, '#ff4f8b');
  g.fillStyle = grd; g.fillRect(0, 0, 1080, 1920);
  const font = (w, s) => w + ' ' + s + 'px -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'top';
  g.font = font(600, 52); g.globalAlpha = 0.85; g.fillText('🛡️ ' + APP_NAME, 90, 110); g.globalAlpha = 1;
  g.font = font(800, 150); g.fillText(String(r.y), 90, 200);
  g.font = font(700, 64); g.fillText('Мой год в ' + APP_NAME, 90, 380);
  const lines = recapSlides(r, false).map(s => s.share).filter(Boolean).slice(0, 7);
  let y = 540;
  lines.forEach(t => {
    g.font = font(600, 50);
    const n = wrapText(g, t, 0, 0, 860, 60, 2, true), h = 150;
    g.globalAlpha = 0.16; g.fillStyle = '#fff'; roundRect(g, 70, y, 940, h, 36); g.fill(); g.globalAlpha = 1; g.fillStyle = '#fff';
    wrapText(g, t, 110, y + (h - n * 60) / 2 + 4, 860, 60, 2);
    y += h + 30;
  });
  g.font = font(500, 40); g.globalAlpha = 0.85; wrapText(g, 'Бюджет, пароли, люди и файлы — в одном зашифрованном сейфе', 90, 1760, 900, 52, 2); g.globalAlpha = 1;
  return new Promise(res => c.toBlob(res, 'image/png'));
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/** Текст в несколько строк по ширине; dry — только посчитать строки. Возвращает число строк. */
function wrapText(g, text, x, y, maxW, lh, maxLines, dry) {
  const words = text.split(' '); let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const t = line ? line + ' ' + words[i] : words[i];
    if (g.measureText(t).width > maxW && line) { if (!dry) g.fillText(line, x, y + n * lh); n++; line = words[i]; if (n >= maxLines - 1) { line = words.slice(i).join(' '); break; } }
    else line = t;
  }
  while (g.measureText(line).width > maxW && line.length > 3) line = line.slice(0, -2) + '…';
  if (!dry) g.fillText(line, x, y + n * lh);
  return n + 1;
}
async function recapShare(r) {
  const blob = await recapImage(r);
  if (!blob) { toast('Не удалось нарисовать картинку'); return; }
  const name = 'warden-' + r.y + '.png';
  try {
    const file = new File([blob], name, { type: 'image/png' });
    if (!bridge && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Мой ' + r.y + ' в ' + APP_NAME }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  saveBlob(name, blob);
  if (!bridge) toast('Картинка сохранена: ' + name);
}

let recapY = 0, recapMoney = false;
screens.recap = view => {
  const years = Array.from(new Set(state.tx.map(t => +t.date.slice(0, 4)).concat(recapYear()))).filter(y => y <= +todayStr().slice(0, 4)).sort((a, b) => b - a).slice(0, 4);
  if (!recapY || years.indexOf(recapY) < 0) recapY = recapYear();
  view.appendChild(header('🎁 Год в ' + APP_NAME));
  if (state.settings.recapSeen !== recapYear()) { state.settings.recapSeen = recapYear(); save(); }
  if (years.length > 1) view.appendChild(seg(years.map(y => ({ value: y, label: String(y) })), recapY, v => { recapY = +v; render(); }));
  const r = recapData(recapY), slides = recapSlides(r, recapMoney);
  const strip = el('div', { class: 'recapslides', role: 'region', 'aria-label': 'Итоги года, карточки' });
  const dots = el('div', { class: 'recapdots' });
  slides.forEach((s, i) => {
    strip.appendChild(el('section', { class: 'rslide ' + (s.cls || '') + ' c' + (i % 6), 'aria-label': 'Карточка ' + (i + 1) + ' из ' + slides.length },
      el('div', { class: 'ri', 'aria-hidden': 'true' }, s.icon), el('div', { class: 'rbig' }, s.big), el('div', { class: 'rtitle' }, s.title),
      s.lines.length ? el('ul', null, s.lines.map(l => el('li', null, l))) : null,
      s.final ? el('div', { class: 'rbtns' }, el('button', { class: 'primary', onclick: () => recapShare(r) }, '📤 Поделиться картинкой')) : null));
    dots.appendChild(el('button', { class: i ? '' : 'on', 'aria-label': 'Карточка ' + (i + 1), onclick: () => strip.scrollTo({ left: i * strip.clientWidth, behavior: 'smooth' }) }));
  });
  const step = n => strip.scrollTo({ left: Math.round(strip.scrollLeft / strip.clientWidth + n) * strip.clientWidth, behavior: 'smooth' });
  strip.addEventListener('scroll', () => { const k = Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth)); [].forEach.call(dots.children, (d, i) => d.classList.toggle('on', i === k)); }, { passive: true });
  view.appendChild(el('div', { class: 'recapwrap' }, strip,
    el('button', { class: 'rnav prev', 'aria-label': 'Назад', onclick: () => step(-1) }, '‹'), el('button', { class: 'rnav next', 'aria-label': 'Дальше', onclick: () => step(1) }, '›')));
  view.appendChild(dots);
  const cb = el('input', { type: 'checkbox', checked: recapMoney, onchange: () => { recapMoney = cb.checked; render(); } });
  view.appendChild(el('div', { class: 'card' }, el('label', { class: 'row' }, cb, 'Показывать суммы на карточках'),
    el('p', { class: 'muted', style: 'font-size:13px;margin:6px 0 0 28px' }, 'Только на экране. В картинку для «поделиться» суммы, имена и названия не попадают никогда.'),
    el('button', { style: 'margin-top:10px', onclick: () => recapShare(r) }, '📤 Поделиться картинкой')));
};
/** Баннер на главной в декабре и январе. */
function recapBanner(view) {
  const y = recapYear(), mo = +todayStr().slice(5, 7);
  if ((mo !== 12 && mo !== 1) || state.settings.recapSeen === y || !recapWorth(recapData(y))) return;
  view.appendChild(el('div', { class: 'banner recapban' },
    el('div', { class: 'grow' }, el('b', null, '🎁 Ваш ' + y + ' год в ' + APP_NAME), el('div', { class: 'muted', style: 'font-size:13px' }, 'Итоги года карточками — можно поделиться, без сумм и имён')),
    el('button', { class: 'small primary', onclick: () => { recapY = y; go('recap'); } }, 'Смотреть'),
    el('button', { class: 'small', 'aria-label': 'Скрыть', onclick: () => { state.settings.recapSeen = y; commit(); } }, '✕')));
}
