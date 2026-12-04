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
  bump('gens');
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
      el('button', { type: 'button', class: 'grow', onclick: () => { copySecret(cur2, 'Пароль'); if (cur2.length >= 64) bump('pwlong', 1); } }, '📋 Скопировать'),
      onUse ? el('button', { type: 'button', class: 'primary grow', onclick: () => { onUse(cur2); close(); if (cur2.length >= 64) bump('pwlong', 1); } }, 'Использовать') : null));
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

/* ----- виды записей ----- */
const DOC_KINDS = {
  'Паспорт РФ': ['Серия и номер', 'Кем выдан', 'Дата выдачи', 'Код подразделения', 'ФИО', 'Дата рождения', 'Место рождения', 'Адрес регистрации'],
  'Загранпаспорт': ['Номер', 'Фамилия и имя латиницей', 'Дата выдачи', 'Действует до', 'Кем выдан'],
  'СНИЛС': ['Номер'],
  'ИНН': ['Номер'],
  'Водительское удостоверение': ['Номер', 'Категории', 'Дата выдачи', 'Действует до', 'Кем выдано'],
  'Полис ОМС': ['Номер', 'Страховая компания'],
  'Свидетельство о рождении': ['Серия и номер', 'ФИО', 'Дата рождения', 'Кем выдано', 'Дата выдачи'],
  'Автомобиль (СТС, ПТС)': ['Госномер', 'VIN', 'СТС', 'ПТС', 'Марка и модель', 'Год выпуска'],
  'Другой документ': ['Номер', 'Действует до']
};
const KEY_FIELDS = ['Лицензионный ключ', 'На кого оформлено', 'Почта аккаунта', 'Дата покупки', 'Действует до'];
/* ----- заготовленные поля записи: выбираются из списка, своё название сохраняется в «Мои поля» ----- */
const FIELD_PRESETS = [
  ['Контакты', [['Телефон', 'tel'], ['Резервный телефон', 'tel'], ['Почта', 'email'], ['Резервная почта', 'email']]],
  ['Личные данные', [['Имя'], ['Фамилия'], ['Отчество'], ['Дата рождения', 'date'], ['Никнейм'], ['Адрес'], ['Город']]],
  ['Аккаунт', [['Дата создания', 'date'], ['IP регистрации', 'ip'], ['ID аккаунта'], ['Ссылка на профиль', 'url'], ['Страна регистрации'], ['Тариф или подписка']]],
  ['Безопасность', [['Секретный вопрос'], ['Ответ на секретный вопрос', 'secret'], ['Кодовое слово', 'secret'], ['PIN-код', 'secret'], ['Резервные коды', 'secret'], ['Ключ восстановления', 'secret']]],
  ['Разное', [['Номер договора'], ['Лицевой счёт'], ['Номер карты'], ['Комментарий']]],
];
const FIELD_HINTS = { tel: ['tel', '+7 900 000-00-00'], email: ['email', 'name@mail.ru'], date: ['text', 'ДД.ММ.ГГГГ'], ip: ['text', '95.31.18.119'], url: ['url', 'https://…'] };
/** Что за поле: из заготовок или из своего списка (тип подсказки и скрывать ли значение). */
function fieldMeta(k) {
  const low = String(k || '').trim().toLowerCase();
  for (const g of FIELD_PRESETS) for (const p of g[1]) if (p[0].toLowerCase() === low) return { k: p[0], t: p[1] || '', hid: p[1] === 'secret' };
  const my = (state.settings.myFields || []).find(x => x.k.toLowerCase() === low);
  return { k: my ? my.k : String(k || ''), t: '', hid: !!(my && my.hid) };
}
/** Похоже на ссылку (а не на IP-адрес, почту или телефон) — тогда рядом кнопка «Открыть в браузере». */
const LINK_TLD = /^(ru|рф|su|com|net|org|info|biz|io|me|app|dev|pro|online|site|store|shop|tv|cc|co|xyz|ai|gg|ly|to|by|kz|uz|am|ge|tech|space|club|cloud|page|link|live|top|moscow|москва|дети|сайт|онлайн)$/i;
const linkOf = (v, isUrl) => {
  v = String(v || '').trim();
  if (!v || /\s/.test(v) || /@/.test(v.split('/')[0])) return '';
  if (/^https?:\/\//i.test(v) || /^www\./i.test(v)) return webUrl(v);
  const m = /^(?!\d+(?:\.\d+)*(?::\d+)?(?:\/|$))[a-zа-яё0-9-]+(?:\.[a-zа-яё0-9-]+)*\.([a-zа-яё]{2,})(?::\d+)?(\/\S*)?$/i.exec(v);
  return m && (isUrl || m[2] || LINK_TLD.test(m[1])) ? webUrl(v) : '';
};
/** Окно выбора поля: заготовки по группам, «Мои поля» и создание своего названия (оно запоминается). */
function openFieldPicker(onPick) {
  openSheet('Добавить поле', (body, close) => {
    const pick = m => { close(); onPick(m); };
    const draw = () => {
      body.textContent = '';
      const mine = state.settings.myFields || [];
      const own = el('div', { class: 'fpnew' });
      const nm = el('input', { maxLength: 60, placeholder: 'Например: Кодовое слово в банке', autocomplete: 'off' });
      const hid = el('input', { type: 'checkbox' });
      own.appendChild(el('div', { class: 'row' }, el('div', { class: 'grow' }, nm), el('button', { type: 'button', class: 'primary', onclick: () => {
        const k = nm.value.trim().replace(/\s+/g, ' ').slice(0, 60);
        if (!k) { toast('Впишите название поля'); nm.focus(); return; }
        const known = fieldMeta(k);
        if (!FIELD_PRESETS.some(g => g[1].some(p => p[0].toLowerCase() === k.toLowerCase())) && !mine.some(x => x.k.toLowerCase() === k.toLowerCase())) {
          state.settings.myFields = mine.concat([{ k, hid: hid.checked }]).slice(-100); commit();
          pick({ k, t: '', hid: hid.checked });
        } else pick(known);
      } }, 'Создать')));
      own.appendChild(el('label', { class: 'row', style: 'margin-top:6px;font-size:14px' }, hid, '🙈 Скрывать значение, как пароль'));
      body.appendChild(el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Своё поле — запомнится в «Моих полях»'), own));
      if (mine.length) {
        body.appendChild(el('div', { class: 'lbl', style: 'margin-top:4px' }, 'Мои поля'));
        body.appendChild(el('div', { class: 'fpicks' }, mine.map(m => el('span', { class: 'fpick mine' },
          el('button', { type: 'button', onclick: () => pick({ k: m.k, t: '', hid: m.hid }) }, (m.hid ? '🙈 ' : '') + m.k),
          el('button', { type: 'button', class: 'x', 'aria-label': 'Убрать «' + m.k + '» из моих полей', onclick: () => {
            if (!confirm('Убрать «' + m.k + '» из списка? В записях это поле останется.')) return;
            state.settings.myFields = mine.filter(x => x !== m); commit(); draw();
          } }, '✕')))));
      }
      FIELD_PRESETS.forEach(g => {
        body.appendChild(el('div', { class: 'lbl', style: 'margin-top:10px' }, g[0]));
        body.appendChild(el('div', { class: 'fpicks' }, g[1].map(p => el('span', { class: 'fpick' },
          el('button', { type: 'button', onclick: () => pick({ k: p[0], t: p[1] || '', hid: p[1] === 'secret' }) }, (p[1] === 'secret' ? '🙈 ' : '') + p[0])))));
      });
    };
    draw();
  });
}

const tplFields = (type, kind) => type === 'doc' ? (DOC_KINDS[kind] || DOC_KINDS['Другой документ']).map(k => ({ k, v: '', hid: false }))
  : type === 'key' ? KEY_FIELDS.map((k, i) => ({ k, v: '', hid: i === 0 })) : [];
/** Срок действия документа или ключа: ищет поле «Действует до» с датой. Возвращает ГГГГ-ММ-ДД или ''. */
function recExpiry(x) {
  for (const f of x.fields) {
    if (!/действ|срок|истека/i.test(f.k)) continue;
    let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(f.v.trim());
    if (m) return m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f.v.trim());
    if (m) return m[0];
  }
  return '';
}
const fileSize = n => n < 1024 ? n + ' Б' : n < 1048576 ? Math.round(n / 1024) + ' КБ' : n < 1073741824 ? (n / 1048576).toFixed(1).replace('.', ',') + ' МБ' : (n / 1073741824).toFixed(2).replace('.', ',') + ' ГБ';
const MAX_FILE = 1024 * 1048576; // 1 ГБ
/** Прикрепляет один файл к записи (f.files) или карточке человека. Общий код для паролей и людей. */
async function addAttachment(f, file, added) {
  if (file.size > MAX_FILE) { toast('«' + file.name + '» больше 1 ГБ — слишком большой'); return; }
  if (file.size > INLINE_MAX && !dek) { toast('Файлы крупнее 2 МБ хранятся только зашифрованными — сначала поставьте мастер-пароль'); return; }
  const id = uid();
  pendingFiles[id] = 1; added.push(id);
  let toastTimer2 = 0;
  try {
    if (file.size > 3 * 1048576) { toast('Добавляю «' + file.name + '»… 0%'); }
    await putAttachment(id, file, file.size > 3 * 1048576 ? pct => { clearTimeout(toastTimer2); toastTimer2 = setTimeout(() => toast('Добавляю «' + file.name + '»… ' + Math.round(pct * 100) + '%'), 120); } : null);
    clearTimeout(toastTimer2);
    f.files.push({ id, name: file.name.slice(0, 120), size: file.size, mime: file.type || 'application/octet-stream' });
  } catch (e) { clearTimeout(toastTimer2); delete pendingFiles[id]; added.pop(); toast('Не получилось прикрепить «' + file.name + '»'); }
}
function readDataUrl(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('read')); r.readAsDataURL(file); });
}
async function openAttachment(f) {
  const blob = await getAttachment(f.id);
  if (!blob) { toast('Файл ещё не загрузился из облака — попробуйте после синхронизации'); return; }
  if (/^image\/(jpeg|png|webp|gif)$/.test(blob.type || f.mime)) { const u = URL.createObjectURL(blob); viewImage(u, null, () => URL.revokeObjectURL(u)); }
  else saveBlob(f.name, blob);
}
/** Код на весь экран (QR для Wi‑Fi и для передачи записи). */
function showQr(text, title, hint) {
  const code = drawCode({ format: 'QR', number: text });
  if (!code) { toast('Слишком много данных для QR-кода'); return; }
  const v = el('div', { class: 'viewer codeview' }, el('h2', null, title), code, el('div', { class: 'muted' }, hint),
    el('button', { class: 'primary', onclick: () => v.__close() }, 'Закрыть'));
  v.__close = () => { setBright(false); v.remove(); };
  setBright(true);
  document.body.appendChild(v);
}
const wifiQr = x => { const e = s => String(s).replace(/([\;,:"])/g, '\\$1'); return 'WIFI:T:' + (x.pass ? 'WPA' : 'nopass') + ';S:' + e(x.user || x.name) + ';' + (x.pass ? 'P:' + e(x.pass) + ';' : '') + ';'; };

/* ----- список ----- */
let vq = '', vfilter = 'tree', vpath = '';
/* Папки и подпапки. Путь хранится строкой «Работа/Почта»; пустые папки — в state.pwFolders. */
const folderName = p => p.slice(p.lastIndexOf('/') + 1);
const folderParent = p => p.indexOf('/') < 0 ? '' : p.slice(0, p.lastIndexOf('/'));
const inFolder = (f, p) => f === p || f.slice(0, p.length + 1) === p + '/';
function allFolders() {
  const set = {};
  state.pwFolders.map(f => f.name).concat(state.logins.map(x => x.folder)).forEach(f => { for (; f; f = folderParent(f)) set[f] = 1; });
  return Object.keys(set).sort((a, b) => a.localeCompare(b, 'ru'));
}
const folderLabel = p => p.split('/').join(' › ');
function addFolder(path) {
  path = cleanPath(path);
  if (path && !state.pwFolders.some(f => f.name === path)) state.pwFolders.push({ id: uid(), name: path });
  return path;
}
/** Переносит папку со всем содержимым: и подпапки, и записи. to === null — папка удаляется, содержимое поднимается на уровень выше. */
function moveFolder(from, to) {
  const dest = to === null ? folderParent(from) : to, map = f => cleanPath(dest + f.slice(from.length));
  state.logins.concat(state.pwTrash).forEach(x => { if (inFolder(x.folder, from)) { x.folder = map(x.folder); touch(x); } });
  const seen = {};
  state.pwFolders = state.pwFolders.map(f => inFolder(f.name, from) ? { id: f.id, name: map(f.name) } : f).filter(f => f.name && !seen[f.name] && (seen[f.name] = 1));
  if (to !== null) addFolder(to);
  if (inFolder(vpath, from)) vpath = map(vpath);
}
function newFolder(parent, onDone) {
  openSheet('Новая папка', (body, close) => {
    const name = el('input', { maxLength: 40, placeholder: 'Например: Работа, Банки, Игры', autocomplete: 'off' }), f = { parent };
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const n = name.value.replace(/\//g, ' ').trim();
      if (!n) { toast('Назовите папку'); return; }
      const path = cleanPath((f.parent ? f.parent + '/' : '') + n);
      if (path.split('/').length < (f.parent ? f.parent.split('/').length + 1 : 1)) { toast('Глубже пяти уровней папку не вложить'); return; }
      if (allFolders().indexOf(path) >= 0) { toast('Такая папка уже есть'); return; }
      addFolder(path); close(); commit();
      if (onDone) onDone(path);
    } }, field('Название', name),
    field('Где создать', selectOf([['', '📁 В корне — рядом с остальными']].concat(allFolders().filter(p => p.split('/').length < 5).map(p => [p, 'Внутри «' + folderLabel(p) + '»'])), f.parent, v => { f.parent = v; })),
    el('button', { class: 'primary', style: 'width:100%' }, 'Создать')));
    setTimeout(() => name.focus(), 50);
  });
}
function folderMenu(path) {
  openSheet('📁 ' + folderLabel(path), (body, close) => {
    const name = el('input', { maxLength: 40, value: folderName(path), autocomplete: 'off' }), f = { parent: folderParent(path) };
    const n = state.logins.filter(x => inFolder(x.folder, path)).length, subs = allFolders().filter(p => p !== path && inFolder(p, path)).length;
    body.appendChild(el('form', { onsubmit: e => {
      e.preventDefault();
      const nm = name.value.replace(/\//g, ' ').trim();
      if (!nm) { toast('Назовите папку'); return; }
      const to = cleanPath((f.parent ? f.parent + '/' : '') + nm);
      if (to === path) { close(); return; }
      if (allFolders().indexOf(to) >= 0) { toast('Папка «' + folderLabel(to) + '» уже есть'); return; }
      moveFolder(path, to); close(); commit(); toast('Готово');
    } }, field('Название', name),
    field('Находится', selectOf([['', '📁 В корне']].concat(allFolders().filter(p => !inFolder(p, path) && p.split('/').length < 5).map(p => [p, 'Внутри «' + folderLabel(p) + '»'])), f.parent, v => { f.parent = v; })),
    el('div', { class: 'row', style: 'flex-wrap:wrap' }, el('button', { class: 'primary grow' }, 'Сохранить'),
      el('button', { type: 'button', onclick: () => { close(); newFolder(path); } }, '＋ Подпапка'),
      el('button', { type: 'button', class: 'danger', onclick: () => {
        if (!confirm('Удалить папку «' + folderName(path) + '»?' + (n || subs ? ' Записи (' + n + ') и подпапки (' + subs + ') не удалятся — они поднимутся на уровень выше.' : ''))) return;
        moveFolder(path, null); close(); commit();
      } }, 'Удалить')),
    el('p', { class: 'muted', style: 'font-size:13px;margin-bottom:0' }, 'Записей внутри: ' + n + (subs ? ', подпапок: ' + subs : '') + '. Чтобы переложить запись в другую папку, откройте её и нажмите «Изменить».')));
  });
}
function newLogin() {
  if (!dek) { toast('Сначала поставьте мастер-пароль — без него пароли не хранятся'); if (subtle) openPasswordForm(); return; }
  openLoginForm();
}
const appOf = u => /^androidapp:\/\//i.test(u) ? u.replace(/^androidapp:\/\//i, '') : '';
function loginSub(x) {
  if (x.type === 'note') return 'Защищённая заметка';
  if (x.type === 'doc') return x.kind || 'Документ';
  if (x.type === 'wifi') return 'Wi‑Fi' + (x.user && x.user !== x.name ? ' · ' + x.user : '');
  if (x.type === 'key') return 'Лицензия или ключ';
  return x.user || hostOf(x.urls.filter(u => !appOf(u))[0] || '') || '—';
}
/** Значок записи: у логина с сайтом — значок самого сайта (сервис значков Яндекса: сначала крупный, потом обычный),
    пока не загрузился или если его нет — цветная буква; у остальных видов — свой значок. big — крупный, для экрана записи. */
const loginLetter = x => x.type !== 'login' ? REC_TYPES[x.type][0] : (x.name.trim()[0] || '🔑').toUpperCase();
const favFail = {};
const siteHost = x => x.type === 'login' && state.settings.favicons ? hostOf(x.urls.filter(u => !appOf(u))[0] || '') : '';
const favOk = h => !!h && !favFail[h] && /\./.test(h) && !/^[\d.]+$/.test(h) && !/^(localhost|.*\.local)$/i.test(h);
function letterColor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return 'hsl(' + h + ',52%,46%)';
}
function loginIcon(x, big) {
  const host = siteHost(x), lt = x.type === 'login';
  const ic = el('span', { class: 'ic' + (big ? ' big' : '') + (lt ? ' letter' : ''), style: lt ? 'background:' + letterColor(x.name) : null }, loginLetter(x));
  if (!favOk(host)) return ic;
  ic.classList.add('site');
  const img = el('img', { alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', draggable: false });
  const sizes = [120, 32];
  let k = 0;
  const next = () => { if (k < sizes.length) img.src = 'https://favicon.yandex.net/favicon/v2/' + encodeURIComponent(host) + '?size=' + sizes[k++]; else { favFail[host] = 1; img.remove(); } };
  img.onload = () => { if (img.naturalWidth > 2) ic.classList.add('ok'); else next(); };
  img.onerror = next;
  next();
  ic.appendChild(img);
  return ic;
}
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
    needPassword(view, '🔐 Пароли и документы хранятся только в зашифрованном виде. Придумайте один мастер-пароль — он защитит и пароли, и бюджет. Его нельзя восстановить, поэтому запомните его или запишите на бумаге.');
    return;
  }
  const t = todayStr(), soon = state.logins.map(x => ({ x, d: recExpiry(x) })).filter(o => o.d && daysBetween(t, o.d) <= 60).sort((a, b) => a.d < b.d ? -1 : 1);
  soon.forEach(o => view.appendChild(el('button', { class: 'banner' + (o.d < t ? ' bad' : ''), style: 'width:100%;text-align:left', onclick: () => showLogin(o.x) },
    el('div', { class: 'grow' }, el('b', null, (o.d < t ? '⛔ Срок истёк: ' : '⏰ Скоро истекает: ') + o.x.name), el('div', null, 'Действует до ' + fmtDate(o.d, true))))));
  view.appendChild(el('div', { class: 'row', style: 'margin-bottom:10px' },
    el('button', { class: 'primary grow', onclick: newLogin }, '＋ Новая запись'),
    el('button', { onclick: () => newFolder(vfilter === 'tree' ? vpath : '') }, '📁 Новая папка')));
  const folders = allFolders();
  if (vpath && folders.indexOf(vpath) < 0) vpath = '';
  const list = el('div');
  const rowOf = x => el('div', { class: 'item vrow' },
    el('button', { class: 'rowbtn', onclick: () => showLogin(x), oncontextmenu: e => { e.preventDefault(); quickMenu(x); } }, loginIcon(x),
      el('span', { class: 't' }, el('b', null, x.name + (x.files.length ? ' 📎' : '')), el('small', null, loginSub(x) + (x.folder && (vfilter !== 'tree' || vq.trim()) ? ' · 📁 ' + folderLabel(x.folder) : '')))),
    x.type === 'login' && x.totp ? miniTotp(x) : null,
    x.type === 'wifi' ? el('button', { class: 'small ghost', 'aria-label': 'Показать QR-код сети', title: 'QR-код для подключения', onclick: () => showQr(wifiQr(x), x.name, 'Наведите камеру телефона — он подключится к сети') }, '▦') : null,
    starBtn(x));
  const byName = (a, b) => (b.fav - a.fav) || a.name.localeCompare(b.name, 'ru');
  const draw = () => {
    list.textContent = '';
    const q = vq.trim().toLowerCase(), tree = vfilter === 'tree' && !q;
    if (tree) { // как в проводнике: путь, подпапки, потом записи этой папки
      if (vpath) {
        const crumbs = el('div', { class: 'crumbs' }, el('button', { class: 'small ghost', onclick: () => { vpath = ''; draw(); } }, '📁 Все папки'));
        vpath.split('/').forEach((n, i, arr) => { const p = arr.slice(0, i + 1).join('/'); crumbs.appendChild(el('span', { class: 'muted' }, '›')); crumbs.appendChild(el('button', { class: 'small ghost' + (p === vpath ? ' here' : ''), onclick: () => { vpath = p; draw(); } }, n)); });
        list.appendChild(crumbs);
      }
      const subs = folders.filter(p => folderParent(p) === vpath), here = state.logins.filter(x => x.folder === vpath).sort(byName);
      if (subs.length) {
        const c = el('div', { class: 'card' });
        subs.forEach(p => { const n = state.logins.filter(x => inFolder(x.folder, p)).length, k = folders.filter(o => folderParent(o) === p).length;
          c.appendChild(el('div', { class: 'item' }, el('button', { class: 'rowbtn', onclick: () => { vpath = p; draw(); window.scrollTo(0, 0); } }, el('span', { class: 'ic' }, '📁'),
            el('span', { class: 't' }, el('b', null, folderName(p)), el('small', null, 'Записей: ' + n + (k ? ' · подпапок: ' + k : '')))),
            el('button', { class: 'small ghost', 'aria-label': 'Переименовать, переместить или удалить папку', title: 'Переименовать, переместить, удалить', onclick: () => folderMenu(p) }, '⋯'))); });
        list.appendChild(c);
      }
      if (here.length) {
        if (subs.length || vpath) list.appendChild(el('div', { class: 'lbl', style: 'margin:4px 2px 6px' }, vpath ? 'В этой папке' : 'Без папки'));
        const c = el('div', { class: 'card' });
        here.forEach(x => c.appendChild(rowOf(x)));
        list.appendChild(c);
      } else if (vpath) list.appendChild(el('div', { class: 'card empty' }, subs.length ? 'В самой папке записей нет — они в подпапках.' : 'В этой папке пока пусто. Нажмите «＋ Новая запись» — она сразу попадёт сюда.'));
      else if (!state.logins.length) list.appendChild(el('div', { class: 'card empty' }, 'Здесь будут ваши логины, пароли, документы и заметки. Нажмите «＋ Новая запись», чтобы добавить первую, или перенесите всё разом из Bitwarden, Chrome или другого менеджера — кнопка ⋯ вверху.'));
      return;
    }
    const items = state.logins.filter(x => {
      if (vfilter === 'fav' && !x.fav) return false;
      if (vfilter[0] === ':' && x.type !== vfilter.slice(1)) return false;
      if (vfilter[0] === '#' && (x.tags || []).indexOf(vfilter.slice(1)) < 0) return false;
      return !q || [x.name, x.user, x.folder, x.kind, x.urls.join(' '), (x.tags || []).join(' '), x.type === 'login' ? x.note : ''].join(' ').toLowerCase().indexOf(q) >= 0;
    }).sort(byName);
    if (!items.length) { list.appendChild(el('div', { class: 'card empty' }, state.logins.length ? 'Ничего не найдено' : 'Записей пока нет — нажмите «＋ Новая запись».')); return; }
    const c = el('div', { class: 'card' });
    items.forEach(x => c.appendChild(rowOf(x)));
    list.appendChild(c);
  };
  const types = Object.keys(REC_TYPES).filter(k => state.logins.some(x => x.type === k));
  const labels = allLabels();
  if (vfilter[0] === ':' && types.indexOf(vfilter.slice(1)) < 0) vfilter = 'tree';
  if (vfilter[0] === '#' && labels.indexOf(vfilter.slice(1)) < 0) vfilter = 'tree';
  const chips = el('div', { class: 'chips', style: 'margin-bottom:12px' });
  [['tree', '📁 По папкам'], ['all', 'Все ' + state.logins.length], ['fav', '⭐ Избранное']].concat(types.length > 1 ? types.map(k => [':' + k, REC_TYPES[k][0] + ' ' + REC_TYPES[k][1]]) : [])
    .concat(labels.slice(0, 20).map(t => ['#' + t, '🏷️ ' + t])).forEach(p =>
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
      item('📨', 'Принять запись', 'Открыть запись, которой с вами поделились', () => { close(); receiveRecord(); }),
      item('⚡', 'Автозаполнение', autofillLabel(), () => { close(); openAutofill(); }),
      item('📷', 'Сканировать QR-код 2FA', 'С сайта или «Перенос аккаунтов» из Google Authenticator', () => { close(); scanOtpAnywhere(); }),
      item('🕹️', 'Взломай сам себя', 'Посмотрите, как подбирают ваши пароли', () => { close(); go('crack'); }),
      item('📥', 'Импорт', 'Файл из Bitwarden, Chrome, Firefox, LastPass, KeePass (JSON или CSV)', () => file.click()),
      item('📤', 'Экспорт', 'Файл в формате Bitwarden — без шифрования', () => { close(); exportLogins(); }),
      item('🗑️', 'Корзина', state.pwTrash.length ? 'Записей: ' + state.pwTrash.length : 'Удалённые записи за 30 дней', () => { close(); go('pwtrash'); }),
      item('☁️', 'Облако', syncLabel(), () => { close(); go('cloud'); }), file));
  });
}

