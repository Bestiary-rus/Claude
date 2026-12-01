/* ---------- оформление ---------- */
function applyTheme() {
  let id = state.settings.theme;
  if (id === 'auto') id = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const t = THEMES[id] || THEMES.light, st = document.documentElement.style;
  Object.keys(t).forEach(k => {
    if (typeof t[k] === 'string' && k !== 'name' && k !== 'group' && k !== 'deco') st.setProperty('--' + k.replace(/[A-Z]/g, m => '-' + m.toLowerCase()), t[k]);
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
}
if (window.matchMedia) {
  const mq = matchMedia('(prefers-color-scheme: dark)'), on = () => applyTheme();
  if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
}

let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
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
function selectOf(pairs, value, onChange) {
  const s = el('select', { onchange: () => onChange(s.value) });
  pairs.forEach(p => s.appendChild(el('option', { value: p[0], textContent: p[1] })));
  s.value = value;
  return s;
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
    const d = el('input', { type: 'date', value: todayStr() });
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
    if (blob.size > 45 * 1048576) { toast('Файл большой — откройте «Мой сейф» в браузере на компьютере и сохраните его там'); return; }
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
  screens[name](view);
  document.querySelectorAll('#nav [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === navStack[0]));
}
/** Запись изменилась: ставит отметку времени — по ней при синхронизации выбирается более свежая версия. */
const touch = o => { o.upd = Date.now(); return o; };
function commit() { checkAch(); logWorth(); save(); render(); }
function header(title, extra) {
  return el('div', { class: 'head' },
    navStack.length > 1 ? el('button', { class: 'back', 'aria-label': 'Назад', onclick: back }, '←') : null,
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
