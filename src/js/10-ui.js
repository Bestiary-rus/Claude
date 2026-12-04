/* ---------- оформление ---------- */
function applyTheme() {
  let id = state.settings.theme;
  if (id === 'auto') id = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const t = THEMES[id] || THEMES.light, st = document.documentElement.style;
  Object.keys(t).forEach(k => {
    if (typeof t[k] === 'string' && k !== 'name' && k !== 'group' && k !== 'deco' && k !== 'fx' && k !== 'hol') st.setProperty('--' + k.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), t[k]);
  });
  st.setProperty('--hero', t.hero || t.accent);
  st.setProperty('--hero-text', t.heroText || t.accentText);
  st.setProperty('--bg-image', t.bgImage || 'none');
  st.setProperty('--deco', '"' + (t.deco || '') + '"');
  // киберспорт-темы светятся акцентом
  const rgba = (hex, a) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 'transparent'; const n = parseInt(m[1], 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
  document.documentElement.style.colorScheme = t.light ? 'light' : 'dark'; // чтобы системные окна (списки, выбор даты/времени) были под тему
  document.documentElement.setAttribute('data-glow', t.glow ? '1' : '');
  st.setProperty('--glow', rgba(t.accent, 0.5));
  st.setProperty('--glow-soft', rgba(t.accent, 0.2));
  (t.light ? SERIES_LIGHT : SERIES_DARK).forEach((c, i) => st.setProperty('--s' + (i + 1), c));
  try { if (bridge && bridge.setBars) bridge.setBars(t.bg, t.card, !!t.light); } catch (e) { /* старая оболочка */ }
  themeFx(t);
}
if (window.matchMedia) {
  const mq = matchMedia('(prefers-color-scheme: dark)'), on = () => applyTheme();
  if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
}

let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = (typeof tr === 'function' ? tr(text) : text); t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ---------- всплывающие окна ---------- */
const sheets = [];
/** Открывает окно. build(body, close) наполняет его; возвращает функцию закрытия. */
function openSheet(title, build, onClose) {
  const body = el('div', { class: 'body' });
  const wrap = el('div', { class: 'sheetwrap' },
    el('div', { class: 'sheet', role: 'dialog', 'aria-label': title },
      el('header', null, el('h2', null, title), el('button', { class: 'ghost', 'aria-label': 'Закрыть', onclick: () => close() }, '✕')),
      body));
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
  function close() {
    const i = sheets.indexOf(close);
    if (i < 0) return;
    sheets.splice(i, 1);
    wrap.remove();
    if (onClose) onClose();
  }
  sheets.push(close);
  $('sheets').appendChild(wrap);
  build(body, close);
  if (typeof i18nApply === 'function') i18nApply(wrap);
  return close;
}

