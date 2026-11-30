/* ---------- менеджер паролей ----------
   Логины, пароли, коды 2FA и защищённые заметки лежат в той же зашифрованной базе, что и бюджет.
   Без пароля на базу раздел не работает: в открытом виде секреты не хранятся. */
const hostOf = u => { try { return new URL(/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const webUrl = u => { u = String(u || '').trim(); if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u; return /^https?:\/\/[^\s]+$/i.test(u) ? u : ''; };
function openUrl(u) {
  u = webUrl(u);
  if (!u) { toast('Это не адрес сайта'); return; }
  try { if (bridge && bridge.openUrl) { bridge.openUrl(u); return; } } catch (e) { /* ниже */ }
  window.open(u, '_blank', 'noopener');
}
/** Копирует секрет; буфер обмена сам очистится через время из настроек. */
let clipTimer = 0;
function copySecret(text, what) {
  const n = state.settings.clip;
  clearTimeout(clipTimer);
  if (bridge && bridge.copy) {
    try { bridge.copy(String(text), n); toast((what || 'Текст') + ' — скопировано' + (n ? ', буфер очистится через ' + n + ' с' : '')); return; } catch (e) { /* ниже */ }
  }
  copyText(text, what);
  if (n) clipTimer = setTimeout(() => { try { navigator.clipboard.writeText(' '); } catch (e) { /* браузер не дал */ } }, n * 1000);
}

/* ----- генератор ----- */
const GEN_KEY = 'my-safe-gen';
const GEN_DEF = { mode: 'chars', len: 20, up: true, low: true, dig: true, sym: true, amb: true, words: 4 };
let genOpts = (() => { try { return Object.assign({}, GEN_DEF, JSON.parse(localStorage.getItem(GEN_KEY) || '{}')); } catch (e) { return Object.assign({}, GEN_DEF); } })();
/** Случайное целое 0..n-1 без перекоса (криптографический генератор). */
function randInt(n) {
  const lim = Math.floor(4294967296 / n) * n, b = new Uint32Array(1);
  do { crypto.getRandomValues(b); } while (b[0] >= lim);
  return b[0] % n;
}
const pick = s => s[randInt(s.length)];
function genPassword(o) {
  o = o || genOpts;
  if (o.mode === 'words') { // запоминаемый: слоги, которые легко прочитать и набрать
    const C = 'bdfghjkmnprstvz', V = 'aeiou', n = Math.min(8, Math.max(3, +o.words || 4)), out = [];
    for (let i = 0; i < n; i++) { let w = ''; for (let j = 0; j < 3; j++) w += pick(C) + pick(V); out.push(w); }
    out[0] = out[0][0].toUpperCase() + out[0].slice(1);
    return out.join('-') + '-' + randInt(10) + randInt(10);
  }
  const amb = o.amb;
  const sets = [o.low && (amb ? 'abcdefghijkmnpqrstuvwxyz' : 'abcdefghijklmnopqrstuvwxyz'), o.up && (amb ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
    o.dig && (amb ? '23456789' : '0123456789'), o.sym && '!@#$%^&*()-_=+[]{};:,.?'].filter(Boolean);
  if (!sets.length) sets.push('abcdefghijkmnpqrstuvwxyz');
  const len = Math.min(128, Math.max(Math.max(4, sets.length), +o.len || 20)), all = sets.join(''), ch = sets.map(pick);
  while (ch.length < len) ch.push(pick(all));
  for (let i = ch.length - 1; i > 0; i--) { const j = randInt(i + 1), t = ch[i]; ch[i] = ch[j]; ch[j] = t; }
  return ch.join('');
}
const COMMON_PW = ('123456 password qwerty йцукен 111111 12345678 abc123 1234567890 password1 iloveyou admin letmein welcome monkey dragon qwerty123 1q2w3e4r zxcvbnm qazwsx 000000 пароль привет любовь ' +
  'наташа максим солнышко 1qaz2wsx 123123 654321 666666 7777777 qwertyuiop asdfgh football master superman 123qwe 12345 123456789 1234567 1234 qwe123 q1w2e3r4 samsung 112233 121212 555555 987654321').split(' ');
const PW_LABELS = ['Очень слабый', 'Слабый', 'Средний', 'Хороший', 'Отличный'];
/** Грубая оценка стойкости: 0 — очень слабый … 4 — отличный. */
function strength(p) {
  p = String(p || '');
  if (!p) return { score: 0, bits: 0, label: '' };
  let pool = 0;
  if (/[a-z]/.test(p)) pool += 26;
  if (/[A-Z]/.test(p)) pool += 26;
  if (/\d/.test(p)) pool += 10;
  if (/[а-яё]/.test(p)) pool += 33;
  if (/[А-ЯЁ]/.test(p)) pool += 33;
  if (/[^a-zA-Z\dа-яёА-ЯЁ]/.test(p)) pool += 33;
  const uniq = new Set(p).size;
  let len = Math.min(p.length, uniq * 2), run = 0; // повторы и «лесенки» почти ничего не добавляют
  for (let i = 1; i < p.length; i++) { const d = p.charCodeAt(i) - p.charCodeAt(i - 1); if (d === 1 || d === -1 || d === 0) run++; }
  len -= run * 0.7;
  let bits = Math.max(0, len) * Math.log2(pool || 1);
  const low = p.toLowerCase();
  if (COMMON_PW.indexOf(low) >= 0 || COMMON_PW.indexOf(low.replace(/\d+$/, '')) >= 0 || /^(19|20)\d{2}$/.test(p) || /^\d{1,2}[./-]?\d{1,2}[./-]?(19|20)?\d{2}$/.test(p)) bits = Math.min(bits, 12);
  const score = bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return { score, bits: Math.round(bits), label: PW_LABELS[score] };
}
function meter(get) {
  const fill = el('div', { class: 'fill' }), txt = el('small', { class: 'muted' });
  const box = el('div', { class: 'pwmeter' }, el('div', { class: 'track' }, fill), txt);
  box.update = () => {
    const s = strength(get());
    fill.style.width = (s.label ? (s.score + 1) * 20 : 0) + '%';
    fill.className = 'fill ' + ['over', 'over', 'near', 'good', 'good'][s.score];
    txt.textContent = s.label;
  };
  box.update();
  return box;
}
function openGenerator(onUse) {
  openSheet('Генератор паролей', (body, close) => {
    const out = el('div', { class: 'pwout' }), o = genOpts;
    let cur2 = '';
    const m = meter(() => cur2);
    const roll = () => { cur2 = genPassword(o); out.textContent = cur2; m.update(); try { localStorage.setItem(GEN_KEY, JSON.stringify(o)); } catch (e) { /* не страшно */ } };
    const opts = el('div');
    const check = (k, label) => { const c = el('input', { type: 'checkbox', checked: !!o[k], onchange: () => { o[k] = c.checked; roll(); } }); return el('label', { class: 'row', style: 'margin-bottom:8px' }, c, label); };
    const range = (k, min, max, label) => {
      const v = el('b', null, String(o[k])), r = el('input', { type: 'range', min, max, value: o[k], oninput: () => { o[k] = +r.value; v.textContent = r.value; roll(); } });
      return el('label', { class: 'f' }, el('span', null, label + ': ', v), r);
    };
    const draw = () => {
      opts.textContent = '';
      if (o.mode === 'words') opts.appendChild(el('div', null, range('words', 3, 8, 'Слов'), el('p', { class: 'muted', style: 'font-size:13px;margin:0' }, 'Такой пароль легче запомнить и набрать с телефона, а подобрать его всё равно очень трудно.')));
      else opts.appendChild(el('div', null, range('len', 8, 64, 'Длина'), check('up', 'Заглавные A–Z'), check('low', 'Строчные a–z'), check('dig', 'Цифры 0–9'), check('sym', 'Символы !@#$%'),
        check('amb', 'Без похожих символов (0 и O, 1 и l)')));
    };
    body.appendChild(out); body.appendChild(m);
    body.appendChild(el('div', { class: 'row', style: 'margin:10px 0 14px' },
      el('button', { type: 'button', class: 'grow', onclick: roll }, '🔄 Другой'),
      el('button', { type: 'button', class: 'grow', onclick: () => copySecret(cur2, 'Пароль') }, '📋 Скопировать'),
      onUse ? el('button', { type: 'button', class: 'primary grow', onclick: () => { onUse(cur2); close(); } }, 'Использовать') : null));
    body.appendChild(seg([{ value: 'chars', label: 'Случайный' }, { value: 'words', label: 'Запоминаемый' }], o.mode, v => { o.mode = v; draw(); roll(); }));
    body.appendChild(opts);
    draw(); roll();
  });
}

/* ----- одноразовые коды (TOTP, как в Google Authenticator) ----- */
function b32decode(s) {
  s = String(s).toUpperCase().replace(/[\s=-]/g, '');
  if (!s || /[^A-Z2-7]/.test(s)) return null;
  const out = [];
  let bits = 0, val = 0;
  for (let i = 0; i < s.length; i++) {
    val = (val << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(s[i]); bits += 5;
    if (bits >= 8) { bits -= 8; out.push((val >>> bits) & 255); }
  }
  return out.length ? new Uint8Array(out) : null;
}
/** Понимает и голый ключ, и ссылку otpauth://totp/… */
function parseTotp(v) {
  v = String(v || '').trim();
  if (!v) return null;
  const r = { digits: 6, period: 30, algo: 'SHA-1', key: null };
  if (/^otpauth:\/\//i.test(v)) {
    try {
      const q = new URL(v.replace(/^otpauth:/i, 'http:')).searchParams;
      r.key = b32decode(q.get('secret') || '');
      const d = +q.get('digits'), p = +q.get('period'), a = String(q.get('algorithm') || '').toUpperCase();
      if (d >= 6 && d <= 8) r.digits = d;
      if (p >= 10 && p <= 300) r.period = p;
      if (a === 'SHA256') r.algo = 'SHA-256'; else if (a === 'SHA512') r.algo = 'SHA-512';
    } catch (e) { return null; }
  } else r.key = b32decode(v);
  return r.key ? r : null;
}
async function totpCode(v, now) {
  const t = parseTotp(v);
  if (!t || !subtle) return null;
  const msg = new Uint8Array(8);
  let c = Math.floor((now || Date.now()) / 1000 / t.period);
  for (let i = 7; i >= 0; i--) { msg[i] = c & 255; c = Math.floor(c / 256); }
  const key = await subtle.importKey('raw', t.key, { name: 'HMAC', hash: t.algo }, false, ['sign']);
  const h = new Uint8Array(await subtle.sign('HMAC', key, msg)), o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) * 16777216 + h[o + 1] * 65536 + h[o + 2] * 256 + h[o + 3]) % Math.pow(10, t.digits);
  return { code: String(n).padStart(t.digits, '0'), left: t.period - Math.floor((now || Date.now()) / 1000) % t.period, period: t.period };
}

/* ----- список ----- */
let vq = '', vfilter = 'all';
const loginSub = x => x.type === 'note' ? 'Защищённая заметка' : (x.user || hostOf(x.urls[0] || '') || '—');
const loginIcon = x => x.type === 'note' ? '📝' : (x.name.trim()[0] || '🔑').toUpperCase();
function needPassword(view, text) {
  view.appendChild(el('div', { class: 'card' }, el('p', { style: 'margin-top:0' }, text),
    subtle ? el('button', { class: 'primary', onclick: openPasswordForm }, '🔐 Поставить мастер-пароль') : el('p', { class: 'exp' }, 'В этом браузере шифрование недоступно.')));
}
function deleteLogin(x) {
  state.logins = state.logins.filter(i => i !== x);
  state.pwTrash.push(Object.assign({}, x, { deletedAt: todayStr() }));
  commit(); toast('Перенесено в корзину на 30 дней');
}
screens.vault = view => {
  view.appendChild(header('Пароли', dek ? [
    el('button', { class: 'ghost', 'aria-label': 'Генератор паролей', title: 'Генератор паролей', onclick: () => openGenerator() }, '🎲'),
    el('button', { class: 'ghost', 'aria-label': 'Проверка паролей', title: 'Проверка паролей', onclick: () => go('pwhealth') }, '🛡️'),
    el('button', { class: 'ghost', 'aria-label': 'Импорт, экспорт, корзина', title: 'Импорт, экспорт, корзина', onclick: vaultMenu }, '⋯')] : null));
  if (!dek) {
    needPassword(view, '🔐 Пароли хранятся только в зашифрованном виде. Придумайте один мастер-пароль — он защитит и пароли, и бюджет. Его нельзя восстановить, поэтому запомните его или запишите на бумаге.');
    return;
  }
  const list = el('div');
  const draw = () => {
    list.textContent = '';
    const q = vq.trim().toLowerCase();
    const items = state.logins.filter(x => {
      if (vfilter === 'fav' && !x.fav) return false;
      if (vfilter === 'note' && x.type !== 'note') return false;
      if (vfilter[0] === '/' && x.folder !== vfilter.slice(1)) return false;
      return !q || [x.name, x.user, x.folder, x.urls.join(' '), x.type === 'note' ? '' : x.note].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort((a, b) => (b.fav - a.fav) || a.name.localeCompare(b.name, 'ru'));
    if (!state.logins.length) { list.appendChild(el('div', { class: 'card empty' }, 'Здесь будут ваши логины и пароли. Нажмите ＋ внизу, чтобы добавить первый, или перенесите всё разом из Bitwarden, Chrome или другого менеджера — кнопка ⋯ вверху.')); return; }
    if (!items.length) { list.appendChild(el('div', { class: 'card empty' }, 'Ничего не найдено')); return; }
    const c = el('div', { class: 'card' });
    items.forEach(x => c.appendChild(el('div', { class: 'item' },
      el('button', { class: 'rowbtn', onclick: () => showLogin(x) }, el('span', { class: 'ic' }, loginIcon(x)),
        el('span', { class: 't' }, el('b', null, (x.fav ? '⭐ ' : '') + x.name), el('small', null, loginSub(x)))),
      x.type !== 'note' && x.user ? el('button', { class: 'small ghost', 'aria-label': 'Скопировать логин', title: 'Скопировать логин', onclick: () => copySecret(x.user, 'Логин') }, '👤') : null,
      x.type !== 'note' && x.pass ? el('button', { class: 'small', 'aria-label': 'Скопировать пароль', title: 'Скопировать пароль', onclick: () => copySecret(x.pass, 'Пароль') }, '📋') : null)));
    list.appendChild(c);
  };
  const folders = Array.from(new Set(state.logins.map(x => x.folder).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ru'));
  if (vfilter[0] === '/' && folders.indexOf(vfilter.slice(1)) < 0) vfilter = 'all';
  const chips = el('div', { class: 'chips', style: 'margin-bottom:12px' });
  [['all', 'Все ' + state.logins.length], ['fav', '⭐ Избранное'], ['note', '📝 Заметки']].concat(folders.map(f => ['/' + f, '📁 ' + f])).forEach(p =>
    chips.appendChild(el('button', { class: 'chip' + (vfilter === p[0] ? ' on' : ''), onclick: e => { vfilter = p[0]; [].forEach.call(chips.children, b => b.classList.remove('on')); e.currentTarget.classList.add('on'); draw(); } }, p[1])));
  if (state.logins.length) {
    view.appendChild(el('input', { type: 'search', placeholder: '🔍 Поиск по названию, логину, сайту', value: vq, 'aria-label': 'Поиск', style: 'margin-bottom:10px', oninput: e => { vq = e.target.value; draw(); } }));
    view.appendChild(chips);
  }
  view.appendChild(list);
  draw();
};
function vaultMenu() {
  openSheet('Пароли', (body, close) => {
    const file = el('input', { type: 'file', accept: '.json,.csv,application/json,text/csv', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) { close(); importLogins(f); } } });
    const item = (ic, t, s, fn) => el('button', { class: 'item', onclick: fn }, el('span', { class: 'ic' }, ic), el('span', { class: 't' }, el('b', null, t), el('small', null, s)));
    body.appendChild(el('div', null,
      item('📥', 'Импорт', 'Файл из Bitwarden, Chrome, Firefox, LastPass, KeePass (JSON или CSV)', () => file.click()),
      item('📤', 'Экспорт', 'Файл в формате Bitwarden — без шифрования', () => { close(); exportLogins(); }),
      item('🗑️', 'Корзина', state.pwTrash.length ? 'Записей: ' + state.pwTrash.length : 'Удалённые записи за 30 дней', () => { close(); go('pwtrash'); }),
      item('☁️', 'Облако', syncLabel(), () => { close(); go('cloud'); }), file));
  });
}

/* ----- просмотр записи ----- */
function showLogin(x) {
  let timer = 0;
  openSheet(x.name, (body, close) => {
    const row = (label, value, opts) => {
      opts = opts || {};
      const val = el('div', { class: 'sv' + (opts.mono ? ' mono' : '') }, opts.hidden ? '••••••••••' : value);
      const r = el('div', { class: 'srow' }, el('div', { class: 'grow' }, el('small', { class: 'muted' }, label), val),
        opts.hidden ? el('button', { class: 'small', 'aria-label': 'Показать или скрыть', onclick: () => { const on = val.textContent !== value; val.textContent = on ? value : '••••••••••'; if (opts.onShow) opts.onShow(on); } }, '👁') : null,
        opts.open ? el('button', { class: 'small', 'aria-label': 'Открыть сайт', onclick: () => openUrl(value) }, '↗') : null,
        opts.nocopy ? null : el('button', { class: 'small', 'aria-label': 'Скопировать: ' + label, onclick: () => copySecret(opts.copy || value, label) }, '📋'));
      r.val = val;
      return r;
    };
    if (x.type !== 'note') {
      if (x.user) body.appendChild(row('Логин', x.user));
      if (x.pass) {
        body.appendChild(row('Пароль', x.pass, { hidden: true, mono: true }));
        const s = strength(x.pass);
        body.appendChild(el('div', { class: 'muted', style: 'font-size:13px;margin:-2px 0 8px' }, 'Стойкость: ', el('b', { class: s.score < 2 ? 'exp' : s.score < 3 ? 'warn' : 'inc' }, s.label), ' · изменён ' + fmtDate(x.changed, true)));
      }
      if (x.totp) {
        const r = row('Код подтверждения (2FA)', '…', { mono: true, nocopy: true }), left = el('small', { class: 'muted' });
        let code = '';
        r.firstChild.appendChild(left);
        r.appendChild(el('button', { class: 'small', 'aria-label': 'Скопировать код', onclick: () => { if (code) copySecret(code, 'Код'); } }, '📋'));
        const tick = async () => {
          const t = await totpCode(x.totp);
          if (!t) { r.val.textContent = 'ключ 2FA записан с ошибкой'; return; }
          code = t.code;
          r.val.textContent = t.code.replace(/(\d{3})(?=\d)/g, '$1 ');
          left.textContent = 'обновится через ' + t.left + ' с';
        };
        tick(); timer = setInterval(tick, 1000);
        body.appendChild(r);
      }
      x.urls.forEach(u => body.appendChild(row('Сайт', u, { open: !!webUrl(u) })));
    }
    x.fields.forEach(f => body.appendChild(row(f.k || 'Поле', f.v, { hidden: f.hid, mono: f.hid })));
    if (x.note) body.appendChild(el('div', { class: 'srow' }, el('div', { class: 'grow' }, el('small', { class: 'muted' }, x.type === 'note' ? 'Текст' : 'Заметка'), el('div', { class: 'sv', style: 'white-space:pre-wrap' }, x.note)),
      el('button', { class: 'small', 'aria-label': 'Скопировать заметку', onclick: () => copySecret(x.note, 'Заметка') }, '📋')));
    if (x.folder) body.appendChild(el('div', { class: 'muted', style: 'font-size:13px;margin-top:8px' }, '📁 ' + x.folder));
    if (x.hist.length) {
      const h = el('div', { hidden: true });
      x.hist.slice().reverse().forEach(o => h.appendChild(row('До ' + fmtDate(o.d, true), o.p, { hidden: true, mono: true })));
      body.appendChild(el('button', { class: 'ghost small', style: 'padding-left:0', onclick: () => { h.hidden = !h.hidden; } }, '🕓 Прежние пароли: ' + x.hist.length));
      body.appendChild(h);
    }
    body.appendChild(el('div', { class: 'row', style: 'margin-top:14px' },
      el('button', { class: 'primary grow', onclick: () => { close(); openLoginForm(x); } }, '✎ Изменить'),
      el('button', { 'aria-label': 'Избранное', onclick: () => { x.fav = !x.fav; touch(x); close(); commit(); } }, x.fav ? '★ Убрать' : '☆ В избранное'),
      el('button', { class: 'danger', onclick: () => { if (confirm('Удалить «' + x.name + '»? Запись 30 дней пролежит в корзине.')) { close(); deleteLogin(x); } } }, 'Удалить')));
  }, () => clearInterval(timer));
}

/* ----- добавление и изменение ----- */
function openLoginForm(x, preset) {
  const f = x ? clone(x) : Object.assign({ type: 'login', name: '', user: '', pass: '', urls: [], totp: '', note: '', folder: vfilter[0] === '/' ? vfilter.slice(1) : '', fav: false, fields: [], hist: [] }, preset || {});
  openSheet(x ? 'Изменить запись' : 'Новая запись', (body, close) => {
    const name = el('input', { maxLength: 80, placeholder: 'Например: Госуслуги, почта, Сбер', value: f.name, autocomplete: 'off' });
    const user = el('input', { maxLength: 200, placeholder: 'Логин, почта или телефон', value: f.user, autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
    const pass = el('input', { type: 'password', maxLength: 1000, value: f.pass, autocomplete: 'new-password', autocapitalize: 'off', spellcheck: false, class: 'mono', oninput: () => m.update() });
    const m = meter(() => pass.value);
    const urls = el('textarea', { maxLength: 2000, placeholder: 'example.com — если несколько, каждый с новой строки', value: f.urls.join('\n'), rows: 1, autocapitalize: 'off', spellcheck: false, style: 'min-height:44px' });
    const totp = el('input', { maxLength: 500, placeholder: 'Ключ из настройки 2FA на сайте (необязательно)', value: f.totp, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, class: 'mono' });
    const folder = el('input', { maxLength: 40, placeholder: 'Например: Работа, Банки, Игры', value: f.folder, autocomplete: 'off' });
    folder.setAttribute('list', 'pwfolders');
    const dl = el('datalist', { id: 'pwfolders' }, Array.from(new Set(state.logins.map(i => i.folder).filter(Boolean))).map(n => el('option', { value: n })));
    const note = el('textarea', { maxLength: 5000, value: f.note, rows: f.type === 'note' ? 6 : 2, placeholder: f.type === 'note' ? 'Текст заметки: коды восстановления, паспортные данные, PIN от домофона…' : 'Необязательно' });
    const fav = el('input', { type: 'checkbox', checked: f.fav });
    const fields = el('div');
    const addField = fl => {
      const k = el('input', { maxLength: 60, placeholder: 'Название', value: fl.k }), v = el('input', { maxLength: 1000, placeholder: 'Значение', value: fl.v, autocomplete: 'off', type: fl.hid ? 'password' : 'text' });
      const hid = el('input', { type: 'checkbox', checked: fl.hid, title: 'Скрывать значение', onchange: () => { v.type = hid.checked ? 'password' : 'text'; } });
      const r = el('div', { class: 'row', style: 'margin-bottom:8px' }, el('div', { style: 'flex:2;min-width:0' }, k), el('div', { style: 'flex:3;min-width:0' }, v), el('label', { class: 'row', style: 'gap:3px;font-size:12px' }, hid, '🙈'),
        el('button', { type: 'button', class: 'small ghost', 'aria-label': 'Убрать поле', onclick: () => r.remove() }, '✕'));
      r.read = () => ({ k: k.value.trim(), v: v.value, hid: hid.checked });
      fields.appendChild(r);
    };
    f.fields.forEach(addField);
    const loginPart = el('div', null, field('Логин', user),
      el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Пароль'), el('div', { class: 'row' }, el('div', { class: 'grow' }, pass),
        el('button', { type: 'button', 'aria-label': 'Показать пароль', onclick: () => { pass.type = pass.type === 'password' ? 'text' : 'password'; } }, '👁'),
        el('button', { type: 'button', 'aria-label': 'Сгенерировать пароль', title: 'Сгенерировать', onclick: () => openGenerator(v => { pass.value = v; pass.type = 'text'; m.update(); }) }, '🎲')), m),
      field('Сайт', urls), field('Ключ 2FA (одноразовые коды)', totp));
    const typeSeg = x ? null : seg([{ value: 'login', label: '🔑 Логин' }, { value: 'note', label: '📝 Заметка' }], f.type, v => { f.type = v; loginPart.hidden = v === 'note'; note.rows = v === 'note' ? 6 : 2; });
    loginPart.hidden = f.type === 'note';
    body.appendChild(el('form', { autocomplete: 'off', onsubmit: e => {
      e.preventDefault();
      const isNote = f.type === 'note';
      const us = isNote ? [] : urls.value.split('\n').map(s => s.trim()).filter(Boolean);
      const nm = name.value.trim() || (us[0] && hostOf(us[0])) || '';
      if (!nm) { toast('Назовите запись'); name.focus(); return; }
      const tp = isNote ? '' : totp.value.trim();
      if (tp && !parseTotp(tp)) { toast('Ключ 2FA не похож на настоящий: в нём только буквы A–Z и цифры 2–7'); totp.focus(); return; }
      const r = { type: f.type, name: nm, user: isNote ? '' : user.value.trim(), pass: isNote ? '' : pass.value, urls: us, totp: tp, note: note.value.trim(), folder: folder.value.trim(), fav: fav.checked,
        fields: [].map.call(fields.children, c => c.read()).filter(c => c.k || c.v) };
      if (x) {
        if (x.pass && x.pass !== r.pass) { x.hist = x.hist.concat([{ p: x.pass, d: todayStr() }]).slice(-10); x.changed = todayStr(); }
        else if (!x.pass && r.pass) x.changed = todayStr();
        touch(Object.assign(x, r));
      } else state.logins.push(touch(Object.assign({ id: uid(), hist: [], created: todayStr(), changed: todayStr() }, r)));
      close(); commit();
    } }, typeSeg, field('Название', name), loginPart, field(f.type === 'note' ? 'Текст' : 'Заметка', note), field('Папка', folder), dl,
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Свои поля (кодовое слово, номер договора, ответ на вопрос…)'), fields,
      el('button', { type: 'button', class: 'small', onclick: () => addField({ k: '', v: '', hid: false }) }, '＋ Поле')),
    el('label', { class: 'row', style: 'margin-bottom:12px' }, fav, '⭐ В избранное — показывать вверху списка'),
    el('button', { class: 'primary', style: 'width:100%' }, 'Сохранить')));
    if (!x) setTimeout(() => name.focus(), 50);
  });
}

/* ----- корзина паролей ----- */
screens.pwtrash = view => {
  view.appendChild(header('Корзина паролей', state.pwTrash.length ? el('button', { class: 'small danger', onclick: () => { if (confirm('Удалить всё из корзины навсегда?')) { state.pwTrash = []; commit(); } } }, 'Очистить') : null));
  if (!state.pwTrash.length) { view.appendChild(el('div', { class: 'card empty' }, 'Корзина пуста. Удалённые пароли и заметки лежат здесь 30 дней — их можно вернуть.')); return; }
  const c = el('div', { class: 'card' });
  state.pwTrash.slice().reverse().forEach(x => c.appendChild(el('div', { class: 'item' }, el('span', { class: 'ic' }, loginIcon(x)),
    el('span', { class: 't' }, el('b', null, x.name), el('small', null, loginSub(x) + ' · удалено ' + dayLabel(x.deletedAt).toLowerCase())),
    el('button', { class: 'small primary', onclick: () => {
      state.pwTrash = state.pwTrash.filter(i => i !== x);
      const r = Object.assign({}, x); delete r.deletedAt;
      state.logins.push(touch(r)); commit(); toast('Запись возвращена');
    } }, 'Вернуть'))));
  view.appendChild(c);
};

/* ----- проверка паролей ----- */
const pwned = {}; // результаты проверки по базе утечек живут только до закрытия приложения
async function sha1hex(s) { return hex(new Uint8Array(await subtle.digest('SHA-1', utf8.encode(s)))).toUpperCase(); }
/** Проверка по базе утечек: наружу уходят только первые 5 символов хеша, сам пароль никуда не отправляется. */
async function checkPwned(onStep) {
  const list = Array.from(new Set(state.logins.map(x => x.pass).filter(Boolean)));
  for (let i = 0; i < list.length; i++) {
    const h = await sha1hex(list[i]);
    const r = await http('GET', 'https://api.pwnedpasswords.com/range/' + h.slice(0, 5));
    if (r.status !== 200) throw new Error('http');
    const m = r.text.split('\n').map(l => l.trim().split(':')).find(p => p[0] === h.slice(5));
    pwned[h] = m ? +m[1] || 1 : 0;
    pwned['p:' + list[i]] = pwned[h];
    if (onStep) onStep(i + 1, list.length);
  }
}
screens.pwhealth = view => {
  view.appendChild(header('Проверка паролей'));
  if (!dek) { needPassword(view, 'Сначала поставьте мастер-пароль.'); return; }
  const items = state.logins.filter(x => x.type !== 'note' && x.pass), t = todayStr(), by = {};
  items.forEach(x => { (by[x.pass] = by[x.pass] || []).push(x); });
  const weak = items.filter(x => strength(x.pass).score < 2), reused = items.filter(x => by[x.pass].length > 1), old = items.filter(x => daysBetween(x.changed, t) > 365);
  const leaked = items.filter(x => pwned['p:' + x.pass] > 0), checked = items.length && items.every(x => ('p:' + x.pass) in pwned);
  const no2fa = items.filter(x => !x.totp).length;
  const bad = new Set(weak.concat(reused, leaked)).size, score = items.length ? Math.round((items.length - bad) / items.length * 100) : 100;
  view.appendChild(el('div', { class: 'card hero' }, el('div', { class: 'l' }, 'Надёжных паролей'), el('div', { class: 'big num' }, score + '%'),
    el('div', { class: 'sub' }, el('div', null, el('span', { class: 'l' }, 'Всего'), el('b', null, items.length)), el('div', null, el('span', { class: 'l' }, 'Требуют внимания'), el('b', null, bad)),
      el('div', null, el('span', { class: 'l' }, 'Без 2FA'), el('b', null, no2fa)))));
  if (!items.length) { view.appendChild(el('div', { class: 'card empty' }, 'Добавьте пароли — и здесь появится их проверка: слабые, повторяющиеся, старые и попавшие в утечки.')); return; }
  const block = (title, hint, list, extra) => {
    const c = el('div', { class: 'card' }, el('h2', null, title + ' — ' + list.length), el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, hint));
    list.forEach(x => c.appendChild(el('button', { class: 'item', onclick: () => showLogin(x) }, el('span', { class: 'ic' }, loginIcon(x)),
      el('span', { class: 't' }, el('b', null, x.name), el('small', null, extra ? extra(x) : loginSub(x))), el('span', { class: 'muted' }, '›'))));
    if (list.length) view.appendChild(c);
  };
  const st = el('span', { class: 'muted', style: 'font-size:13px' }, checked ? (leaked.length ? '' : '✅ В известных утечках ваших паролей нет') : '');
  const btn = el('button', { class: checked ? '' : 'primary', onclick: async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    try { await checkPwned((i, n) => { st.textContent = 'Проверено ' + i + ' из ' + n; }); render(); }
    catch (e) { btn.disabled = false; st.textContent = 'Не получилось — проверьте интернет'; }
  } }, checked ? 'Проверить ещё раз' : '🌐 Проверить по базе утечек');
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Утечки'),
    el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, 'Сверка с базой Have I Been Pwned (сотни миллионов паролей из взломов). Сами пароли никуда не отправляются: сервис получает только первые 5 символов их хеша, по которым пароль не восстановить.'),
    el('div', { class: 'row', style: 'flex-wrap:wrap' }, btn, st)));
  block('🚨 Попали в утечки', 'Эти пароли есть в базах взломанных — смените их в первую очередь.', leaked, x => 'встречается в утечках: ' + pwned['p:' + x.pass] + ' раз');
  block('⚠️ Слабые', 'Короткие или очевидные — подбираются быстро.', weak, x => strength(x.pass).label + ' · ' + loginSub(x));
  block('♻️ Повторяются', 'Один пароль на нескольких сайтах: взломают один — откроются все.', reused, x => 'тот же пароль ещё в ' + (by[x.pass].length - 1) + ' ' + (by[x.pass].length - 1 === 1 ? 'записи' : 'записях'));
  block('🕓 Старше года', 'Не срочно, но важные пароли (почта, банк) стоит обновлять.', old, x => 'изменён ' + fmtDate(x.changed, true));
  if (!bad && !old.length) view.appendChild(el('div', { class: 'card empty' }, '👍 Слабых и повторяющихся паролей нет.'));
};

