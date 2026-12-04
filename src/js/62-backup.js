/* ---------- копия базы в файл: на флешку, на компьютер, куда угодно ----------
   Программа работает без интернета: всё хранится только на устройстве. Чтобы не потерять базу и перенести её
   на другое устройство — копия в один файл .warden. В начале файла — база и мелкие вложения (с мастер-паролем —
   зашифрованы тем же ключом, что и на устройстве), за ними — крупные файлы кусками. Файл пишется и читается
   по кускам, поэтому подходит и для вложений на сотни мегабайт. */

/* ----- маленькое хранилище в IndexedDB (снимки «незваного гостя» и т. п.) ----- */
const kv = {
  db: null,
  open() {
    if (kv.db) return Promise.resolve();
    return new Promise(res => {
      try {
        const r = indexedDB.open(aKv(), 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => { kv.db = r.result; res(); };
        r.onerror = () => res();
      } catch (e) { res(); }
    });
  },
  async run(mode, fn) {
    await kv.open();
    return new Promise(res => {
      if (!kv.db) return res(null);
      try {
        const tx = kv.db.transaction('kv', mode), rq = fn(tx.objectStore('kv'));
        tx.oncomplete = () => res(rq ? rq.result : null);
        tx.onerror = tx.onabort = () => res(null);
      } catch (e) { res(null); }
    });
  },
  get(k) { return kv.run('readonly', s => s.get(k)); },
  put(k, v) { return kv.run('readwrite', s => s.put(v, k)); },
  del(k) { return kv.run('readwrite', s => s.delete(k)); },
  clear() { return kv.run('readwrite', s => s.clear()); }
};
/** Облака больше нет: после обновления стираем с устройства его настройки (логины и пароли от облаков) и снимок для слияния. */
function forgetCloud() {
  try { [aSync(), aSync() + '-m'].forEach(k => { if (localStorage.getItem(k) != null) localStorage.removeItem(k); }); } catch (e) { /* не страшно */ }
  kv.del('base');
}

/* ----- формат файла ----- */
const BK_MAGIC = 'WARDEN-BACKUP-4\n';
const BK_PART = 3 * 1048576; // столько байт за раз уходит в файл на телефоне
const u32 = n => new Uint8Array([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
const readU32 = b => ((b[0] << 24) >>> 0) + (b[1] << 16) + (b[2] << 8) + b[3];
let backupBusy = false;
const backupName = () => 'Warden-' + todayStr() + '.warden'; // имя латиницей: с кириллицей браузер может подменить его на «download»

/** Куда писать копию. В приложении на телефоне и на компьютере — сразу в файл, который выбрали в окне сохранения
   (флешка, «Загрузки», любая папка), по кускам. Телефон отвечает через window.__saveOpen и сразу (true/false),
   компьютер — обещаниями (Promise). В браузере — собираем файл и отдаём на скачивание. null — сохранение отменили. */
function backupWriter(name) {
  if (bridge && bridge.saveBegin) return new Promise(res => {
    window.__saveOpen = ok => {
      window.__saveOpen = null;
      if (!ok) { res(null); return; }
      res({
        async write(u8) {
          for (let i = 0; i < u8.length; i += BK_PART) if (!(await bridge.saveChunk(b64(u8.subarray(i, i + BK_PART))))) throw new Error('write');
        },
        async close() { if (!(await bridge.saveEnd())) throw new Error('write'); }
      });
    };
    try {
      const r = bridge.saveBegin(name, 'application/octet-stream');
      if (r && typeof r.then === 'function') r.then(ok => { if (window.__saveOpen) window.__saveOpen(!!ok); }, () => { if (window.__saveOpen) window.__saveOpen(false); });
    } catch (e) { window.__saveOpen = null; res(null); }
  });
  let blob = new Blob([]);
  return Promise.resolve({
    async write(u8) { blob = new Blob([blob, u8]); },
    async close() { saveBlob(name, new Blob([blob], { type: 'application/octet-stream' })); }
  });
}
/** Что войдёт в копию: мелкие вложения — внутрь базы, крупные — отдельными кусками после неё. */
async function backupParts() {
  const receipts = {}, big = [];
  for (const id of usedFiles(state)) {
    const head = await files.get(id);
    if (head == null) continue;
    if (head instanceof Blob) big.push({ id, mime: head.type || 'application/octet-stream', n: Math.max(1, Math.ceil(head.size / CHUNK)), size: head.size, blob: head });
    else if (head.v === 2) { if (dek) big.push({ id, mime: head.mime || 'application/octet-stream', n: head.n }); }
    else { const v = await rget(id); if (typeof v === 'string' && DATA_RE.test(v)) receipts[id] = v; }
  }
  return { receipts, big };
}
/** Сохраняет копию всей базы. Возвращает true, если файл записан (или отдан в окно «Сохранить как»). */
async function exportBackup() {
  if (backupBusy) return false;
  backupBusy = true;
  try {
    const { receipts, big } = await backupParts();
    const w = await backupWriter(backupName());
    if (!w) return false;
    toast('💾 Сохраняю копию…');
    const data = clone(state);
    delete data.settings.lock;
    const list = big.map(b => ({ id: b.id, mime: b.mime, n: b.n }));
    let head = { app: 'my-budget', v: 4, data, receipts, big: list };
    if (dek) { // копия шифруется тем же ключом, что и база; открыть её можно мастер-паролем
      const e = await aesEnc(dek, utf8.encode(JSON.stringify({ data, receipts, big: list })));
      head = { app: 'my-budget', v: 4, enc: Object.assign({}, encHead, { iv: b64(e.iv), ct: b64(e.ct) }) };
    }
    await w.write(utf8.encode(BK_MAGIC + JSON.stringify(head) + '\n'));
    const total = big.reduce((s, b) => s + b.n, 0);
    let done = 0;
    for (const b of big) {
      for (let i = 0; i < b.n; i++) {
        let part;
        if (b.blob) { // файл лежит целиком (без мастер-пароля); с паролем копию всё равно шифруем
          const raw = new Uint8Array(await b.blob.slice(i * CHUNK, (i + 1) * CHUNK).arrayBuffer());
          if (dek) { const e = await aesEnc(dek, raw); part = new Uint8Array(e.iv.length + e.ct.length); part.set(e.iv); part.set(new Uint8Array(e.ct), e.iv.length); }
          else part = raw;
        } else { // кусок уже зашифрован ключом базы — переносим как есть
          const c = await files.get(b.id + '#' + i);
          if (!c || !c.iv) throw new Error('missing');
          const iv = new Uint8Array(c.iv), ct = new Uint8Array(c.ct);
          part = new Uint8Array(iv.length + ct.length); part.set(iv); part.set(ct, iv.length);
        }
        await w.write(u32(part.length)); await w.write(part);
        done++;
        if (total > 1) toast('💾 Сохраняю копию… ' + Math.round(done / total * 100) + '%');
      }
    }
    await w.close();
    state.counters.backups++; addLog('backup');
    state.settings.backupAt = todayStr();
    commit();
    toast(bridge && bridge.saveBegin ? '💾 Копия сохранена' : '💾 Копия готова — выберите, куда её сохранить (например, флешку)');
    return true;
  } catch (e) {
    toast(e && e.message === 'missing' ? 'Не удалось прочитать один из файлов — копия не сохранена' : 'Не удалось сохранить копию');
    return false;
  } finally { backupBusy = false; }
}

/** Открывает файл копии: новый (.warden) и старые (.json, в том числе от «Моего бюджета»). */
async function importBackup(file) {
  let magic = '';
  try { magic = utf8d.decode(new Uint8Array(await file.slice(0, BK_MAGIC.length).arrayBuffer())); } catch (e) { /* ниже */ }
  if (magic !== BK_MAGIC) { importOldBackup(file); return; }
  // заголовок — одна строка JSON (переводов строки внутри JSON не бывает)
  let pos = BK_MAGIC.length, end = -1;
  const parts = [];
  try {
    while (end < 0 && pos < file.size) {
      const buf = new Uint8Array(await file.slice(pos, pos + 8 * 1048576).arrayBuffer());
      const k = buf.indexOf(10);
      if (k >= 0) { parts.push(buf.subarray(0, k)); end = pos + k; } else { parts.push(buf); pos += buf.length; }
    }
  } catch (e) { end = -1; }
  let hd = null;
  if (end >= 0) { try { hd = JSON.parse(await new Blob(parts).text()); } catch (e) { hd = null; } }
  if (!(hd && hd.app === 'my-budget')) { alert('Файл копии повреждён или это не копия ' + APP_NAME + '.'); return; }
  const bin = { file, at: end + 1 };
  if (!hd.enc) { applyBackup({ app: 'my-budget', data: hd.data, receipts: hd.receipts, big: hd.big, bin }); return; }
  askBackupPassword(hd.enc, (inner, pw, key) => applyBackup({ app: 'my-budget', data: inner.data, receipts: inner.receipts, big: inner.big, bin, key }, pw));
}
function importOldBackup(file) {
  const r = new FileReader();
  r.onload = () => {
    let d = null;
    try { d = JSON.parse(r.result); } catch (e) { /* ниже */ }
    if (!(d && d.app === 'my-budget' && d.enc)) { applyBackup(d); return; }
    askBackupPassword(d.enc, (inner, pw) => applyBackup({ app: 'my-budget', data: inner.data, receipts: inner.receipts }, pw));
  };
  r.readAsText(file);
}
/** Зашифрованная копия: спрашиваем мастер-пароль, которым она закрыта. */
function askBackupPassword(enc, done) {
  if (!subtle) { alert('Эта копия зашифрована, а в этом браузере шифрование недоступно.'); return; }
  openSheet('Зашифрованная копия', (body, close) => {
    const pw = el('input', { type: 'password', autocomplete: 'off' });
    let busy = false;
    body.appendChild(el('form', { onsubmit: async e => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      try {
        const key = await importDek(await unwrapDek(pw.value, enc));
        const inner = JSON.parse(utf8d.decode(await aesDec(key, unb64(enc.iv), unb64(enc.ct))));
        close(); done(inner, pw.value, key);
      } catch (e2) { busy = false; toast('Пароль не подошёл'); }
    } }, el('p', { class: 'muted', style: 'margin-top:0' }, 'Введите мастер-пароль, который стоял в приложении, когда сохраняли эту копию.'),
    field('Пароль от копии', pw), el('button', { class: 'primary', style: 'width:100%' }, 'Открыть копию')));
    setTimeout(() => pw.focus(), 50);
  });
}
async function applyBackup(d, password) {
  let next = null, receipts = {};
  try {
    if (d && d.app === 'my-budget' && d.data) { next = normalize(d.data); receipts = d.receipts || {}; }
    else if (d && Array.isArray(d.tx) && d.cats && Array.isArray(d.cats.expense)) next = normalize(migrateV1(d));
  } catch (e) { next = null; }
  if (!next) { alert('Это не файл копии ' + APP_NAME + ', «Моего сейфа» или «Моего бюджета».'); return; }
  if (!confirm('Заменить данные на этом устройстве (операций: ' + state.tx.length + ', паролей: ' + state.logins.length + ') данными из копии (операций: ' + next.tx.length + ', паролей: ' + next.logins.length + ')?')) return;
  next.settings.lock = state.settings.lock;
  const hasSecrets = next.cards.length || next.logins.length || next.pwFolders.length;
  let encrypted = false, dropped = false;
  if (!dek && hasSecrets && password && subtle) {
    // Восстанавливаем зашифрованную копию, а мастер-пароля на устройстве ещё нет.
    // Включаем шифрование тем же паролем из копии — тогда пароли и карты сохраняются.
    state = next;
    try { await vault.enable(password); encrypted = true; }
    catch (e) { dek = dekRaw = encHead = null; }
  }
  if (!encrypted) {
    dropped = !dek && hasSecrets;
    if (!dek) { next.cards = []; next.logins = []; next.pwTrash = []; next.pwFolders = []; }
    state = next; save();
  }
  clearDraft();
  await files.clear();
  const used = {};
  usedFiles(state).forEach(id => { used[id] = 1; });
  for (const k of Object.keys(receipts)) if (used[k] && typeof receipts[k] === 'string' && DATA_RE.test(receipts[k])) await rput(k, receipts[k]);
  let lost = 0;
  if (Array.isArray(d.big) && d.bin) { // крупные файлы: читаем кусками, расшифровываем ключом копии, кладём под ключ этого устройства
    const f = d.bin.file, total = d.big.reduce((s, b) => s + (b.n | 0), 0);
    let at = d.bin.at, done = 0;
    for (const b of d.big) {
      let blob = new Blob([], { type: b.mime || 'application/octet-stream' }), ok = true;
      for (let i = 0; i < (b.n | 0); i++) {
        const len = at + 4 <= f.size ? readU32(new Uint8Array(await f.slice(at, at + 4).arrayBuffer())) : -1;
        if (len < 0 || at + 4 + len > f.size) { ok = false; at = f.size; break; }
        at += 4;
        if (used[b.id] && ok) {
          let u = new Uint8Array(await f.slice(at, at + len).arrayBuffer());
          if (d.key) { try { u = await aesDec(d.key, u.subarray(0, 12), u.subarray(12)); } catch (e) { ok = false; } }
          if (ok) blob = new Blob([blob, u], { type: blob.type });
        }
        at += len; done++;
        if (total > 1) toast('📂 Загружаю файлы… ' + Math.round(done / total * 100) + '%');
      }
      if (!used[b.id]) continue;
      if (ok) { try { await putAttachment(b.id, blob); } catch (e) { ok = false; } }
      if (!ok) lost++;
    }
  }
  addLog('restore'); save();
  applySecure(); applyTheme(); navStack = ['home']; render();
  if (typeof scheduleRemindersSoon === 'function') scheduleRemindersSoon();
  toast((encrypted ? 'Восстановлено. База зашифрована паролем из этой копии.' : dropped ? 'Восстановлено. Карты и пароли не перенесены: сначала поставьте пароль' : 'Данные восстановлены')
    + (lost ? ' Не удалось прочитать файлов: ' + lost : ''));
}

/* ----- экран «Копия базы» ----- */
function backupAgo() {
  const at = state.settings.backupAt;
  if (!at) return '';
  const n = daysBetween(at, todayStr());
  return n <= 0 ? 'сегодня' : n === 1 ? 'вчера' : n + ' ' + plural(n, 'день', 'дня', 'дней') + ' назад';
}
const backupOld = () => !state.settings.backupAt || daysBetween(state.settings.backupAt, todayStr()) >= 30;
function backupFileInput() {
  const file = el('input', { type: 'file', class: 'bkfile', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) importBackup(f); } });
  return file;
}
screens.backup = view => {
  view.appendChild(header('Копия базы'));
  const ago = backupAgo(), nFiles = usedFiles(state).length;
  view.appendChild(el('div', { class: 'card' + (backupOld() ? '' : ' hero') }, el('div', { class: 'l' }, 'Последняя копия'),
    el('div', { class: 'big', style: 'font-size:22px' }, ago ? (backupOld() ? '⏳ ' : '✅ ') + ago[0].toUpperCase() + ago.slice(1) : '⚠️ Ещё не сохраняли'),
    el('div', { class: 'l', style: 'margin-top:6px' }, 'Операций: ' + state.tx.length + ', паролей: ' + state.logins.length + ', людей: ' + state.people.length + (nFiles ? ', файлов и фото: ' + nFiles : ''))));
  const file = backupFileInput();
  view.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap;margin-bottom:12px' },
    el('button', { class: 'primary', onclick: async () => { if (await exportBackup()) render(); } }, '💾 Сохранить копию'),
    el('button', { onclick: () => file.click() }, '📂 Загрузить из копии'), file));
  if (!dek) view.appendChild(el('div', { class: 'banner bad' }, el('div', { class: 'grow' }, el('b', null, '🔓 Копия не будет зашифрована'),
    el('div', null, 'Без мастер-пароля всё в файле читается как есть, а карты и пароли в копию не попадут. Прежде чем носить копию на флешке, поставьте мастер-пароль.')),
    subtle ? el('button', { class: 'small primary', onclick: openPasswordForm }, 'Поставить') : null));
  const line = (i, t) => el('div', { class: 'dline' }, el('span', null, i), el('div', null, t));
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Как хранить на флешке'),
    line('🔌', 'Программа работает без интернета: всё лежит только на этом устройстве. Сохраняйте копию на флешку — тогда база не потеряется, даже если телефон или компьютер сломается.'),
    line('💻', 'На компьютере: вставьте флешку, нажмите «Сохранить копию» и в окне сохранения выберите флешку.'),
    line('📱', 'На телефоне: подключите флешку через переходник (OTG) и выберите её в окне сохранения. Или сохраните копию в «Загрузки», а потом перенесите файл на флешку через компьютер.'),
    line('🔐', 'Копия зашифрована вашим мастер-паролем (AES-256): без него чужой человек ничего не прочитает, даже найдя флешку. Забудете пароль — открыть копию не сможет никто.'),
    line('🔁', 'Перенести на другое устройство: установите ' + APP_NAME + ', нажмите ☰ → «Копия базы» → «Загрузить из копии», выберите файл и введите мастер-пароль.'),
    line('🗂️', 'Храните две-три последние копии в разных местах: на флешке и, например, на компьютере. Файл называется «Warden-дата.warden».'),
    bridge && bridge.platform === 'windows' ? line('🧳', 'Переносная версия для Windows (архив «portable») работает прямо с флешки: распакуйте её на флешку — и программа, и база будут храниться там, в папке Warden-data.') : null));
};
/** Напоминание на главной: копию давно не сохраняли. «Позже» — не напоминать неделю. */
function backupBanner(view) {
  const st = state.settings, t = todayStr();
  if (!backupOld() || (st.backupNag && st.backupNag > t)) return;
  if (state.tx.length + state.logins.length + state.people.length < 5) return;
  view.appendChild(el('div', { class: 'banner' },
    el('div', { class: 'grow' }, el('b', null, '💾 ' + (st.backupAt ? 'Давно не сохраняли копию базы' : 'Сохраните копию базы')),
      el('div', { class: 'muted' }, st.backupAt ? 'Последняя — ' + backupAgo() + '. Скиньте свежую на флешку.' : 'Всё хранится только на этом устройстве. Скиньте копию на флешку.')),
    el('button', { class: 'small primary', onclick: async () => { if (await exportBackup()) render(); } }, 'Сохранить'),
    el('button', { class: 'small', onclick: () => { st.backupNag = addDays(t, 7); commit(); } }, 'Позже')));
}