const field = (label, input) => el('label', { class: 'f' }, el('span', null, label), input);
function seg(options, value, onPick) {
  const box = el('div', { class: 'seg' });
  options.forEach(o => box.appendChild(el('button', {
    type: 'button', class: (o.cls || '') + (o.value === value ? ' on' : ''),
    onclick: e => { [].forEach.call(box.children, b => b.classList.remove('on')); e.currentTarget.classList.add('on'); onPick(o.value); }
  }, o.label)));
  return box;
}
/** Выпадающий список под тему (вместо системного белого). Возвращает элемент с .value (get/set). */
function selectOf(pairs, value, onChange, title) {
  const label = el('span', { class: 'grow' }), btn = el('button', { type: 'button', class: 'selbtn' }, label, el('span', { class: 'muted', style: 'flex:none' }, '▾'));
  let cur = value;
  const paint = () => { const p = pairs.find(x => String(x[0]) === String(cur)); label.textContent = p ? p[1] : (pairs[0] ? pairs[0][1] : ''); };
  Object.defineProperty(btn, 'value', { get: () => cur, set: v => { cur = v; paint(); } });
  paint();
  btn.onclick = e => {
    e.preventDefault();
    openSheet(title || 'Выбор', (body, close) => {
      const c = el('div', { class: 'card', style: 'margin:0' });
      pairs.forEach(p => c.appendChild(el('button', { class: 'optrow' + (String(p[0]) === String(cur) ? ' on' : ''), onclick: () => { cur = p[0]; paint(); close(); onChange(cur); } },
        el('span', { class: 'grow' }, p[1]), String(p[0]) === String(cur) ? el('span', { class: 'ok' }, '✓') : null)));
      body.appendChild(c);
    });
  };
  return btn;
}
const SHORTW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
/** Поле выбора даты под тему (вместо системного окна). opts: {max, min, clearable}. Значение — ГГГГ-ММ-ДД или ''. */
function dateInput(value, onChange, opts) {
  opts = opts || {};
  const label = el('span', { class: 'grow' }), btn = el('button', { type: 'button', class: 'selbtn' }, label, el('span', { style: 'flex:none' }, '📅'));
  let cur = value || '';
  const paint = () => { label.textContent = cur ? fmtDate(cur, true) + ', ' + SHORTW[parseDate(cur).getDay()] : 'Выбрать дату'; };
  Object.defineProperty(btn, 'value', { get: () => cur, set: v => { cur = v || ''; paint(); } });
  paint();
  btn.onclick = e => { e.preventDefault(); openDatePicker(cur, opts, v => { cur = v; paint(); if (onChange) onChange(v); }); };
  return btn;
}
function openDatePicker(cur, opts, cb) {
  openSheet('Выбор даты', (body, close) => {
    let ym = (cur || todayStr()).slice(0, 7);
    const grid = el('div', { class: 'cal' }), title = el('b');
    const okDate = s => (!opts.max || s <= opts.max) && (!opts.min || s >= opts.min);
    const shift = n => { let y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; ym = y + '-' + pad(m + 1); draw(); };
    const draw = () => {
      title.textContent = MONTHS[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
      grid.textContent = '';
      WEEKD.forEach(w => grid.appendChild(el('div', { class: 'cal-h' + (w === 'Сб' || w === 'Вс' ? ' we' : '') }, w)));
      const start = mondayOf(ym + '-01'), today = todayStr();
      for (let i = 0; i < 42; i++) {
        const sd = addDays(start, i), inM = sd.slice(0, 7) === ym, ok = okDate(sd);
        if (i >= 35 && sd.slice(0, 7) !== ym) break;
        grid.appendChild(el('button', { class: 'cal-d' + (inM ? '' : ' out') + (sd === cur ? ' today' : '') + (weekdayOf(sd) >= 5 ? ' we' : ''), disabled: !ok, style: ok ? '' : 'opacity:.3',
          onclick: () => { if (ok) { cb(sd); close(); } } }, el('span', { class: 'd' + (sd === today ? ' now' : '') }, +sd.slice(8))));
      }
    };
    draw();
    body.appendChild(el('div', { class: 'month' }, el('button', { 'aria-label': 'Назад', onclick: () => shift(-1) }, '‹'), title, el('button', { 'aria-label': 'Вперёд', onclick: () => shift(1) }, '›')));
    body.appendChild(grid);
    body.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap' },
      el('button', { class: 'grow', onclick: () => { shift(-12); } }, '− год'),
      el('button', { class: 'grow', onclick: () => { if (okDate(todayStr())) { cb(todayStr()); close(); } else { ym = todayStr().slice(0, 7); draw(); } } }, 'Сегодня'),
      el('button', { class: 'grow', onclick: () => { shift(12); } }, '+ год'),
      opts.clearable ? el('button', { class: 'danger', onclick: () => { cb(''); close(); } }, 'Очистить') : null));
  });
}
/** Поле выбора времени под тему (два списка — часы и минуты). */
function timeInput(value) {
  const t = /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '09:00';
  const hours = []; for (let h = 0; h < 24; h++) hours.push([pad(h), pad(h)]);
  const mins = []; for (let m = 0; m < 60; m += 5) mins.push([pad(m), pad(m)]);
  const hs = selectOf(hours, t.slice(0, 2), () => {}, 'Часы'), ms = selectOf(mins, String(Math.round(+t.slice(3) / 5) * 5 % 60).padStart(2, '0'), () => {}, 'Минуты');
  const box = el('div', { class: 'row', style: 'gap:6px' }, el('div', { class: 'grow' }, hs), el('b', { style: 'flex:none' }, ':'), el('div', { class: 'grow' }, ms));
  Object.defineProperty(box, 'value', { get: () => hs.value + ':' + ms.value, set: v => { if (/^\d\d:\d\d$/.test(v)) { hs.value = v.slice(0, 2); ms.value = v.slice(3); } } });
  return box;
}
/** Кнопка выбора иконки. */
function iconField(value, onPick) {
  const btn = el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Выбрать иконку', onclick: () => {
    openSheet('Иконка', (body, close) => {
      const pick = v => { btn.textContent = v; onPick(v); close(); };
      const own = el('input', { placeholder: 'Свой эмодзи', maxLength: 8 });
      body.appendChild(el('div', { class: 'icongrid' }, ICONS.map(i => el('button', { type: 'button', onclick: () => pick(i) }, i))));
      body.appendChild(el('div', { class: 'row', style: 'margin-top:12px' }, el('div', { class: 'grow' }, own),
        el('button', { type: 'button', onclick: () => { if (own.value.trim()) pick(own.value.trim()); } }, 'Выбрать')));
    });
  } }, value);
  return btn;
}
/** Маленькое окно «сумма + дата» — для пополнений и платежей. */
function askAmount(title, okLabel, onOk, hint) {
  openSheet(title, (body, close) => {
    const a = el('input', { class: 'amount', inputMode: 'decimal', placeholder: '0' });
    const d = dateInput(todayStr());
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const v = parseAmount(a.value);
      if (!v) { toast('Введите сумму больше нуля'); a.focus(); return; }
      onOk(v, d.value || todayStr()); close();
    } }, hint ? el('p', { class: 'muted', style: 'margin-top:0' }, hint) : null,
    field('Сумма, ' + state.settings.currency, a), field('Дата', d), el('button', { class: 'primary', style: 'width:100%' }, okLabel)));
    setTimeout(() => a.focus(), 50);
  });
}
function viewImage(src, onDelete, onClose) {
  const shut = () => { v.remove(); if (onClose) onClose(); };
  const v = el('div', { class: 'viewer' }, el('img', { src, alt: 'Фото' }),
    el('div', { class: 'bar2' },
      onDelete ? el('button', { class: 'danger', onclick: () => { if (confirm('Удалить это фото?')) { shut(); onDelete(); } } }, 'Удалить фото') : null,
      el('button', { onclick: shut }, 'Закрыть')));
  document.body.appendChild(v);
}
/** Сохраняет файл-вложение (Blob любого размера). */
function saveBlob(name, blob) {
  if (bridge && bridge.saveFileB64) {
    if (blob.size > 45 * 1048576) { toast('Файл большой — откройте «' + APP_NAME + '» в браузере на компьютере и сохраните его там'); return; }
    const r = new FileReader();
    r.onload = () => { const s = String(r.result), i = s.indexOf(','); try { bridge.saveFileB64(name, s.slice(i + 1), blob.type || 'application/octet-stream'); } catch (e) { toast('Не удалось сохранить файл'); } };
    r.readAsDataURL(blob);
    return;
  }
  const url = URL.createObjectURL(blob), a = el('a', { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- переходы между экранами ---------- */
const screens = {};
let navStack = ['home'];
let cur = todayStr().slice(0, 7); // выбранный месяц
function go(name, reset) {
  if (reset) navStack = [name]; else navStack.push(name);
  render();
  window.scrollTo(0, 0);
}
function back() {
  if (drawerOpen()) { closeDrawer(); return true; }
  const v = document.querySelector('.viewer');
  if (v) { if (v.__close) v.__close(); else v.remove(); return true; }
  if (sheets.length) { sheets[sheets.length - 1](); return true; }
  if (navStack.length > 1) { navStack.pop(); render(); return true; }
  return false;
}
window.__back = back;
function render() {
  const name = navStack[navStack.length - 1], view = $('view');
  view.textContent = '';
  view.dataset.screen = name;
  screens[name](view);
  // на широком экране карточки идут в несколько колонок; единственная карточка-список растягивается на всю ширину
  const cards = view.querySelectorAll(':scope > .card:not(.hero)');
  if (cards.length === 1) cards[0].classList.add('wide');
  drawNav();
  fitGrid();
  liveIcon();
  if (typeof i18nApply === 'function') { i18nApply(view); i18nApply($('nav')); }
}
/** Запись изменилась: ставит отметку времени — по ней при синхронизации выбирается более свежая версия. */
const touch = o => { o.upd = Date.now(); return o; };
function commit() { checkAch(); logWorth(); save(); render(); }
function header(title, extra) {
  return el('div', { class: 'head' },
    navStack.length > 1 ? el('button', { class: 'back', 'aria-label': 'Назад', onclick: back }, '←')
      : el('button', { class: 'menubtn', 'aria-label': 'Разделы', title: 'Разделы', onclick: openDrawer }, '☰'),
    el('h1', null, title), extra);
}
function monthNav() {
  const shift = n => {
    let y = +cur.slice(0, 4), m = +cur.slice(5, 7) - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    cur = y + '-' + pad(m + 1); render();
  };
  return el('div', { class: 'month' },
    el('button', { 'aria-label': 'Предыдущий месяц', onclick: () => shift(-1) }, '‹'),
    el('b', null, MONTHS[+cur.slice(5, 7) - 1] + ' ' + cur.slice(0, 4)),
    el('button', { 'aria-label': 'Следующий месяц', onclick: () => shift(1) }, '›'));
}
function copyText(text, what) {
  const done = () => toast((what || 'Текст') + ' — скопировано');
  const old = () => {
    const t = el('textarea', { value: text, style: 'position:fixed;opacity:0' });
    document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('Не удалось скопировать'); }
    t.remove();
  };
  if (bridge && bridge.copy) { try { bridge.copy(String(text), 0); done(); return; } catch (e) { /* ниже */ } }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
}
/** Сохраняет файл из data-URL (вложения записей). */
function saveDataUrl(name, url) {
  const m = /^data:([^;]+);base64,(.*)$/.exec(url);
  if (!m) return;
  if (bridge && bridge.saveFileB64) { bridge.saveFileB64(name, m[2], m[1]); return; }
  const a = el('a', { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
}
function download(name, text, mime) {
  if (bridge && bridge.saveFile) { bridge.saveFile(name, text, mime); return; }
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
