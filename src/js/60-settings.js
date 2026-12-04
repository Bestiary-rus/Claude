/* ---------- вход и блокировка ---------- */
let locked = false, hiddenAt = 0, justEncrypted = false, unlockHow = '';
const noLock = () => ({ enabled: false, enc: false, bio: false, salt: '', hash: '' });
function bioAvailable() { try { return !!(bridge && bridge.bioAvailable && bridge.bioEnroll && bridge.bioAvailable()); } catch (e) { return false; } }
function askBio() { try { bridge.bioAuth(); } catch (e) { /* нет оболочки */ } }
/** Телефон после отпечатка отдаёт ключ базы — им она и открывается. */
window.__bio = async (ok, key) => {
  if (!locked || !ok || !key) return;
  try { await vault.open(unb64(key)); unlockHow = 'bio'; await enterApp(); }
  catch (e) { const err = document.querySelector('#lock .err'); if (err) err.textContent = 'По отпечатку открыть не удалось — введите пароль'; }
};
window.__bioEnrolled = ok => {
  if (!dek) return;
  state.settings.lock.bio = !!ok;
  commit(); toast(ok ? 'Вход по отпечатку включён' : 'Отпечаток не подтверждён');
};
async function enterApp() {
  locked = false;
  await loadDraftStore();
  const purged = purgeTrash();
  cleanReceipts();
  $('lock').hidden = true; $('lock').textContent = '';
  $('app').hidden = false;
  applyTheme();
  const logged = logUnlock();
  if (checkAch(true) || purged || logged) save();
  render();
  if (eggOnOpen() && checkAch()) save();
  autofillSync(); autofillLinks();
  applySecure();
  iceSync();
  syncInit();
  scheduleRemindersSoon();
  intrNotify();
  if (justEncrypted) { justEncrypted = false; toast('База теперь зашифрована вашим паролем'); }
}
/** Проверяет пароль и открывает базу. Замок старой версии заодно превращается в шифрование. */
async function tryPassword(pw) {
  if (vaultRecord()) { try { await vault.unlock(pw); unlockHow = 'open'; return true; } catch (e) { return false; } }
  const l = state.settings.lock;
  if (passHash(pw, l.salt) !== l.hash) return false;
  if (subtle) { try { await vault.enable(pw); justEncrypted = true; } catch (e) { /* остаётся старый замок */ } }
  return true;
}
function showLock() {
  locked = true;
  $('app').hidden = true; $('view').textContent = '';
  const rec = vaultRecord(), box = $('lock'), useBio = !!(rec && rec.meta && rec.meta.bio) && bioAvailable();
  const pass = el('input', { type: 'password', placeholder: 'Пароль', autocomplete: 'current-password', 'aria-label': 'Пароль' });
  const err = el('div', { class: 'err' }), btn = el('button', { class: 'primary' }, 'Войти');
  let fails = 0, busy = false;
  intrTaken = 0;
  box.textContent = '';
  box.appendChild(el('form', { class: 'box', onsubmit: async e => {
    e.preventDefault();
    if (busy) return;
    if (rec && !subtle) { err.textContent = 'В этом браузере шифрование недоступно — откройте в Chrome, Edge или Firefox'; return; }
    busy = true; btn.textContent = 'Проверяю…'; err.textContent = '';
    const ok = await tryPassword(pass.value);
    busy = false; btn.textContent = 'Войти';
    if (ok) { enterApp(); return; }
    fails++; pass.value = ''; noteFail(); intrFail(fails);
    err.textContent = 'Неверный пароль' + (fails >= 3 ? ' (попыток: ' + fails + ')' : '');
  } },
  el('div', { class: 'big' }, '🔒'), el('h1', null, '' + APP_NAME + ''), el('div', { class: 'muted', style: 'font-size:13px;margin-top:4px' }, rec ? 'База зашифрована' : ''), pass, err, btn,
  useBio ? el('button', { type: 'button', onclick: askBio }, '👆 Войти по отпечатку') : null,
  lockIceButton(box, showLock),
  el('button', { type: 'button', class: 'ghost small', onclick: async () => {
    if (!confirm('Пароль восстановить нельзя: без него базу не расшифровать. Можно только стереть ВСЕ данные и начать заново. Стереть?')) return;
    if (!confirm('Точно стереть на этом устройстве все счета, операции, карты и пароли? Отменить будет нельзя. (Если подключено облако, копия в нём останется.)')) return;
    await files.clear();
    [KEY, OLD_KEY, ENC_KEY, DRAFT_KEY, SYNC_KEY, FAILS_KEY, INTR_KEY, DRAFT_KEY + '~d', SYNC_KEY + '~d', ICE_KEY, SYNC_KEY + '-m', SYNC_KEY + '~d-m'].forEach(k => localStorage.removeItem(k));
    try { indexedDB.deleteDatabase(DB_NAME + '~d'); indexedDB.deleteDatabase(KV_NAME + '~d'); } catch (e2) { /* не страшно */ }
    try { if (bridge && bridge.autofillClear) bridge.autofillClear(); } catch (e2) { /* нет оболочки */ }
    await kv.clear();
    try { if (bridge && bridge.bioClear) bridge.bioClear(); } catch (e2) { /* нет оболочки */ }
    location.reload();
  } }, 'Забыли пароль?')));
  box.hidden = false;
  if (typeof i18nApply === 'function') i18nApply(box);
  if (useBio) setTimeout(askBio, 300); else setTimeout(() => pass.focus(), 50);
}
/** Блокировка: дожидаемся записи и перезагружаем страницу — ключ и данные исчезают из памяти. */
function lockNow() {
  if (!state.settings.lock.enabled || locked) return;
  locked = true;
  saveChain.then(() => location.reload());
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (state.settings.lock.enabled && !locked && hiddenAt && Date.now() - hiddenAt > state.settings.autoLock * 60000) lockNow();
  else if (!document.hidden && !locked) { syncSoon(1500); autofillSync(); autofillLinks(); }
});