/* ----- просмотр записи: отдельный экран ----------
   Сверху карточка: крупный значок сайта, название, сайт, логин, пароль и код 2FA с таймером и следующим кодом.
   Ниже — ярлыки, все поля по порядку, автозаполнение; карандаш внизу справа — изменить. */
let curLogin = '';
const loginById = id => state.logins.find(x => x.id === id);
function showLogin(x) { curLogin = x.id; go('login'); }
const pwDots = s => '•'.repeat(Math.max(8, Math.min(String(s).length, 22)));
const fmtCode = c => c.replace(/(\d{3})(?=\d)/g, '$1 ');
const allLabels = () => Array.from(new Set([].concat.apply([], state.logins.map(x => x.tags || [])))).sort((a, b) => a.localeCompare(b, 'ru'));

/* живые таймеры 2FA: обновляются раз в секунду, пока их элемент на экране */
const tickers = new Set();
let tickTimer = 0;
function addTicker(node, fn) {
  tickers.add({ node, fn });
  fn();
  if (!tickTimer) tickTimer = setInterval(() => {
    tickers.forEach(t => { if (!t.node.isConnected) tickers.delete(t); else t.fn(); });
    if (!tickers.size) { clearInterval(tickTimer); tickTimer = 0; }
  }, 1000);
}
/** Кольцо обратного отсчёта (сколько секунд живёт текущий код). */
function totpRing(size, withNum) {
  const r = size / 2 - 3, c = 2 * Math.PI * r, m = size / 2;
  const w = el('span', { class: 'ring', style: 'width:' + size + 'px;height:' + size + 'px', innerHTML:
    '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" aria-hidden="true"><circle class="rt" cx="' + m + '" cy="' + m + '" r="' + r + '"/>' +
    '<circle class="rf" cx="' + m + '" cy="' + m + '" r="' + r + '" stroke-dasharray="' + c.toFixed(2) + '" transform="rotate(-90 ' + m + ' ' + m + ')"/></svg>' + (withNum ? '<b></b>' : '') });
  const fill = w.querySelector('.rf'), num = w.querySelector('b');
  w.set = (left, period) => {
    fill.style.transition = left >= period - 1 ? 'none' : '';     // новый код — кольцо сразу полное, без обратной анимации
    fill.style.strokeDashoffset = (c * (1 - left / period)).toFixed(2);
    if (num) num.textContent = left;
    w.classList.toggle('low', left <= 5);
  };
  return w;
}
const totpLeft = x => { const t = parseTotp(x.totp); return t ? { left: t.period - Math.floor(Date.now() / 1000) % t.period, period: t.period } : null; };
/** Маленькое кольцо 2FA в списке: нажатие копирует текущий код. */
function miniTotp(x) {
  const ring = totpRing(26);
  const b = el('button', { class: 'small ghost mtotp', 'aria-label': 'Скопировать код 2FA', title: 'Скопировать код 2FA', onclick: async () => { const t = await totpCode(x.totp); if (t) copySecret(t.code, 'Код'); } }, ring);
  addTicker(b, () => { const t = totpLeft(x); if (t) ring.set(t.left, t.period); });
  return b;
}
function starBtn(x) {
  return el('button', { class: 'small ghost star' + (x.fav ? ' on' : ''), 'aria-label': x.fav ? 'Убрать из избранного' : 'В избранное', title: x.fav ? 'Убрать из избранного' : 'В избранное',
    onclick: () => { x.fav = !x.fav; touch(x); commit(); } }, x.fav ? '★' : '☆');
}
/** Быстрые действия по долгому нажатию (правой кнопкой на компьютере). */
function quickMenu(x) {
  openSheet(x.name, (body, close) => {
    const item = (ic, t, fn) => el('button', { class: 'item', onclick: () => { close(); fn(); } }, el('span', { class: 'ic' }, ic), el('span', { class: 't' }, el('b', null, t)));
    const site = x.urls.map(webUrl).filter(Boolean)[0];
    body.appendChild(el('div', null,
      x.user ? item('👤', 'Скопировать логин', () => copySecret(x.user, 'Логин')) : null,
      x.pass ? item('🔑', 'Скопировать пароль', () => copySecret(x.pass, 'Пароль')) : null,
      x.totp ? item('🔢', 'Скопировать код 2FA', async () => { const t = await totpCode(x.totp); if (t) copySecret(t.code, 'Код'); }) : null,
      site ? item('↗', 'Открыть сайт', () => openUrl(site)) : null,
      item('👁', 'Открыть запись', () => showLogin(x)),
      item('✎', 'Изменить', () => openLoginForm(x))));
  });
}
function loginMenu(x) {
  openSheet(x.name, (body, close) => {
    const item = (ic, t, s, fn, cls) => el('button', { class: 'item', onclick: () => { close(); fn(); } }, el('span', { class: 'ic' }, ic), el('span', { class: 't' }, el('b', { class: cls || '' }, t), s ? el('small', null, s) : null));
    body.appendChild(el('div', null,
      item('✎', 'Изменить', null, () => openLoginForm(x)),
      item('🤝', 'Поделиться', 'Зашифровать запись одноразовым кодом', () => shareRecord(x)),
      x.type === 'wifi' ? item('▦', 'QR-код для подключения', null, () => showQr(wifiQr(x), x.name, 'Наведите камеру телефона — он подключится к сети')) : null,
      x.type === 'login' && !x.totp ? item('📷', 'Добавить 2FA по QR-коду', 'Отсканировать код, который показывает сайт', () => scanOtpAnywhere(x)) : null,
      x.type === 'login' && x.pass ? item('🕹️', 'Попробовать взломать', 'Как быстро подберут этот пароль', () => crackLogin(x)) : null,
      item(x.fav ? '★' : '☆', x.fav ? 'Убрать из избранного' : 'В избранное', null, () => { x.fav = !x.fav; touch(x); commit(); }),
      item('🗑️', 'Удалить', 'Запись 30 дней пролежит в корзине', () => {
        if (!confirm('Удалить «' + x.name + '»? Запись 30 дней пролежит в корзине.')) return;
        if (navStack.length > 1) navStack.pop(); else navStack[0] = 'vault';
        deleteLogin(x);
      }, 'exp')));
  });
}
function addLabel(x) {
  openSheet('Ярлык', (body, close) => {
    const inp = el('input', { maxLength: 30, placeholder: 'Например: работа, игры, банк', autocomplete: 'off' });
    const put = v => { v = String(v).trim().slice(0, 30); if (!v) return; if (x.tags.indexOf(v) < 0 && x.tags.length < 20) { x.tags.push(v); touch(x); } close(); commit(); };
    const other = allLabels().filter(t => x.tags.indexOf(t) < 0);
    body.appendChild(el('form', { onsubmit: e => { e.preventDefault(); put(inp.value); } }, field('Новый ярлык', inp),
      other.length ? el('div', { class: 'chips', style: 'margin:-4px 0 14px' }, other.map(t => el('button', { type: 'button', class: 'chip', onclick: () => put(t) }, '🏷️ ' + t))) : null,
      el('button', { class: 'primary', style: 'width:100%' }, 'Добавить')));
    setTimeout(() => inp.focus(), 50);
  });
}

