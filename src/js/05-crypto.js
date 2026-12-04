/* ---------- шифрование базы ----------
   Данные шифруются случайным ключом (AES-256-GCM). Сам ключ хранится только в зашифрованном виде:
   его закрывает ключ, полученный из пароля (PBKDF2-SHA256). Без пароля базу не прочитать. */
const subtle = (window.crypto && window.crypto.subtle) || null;
const PBKDF2_ITER = 250000;
const utf8 = new TextEncoder(), utf8d = new TextDecoder();
let dek = null, dekRaw = null, encHead = null;
/* Скрытый сейф: в одной записи два «слота». Слот 1 — настоящий сейф, слот 2 — сейф-обманка
   (или случайный шум, если обманка не настроена). Какой пароль ввели — тот сейф и откроется.
   У обманки своё хранилище вложений, черновик и облако — отдельным именем, чтобы ничего не перепуталось. */
let decoyMode = false;
const DECOY = '~d';
const aDb = () => decoyMode ? DB_NAME + DECOY : DB_NAME;
const aDraft = () => decoyMode ? DRAFT_KEY + DECOY : DRAFT_KEY;
const aSync = () => decoyMode ? SYNC_KEY + DECOY : SYNC_KEY;
const aKv = () => decoyMode ? KV_NAME + DECOY : KV_NAME;
const slot1 = r => ({ salt: r.salt, iter: r.iter, wrapIv: r.wrapIv, wrapped: r.wrapped, iv: r.iv, ct: r.ct });
const slot2 = r => r && r.salt2 ? { salt: r.salt2, iter: r.iter2, wrapIv: r.wrapIv2, wrapped: r.wrapped2, iv: r.iv2, ct: r.ct2 } : null;
/** Случайный «слот 2», неотличимый от настоящей обманки: по нему никакой пароль не откроется. */
function noiseSlot2() {
  return { salt2: b64(rnd(16)), iter2: PBKDF2_ITER, wrapIv2: b64(rnd(12)), wrapped2: b64(rnd(48)), iv2: b64(rnd(12)), ct2: b64(rnd(160 + (rnd(1)[0] & 127))) };
}
const hasDecoySlot = () => { const r = vaultRecord(); return !!(r && r.salt2); };

function b64(bytes) {
  const b = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s) {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
async function kekFrom(password, salt, iter) {
  const base = await subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function aesEnc(key, bytes) {
  const iv = rnd(12);
  return { iv, ct: new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) };
}
async function aesDec(key, iv, ct) { return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)); }
const importDek = raw => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
/** Достаёт ключ данных из «шапки» паролем. Неверный пароль — исключение. */
async function unwrapDek(password, head) {
  const iter = Math.min(5000000, Math.max(1000, +head.iter || PBKDF2_ITER));
  return aesDec(await kekFrom(password, unb64(head.salt), iter), unb64(head.wrapIv), unb64(head.wrapped));
}
async function wrapDek(password, raw) {
  const salt = rnd(16), w = await aesEnc(await kekFrom(password, salt, PBKDF2_ITER), raw);
  return { salt: b64(salt), iter: PBKDF2_ITER, wrapIv: b64(w.iv), wrapped: b64(w.ct) };
}
const persistDraft = () => { if (draftCache) saveDraft(draftCache); else clearDraft(); };