function openPasswordForm() {
  if (!subtle) { alert('В этом браузере шифрование недоступно. Откройте приложение в Chrome, Edge или Firefox.'); return; }
  const has = !!dek;
  openSheet(has ? 'Сменить пароль' : 'Поставить пароль', (body, close) => {
    const old = el('input', { type: 'password', autocomplete: 'current-password' });
    const p1 = el('input', { type: 'password', autocomplete: 'new-password' }), p2 = el('input', { type: 'password', autocomplete: 'new-password' });
    const btn = el('button', { class: 'primary', style: 'width:100%' }, has ? 'Сменить пароль' : 'Зашифровать базу');
    let busy = false;
    body.appendChild(el('form', { onsubmit: async e => {
      e.preventDefault();
      if (busy) return;
      if (p1.value.length < 8) { toast('Пароль — минимум 8 символов'); return; }
      if (strength(p1.value).score < 1 && !confirm('Этот пароль очень простой — его легко подобрать, а он защищает все ваши пароли и деньги. Всё равно поставить?')) return;
      if (p1.value !== p2.value) { toast('Пароли не совпадают'); return; }
      busy = true; btn.textContent = 'Шифрую…';
      try {
        if (has) {
          if (!(await vault.check(old.value))) { toast('Текущий пароль неверный'); busy = false; btn.textContent = 'Сменить пароль'; return; }
          addLog('pw');
          await vault.changePassword(p1.value);
        } else await vault.enable(p1.value);
        close(); commit(); applySecure(); toast(has ? 'Пароль изменён' : 'База зашифрована');
      } catch (e2) { busy = false; btn.textContent = 'Повторить'; toast('Не получилось зашифровать — данные не изменены'); }
    } },
    el('p', { class: 'muted', style: 'margin-top:0' }, 'Вся база — операции, счета, карты, пароли, чеки — будет зашифрована этим паролем (AES-256). Без пароля её не открыть никому, включая вас: восстановить пароль нельзя.'),
    has ? field('Текущий пароль', old) : null, field('Новый пароль (от 8 символов)', p1), field('Ещё раз', p2), btn));
  });
}
function removePassword() {
  openSheet('Убрать пароль', (body, close) => {
    const old = el('input', { type: 'password', autocomplete: 'current-password' });
    let busy = false;
    body.appendChild(el('form', { onsubmit: async e => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      if (!(await vault.check(old.value))) { busy = false; toast('Пароль неверный'); return; }
      const secrets = state.cards.length + state.logins.length;
      if ((secrets || syncCfg) && !confirm((secrets ? 'Сохранённые карты и пароли (' + secrets + ') будут удалены с этого устройства: без шифрования они не хранятся. ' : '') + (syncCfg ? 'Облако будет отключено. ' : '') + 'Продолжить?')) { busy = false; return; }
      await syncDisconnect();
      await intrDisable();
      await vault.disable();
      autofillSync();
      try { if (bridge && bridge.bioClear) bridge.bioClear(); } catch (e2) { /* нет оболочки */ }
      close(); commit(); toast('Пароль убран, база больше не зашифрована');
    } }, el('p', { class: 'muted', style: 'margin-top:0' }, 'База будет расшифрована и станет доступна без пароля.'),
    field('Текущий пароль', old), el('button', { class: 'danger', style: 'width:100%' }, 'Убрать пароль')));
  });
}

