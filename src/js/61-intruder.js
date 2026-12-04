/* ---------- фото незваного гостя ----------
   После нескольких неверных паролей фронтальная камера тихо делает снимок того, кто пытается войти.
   База в этот момент закрыта, поэтому снимок шифруется открытым ключом (ECDH P-256 + AES-256-GCM):
   зашифровать может кто угодно, а расшифровать — только владелец после входа (закрытый ключ лежит под ключом базы).
   Настройка и снимки хранятся только на этом устройстве и в копию базы не попадают. */
const INTR_KEY = 'my-safe-intruder' + SFX, INTR_SHOTS = 'intruder-shots', INTR_MAX = 10;
const INTR_AFTER = { 1: 'после 1 неверного пароля', 2: 'после 2 неверных паролей', 3: 'после 3 неверных паролей', 5: 'после 5 неверных паролей' };
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
function intrCfg() { try { const c = JSON.parse(localStorage.getItem(INTR_KEY) || 'null'); return c && c.pub && c.priv ? c : null; } catch (e) { return null; } }
const camApi = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && subtle);
async function intrShots() { const v = await kv.get(INTR_SHOTS); return Array.isArray(v) ? v : []; }
/** Можно ли снимать молча: разрешение на камеру уже есть (иначе гость увидел бы запрос разрешения). */
async function camSilent() {
  if (onDesktop) return true;                                   // программа для ПК разрешает камеру сама
  if (bridge) { try { return !!(bridge.camAllowed && bridge.camAllowed()); } catch (e) { return false; } }
  try { return (await navigator.permissions.query({ name: 'camera' })).state === 'granted'; } catch (e) { return false; }
}
/** Кадр с камеры: JPEG до 480 px. facing — 'user' (фронтальная). */
async function camFrame(facing) {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing || 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    const v = el('video', { muted: true, playsInline: true, autoplay: true, style: 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none' });
    v.srcObject = stream; document.body.appendChild(v);
    try { await v.play(); } catch (e) { /* кадры всё равно идут */ }
    for (let i = 0; i < 40 && !v.videoWidth; i++) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => setTimeout(r, 600));                  // камера успевает подстроить яркость
    const vw = v.videoWidth || 640, vh = v.videoHeight || 480, w = Math.min(480, vw), h = Math.round(w * vh / vw);
    const c = el('canvas', { width: w, height: h });
    c.getContext('2d').drawImage(v, 0, 0, w, h);
    v.remove();
    return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.75));
  } finally { if (stream) stream.getTracks().forEach(t => t.stop()); }
}
let intrTaken = 0;
/** Вызывается экраном входа после каждого неверного пароля. n — номер неудачной попытки. */
async function intrFail(n) {
  const cfg = intrCfg();
  if (!cfg || n < (cfg.after || 3) || intrTaken >= 3 || !camApi()) return;
  intrTaken++;
  try {
    if (!(await camSilent())) return;
    const blob = await camFrame('user');
    if (!blob) return;
    const pub = await subtle.importKey('jwk', cfg.pub, ECDH, false, []);
    const eph = await subtle.generateKey(ECDH, true, ['deriveKey']);
    const key = await subtle.deriveKey({ name: 'ECDH', public: pub }, eph.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const e = await aesEnc(key, new Uint8Array(await blob.arrayBuffer()));
    const list = await intrShots();
    list.push({ id: uid(), t: Date.now(), n, epk: await subtle.exportKey('jwk', eph.publicKey), iv: b64(e.iv), ct: b64(e.ct) });
    await kv.put(INTR_SHOTS, list.slice(-INTR_MAX));
  } catch (e) { /* нет камеры или её занял кто-то другой — без снимка */ }
}
/** Включение: разрешение на камеру (пока владелец рядом) и пара ключей; закрытый ключ шифруется ключом базы. */
async function intrEnable(after) {
  if (!camApi()) { toast('Здесь нет доступа к камере'); return false; }
  try { await camFrame('user'); } catch (e) {
    toast(e && e.name === 'NotAllowedError' ? 'Нужно разрешить доступ к камере' : 'Не удалось включить фронтальную камеру'); return false;
  }
  const kp = await subtle.generateKey(ECDH, true, ['deriveKey']);
  const priv = await aesEnc(dek, utf8.encode(JSON.stringify(await subtle.exportKey('jwk', kp.privateKey))));
  try { localStorage.setItem(INTR_KEY, JSON.stringify({ pub: await subtle.exportKey('jwk', kp.publicKey), priv: { iv: b64(priv.iv), ct: b64(priv.ct) }, after })); }
  catch (e) { toast('Не удалось сохранить настройку'); return false; }
  return true;
}
async function intrDisable() {
  try { localStorage.removeItem(INTR_KEY); } catch (e) { /* не страшно */ }
  await kv.put(INTR_SHOTS, []);
}
/** Расшифровывает снимки (нужен открытый сейф). Возвращает [{ id, t, n, url }]. */
async function intrOpen() {
  const cfg = intrCfg(), list = await intrShots();
  if (!cfg || !dek || !list.length) return [];
  let priv;
  try { priv = await subtle.importKey('jwk', JSON.parse(utf8d.decode(await aesDec(dek, unb64(cfg.priv.iv), unb64(cfg.priv.ct)))), ECDH, false, ['deriveKey']); }
  catch (e) { return []; }
  const out = [];
  for (const s of list) {
    try {
      const epk = await subtle.importKey('jwk', s.epk, ECDH, false, []);
      const key = await subtle.deriveKey({ name: 'ECDH', public: epk }, priv, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      out.push({ id: s.id, t: s.t, n: s.n, url: URL.createObjectURL(new Blob([await aesDec(key, unb64(s.iv), unb64(s.ct))], { type: 'image/jpeg' })) });
    } catch (e) { /* повреждённый снимок пропускаем */ }
  }
  return out;
}
/** После входа: если были снимки — сказать об этом. */
async function intrNotify() {
  if (decoyMode || !intrCfg()) return;
  const n = (await intrShots()).length;
  if (!n) return;
  setTimeout(() => toast('📸 Кто-то вводил неверный пароль: ' + n + ' ' + plural(n, 'снимок', 'снимка', 'снимков') + ' в журнале входов'), 1800);
}

/** Блок в настройках безопасности. */
function intruderBlock() {
  const box = el('div', { style: 'border-top:1px solid var(--line);margin-top:12px;padding-top:12px' }, el('h2', { style: 'font-size:15px' }, '📸 Фото незваного гостя'));
  const cfg = intrCfg();
  box.appendChild(el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, 'Если кто-то несколько раз введёт неверный пароль, фронтальная камера тихо сфотографирует его. Снимок шифруется так, что посмотреть его можно только после входа вашим паролем.'));
  if (!camApi()) { box.appendChild(el('p', { class: 'warn', style: 'font-size:13px;margin:0' }, 'Здесь нет доступа к камере.')); return box; }
  let after = cfg ? cfg.after : 3;
  const sel = selectOf(Object.keys(INTR_AFTER).map(k => [k, 'Снимать ' + INTR_AFTER[k]]), String(after), v => {
    after = +v;
    const c = intrCfg();
    if (c) { c.after = after; try { localStorage.setItem(INTR_KEY, JSON.stringify(c)); } catch (e) { /* не страшно */ } toast('Сохранено'); }
  }, 'Когда снимать');
  box.appendChild(field('Когда снимать', sel));
  if (!cfg) box.appendChild(el('button', { class: 'primary', onclick: async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Проверяю камеру…';
    if (await intrEnable(after)) { toast('📸 Включено. Попробуйте: заблокируйте и введите неверный пароль'); render(); }
    else { b.disabled = false; b.textContent = '📸 Включить'; }
  } }, '📸 Включить'));
  else box.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap' },
    el('button', { onclick: () => go('journal') }, 'Посмотреть снимки'),
    el('button', { class: 'danger', onclick: async () => { if (!confirm('Выключить и удалить все снимки?')) return; await intrDisable(); render(); toast('Выключено'); } }, 'Выключить')));
  box.appendChild(el('p', { class: 'muted', style: 'font-size:12px;margin-bottom:0' }, 'Работает только на этом устройстве, снимки никуда не уходят и в копию базы не попадают; хранятся последние ' + INTR_MAX + '. На телефоне в момент снимка на секунду может загореться значок камеры.'));
  return box;
}
/** Карточка со снимками в журнале входов. */
function intruderCard(view) {
  if (decoyMode || !intrCfg()) return;
  const c = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('h2', null, '📸 Фото незваного гостя')));
  const grid = el('div', { class: 'intrgrid' }, el('p', { class: 'muted', style: 'margin:0' }, 'Расшифровываю…'));
  c.appendChild(grid);
  view.appendChild(c);
  intrOpen().then(list => {
    grid.textContent = '';
    if (!list.length) { grid.appendChild(el('p', { class: 'muted', style: 'margin:0' }, 'Снимков нет — никто не пытался подобрать пароль. Снимок делается ' + INTR_AFTER[intrCfg().after || 3] + '.')); return; }
    list.slice().reverse().forEach(s => {
      const d = new Date(s.t);
      grid.appendChild(el('figure', { class: 'intrshot' }, el('img', { src: s.url, alt: 'Снимок с фронтальной камеры', onclick: () => viewImage(s.url) }),
        el('figcaption', null, dayLabel(ymd(d)) + ', ' + logWhen(s.t), el('small', null, 'неверных паролей: ' + s.n)),
        el('button', { class: 'small ghost', 'aria-label': 'Удалить снимок', onclick: async () => {
          if (!confirm('Удалить этот снимок?')) return;
          await kv.put(INTR_SHOTS, (await intrShots()).filter(x => x.id !== s.id)); render();
        } }, '🗑')));
    });
    c.querySelector('.cardhead').appendChild(el('button', { class: 'small ghost', onclick: async () => {
      if (!confirm('Удалить все снимки?')) return; await kv.put(INTR_SHOTS, []); render();
    } }, 'Удалить все'));
  });
}
