/* ----- сканирование QR-кодов 2FA ----------
   Камера (телефон и веб-камера), картинка или скриншот, вставка из буфера (Ctrl+V), а на ПК — поиск QR-кода прямо на экране.
   Всё распознаётся на устройстве: в сеть ничего не уходит. */

/** Ищет QR-код на картинке (img, canvas, video, ImageBitmap). Большие снимки пробует в нескольких размерах. */
async function qrFromSource(src, w, h, quick) {
  if ('BarcodeDetector' in window) {
    try { const c = await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(src); if (c[0] && c[0].rawValue && !/^ST0001[13]/.test(c[0].rawValue)) return c[0].rawValue; } catch (e) { /* нет поддержки — ниже jsQR */ }
  }
  if (!window.jsQR || !w || !h) return '';
  for (const side of quick ? [640] : [1000, 1800, 3200]) {
    const k = Math.min(1, side / Math.max(w, h)), cw = Math.round(w * k), ch = Math.round(h * k);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0, cw, ch);
    const r = window.jsQR(g.getImageData(0, 0, cw, ch).data, cw, ch, { inversionAttempts: quick ? 'dontInvert' : 'attemptBoth' });
    if (r) { const t = qrText(r); if (t) return t; }
    if (k === 1) break;
  }
  return '';
}
/** Текст QR-кода: квитанции ЖКХ бывают в windows-1251 (ST00011) и КОИ-8 (ST00013) — их jsQR сам не прочтёт. */
function qrText(r) {
  const raw = r.binaryData && r.binaryData.length ? new Uint8Array(r.binaryData) : null;
  const head = raw ? String.fromCharCode.apply(null, raw.slice(0, 7)) : '';
  try {
    if (head === 'ST00011') return new TextDecoder('windows-1251').decode(raw);
    if (head === 'ST00013') return new TextDecoder('koi8-r').decode(raw);
    if (!r.data && raw) return new TextDecoder('utf-8').decode(raw);
  } catch (e) { /* кодировка не поддерживается — берём как есть */ }
  return r.data || '';
}
function loadImage(src) {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
}
async function qrFromBlob(blob) {
  const u = URL.createObjectURL(blob);
  try { const i = await loadImage(u); return await qrFromSource(i, i.naturalWidth, i.naturalHeight); }
  finally { URL.revokeObjectURL(u); }
}