function applySecure() { try { if (bridge && bridge.setSecure) bridge.setSecure(!!(dek && state.settings.secure)); } catch (e) { /* старая оболочка */ } }

/* ---------- сейф-обманка ---------- */
/** Правдоподобное начальное наполнение обманки: пара записей и операция, чтобы сейф не выглядел пустым. */
function decoySeed() {
  const d = defaults();
  d.settings.decoy = false;
  const mk = (name, user, pass, url) => ({ id: uid(), type: 'login', kind: '', name, user, pass, urls: url ? [url] : [], totp: '', note: '', folder: '', fav: false, fields: [], files: [], hist: [], created: todayStr(), changed: todayStr() });
  d.logins = [mk('Почта', 'my.name@mail.ru', 'Qwerty-mail-7!', 'mail.ru'), mk('Магазин', 'my.name', 'Shop-pass-2024', 'ozon.ru')];
  const acc = d.accounts[0].id, cat = (d.cats.find(c => c.type === 'expense') || d.cats[0]).id;
  d.tx = [{ id: uid(), date: todayStr(), type: 'expense', amount: 54900, acc, toAcc: '', cat, title: '', note: '', tags: [], receipts: [] }];
  return d;
}
function openDecoyForm() {
  openSheet('Сейф-обманка', (body, close) => {
    const p1 = el('input', { type: 'password', autocomplete: 'new-password' }), p2 = el('input', { type: 'password', autocomplete: 'new-password' });
    const btn = el('button', { class: 'primary', style: 'width:100%' }, state.settings.decoy ? 'Задать заново' : 'Включить обманку');
    let busy = false;
    body.appendChild(el('form', { onsubmit: async e => {
      e.preventDefault();
      if (busy) return;
      if (p1.value.length < 8) { toast('Пароль обманки — минимум 8 символов'); return; }
      if (p1.value !== p2.value) { toast('Пароли не совпадают'); return; }
      busy = true; btn.textContent = 'Готовлю…';
      try {
        if (await vault.check(p1.value)) { toast('Этот пароль уже открывает настоящий сейф — придумайте другой'); busy = false; btn.textContent = 'Включить обманку'; return; }
        await vault.setupDecoy(p1.value, decoySeed());
        state.settings.decoy = true; commit();
        close(); toast('Готово. Введите этот пароль при входе — откроется сейф-обманка.');
      } catch (e2) { busy = false; btn.textContent = 'Включить обманку'; toast(e2.message === 'same' ? 'Этот пароль уже открывает настоящий сейф' : 'Не получилось настроить'); }
    } },
    el('p', { class: 'muted', style: 'margin-top:0' }, 'Задайте ВТОРОЙ пароль — пароль-обманку. Если под давлением придётся открыть сейф, введите именно его: откроется отдельный, заранее подготовленный сейф, а настоящие данные останутся скрытыми. Настоящий пароль знаете только вы.'),
    state.settings.decoy ? el('p', { class: 'warn', style: 'font-size:13px;margin-top:0' }, 'Обманка уже настроена. Новый пароль заменит старый, а то, что вы успели в неё добавить, удалится.') : null,
    field('Пароль-обманка (от 8 символов)', p1), field('Ещё раз', p2), btn,
    el('p', { class: 'muted', style: 'font-size:13px' }, 'Потом войдите этим паролем и добавьте в обманку пару правдоподобных записей, чтобы она выглядела настоящей.')));
  });
}
function decoyBlock() {
  const box = el('div', { style: 'border-top:1px solid var(--line);margin-top:12px;padding-top:12px' },
    el('h2', { style: 'font-size:15px' }, '🫥 Скрытый сейф'));
  if (!state.settings.decoy) {
    box.appendChild(el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, 'Второй пароль, который открывает отдельный сейф-обманку. На случай, когда телефон заставляют разблокировать: показываете обманку, настоящее остаётся скрытым.'));
    box.appendChild(el('button', { onclick: openDecoyForm }, 'Настроить обманку'));
  } else {
    box.appendChild(el('p', { style: 'font-size:13px;margin-top:0' }, '✅ Обманка включена. При входе её пароль открывает отдельный сейф. Чтобы наполнить её — выйдите и войдите паролем-обманкой.'));
    box.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap' },
      el('button', { onclick: () => lockNow() }, '🔒 Выйти и проверить'),
      el('button', { onclick: openDecoyForm }, 'Сменить пароль'),
      el('button', { class: 'danger', onclick: async () => {
        if (!confirm('Убрать сейф-обманку? Данные, добавленные в неё, удалятся. Настоящий сейф не пострадает.')) return;
        await vault.removeDecoy(); state.settings.decoy = false; commit(); toast('Обманка убрана');
      } }, 'Убрать' )));
  }
  box.appendChild(el('p', { class: 'muted', style: 'font-size:12px;margin-bottom:0' }, 'Защищает от «дай посмотреть телефон». Знающий эту функцию и имеющий доступ к файлам может заметить, что место под обманку есть у всех, но не узнать, настроена ли она и какой у неё пароль.'));
  return box;
}