screens.login = view => {
  const x = loginById(curLogin);
  if (!dek) { view.appendChild(header('Запись')); needPassword(view, 'Сначала поставьте мастер-пароль.'); return; }
  if (!x) {
    view.appendChild(header('Запись'));
    view.appendChild(el('div', { class: 'card empty' }, el('p', null, 'Запись удалена или перенесена в корзину.'), el('button', { class: 'primary', onclick: () => go('vault', true) }, 'К паролям')));
    return;
  }
  if (!x.tags) x.tags = [];
  const login = x.type === 'login', wifi = x.type === 'wifi', creds = login || wifi;
  view.appendChild(header('', [
    el('button', { class: 'ghost hstar' + (x.fav ? ' on' : ''), 'aria-label': x.fav ? 'Убрать из избранного' : 'В избранное', title: x.fav ? 'Убрать из избранного' : 'В избранное', onclick: () => { x.fav = !x.fav; touch(x); commit(); } }, x.fav ? '★' : '☆'),
    el('button', { class: 'ghost', 'aria-label': 'Поделиться', title: 'Поделиться', onclick: () => shareRecord(x) }, '📤'),
    el('button', { class: 'ghost', 'aria-label': 'Ещё действия', title: 'Ещё', onclick: () => loginMenu(x) }, '⋮')]));

  /* --- карточка --- */
  const hero = el('div', { class: 'card lcard wide' }, loginIcon(x, true), el('h2', { class: 'lname' }, x.name));
  const site = x.urls.filter(u => !appOf(u))[0], app = x.urls.map(appOf).filter(Boolean)[0];
  if (login && site) hero.appendChild(webUrl(site) ? el('button', { class: 'lsite', title: 'Открыть сайт', onclick: () => openUrl(site) }, hostOf(site) || site, el('span', { 'aria-hidden': 'true' }, ' ↗')) : el('div', { class: 'lsite' }, site));
  else if (login && app) hero.appendChild(el('div', { class: 'lsite' }, '📱 ' + app));
  else if (!login) hero.appendChild(el('div', { class: 'lsite' }, x.type === 'doc' ? '🪪 ' + (x.kind || 'Документ') : loginSub(x)));
  if (creds && x.user) hero.appendChild(el('button', { class: 'lline', title: 'Нажмите, чтобы скопировать', onclick: () => copySecret(x.user, wifi ? 'Название сети' : 'Логин') }, x.user));
  if (creds && x.pass) {
    let shown = false;
    const v = el('button', { class: 'lpv mono', title: 'Нажмите, чтобы скопировать', onclick: () => copySecret(x.pass, 'Пароль') }, pwDots(x.pass));
    hero.appendChild(el('div', { class: 'lline lpw' }, v,
      el('button', { class: 'ghost eye', 'aria-label': 'Показать или скрыть пароль', title: 'Показать или скрыть', onclick: e => { shown = !shown; v.textContent = shown ? x.pass : pwDots(x.pass); e.currentTarget.classList.toggle('on', shown); } }, '👁')));
  }
  if (login && x.totp) {
    let cur = '';
    const code = el('button', { class: 'tcode', title: 'Нажмите, чтобы скопировать', 'aria-label': 'Код 2FA, нажмите, чтобы скопировать', onclick: () => { if (cur) copySecret(cur, 'Код'); } }, '··· ···');
    const ring = totpRing(46, true), nxt = el('span', { class: 'tnext num' }, '');
    const box = el('div', { class: 'ltotp' }, el('div', { class: 'tnow' }, code, ring), el('div', { class: 'tnx' }, el('small', null, 'Следующий код'), nxt));
    addTicker(box, async () => {
      const t = await totpCode(x.totp);
      if (!t) { code.textContent = 'ключ 2FA с ошибкой'; box.classList.add('bad'); return; }
      cur = t.code; code.textContent = fmtCode(t.code); ring.set(t.left, t.period);
      const n = await totpCode(x.totp, Date.now() + t.left * 1000);
      if (n) nxt.textContent = fmtCode(n.code);
    });
    hero.appendChild(box);
  }
  if (wifi) hero.appendChild(el('button', { class: 'small', style: 'margin-top:14px', 'aria-label': 'Показать QR-код сети', onclick: () => showQr(wifiQr(x), x.name, 'Наведите камеру телефона — он подключится к сети') }, '▦ QR-код для подключения'));
  view.appendChild(hero);

  /* --- ярлыки --- */
  view.appendChild(el('div', { class: 'llabels' },
    x.tags.map(t => el('span', { class: 'chip on lchip' }, '🏷️ ' + t, el('button', { class: 'ghost', 'aria-label': 'Убрать ярлык ' + t, onclick: () => { x.tags = x.tags.filter(i => i !== t); touch(x); commit(); } }, '✕'))),
    el('button', { class: 'ladd', onclick: () => addLabel(x) }, '＋ Добавить ярлык')));

  /* --- поля --- */
  const g = el('div', { class: 'card lgroup wide' });
  const row = (label, value, opts) => {
    opts = opts || {};
    const val = el('div', { class: 'sv tap' + (opts.mono ? ' mono' : ''), title: opts.open ? 'Открыть сайт' : 'Нажмите, чтобы скопировать' }, opts.hidden ? pwDots(value) : value);
    const act = opts.open ? () => openUrl(value) : opts.nocopy ? null : () => copySecret(opts.copy || value, label);
    if (act) val.onclick = act; else val.classList.remove('tap');
    const r = el('div', { class: 'srow' }, el('div', { class: 'grow' }, el('small', { class: 'muted' }, label), val, opts.extra || null),
      opts.hidden ? el('button', { class: 'ghost eye', 'aria-label': 'Показать или скрыть: ' + label, onclick: e => { const on = val.textContent !== value; val.textContent = on ? value : pwDots(value); e.currentTarget.classList.toggle('on', on); } }, '👁') : null,
      opts.open ? el('button', { class: 'ghost', 'aria-label': 'Открыть сайт', onclick: () => openUrl(value) }, '↗') : null);
    g.appendChild(r);
    return r;
  };
  if (x.type === 'doc' && x.kind) row('Документ', x.kind, { nocopy: true });
  if (creds && x.user) row(wifi ? 'Название сети' : 'Логин', x.user);
  if (creds && x.pass) {
    const s = strength(x.pass), cls = s.score < 2 ? 'bad' : s.score < 3 ? 'mid' : 'good';
    row('Пароль', x.pass, { hidden: true, mono: true, extra: el('div', { class: 'lstr' }, el('span', { class: 'pbadge ' + cls }, (s.score < 2 ? '⚠️ ' : '🛡️ ') + s.label), el('small', { class: 'muted' }, 'изменён ' + fmtDate(x.changed, true))) });
  }
  if (login) x.urls.forEach(u => appOf(u) ? row('Приложение', appOf(u), { nocopy: true }) : row('Веб-сайт', u, { open: !!webUrl(u) }));
  if (login && x.totp) row('Ключ 2FA', x.totp, { hidden: true, mono: true });
  x.fields.forEach(f => {
    if (!f.v) return;
    const label = f.k || 'Поле', link = f.hid ? '' : linkOf(f.v, fieldMeta(f.k).t === 'url');
    const val = el('div', { class: 'kvv sv tap' + (f.hid ? ' mono' : ''), title: 'Нажмите, чтобы скопировать', onclick: () => copySecret(f.v, label) }, f.hid ? pwDots(f.v) : f.v);
    g.appendChild(el('div', { class: 'srow kv' }, el('div', { class: 'kvk' }, label), val,
      f.hid ? el('button', { class: 'ghost eye', 'aria-label': 'Показать или скрыть: ' + label, onclick: e => { const on = val.textContent !== f.v; val.textContent = on ? f.v : pwDots(f.v); e.currentTarget.classList.toggle('on', on); } }, '👁') : null,
      link ? el('button', { class: 'ghost kvgo', 'aria-label': 'Открыть в браузере', title: 'Открыть в браузере', onclick: () => openUrl(link) }, '↗') : null));
  });
  if (x.note) row(x.type === 'note' ? 'Текст' : 'Заметка', x.note).querySelector('.sv').style.whiteSpace = 'pre-wrap';
  x.files.forEach(f => g.appendChild(el('div', { class: 'srow' }, el('div', { class: 'grow' }, el('small', { class: 'muted' }, 'Вложение · ' + fileSize(f.size)), el('div', { class: 'sv' }, '📎 ' + f.name)),
    el('button', { class: 'ghost', 'aria-label': 'Открыть вложение', onclick: () => openAttachment(f) }, /^image\/(jpeg|png|webp)$/.test(f.mime) ? '👁' : '⬇'))));
  const ex = recExpiry(x);
  if (ex) row('Действует до', fmtDate(ex, true) + (ex < todayStr() ? ' — срок истёк' : daysBetween(todayStr(), ex) <= 60 ? ' — осталось ' + daysBetween(todayStr(), ex) + ' дн.' : ''), { nocopy: true });
  if (x.folder) row('Папка', '📁 ' + folderLabel(x.folder), { nocopy: true });
  if (g.children.length) view.appendChild(g);
  if (x.hist.length) {
    const h = el('div', { class: 'card lgroup wide', hidden: true });
    x.hist.slice().reverse().forEach(o => h.appendChild(el('div', { class: 'srow' }, el('div', { class: 'grow' }, el('small', { class: 'muted' }, 'До ' + fmtDate(o.d, true)),
      el('div', { class: 'sv tap mono', title: 'Нажмите, чтобы скопировать', onclick: () => copySecret(o.p, 'Прежний пароль') }, pwDots(o.p))))));
    view.appendChild(el('button', { class: 'ghost small', style: 'padding-left:2px;margin-bottom:8px', onclick: () => { h.hidden = !h.hidden; } }, '🕓 Прежние пароли: ' + x.hist.length));
    view.appendChild(h);
  }

  /* --- автозаполнение и даты --- */
  if (login) {
    const cb = el('input', { type: 'checkbox', checked: !x.noaf, onchange: () => { x.noaf = !cb.checked; touch(x); commit(); } });
    view.appendChild(el('label', { class: 'row laf' }, cb, el('span', null, 'Использовать для автозаполнения',
      window.AndroidBridge ? null : el('small', { class: 'muted', style: 'display:block' }, 'Работает в приложении на телефоне'))));
  }
  view.appendChild(el('p', { class: 'muted', style: 'font-size:12px;margin:6px 2px 90px' }, 'Создана ' + fmtDate(x.created, true) + (x.changed && x.changed !== x.created ? ' · пароль изменён ' + fmtDate(x.changed, true) : '')));
  view.appendChild(el('button', { class: 'fab', 'aria-label': 'Изменить', title: 'Изменить', onclick: () => openLoginForm(x) }, '✎'));
};