/** Лист сканера. onText получает текст из QR-кода; лист закрывается сам. */
function scanQr(title, hint, onText, opts) {
  opts = opts || {};
  let stream = null, timer = 0, done = false;
  const stop = () => { done = true; clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; document.removeEventListener('paste', onPaste); };
  let onPaste = () => {};
  openSheet(title, (body, close) => {
    const finish = (text, blob) => { if (done) return; stop(); close(); onText(String(text).trim(), blob || null); };
    const video = el('video', { playsInline: true, muted: true, autoplay: true });
    const cam = el('div', { class: 'qrcam' }, video, el('div', { class: 'qrframe', 'aria-hidden': 'true' }));
    const msg = el('p', { class: 'muted qrmsg' }, 'Включаю камеру…');
    const tryBlob = async blob => {
      msg.textContent = 'Ищу QR-код на картинке…';
      const t = await qrFromBlob(blob).catch(() => '');
      if (t) finish(t, blob); else if (!done) msg.textContent = 'На картинке не нашлось QR-кода. Нужен снимок, где код виден целиком и чётко.';
    };
    const toPdf = f => { if (done) return; stop(); close(); opts.onPdf(f); };
    const file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f && opts.onPdf && isPdfFile(f)) toPdf(f); else if (f) tryBlob(f); } });
    const pdfIn = opts.onPdf ? el('input', { type: 'file', accept: PDF_ACCEPT, hidden: true, onchange: () => { const f = pdfIn.files[0]; pdfIn.value = ''; if (f) toPdf(f); } }) : null;
    onPaste = e => {
      const it = [].slice.call((e.clipboardData && e.clipboardData.items) || []).find(i => /^image\//.test(i.type));
      if (it) { e.preventDefault(); tryBlob(it.getAsFile()); }
    };
    document.addEventListener('paste', onPaste);
    const fromClipboard = async () => {
      try {
        const items = await navigator.clipboard.read();
        for (const it of items) { const t = it.types.find(x => /^image\//.test(x)); if (t) { tryBlob(await it.getType(t)); return; } }
        msg.textContent = 'В буфере обмена нет картинки. Сделайте снимок экрана (Win+Shift+S) и нажмите ещё раз.';
      } catch (e) { msg.textContent = 'Не получилось прочитать буфер обмена — нажмите Ctrl+V.'; }
    };
    const fromScreen = async () => {
      msg.textContent = 'Ищу QR-код на экране…';
      let shots = [];
      try { shots = await window.DesktopBridge.screenShots(); } catch (e) { shots = []; }
      for (const s of shots || []) {
        const i = await loadImage(s).catch(() => null);
        const t = i ? await qrFromSource(i, i.naturalWidth, i.naturalHeight) : '';
        if (t) { finish(t); return; }
      }
      if (!done) msg.textContent = shots.length ? 'На экране не нашлось QR-кода. Откройте его на сайте целиком и попробуйте ещё раз.' : 'Не получилось сделать снимок экрана.';
    };
    body.appendChild(el('div', null,
      hint ? el('p', { class: 'muted', style: 'margin-top:0' }, hint) : null,
      cam, msg,
      el('div', { class: 'qrbtns' },
        el('button', { type: 'button', onclick: () => file.click() }, '🖼️ Выбрать картинку или скриншот'),
        pdfIn ? el('button', { type: 'button', onclick: () => pdfIn.click() }, '📄 PDF-чек из банка') : null,
        onDesktop && window.DesktopBridge.screenShots ? el('button', { type: 'button', onclick: fromScreen }, '🖥️ Найти QR-код на экране') : null,
        onDesktop && navigator.clipboard && navigator.clipboard.read ? el('button', { type: 'button', onclick: fromClipboard }, '📋 Вставить снимок из буфера') : null),
      onDesktop ? el('p', { class: 'muted', style: 'font-size:13px' }, 'Можно сделать снимок экрана (Win+Shift+S) и нажать здесь Ctrl+V.') : null,
      file, pdfIn));
    const camFail = e => {
      cam.hidden = true;
      const n = e && e.name;
      msg.textContent = n === 'NotAllowedError' || n === 'SecurityError' ? 'Нет доступа к камере. Разрешите его в настройках или выберите картинку с QR-кодом.'
        : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'Камера не найдена — выберите картинку с QR-кодом.'
          : 'Камера не включилась — выберите картинку с QR-кодом.';
    };
    const loop = async () => {
      if (done) return;
      if (video.readyState >= 2 && video.videoWidth) {
        msg.textContent = 'Наведите камеру на QR-код';
        const t = await qrFromSource(video, video.videoWidth, video.videoHeight, true).catch(() => '');
        if (t) {
          let shot = null;
          if (opts.photo) {
            const cv = document.createElement('canvas'); cv.width = video.videoWidth; cv.height = video.videoHeight;
            cv.getContext('2d').drawImage(video, 0, 0);
            shot = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', 0.85)).catch(() => null);
          }
          finish(t, shot); return;
        }
      }
      if (!done) timer = setTimeout(loop, 220);
    };
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }).then(s => {
        if (done) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s; video.srcObject = s; video.play().catch(() => {}); loop();
      }, camFail);
    } else camFail(null);
  }, stop);
}

