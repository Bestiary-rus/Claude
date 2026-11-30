/* ---------- шифрование базы ----------
   Данные шифруются случайным ключом (AES-256-GCM). Сам ключ хранится только в зашифрованном виде:
   его закрывает ключ, полученный из пароля (PBKDF2-SHA256). Без пароля базу не прочитать. */
const subtle = (window.crypto && window.crypto.subtle) || null;
const PBKDF2_ITER = 250000;
const utf8 = new TextEncoder(), utf8d = new TextDecoder();
let dek = null, dekRaw = null, encHead = null;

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
  /** Открывает базу паролем. */
  async unlock(password) {
    const rec = vaultRecord();
    await vault.open(await unwrapDek(password, rec), rec);
  },
  /** Открывает базу готовым ключом (его отдаёт телефон после отпечатка). */
  async open(raw, rec) {
    rec = rec || vaultRecord();
    const key = await importDek(raw);
    const next = normalize(JSON.parse(utf8d.decode(await aesDec(key, unb64(rec.iv), unb64(rec.ct)))));
    next.settings.lock = { enabled: true, enc: true, bio: !!next.settings.lock.bio, salt: '', hash: '' };
    state = next; dek = key; dekRaw = raw;
    encHead = { salt: rec.salt, iter: rec.iter, wrapIv: rec.wrapIv, wrapped: rec.wrapped };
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