/* ----- добавление и изменение ----- */
function openLoginForm(x, preset) {
  const f = x ? clone(x) : Object.assign({ type: vfilter[0] === ':' ? vfilter.slice(1) : 'login', kind: '', name: '', user: '', pass: '', urls: [], totp: '', note: '', folder: vfilter === 'tree' ? vpath : '', fav: false, fields: [], files: [], hist: [] }, preset || {});
  const added = [];
  openSheet(x ? 'Изменить запись' : 'Новая запись', (body, close) => {
    const name = el('input', { maxLength: 80, value: f.name, autocomplete: 'off' });
    const user = el('input', { maxLength: 200, value: f.user, autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
    const pass = el('input', { type: 'password', maxLength: 1000, value: f.pass, autocomplete: 'new-password', autocapitalize: 'off', spellcheck: false, class: 'mono', oninput: () => m.update() });
    const m = meter(() => pass.value);
    const urls = el('textarea', { maxLength: 2000, placeholder: 'example.com — если несколько, каждый с новой строки', value: f.urls.join('\n'), rows: 1, autocapitalize: 'off', spellcheck: false, style: 'min-height:44px' });
    const totp = el('input', { maxLength: 500, placeholder: 'Ключ из настройки 2FA на сайте (необязательно)', value: f.totp, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, class: 'mono' });
    // папка: выбор из дерева или создание новой прямо отсюда
    const folderBox = el('div', { class: 'grow' });
    const drawFolder = () => {
      folderBox.textContent = '';
      folderBox.appendChild(selectOf([['', 'Без папки']].concat(Array.from(new Set(allFolders().concat(f.folder ? [f.folder] : []))).sort((a, b) => a.localeCompare(b, 'ru')).map(p => [p, '📁 ' + folderLabel(p)])), f.folder, v => { f.folder = v; }));
    };
    drawFolder();
    const folderF = el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Папка'), el('div', { class: 'row' }, folderBox,
      el('button', { type: 'button', 'aria-label': 'Создать папку', onclick: () => newFolder(f.folder, p => { f.folder = p; drawFolder(); }) }, '＋ Новая')));
    const note = el('textarea', { maxLength: 5000, value: f.note, rows: 2 });
    const fav = el('input', { type: 'checkbox', checked: f.fav });
    const fields = el('div');
    const addField = fl => {
      const meta = fieldMeta(fl.k), hint = FIELD_HINTS[meta.t] || ['text', ''];
      const grow = () => { v.style.height = 'auto'; v.style.height = Math.max(44, v.scrollHeight + 2) + 'px'; };
      const v = el('textarea', { class: 'cfv', rows: 1, maxLength: 1000, placeholder: hint[1] || 'Значение', value: fl.v, autocomplete: 'off', autocapitalize: meta.t ? 'off' : 'sentences',
        spellcheck: false, inputMode: hint[0], 'aria-label': fl.k || 'Значение поля', oninput: grow });
      const r = el('div', { class: 'cfrow' }, el('span', { class: 'cfk', title: fl.hid ? 'В карточке значение скрыто, как пароль' : '' }, (fl.hid ? '🙈 ' : '') + (fl.k || 'Поле')), v,
        el('button', { type: 'button', class: 'small ghost', 'aria-label': 'Убрать поле «' + (fl.k || 'Поле') + '»', onclick: () => r.remove() }, '✕'));
      r.read = () => ({ k: fl.k, v: v.value.replace(/\s+$/, ''), hid: !!fl.hid });
      fields.appendChild(r);
      requestAnimationFrame(grow);
      return v;
    };
    const readFields = () => [].map.call(fields.children, c => c.read());
    /** Меняет набор полей под вид записи, не трогая то, что человек уже заполнил. */
    const useTemplate = () => {
      const keep = readFields().filter(c => c.v);
      fields.textContent = '';
      keep.concat(tplFields(f.type, f.kind).filter(t => !keep.some(c => c.k === t.k))).forEach(addField);
    };
    f.fields.forEach(addField);
    if (!x && !f.fields.length) { if (f.type === 'doc' && !f.kind) f.kind = 'Паспорт РФ'; useTemplate(); }
    const kind = selectOf(Object.keys(DOC_KINDS).concat(f.kind && !DOC_KINDS[f.kind] ? [f.kind] : []).map(k => [k, k]), f.kind || 'Паспорт РФ', v => { f.kind = v; useTemplate(); });
    const kindF = field('Какой документ', kind), userF = field('Логин', user), urlsF = field('Сайт', urls), totpF = el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Ключ 2FA (одноразовые коды)'), el('div', { class: 'row' }, el('div', { class: 'grow' }, totp),
      el('button', { type: 'button', 'aria-label': 'Сканировать QR-код 2FA', title: 'Сканировать QR-код', onclick: () => scanForForm() }, '📷'))), noteF = field('Заметка', note);
    const passF = el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Пароль'), el('div', { class: 'row' }, el('div', { class: 'grow' }, pass),
      el('button', { type: 'button', 'aria-label': 'Показать пароль', onclick: () => { pass.type = pass.type === 'password' ? 'text' : 'password'; } }, '👁'),
      el('button', { type: 'button', 'aria-label': 'Сгенерировать пароль', title: 'Сгенерировать', onclick: () => openGenerator(v => { pass.value = v; pass.type = 'text'; m.update(); }) }, '🎲')), m);
    // QR-код из формы: ключ в поле, название и логин — если ещё пустые; перенос из Google Authenticator — сразу все ключи
    const scanForForm = () => scanQr('QR-код 2FA', 'Сайт показывает QR-код, когда включаешь двухфакторную защиту — наведите на него камеру.', text => {
      const r = otpFromText(text);
      if (r.error) { alert(r.error); return; }
      if (r.list.length > 1 || /^otpauth-migration:/i.test(text)) { importOtpList(r); return; }
      const o = r.list[0];
      totp.value = o.value;
      if (!name.value.trim() && o.issuer) name.value = o.issuer;
      if (!user.value.trim() && o.account && o.issuer) user.value = o.account;
      toast('Ключ 2FA добавлен — проверьте и сохраните');
    });
    const NAME_PH = { login: 'Например: Госуслуги, почта, Сбер', note: 'Например: коды восстановления', doc: 'Например: мой паспорт, права Маши', wifi: 'Например: дом, дача, офис', key: 'Например: Windows 11, антивирус' };
    const applyType = () => {
      const t = f.type;
      kindF.hidden = t !== 'doc'; userF.hidden = t !== 'login' && t !== 'wifi'; passF.hidden = userF.hidden; urlsF.hidden = totpF.hidden = t !== 'login';
      userF.firstChild.textContent = t === 'wifi' ? 'Название сети (как видно в списке Wi‑Fi)' : 'Логин';
      user.placeholder = t === 'wifi' ? 'MyHome_5G' : 'Логин, почта или телефон';
      noteF.firstChild.textContent = t === 'note' ? 'Текст' : 'Заметка';
      note.rows = t === 'note' ? 6 : 2;
      note.placeholder = t === 'note' ? 'Текст заметки: коды восстановления, PIN от домофона, ответы на секретные вопросы…' : 'Необязательно';
      name.placeholder = NAME_PH[t];
    };
    const typeSeg = x ? null : seg(Object.keys(REC_TYPES).map(k => ({ value: k, label: REC_TYPES[k][0] + ' ' + REC_TYPES[k][1] })), f.type, v => { f.type = v; if (v === 'doc' && !f.kind) f.kind = kind.value; applyType(); useTemplate(); });
    applyType();
    // вложения
    const flist = el('div'), finput = el('input', { type: 'file', multiple: true, hidden: true, onchange: async () => {
      const picked = [].slice.call(finput.files); finput.value = '';
      for (const file of picked) {
        if (f.files.length >= 10) { toast('К одной записи — не больше 10 файлов'); break; }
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
    body.appendChild(el('form', { autocomplete: 'off', onsubmit: e => {
      e.preventDefault();
      const t = f.type, login = t === 'login', creds = login || t === 'wifi';
      const us = login ? urls.value.split('\n').map(s => s.trim()).filter(Boolean) : [];
      const nm = name.value.trim() || (us[0] && hostOf(us[0])) || (t === 'doc' ? f.kind : creds ? user.value.trim() : '') || (note.value.trim().split('\n')[0] || '').slice(0, 40);
      if (!nm) { toast('Заполните хотя бы название'); name.focus(); return; }
      const tp = login ? totp.value.trim() : '';
      if (tp && !parseTotp(tp)) { toast('Ключ 2FA не похож на настоящий: в нём только буквы A–Z и цифры 2–7'); totp.focus(); return; }
      const r = { type: t, kind: t === 'doc' ? f.kind : '', name: nm, user: creds ? user.value.trim() : '', pass: creds ? pass.value : '', urls: us, totp: tp, note: note.value.trim(), folder: f.folder, fav: fav.checked,
        fields: readFields().filter(c => c.v.trim() || (c.k && t !== 'doc' && t !== 'key')), files: f.files };
      if (x) {
        if (x.pass && x.pass !== r.pass) { x.hist = x.hist.concat([{ p: x.pass, d: todayStr() }]).slice(-10); x.changed = todayStr(); }
        else if (!x.pass && r.pass) x.changed = todayStr();
        touch(Object.assign(x, r));
      } else state.logins.push(touch(Object.assign({ id: uid(), hist: [], tags: [], noaf: false, created: todayStr(), changed: todayStr() }, r)));
      close(); commit();
    } }, typeSeg, kindF, field('Название', name), userF, passF, urlsF, totpF,
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Поля'), fields,
      el('button', { type: 'button', class: 'small', onclick: () => fields.children.length >= 40 ? toast('В одной записи — не больше 40 полей') : openFieldPicker(m => { const v = addField({ k: m.k, v: '', hid: m.hid }); setTimeout(() => v.focus(), 60); }) }, '＋ Добавить поле')),
    noteF,
    el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Вложения — сканы, фото, PDF, документы (до 1 ГБ, шифруются)'), flist,
      el('button', { type: 'button', class: 'small', onclick: () => finput.click() }, '📎 Прикрепить файл'), finput),
    folderF,
    el('label', { class: 'row', style: 'margin-bottom:12px' }, fav, '⭐ В избранное — показывать вверху списка'),
    el('button', { class: 'primary', style: 'width:100%' }, 'Сохранить')));
    if (!x) setTimeout(() => name.focus(), 50);
  }, () => { added.forEach(id => { delete pendingFiles[id]; }); cleanReceipts(); });
}