/* ----- импорт и экспорт ----- */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0]) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell);
  if (row.length > 1 || row[0]) rows.push(row);
  return rows;
}
/** Разбирает файл другого менеджера паролей в наши записи. Возвращает null, если формат не узнан. */
function parseLoginsFile(text) {
  const out = [];
  let d = null;
  try { d = JSON.parse(text); } catch (e) { /* значит CSV */ }
  if (d && typeof d === 'object') {
    if (d.encrypted) return 'enc';
    if (!Array.isArray(d.items)) return null;
    const fold = {};
    (d.folders || []).forEach(f => { if (f && f.id) fold[f.id] = f.name; });
    d.items.forEach(i => {
      if (!i || (i.type !== 1 && i.type !== 2)) return;
      const l = i.login || {};
      out.push({ type: i.type === 2 ? 'note' : 'login', name: i.name, user: l.username || '', pass: l.password || '', totp: l.totp || '', urls: (l.uris || []).map(u => u && u.uri).filter(Boolean),
        note: i.notes || '', folder: fold[i.folderId] || '', fav: !!i.favorite, fields: (i.fields || []).map(f => ({ k: f.name || '', v: f.value || '', hid: f.type === 1 })) });
    });
    return out;
  }
  const rows = parseCsv(text);
  if (rows.length < 2) return null;
  const head = rows[0].map(h => h.trim().toLowerCase()), col = names => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } return -1; };
  const c = { name: col(['name', 'title', 'account', 'название']), url: col(['login_uri', 'url', 'web site', 'website', 'uri', 'сайт']), user: col(['login_username', 'username', 'login name', 'user name', 'login', 'логин']),
    pass: col(['login_password', 'password', 'пароль']), note: col(['notes', 'note', 'comments', 'extra', 'заметка']), totp: col(['login_totp', 'totp', 'otpauth']), folder: col(['folder', 'grouping', 'group', 'папка']),
    fav: col(['favorite', 'fav']), type: col(['type']) };
  if (c.pass < 0 || (c.name < 0 && c.url < 0)) return null;
  const g = (r, i) => (i >= 0 && r[i] != null ? String(r[i]).trim() : '');
  rows.slice(1).forEach(r => {
    const url = g(r, c.url), isNote = g(r, c.type) === 'note' || url === 'http://sn';
    out.push({ type: isNote ? 'note' : 'login', name: g(r, c.name) || hostOf(url) || 'Без названия', user: g(r, c.user), pass: g(r, c.pass), totp: g(r, c.totp), urls: url && !isNote ? url.split(/\s*,\s*(?=https?:)/) : [],
      note: g(r, c.note), folder: g(r, c.folder), fav: g(r, c.fav) === '1', fields: [] });
  });
  return out;
}
function importLogins(file) {
  const r = new FileReader();
  r.onload = () => {
    const list = parseLoginsFile(String(r.result));
    if (list === 'enc') { alert('Этот файл зашифрован. В Bitwarden при экспорте выберите формат «.json» без шифрования.'); return; }
    if (!list || !list.length) { alert('Не получилось найти пароли в этом файле. Подходят экспорт Bitwarden (.json или .csv) и файлы .csv из Chrome, Firefox, LastPass, KeePass.'); return; }
    const key = x => [x.type, x.name, x.user, x.pass].join('\u0001'), have = new Set(state.logins.map(key));
    const fresh = normalize({ logins: list.map(x => Object.assign({ id: uid() }, x)) }).logins.filter(x => {
      if (x.totp && !parseTotp(x.totp)) x.totp = '';
      if (have.has(key(x))) return false;
      have.add(key(x)); return true;
    });
    if (!fresh.length) { toast('Все записи из файла уже есть'); return; }
    if (!confirm('Добавить записей: ' + fresh.length + (list.length > fresh.length ? ' (остальные ' + (list.length - fresh.length) + ' уже есть или пустые)' : '') + '?')) return;
    fresh.forEach(x => state.logins.push(touch(x)));
    commit(); toast('Добавлено: ' + fresh.length + '. Удалите исходный файл — в нём пароли лежат открыто');
  };
  r.readAsText(file);
}
function exportLogins() {
  if (!state.logins.length) { toast('Пока нечего выгружать'); return; }
  if (!confirm('В файле пароли будут лежать ОТКРЫТО, без шифрования — он нужен только чтобы перенести их в другой менеджер. Для запасной копии лучше «Настройки → Сохранить копию»: она зашифрована. Выгрузить?')) return;
  const folders = Array.from(new Set(state.logins.map(x => x.folder).filter(Boolean))).map(n => ({ id: 'f-' + n, name: n }));
  const items = state.logins.map(x => ({ type: x.type === 'note' ? 2 : 1, name: x.name, notes: x.note || null, favorite: x.fav, folderId: x.folder ? 'f-' + x.folder : null,
    fields: x.fields.map(f => ({ name: f.k, value: f.v, type: f.hid ? 1 : 0 })),
    login: x.type === 'note' ? undefined : { username: x.user || null, password: x.pass || null, totp: x.totp || null, uris: x.urls.map(u => ({ match: null, uri: u })) },
    secureNote: x.type === 'note' ? { type: 0 } : undefined }));
  download('passwords-' + todayStr() + '.json', JSON.stringify({ encrypted: false, folders, items }, null, 1), 'application/json');
}