/* ----- что внутри QR-кода ----- */
function b32encode(bytes) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, val = 0, out = '';
  for (let i = 0; i < bytes.length; i++) {
    val = (val << 8) | bytes[i]; bits += 8;
    while (bits >= 5) { out += A[(val >>> (bits - 5)) & 31]; bits -= 5; }
    val &= (1 << bits) - 1;
  }
  if (bits > 0) out += A[(val << (5 - bits)) & 31];
  return out;
}
/** Ключ в том виде, как он хранится в записи: просто ключ, а если параметры необычные — ссылка otpauth. */
function otpValue(secret, digits, period, algo, label) {
  if ((digits || 6) === 6 && (period || 30) === 30 && (!algo || algo === 'SHA1')) return secret;
  return 'otpauth://totp/' + encodeURIComponent(label || 'key') + '?secret=' + secret + (digits && digits !== 6 ? '&digits=' + digits : '') + (period && period !== 30 ? '&period=' + period : '') + (algo && algo !== 'SHA1' ? '&algorithm=' + algo : '');
}
const splitLabel = (label, issuer) => {
  const i = label.indexOf(':');
  return i >= 0 ? { issuer: (issuer || label.slice(0, i)).trim(), account: label.slice(i + 1).trim() } : { issuer: (issuer || '').trim(), account: label.trim() };
};
/** Поля protobuf: [[номер, значение]] — числа или байты. */
function pbFields(buf) {
  const out = [];
  let i = 0;
  const varint = () => { let r = 0, m = 1, b; do { if (i >= buf.length) throw new Error('pb'); b = buf[i++]; r += (b & 127) * m; m *= 128; } while (b & 128); return r; };
  while (i < buf.length) {
    const key = varint(), f = Math.floor(key / 8), w = key % 8;
    if (w === 0) out.push([f, varint()]);
    else if (w === 2) { const n = varint(); if (i + n > buf.length) throw new Error('pb'); out.push([f, buf.subarray(i, i + n)]); i += n; }
    else if (w === 1) i += 8;
    else if (w === 5) i += 4;
    else throw new Error('pb');
  }
  return out;
}
/** «Перенос аккаунтов» из Google Authenticator: otpauth-migration://offline?data=… */
function parseMigration(uri) {
  const m = /[?&]data=([^&]+)/.exec(uri);
  if (!m) return null;
  const bytes = unb64(decodeURIComponent(m[1]).replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/'));
  const list = [];
  let skipped = 0;
  pbFields(bytes).forEach(([f, v]) => {
    if (f !== 1 || typeof v === 'number') return;
    const p = {};
    pbFields(v).forEach(([k, x]) => { p[k] = x; });
    const secret = p[1] instanceof Uint8Array && p[1].length ? b32encode(p[1]) : '';
    const algo = { 2: 'SHA256', 3: 'SHA512' }[p[4]] || (p[4] === 4 ? 'MD5' : 'SHA1');
    if (!secret || p[6] === 1 || algo === 'MD5') { skipped++; return; }
    const td = new TextDecoder(), nm = p[2] ? td.decode(p[2]) : '', iss = p[3] ? td.decode(p[3]) : '';
    const s = splitLabel(nm, iss);
    list.push({ issuer: s.issuer, account: s.account, value: otpValue(secret, p[5] === 2 ? 8 : 6, 30, algo, nm) });
  });
  return { list, skipped };
}
/** Разбирает текст из QR-кода. Возвращает { list: [{ issuer, account, value }] } или { error }. */
function otpFromText(text) {
  const t = String(text || '').trim();
  const notOtp = { error: 'Это не QR-код 2FA. Нужен код, который сайт показывает при включении двухфакторной защиты.' };
  if (/^otpauth-migration:/i.test(t)) {
    let r = null;
    try { r = parseMigration(t); } catch (e) { r = null; }
    if (!r) return { error: 'QR-код переноса из Google Authenticator не читается. Попробуйте отсканировать его ещё раз.' };
    if (!r.list.length) return { error: 'В этом QR-коде нет ключей, которые умеет приложение (коды со счётчиком не поддерживаются).' };
    return r;
  }
  if (/^otpauth:\/\/hotp/i.test(t)) return { error: 'Это ключ со счётчиком (HOTP) — такие коды приложение пока не поддерживает.' };
  if (/^otpauth:\/\/totp\//i.test(t)) {
    try {
      const u = new URL(t.replace(/^otpauth:/i, 'http:')), q = u.searchParams;
      const secret = String(q.get('secret') || '').toUpperCase().replace(/[\s=-]/g, '');
      if (!b32decode(secret)) return notOtp;
      const label = decodeURIComponent(u.pathname.replace(/^\//, '')), s = splitLabel(label, q.get('issuer') || '');
      const d = +q.get('digits') || 6, p = +q.get('period') || 30, a = String(q.get('algorithm') || 'SHA1').toUpperCase();
      return { list: [{ issuer: s.issuer, account: s.account, value: otpValue(secret, d >= 6 && d <= 8 ? d : 6, p >= 10 && p <= 300 ? p : 30, /^SHA(256|512)$/.test(a) ? a : 'SHA1', label) }], skipped: 0 };
    } catch (e) { return notOtp; }
  }
  const plain = t.toUpperCase().replace(/[\s=-]/g, '');
  if (plain.length >= 16 && b32decode(plain)) return { list: [{ issuer: '', account: '', value: plain }], skipped: 0 };
  return notOtp;
}

/* ----- куда положить ключи ----- */
const simp = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
const sameKey = (a, b) => { const x = parseTotp(a), y = parseTotp(b); return !!(x && y) && b64(x.key) === b64(y.key); };
/** Запись, к которой подходит ключ: та же служба (по названию или сайту), без своего ключа 2FA; при нескольких — с тем же логином. */
function otpTarget(o) {
  const iss = simp(o.issuer);
  if (!iss) return null;
  let c = state.logins.filter(x => x.type === 'login' && !x.totp && (simp(x.name) === iss || simp(x.name).indexOf(iss) === 0 || x.urls.some(u => simp(hostOf(u)).indexOf(iss) >= 0)));
  if (c.length > 1 && o.account) c = c.filter(x => x.user.toLowerCase() === o.account.toLowerCase());
  return c.length === 1 ? c[0] : null;
}
function importOtpList(r) {
  const have = state.logins.filter(x => x.totp);
  const fresh = r.list.filter(o => !have.some(x => sameKey(x.totp, o.value)));
  const dup = r.list.length - fresh.length;
  if (!fresh.length) { toast('Эти ключи 2FA уже есть в паролях'); return; }
  const plan = fresh.map(o => ({ o, x: otpTarget(o) }));
  const toOld = plan.filter(p => p.x), toNew = plan.filter(p => !p.x);
  const lines = ['Перенести ключи 2FA: ' + fresh.length];
  if (toOld.length) lines.push('— к существующим записям: ' + toOld.length + ' (' + toOld.map(p => p.x.name).slice(0, 5).join(', ') + (toOld.length > 5 ? '…' : '') + ')');
  if (toNew.length) lines.push('— новых записей: ' + toNew.length);
  if (dup) lines.push('Уже были: ' + dup);
  if (r.skipped) lines.push('Пропущено (коды со счётчиком): ' + r.skipped);
  if (!confirm(lines.join('\n') + '\n\nПродолжить?')) return;
  toOld.forEach(p => { p.x.totp = p.o.value; touch(p.x); });
  normalize({ logins: toNew.map(p => ({ id: uid(), type: 'login', name: p.o.issuer || p.o.account || 'Ключ 2FA', user: p.o.issuer ? p.o.account : '', totp: p.o.value })) }).logins
    .forEach(x => state.logins.push(touch(Object.assign(x, { created: todayStr(), changed: todayStr() }))));
  commit();
  toast('Ключей 2FA перенесено: ' + fresh.length);
}
/** Сканирование из меню паролей: один ключ — к подходящей записи или в новую, перенос из Google Authenticator — все сразу. */
function scanOtpAnywhere(into) {
  scanQr('QR-код 2FA', 'Сайт показывает QR-код, когда включаешь двухфакторную защиту. Подойдёт и QR-код «Перенос аккаунтов» из Google Authenticator.', text => {
    const r = otpFromText(text);
    if (r.error) { alert(r.error); return; }
    if (r.list.length > 1 || /^otpauth-migration:/i.test(text)) { importOtpList(r); return; }
    const o = r.list[0];
    const same = state.logins.find(x => x.totp && sameKey(x.totp, o.value));
    if (same) { toast('Этот ключ уже есть в записи «' + same.name + '»'); showLogin(same); return; }
    const x = into || otpTarget(o);
    if (x && (into || confirm('Добавить ключ 2FA к записи «' + x.name + '»?'))) { x.totp = o.value; touch(x); commit(); if (!into) showLogin(x); toast('Ключ 2FA добавлен'); return; }
    openLoginForm(null, { type: 'login', name: o.issuer || '', user: o.issuer ? o.account : '', totp: o.value });
  });
}