/* ----- передача записи другому человеку -----
   Запись шифруется одноразовым кодом. Зашифрованный текст можно слать любым мессенджером, код — сказать отдельно. */
const SHARE_ITER = 200000;
async function sealShare(rec, code, days) {
  const salt = rnd(16), key = await kekFrom(code, salt, SHARE_ITER);
  const e = await aesEnc(key, utf8.encode(JSON.stringify({ v: 1, exp: Date.now() + days * 864e5, rec })));
  return 'MSS1.' + b64(salt) + '.' + b64(e.iv) + '.' + b64(e.ct);
}
/** Возвращает запись, либо бросает 'format' / 'code' / 'expired'. */
async function openShare(text, code) {
  const p = String(text).replace(/\s+/g, '').split('.');
  if (p.length !== 4 || p[0] !== 'MSS1') throw new Error('format');
  let d;
  try { d = JSON.parse(utf8d.decode(await aesDec(await kekFrom(code, unb64(p[1]), SHARE_ITER), unb64(p[2]), unb64(p[3])))); } catch (e) { throw new Error('code'); }
  if (!d || !d.rec || !(d.exp > Date.now())) throw new Error('expired');
  const r = normalize({ logins: [Object.assign({}, d.rec, { id: uid(), name: d.rec.name || 'Запись' })] }).logins[0];
  return { type: r.type, kind: r.kind, name: r.name, user: r.user, pass: r.pass, urls: r.urls.filter(u => !appOf(u)), totp: r.totp, note: r.note, fields: r.fields };
}
const shareCode = s => String(s).trim().toLowerCase().replace(/\s+/g, '');
function shareRecord(x) {
  if (!subtle) return;
  openSheet('Поделиться записью', (body, close) => {
    const code = genPassword({ mode: 'words', words: 3 }).toLowerCase(), o = { days: 1 };
    let text = '';
    const out = el('div'), rec = { type: x.type, kind: x.kind, name: x.name, user: x.user, pass: x.pass, urls: x.urls.filter(u => !appOf(u)), totp: x.totp, note: x.note, fields: x.fields };
    const make = async () => {
      out.textContent = 'Шифрую…';
      text = await sealShare(rec, shareCode(code), o.days);
      out.textContent = '';
      const done = () => { addLog('share'); save(); };
      out.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap' },
        bridge && bridge.shareText ? el('button', { class: 'primary grow', onclick: () => { bridge.shareText(text); done(); } }, '📨 Отправить') : null,
        el('button', { class: bridge && bridge.shareText ? 'grow' : 'primary grow', onclick: () => { copyText(text, 'Зашифрованная запись'); done(); } }, '📋 Скопировать'),
        el('button', { class: 'grow', onclick: () => { download(x.name.replace(/[\\/:*?"<>|]/g, '_') + '.safeshare', text, 'text/plain'); done(); } }, '💾 Файлом'),
        text.length <= 1400 ? el('button', { class: 'grow', onclick: () => { showQr(text, x.name, 'Получатель сканирует код камерой, копирует текст и вставляет его в «Пароли → ⋯ → Принять запись»'); done(); } }, '▦ QR') : null));
    };
    body.appendChild(el('p', { class: 'muted', style: 'margin-top:0' }, 'Запись «' + x.name + '» будет зашифрована одноразовым кодом. Отправьте зашифрованный текст как угодно, а код скажите отдельно — голосом или в другом мессенджере. У получателя должен быть «' + APP_NAME + '».'));
    body.appendChild(el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Код для получателя'), el('div', { class: 'row' }, el('div', { class: 'pwout grow', style: 'min-height:0;padding:10px' }, code),
      el('button', { 'aria-label': 'Скопировать код', onclick: () => copyText(code, 'Код') }, '📋'))));
    body.appendChild(el('div', { class: 'f' }, el('span', { class: 'lbl' }, 'Запись можно будет открыть'), seg([{ value: 1, label: 'Сутки' }, { value: 7, label: 'Неделю' }, { value: 30, label: 'Месяц' }], 1, v => { o.days = v; make(); })));
    body.appendChild(out);
    if (x.files.length) body.appendChild(el('p', { class: 'muted', style: 'font-size:13px;margin-bottom:0' }, 'Вложения и история паролей не передаются.'));
    make();
  });
}
function receiveRecord() {
  if (!dek) { toast('Сначала поставьте мастер-пароль'); return; }
  openSheet('Принять запись', (body, close) => {
    const text = el('textarea', { rows: 4, placeholder: 'Вставьте зашифрованный текст (начинается с MSS1.)', autocapitalize: 'off', spellcheck: false, class: 'mono', style: 'font-size:13px' });
    const code = el('input', { placeholder: 'например: bafeku-dimozo-rasita-42', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, class: 'mono' });
    const file = el('input', { type: 'file', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (!f) return; const r = new FileReader(); r.onload = () => { text.value = String(r.result).slice(0, 200000); }; r.readAsText(f); } });
    let busy = false;
    body.appendChild(el('form', { onsubmit: async e => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      try {
        const rec = await openShare(text.value, shareCode(code.value));
        close(); openLoginForm(null, Object.assign({ folder: '', fav: false, files: [], hist: [] }, rec));
        toast('Запись расшифрована — проверьте и сохраните');
      } catch (e2) {
        busy = false;
        toast(e2.message === 'format' ? 'Это не зашифрованная запись «Моего сейфа»' : e2.message === 'expired' ? 'Срок действия этой записи истёк — попросите отправить заново' : 'Код не подошёл');
      }
    } }, field('Зашифрованная запись', text), el('button', { type: 'button', class: 'small', style: 'margin:-4px 0 12px', onclick: () => file.click() }, '📂 Взять из файла'), file,
    field('Код от отправителя', code), el('button', { class: 'primary', style: 'width:100%' }, 'Расшифровать')));
  });
}