const vault = {
  /** Открывает сейф паролем: сперва настоящий, потом — обманку. Неверный пароль для обоих — исключение. */
  async unlock(password) {
    const rec = vaultRecord();
    let raw, decoy = false;
    try { raw = await unwrapDek(password, slot1(rec)); }
    catch (e) {
      const s2 = slot2(rec);
      if (!s2) throw e;
      raw = await unwrapDek(password, s2); // шум не откроется — бросит, как неверный пароль
      decoy = true;
    }
    await vault.open(raw, rec, decoy);
  },
  /** Открывает сейф готовым ключом (его отдаёт телефон после отпечатка) — всегда настоящий. */
  async open(raw, rec, decoy) {
    rec = rec || vaultRecord();
    decoyMode = !!decoy;
    const sl = decoyMode ? slot2(rec) : slot1(rec);
    const key = await importDek(raw);
    const next = normalize(JSON.parse(utf8d.decode(await aesDec(key, unb64(sl.iv), unb64(sl.ct)))));
    next.settings.lock = { enabled: true, enc: true, bio: !!next.settings.lock.bio, salt: '', hash: '' };
    state = next; dek = key; dekRaw = raw;
    encHead = { salt: sl.salt, iter: sl.iter, wrapIv: sl.wrapIv, wrapped: sl.wrapped };
    await files.open(aDb());
  },
  /** Включает шифрование: шифрует базу, чеки и черновик, открытую копию стирает. */
  async enable(password) {
    const raw = rnd(32), head = await wrapDek(password, raw), key = await importDek(raw);
    const plain = {};
    for (const k of await files.keys()) { const v = await files.get(k); if (typeof v === 'string') plain[k] = v; }
    dek = key; dekRaw = raw; encHead = head;
    state.settings.lock = { enabled: true, enc: true, bio: false, salt: '', hash: '' };
    save(); await saveChain;
    if (!vaultRecord()) { // не получилось записать — откатываемся, открытые данные не трогаем
      dek = dekRaw = encHead = null;
      state.settings.lock = { enabled: false, enc: false, bio: false, salt: '', hash: '' };
      throw new Error('store');
    }
    for (const k of Object.keys(plain)) await rput(k, plain[k]);
    localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY);
    persistDraft();
  },
  async check(password) { try { await unwrapDek(password, encHead); return true; } catch (e) { return false; } },
  async changePassword(password) {
    encHead = await wrapDek(password, dekRaw);
    save(); await saveChain;
  },
  /** Настраивает сейф-обманку: отдельный ключ и данные кладутся во «слот 2». Вызывается из настоящего сейфа. */
  async setupDecoy(password, seed) {
    const rec = vaultRecord();
    try { await unwrapDek(password, slot1(rec)); throw new Error('same'); } // совпал с настоящим — нельзя
    catch (e) { if (e.message === 'same') throw e; }
    const raw2 = rnd(32), head2 = await wrapDek(password, raw2), key2 = await importDek(raw2);
    const en = await aesEnc(key2, utf8.encode(JSON.stringify(seed)));
    const r = vaultRecord();
    Object.assign(r, { salt2: head2.salt, iter2: head2.iter, wrapIv2: head2.wrapIv, wrapped2: head2.wrapped, iv2: b64(en.iv), ct2: b64(en.ct) });
    localStorage.setItem(ENC_KEY, JSON.stringify(r));
  },
  /** Убирает обманку: во «слот 2» снова случайный шум, её хранилища стираются. */
  async removeDecoy() {
    const r = vaultRecord();
    Object.assign(r, noiseSlot2());
    localStorage.setItem(ENC_KEY, JSON.stringify(r));
    [DRAFT_KEY + DECOY, SYNC_KEY + DECOY, SYNC_KEY + DECOY + '-m'].forEach(k => localStorage.removeItem(k));
    try { indexedDB.deleteDatabase(DB_NAME + DECOY); indexedDB.deleteDatabase(KV_NAME + DECOY); } catch (e) { /* не страшно */ }
  },
  /** Выключает шифрование. Данные карт при этом удаляются — без шифрования они не хранятся. */
  async disable() {
    const plain = {};
    for (const k of await files.keys()) { const v = await rget(k); if (v) plain[k] = v; }
    await saveChain;
    dek = dekRaw = encHead = null;
    state.cards = []; state.logins = []; state.pwTrash = []; state.pwFolders = [];
    state.settings.lock = { enabled: false, enc: false, bio: false, salt: '', hash: '' };
    save();
    localStorage.removeItem(ENC_KEY);
    for (const k of Object.keys(plain)) await files.put(k, plain[k]);
    persistDraft();
  }
};