/* ---------- копии ---------- */
async function exportBackup() {
  const receipts = {};
  for (const k of await files.keys()) {
    if (String(k).indexOf('#') >= 0) continue;            // куски крупных файлов в копию не кладём
    const v = await rget(k); if (typeof v === 'string' && DATA_RE.test(v)) receipts[k] = v;
  }
  state.counters.backups++; addLog('backup');
  const data = clone(state);
  delete data.settings.lock;
  let out = { app: 'my-budget', v: 3, data, receipts };
  if (dek) { // копия шифруется тем же паролем, что и база
    const e = await aesEnc(dek, utf8.encode(JSON.stringify({ data, receipts })));
    out = { app: 'my-budget', v: 3, enc: Object.assign({}, encHead, { iv: b64(e.iv), ct: b64(e.ct) }) };
  }
  download('safe-' + todayStr() + '.json', JSON.stringify(out), 'application/json');
  commit();
}
/** Операции как таблица строк-объектов (из неё делаются и JSON, и CSV). */
function txRows() {
  const types = { income: 'Доход', expense: 'Расход', transfer: 'Перевод' };
  const name = id => { const a = accById(id); return a ? a.name : ''; };
  return state.tx.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(t => ({
    'Дата': t.date, 'Тип': types[t.type], 'Счёт': name(t.acc), 'На счёт': name(t.toAcc),
    'Категория': t.type === 'transfer' ? '' : catView(t).name, 'Сумма': t.amount / 100, 'Валюта': accCur(t.acc),
    'Метки': t.tags.map(id => (tagById(id) || {}).name).filter(Boolean).join(', '), 'Название': t.title || '', 'Описание': t.note
  }));
}
/** Превращает строки-объекты в CSV для Excel: точка с запятой, запятая в дробях, BOM для кириллицы. */
function toCsv(rows) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const esc = v => { let s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  return '\ufeff' + [headers.map(esc).join(';')].concat(rows.map(r => headers.map(h => esc(r[h])).join(';'))).join('\r\n');
}
function exportCsv() {
  if (!state.tx.length) { toast('Операций пока нет'); return; }
  download('budget-' + todayStr() + '.csv', toCsv(txRows()), 'text/csv');
}
function exportJson() {
  if (!state.tx.length) { toast('Операций пока нет'); return; }
  download('budget-' + todayStr() + '.json', JSON.stringify(txRows(), null, 1), 'application/json');
}
async function applyBackup(d, password) {
  let next = null, receipts = {};
  try {
    if (d && d.app === 'my-budget' && d.data) { next = normalize(d.data); receipts = d.receipts || {}; }
    else if (d && Array.isArray(d.tx) && d.cats && Array.isArray(d.cats.expense)) next = normalize(migrateV1(d));
  } catch (e) { next = null; }
  if (!next) { alert('Это не файл копии «Моего сейфа» или «Моего бюджета».'); return; }
  if (!confirm('Заменить текущие данные (операций: ' + state.tx.length + ') данными из копии (операций: ' + next.tx.length + ')?')) return;
  next.settings.lock = state.settings.lock;
  const hasSecrets = next.cards.length || next.logins.length || next.pwFolders.length;
  let encrypted = false, dropped = false;
  if (!dek && hasSecrets && password && subtle) {
    // Восстанавливаем зашифрованную копию, а мастер-пароля на устройстве ещё нет.
    // Включаем шифрование тем же паролем из копии — тогда пароли и карты сохраняются (раньше они терялись).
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
  addLog('restore'); save();
  applySecure(); applyTheme(); navStack = ['home']; render();
  if (typeof scheduleRemindersSoon === 'function') scheduleRemindersSoon();
  toast(encrypted ? 'Восстановлено. База зашифрована паролем из этой копии.' : dropped ? 'Восстановлено. Карты и пароли не перенесены: сначала поставьте пароль' : 'Данные восстановлены');
}
function importBackup(file) {
  const r = new FileReader();
  r.onload = () => {
    let d = null;
    try { d = JSON.parse(r.result); } catch (e) { /* ниже */ }
    if (!(d && d.app === 'my-budget' && d.enc)) { applyBackup(d); return; }
    if (!subtle) { alert('Эта копия зашифрована, а в этом браузере шифрование недоступно.'); return; }
    openSheet('Зашифрованная копия', (body, close) => {
      const pw = el('input', { type: 'password', autocomplete: 'off' });
      let busy = false;
      body.appendChild(el('form', { onsubmit: async e => {
        e.preventDefault();
        if (busy) return;
        busy = true;
        try {
          const key = await importDek(await unwrapDek(pw.value, d.enc));
          const inner = JSON.parse(utf8d.decode(await aesDec(key, unb64(d.enc.iv), unb64(d.enc.ct))));
          close(); applyBackup({ app: 'my-budget', data: inner.data, receipts: inner.receipts }, pw.value);
        } catch (e2) { busy = false; toast('Пароль не подошёл'); }
      } }, el('p', { class: 'muted', style: 'margin-top:0' }, 'Введите пароль, который стоял в приложении, когда сохраняли эту копию.'),
      field('Пароль от копии', pw), el('button', { class: 'primary', style: 'width:100%' }, 'Открыть копию')));
      setTimeout(() => pw.focus(), 50);
    });
  };
  r.readAsText(file);
}

/* ---------- настройки ---------- */
screens.settings = view => {
  const st = state.settings, set = (k, v) => { if (k === 'theme' && st.theme !== v) state.counters.themes++; st[k] = v; applyTheme(); commit(); };
  view.appendChild(header('Настройки'));
  view.appendChild(langCard());

  const tcard = el('div', { class: 'card' }, el('h2', null, 'Тема оформления'));
  const groups = {};
  [['auto', { name: 'Как в системе', bg: '#f3f4f7', accent: '#12151c' }]].concat(Object.keys(THEMES).filter(k => !THEMES[k].secret || state.counters.alliance || st.theme === k).map(k => [k, THEMES[k]])).forEach(p => {
    const g = p[1].group || 'Обычные';
    (groups[g] = groups[g] || []).push(p);
  });
  const mo = new Date().getMonth(), gl = Object.keys(groups);
  if ((mo === 11 || mo === 0 || holidayOffer()) && gl.indexOf('Праздничные') > 0) gl.unshift(gl.splice(gl.indexOf('Праздничные'), 1)[0]); // в праздники — сверху
  gl.forEach(g => {
    const box = el('div', { class: 'themes' });
    groups[g].forEach(p => box.appendChild(el('button', { class: st.theme === p[0] ? 'on' : '', onclick: () => set('theme', p[0]) },
      el('i', { style: 'background:' + (p[1].hero || 'linear-gradient(135deg,' + p[1].bg + ' 50%,' + p[1].accent + ' 50%)') }, p[1].deco || ''), p[1].name)));
    tcard.appendChild(el('div', { class: 'lbl', style: 'margin-top:10px' }, g));
    tcard.appendChild(box);
  });
  if (THEMES[st.theme] && THEMES[st.theme].fx) {
    const fx = el('input', { type: 'checkbox', checked: st.fx !== false, onchange: () => set('fx', fx.checked) });
    tcard.appendChild(el('label', { class: 'row', style: 'margin-top:12px' }, fx, FX_KINDS[THEMES[st.theme].fx].name + (THEMES[st.theme].garland ? ' и мерцающая гирлянда' : '')));
    if (reducedMotion()) tcard.appendChild(el('div', { class: 'muted', style: 'font-size:13px' }, 'В системе включено «Уменьшить движение» — анимация выключена, чтобы не отвлекать.'));
  }
  tcard.appendChild(liveIconBox());
  view.appendChild(tcard);

  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Суммы'),
    field('Валюта', selectOf(CURRENCIES.concat(CURRENCIES.indexOf(st.currency) < 0 ? [st.currency] : []).map(c => [c, c]), st.currency, v => set('currency', v))),
    field('Разделители', selectOf(Object.keys(NUMFMTS).map(k => [k, NUMFMTS[k].ex]), st.numFmt, v => set('numFmt', v))),
    field('Копейки', selectOf(Object.keys(KOP).map(k => [k, KOP[k]]), st.kop, v => set('kop', v))),
    el('div', { class: 'muted' }, 'Пример: ', el('b', { class: 'num' }, fmt(123456789)), ' и ', el('b', { class: 'num' }, fmt(50000))),
    el('p', { class: 'muted', style: 'font-size:13px;margin-bottom:0' }, 'При вводе суммы можно ставить и запятую, и точку — приложение поймёт.')));

  view.appendChild(workCard());
  view.appendChild(homeSettingsCard());
  const rc = ratesCard();
  if (rc) view.appendChild(rc);

  const sec = el('div', { class: 'card' }, el('h2', null, 'Пароль и шифрование'));
  if (!dek) {
    sec.appendChild(el('p', { class: 'muted', style: 'margin-top:0' }, 'Поставьте пароль — и вся база будет зашифрована: без пароля её не прочитать, даже если достать файлы приложения.'));
    sec.appendChild(el('button', { class: 'primary', onclick: openPasswordForm }, '🔐 Поставить пароль'));
  } else {
    sec.appendChild(el('p', { class: 'muted', style: 'margin-top:0' }, '🔐 База зашифрована (AES-256). Приложение блокируется при запуске и после паузы в фоне.'));
    sec.appendChild(field('Блокировать в фоне', selectOf(Object.keys(LOCK_OPTS).map(k => [k, LOCK_OPTS[k]]), String(st.autoLock), v => set('autoLock', +v))));
    sec.appendChild(field('Очищать буфер обмена после копирования пароля', selectOf(Object.keys(CLIP_OPTS).map(k => [k, CLIP_OPTS[k]]), String(st.clip), v => set('clip', +v))));
    const fv = el('input', { type: 'checkbox', checked: st.favicons, onchange: () => set('favicons', fv.checked) });
    sec.appendChild(el('label', { class: 'row', style: 'margin-bottom:4px' }, fv, 'Показывать значки сайтов в паролях'));
    sec.appendChild(el('p', { class: 'muted', style: 'font-size:12px;margin:0 0 12px 30px' }, 'Значок берётся по адресу сайта у сервиса значков Яндекса — туда уходит только адрес сайта (например, vk.com), без логинов и паролей.'));
    if (bridge && bridge.setSecure) { const sc = el('input', { type: 'checkbox', checked: st.secure, onchange: () => { set('secure', sc.checked); applySecure(); } });
      sec.appendChild(el('label', { class: 'row', style: 'margin-bottom:12px' }, sc, 'Запретить снимки экрана и скрывать окно в списке приложений')); }
    if (bridge && bridge.bioEnroll && !decoyMode) {
      const can = bioAvailable();
      const cb = el('input', { type: 'checkbox', checked: st.lock.bio && can, disabled: !can, onchange: () => {
        if (cb.checked) { cb.checked = false; try { bridge.bioEnroll(b64(dekRaw)); } catch (e) { toast('Не удалось включить отпечаток'); } }
        else { try { bridge.bioClear(); } catch (e) { /* нет оболочки */ } st.lock.bio = false; commit(); }
      } });
      sec.appendChild(el('label', { class: 'row', style: 'margin-bottom:12px' }, cb,
        can ? '👆 Вход по отпечатку пальца' : 'Отпечаток недоступен: нужен Android 9+ и добавленный в телефон отпечаток'));
    } else sec.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Вход по отпечатку работает в приложении на телефоне.'));
    sec.appendChild(el('button', { class: 'item', style: 'margin-bottom:10px', onclick: openAutofill }, el('span', { class: 'ic' }, '⚡'), el('span', { class: 't' }, el('b', null, 'Автозаполнение паролей'), el('small', null, autofillLabel())), el('span', { class: 'muted' }, '›')));
    sec.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap' },
      el('button', { onclick: openPasswordForm }, 'Сменить пароль'), decoyMode ? null : el('button', { class: 'danger', onclick: removePassword }, 'Убрать пароль'),
      el('button', { onclick: () => lockNow() }, 'Заблокировать сейчас')));
    if (!decoyMode) { sec.appendChild(intruderBlock()); sec.appendChild(decoyBlock()); }
  }
  view.appendChild(sec);

  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) importBackup(f); } });
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Данные'),
    el('p', { class: 'muted', style: 'margin-top:0' }, (syncCfg ? 'База синхронизируется с облаком. Копия в файл — запасной вариант.' : 'Всё хранится только на этом устройстве. Подключите облако в меню: ☰ → «Облако» или сохраняйте копию в файл.') + ' Операций: ' + state.tx.length + ', паролей: ' + state.logins.length + ', людей: ' + state.people.length + '.'
      + (dek ? ' Копия тоже шифруется вашим паролем; выгрузка для Excel — нет.' : '')),
    el('div', { class: 'row', style: 'flex-wrap:wrap' },
      el('button', { class: 'primary', onclick: exportBackup }, 'Сохранить копию'),
      el('button', { onclick: () => file.click() }, 'Восстановить из копии'),
      el('button', { onclick: exportCsv }, 'Выгрузить в Excel (CSV)'),
      el('button', { onclick: exportJson }, 'Выгрузить в JSON')), file));

  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'О программе и поддержка'),
    el('button', { class: 'item', onclick: () => go('feedback') }, el('span', { class: 'ic' }, '✉️'), el('span', { class: 't' }, el('b', null, 'Предложить идею или сообщить об ошибке'), el('small', null, 'Написать автору')), el('span', { class: 'muted' }, '›')),
    el('button', { class: 'item', onclick: () => go('privacy') }, el('span', { class: 'ic' }, '📄'), el('span', { class: 't' }, el('b', null, 'Политика конфиденциальности')), el('span', { class: 'muted' }, '›')),
    el('button', { class: 'item', onclick: () => go('terms') }, el('span', { class: 'ic' }, '📄'), el('span', { class: 't' }, el('b', null, 'Условия использования')), el('span', { class: 'muted' }, '›')),
    el('button', { class: 'item', onclick: () => go('about') }, el('span', { class: 'ic' }, 'ℹ️'), el('span', { class: 't' }, el('b', null, 'О приложении'), el('small', null, '' + APP_NAME + ' ' + APP_VERSION)), el('span', { class: 'muted' }, '›'))));
};
/** Настройка «живого значка» и дня рождения владельца. */
function liveIconBox() {
  const st = state.settings, on = st.liveIcon !== false;
  const cb = el('input', { type: 'checkbox', checked: on, onchange: () => { st.liveIcon = cb.checked; commit(); } });
  const box = el('div', { class: 'liveicon' }, el('label', { class: 'row', style: 'margin-top:12px;align-items:flex-start' }, cb,
    el('span', null, el('b', null, '🎨 Живой значок'), el('small', { class: 'muted', style: 'display:block' }, 'В декабре и на новогодних каникулах — со снегом, в ваш день рождения — в праздничном колпаке.'))));
  if (!on) return box;
  const mc = ((state.medcards.find(c => c.me) || {}).bd || '').slice(5);
  const show = md => md ? md.slice(3) + '.' + md.slice(0, 2) : '';
  const bd = el('input', { maxLength: 10, inputMode: 'numeric', value: show(st.myBd), placeholder: mc ? show(mc) + ' — из медкарты' : 'ДД.ММ', autocomplete: 'off', style: 'max-width:200px' });
  bd.addEventListener('change', () => {
    const b = parseBday(bd.value);
    if (!b) { toast('День рождения — в виде 05.03'); return; }
    st.myBd = b.bd; commit();
    if (b.bd) toast(b.bd === todayStr().slice(5) ? '🎂 С днём рождения!' : '🎂 Запомнил: ' + show(b.bd));
  });
  box.appendChild(el('div', { class: 'row', style: 'gap:10px;margin:8px 0 0 30px;flex-wrap:wrap' }, el('span', { class: 'muted', style: 'font-size:14px' }, 'Мой день рождения'), bd));
  if (window.AndroidBridge) box.appendChild(el('div', { class: 'muted', style: 'font-size:12px;margin:6px 0 0 30px' }, 'Значок меняется, когда вы выходите из приложения. Если какой-то рабочий стол уберёт его при смене — Warden останется в списке всех приложений.'));
  return box;
}