/* ----- корзина паролей ----- */
screens.pwtrash = view => {
  view.appendChild(header('Корзина паролей', state.pwTrash.length ? el('button', { class: 'small danger', onclick: () => { if (confirm('Удалить всё из корзины навсегда?')) { state.pwTrash = []; commit(); } } }, 'Очистить') : null));
  if (!state.pwTrash.length) { view.appendChild(el('div', { class: 'card empty' }, 'Корзина пуста. Удалённые пароли и заметки лежат здесь 30 дней — их можно вернуть.')); return; }
  const c = el('div', { class: 'card' });
  state.pwTrash.slice().reverse().forEach(x => c.appendChild(el('div', { class: 'item' }, loginIcon(x),
    el('span', { class: 't' }, el('b', null, x.name), el('small', null, loginSub(x) + ' · удалено ' + dayLabel(x.deletedAt).toLowerCase())),
    el('button', { class: 'small primary', onclick: () => {
      state.pwTrash = state.pwTrash.filter(i => i !== x);
      const r = Object.assign({ tags: [] }, x); delete r.deletedAt;
      state.logins.push(touch(r)); commit(); toast('Запись возвращена');
    } }, 'Вернуть'))));
  view.appendChild(c);
};

/* ----- проверка паролей ----- */
const pwned = {}; // результаты проверки по базе утечек живут только до закрытия приложения
async function sha1hex(s) { return hex(new Uint8Array(await subtle.digest('SHA-1', utf8.encode(s)))).toUpperCase(); }
/** Проверка по базе утечек: наружу уходят только первые 5 символов хеша, сам пароль никуда не отправляется. */
async function checkPwned(onStep) {
  const list = Array.from(new Set(state.logins.filter(x => x.type === 'login').map(x => x.pass).filter(Boolean)));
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
  const items = state.logins.filter(x => x.type === 'login' && x.pass), t = todayStr(), by = {};
  items.forEach(x => { (by[x.pass] = by[x.pass] || []).push(x); });
  const weak = items.filter(x => strength(x.pass).score < 2), reused = items.filter(x => by[x.pass].length > 1), old = items.filter(x => daysBetween(x.changed, t) > 365);
  const leaked = items.filter(x => pwned['p:' + x.pass] > 0), checked = items.length && items.every(x => ('p:' + x.pass) in pwned);
  const no2fa = items.filter(x => !x.totp).length;
  const bad = new Set(weak.concat(reused, leaked)).size, score = items.length ? Math.round((items.length - bad) / items.length * 100) : 100;
  view.appendChild(el('div', { class: 'card hero' }, el('div', { class: 'l' }, 'Надёжных паролей'), el('div', { class: 'big num' }, score + '%'),
    el('div', { class: 'sub' }, el('div', null, el('span', { class: 'l' }, 'Всего'), el('b', null, items.length)), el('div', null, el('span', { class: 'l' }, 'Требуют внимания'), el('b', null, bad)),
      el('div', null, el('span', { class: 'l' }, 'Без 2FA'), el('b', null, no2fa)))));
  view.appendChild(el('button', { class: 'card crackcta', onclick: () => go('crack') }, el('span', { class: 'ic', 'aria-hidden': 'true' }, '🕹️'),
    el('span', { class: 't' }, el('b', null, 'Взломай сам себя'), el('small', { class: 'muted' }, 'Посмотрите, как злоумышленник подбирает пароль — и сколько продержится каждый ваш')), el('span', { class: 'muted' }, '›')));
  if (!items.length) { view.appendChild(el('div', { class: 'card empty' }, 'Добавьте пароли — и здесь появится их проверка: слабые, повторяющиеся, старые и попавшие в утечки.')); return; }
  const block = (title, hint, list, extra) => {
    const c = el('div', { class: 'card' }, el('h2', null, title + ' — ' + list.length), el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, hint));
    list.forEach(x => c.appendChild(el('button', { class: 'item', onclick: () => showLogin(x) }, loginIcon(x),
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
    fresh.forEach(x => { if (x.folder) addFolder(x.folder); state.logins.push(touch(x)); });
    commit(); toast('Добавлено: ' + fresh.length + '. Удалите исходный файл — в нём пароли лежат открыто');
  };
  r.readAsText(file);
}
function exportLogins() {
  if (!state.logins.length) { toast('Пока нечего выгружать'); return; }
  if (!confirm('В файле пароли будут лежать ОТКРЫТО, без шифрования — он нужен только чтобы перенести их в другой менеджер. Для запасной копии лучше «Настройки → Сохранить копию»: она зашифрована. Выгрузить?')) return;
  const folders = allFolders().map(n => ({ id: 'f-' + n, name: n }));
  addLog('exp'); save();
  const items = state.logins.map(x => ({ type: x.type === 'login' ? 1 : 2, name: x.name, notes: x.note || null, favorite: x.fav, folderId: x.folder ? 'f-' + x.folder : null,
    fields: (x.type === 'wifi' ? [{ name: 'Сеть', value: x.user, type: 0 }, { name: 'Пароль', value: x.pass, type: 1 }] : []).concat(x.fields.map(f => ({ name: f.k, value: f.v, type: f.hid ? 1 : 0 }))),
    login: x.type !== 'login' ? undefined : { username: x.user || null, password: x.pass || null, totp: x.totp || null, uris: x.urls.map(u => ({ match: null, uri: u })) },
    secureNote: x.type !== 'login' ? { type: 0 } : undefined }));
  download('passwords-' + todayStr() + '.json', JSON.stringify({ encrypted: false, folders, items }, null, 1), 'application/json');
}
