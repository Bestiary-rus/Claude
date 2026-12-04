/* ---------- облако ----------
   База уходит в облако только зашифрованной (тем же ключом AES-256, что и на устройстве): владелец облака видит набор байтов.
   В облаке лежит файл vault.json и папка files с фото чеков. Изменения с разных устройств сливаются по записям. */

/* ----- запросы в сеть: в приложении на телефоне идут через оболочку (ей не мешают ограничения браузера) ----- */
const httpWait = {};
let httpSeq = 0;
window.__http = (id, status, headers, bodyB64) => {
  const w = httpWait[id];
  if (!w) return;
  delete httpWait[id];
  if (!status) { w.rej(new Error('net')); return; }
  let h = {};
  try { h = JSON.parse(headers || '{}'); } catch (e) { /* без заголовков */ }
  w.res({ status, headers: h, text: bodyB64 ? utf8d.decode(unb64(bodyB64)) : '' });
};
/** Возвращает { status, headers (имена строчными), text }. Ошибка сети — исключение. */
/** Запрос через телефон или браузер. По переадресации (3xx) идём сами — не больше трёх раз;
   на чужой сервер пароль не отдаём. */
async function http(method, url, headers, body, hops) {
  const r = await http1(method, url, headers, body);
  const loc = r.headers && r.headers.location;
  if (!loc || [301, 302, 303, 307, 308].indexOf(r.status) < 0 || (hops || 0) >= 3) return r;
  if (body != null && r.status !== 307 && r.status !== 308) return r; // запись переадресуем только с телом (307/308)
  let next;
  try { next = new URL(loc, url); } catch (e) { return r; }
  if (!/^https?:$/.test(next.protocol)) return r;
  const h = Object.assign({}, headers);
  if (next.host !== new URL(url).host) delete h.Authorization;
  return http(r.status === 303 ? 'GET' : method, next.href, h, r.status === 303 ? null : body, (hops || 0) + 1);
}
function http1(method, url, headers, body) {
  headers = headers || {};
  if (bridge && bridge.http) return new Promise((res, rej) => {
    const id = ++httpSeq;
    httpWait[id] = { res, rej };
    try { bridge.http(id, method, url, JSON.stringify(headers), body == null ? null : body); } catch (e) { delete httpWait[id]; rej(new Error('net')); }
  });
  return fetch(url, { method, headers, body: body == null ? undefined : body, cache: 'no-store', credentials: 'omit', redirect: 'follow' }).then(async r => {
    const h = {};
    r.headers.forEach((v, k) => { h[k.toLowerCase()] = v; });
    return { status: r.status, headers: h, text: await r.text() };
  }, () => { throw new Error('net'); });
}

/* ----- маленькое хранилище в IndexedDB: снимок базы на момент последней синхронизации ----- */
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
  clear() { return kv.run('readwrite', s => s.clear()); }
};

/* ----- слияние изменений с двух устройств -----
   base — база на момент последней синхронизации, mine — здесь, theirs — в облаке.
   Что изменено только с одной стороны — берётся оттуда. Если запись меняли и тут, и там — берётся более свежая. */
/** JSON с ключами по алфавиту: одинаковые записи дают одинаковую строку, в каком бы порядке ни шли поля. */
const J = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((r, n) => { r[n] = v[n]; return r; }, {}) : v);
const MERGE_LISTS = ['accounts', 'cats', 'tags', 'tx', 'plans', 'goals', 'debts', 'subs', 'cards', 'loyalty', 'loans', 'deposits', 'assets', 'splits', 'challenges', 'trash', 'logins', 'pwTrash', 'pwFolders', 'people', 'peopleTrash', 'events', 'docs', 'meds', 'medcards', 'courses', 'countdowns', 'log'];
function merge3(base, mine, theirs) {
  const out = clone(theirs);
  base = base || {};
  MERGE_LISTS.forEach(k => {
    const B = {}, M = {}, T = {}, list = [];
    (base[k] || []).forEach(x => { B[x.id] = J(x); });
    (mine[k] || []).forEach(x => { M[x.id] = x; });
    (theirs[k] || []).forEach(x => { T[x.id] = 1; });
    (theirs[k] || []).forEach(x => {
      const b = B[x.id], m = M[x.id];
      if (!m) { if (b && b === J(x)) return; list.push(x); return; } // удалено здесь, там не трогали — удаляем
      const jm = J(m), jt = J(x);
      if (jm === jt || jm === b) list.push(x);
      else if (jt === b) list.push(m);
      else list.push((x.upd || 0) > (m.upd || 0) ? x : m);
    });
    (mine[k] || []).forEach(x => {
      if (T[x.id]) return;
      if (!B[x.id] || B[x.id] !== J(x)) list.push(x); // добавлено здесь; либо там удалили, а здесь успели изменить — правка важнее
    });
    out[k] = list;
  });
  const bs = base.settings || {}, ms = mine.settings || {}, ts = theirs.settings || {};
  out.settings = clone(ts);
  Object.keys(ms).forEach(k => { if (k !== 'lock' && J(ms[k]) !== J(bs[k])) out.settings[k] = clone(ms[k]); });
  ['worthLog', 'ach'].forEach(k => { out[k] = Object.assign({}, theirs[k], mine[k]); });
  out.counters = {};
  Object.keys(Object.assign({}, theirs.counters, mine.counters)).forEach(k => { out.counters[k] = Math.max((theirs.counters || {})[k] || 0, (mine.counters || {})[k] || 0); });
  // корзины: запись, которую вернули или удалили на одном устройстве, не должна двоиться
  const liveTx = {}, livePw = {};
  out.tx.forEach(x => { liveTx[x.id] = 1; }); out.logins.forEach(x => { livePw[x.id] = 1; });
  out.trash = out.trash.filter(x => !liveTx[x.id]); out.pwTrash = out.pwTrash.filter(x => !livePw[x.id]);
  const livePp = {};
  out.people.forEach(x => { livePp[x.id] = 1; });
  out.peopleTrash = out.peopleTrash.filter(x => !livePp[x.id]);
  return out;
}

/* ----- облака ----- */
const b64utf = s => b64(utf8.encode(s));
const CLOUDS = {
  yandex: { name: 'Яндекс Диск', dav: 'https://webdav.yandex.ru' },
  webdav: { name: 'WebDAV', dav: '' },
  github: { name: 'GitHub', dav: null }
};
const cleanDir = d => String(d || '').split('/').map(s => s.trim()).filter(s => s && s !== '.' && s !== '..').join('/') || 'MoySeif';
/** Облако = три действия: прочитать файл, записать файл (с проверкой, что его никто не поменял), и всё. */
const NO_IFMATCH = {}; // облака, которые не понимают If-Match (до перезапуска)
const etagKey = t => String(t || '').replace(/^W\//, '').replace(/^"|"$/g, '');
/** Коротко, что сказал сервер: текст ошибки без разметки. */
function serverSays(r) {
  const t = String((r && r.text) || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > 140 ? t.slice(0, 140) + '…' : t;
}
function cloudOf(cfg) {
  const dir = cleanDir(cfg.dir);
  if (cfg.kind === 'github') {
    const api = (cfg.api || 'https://api.github.com') + '/repos/' + cfg.repo.split('/').map(encodeURIComponent).join('/') + '/contents/';
    const H = { Authorization: 'Bearer ' + cfg.token };
    const url = p => api + (dir + '/' + p).split('/').map(encodeURIComponent).join('/');
    const fail = r => { const e = new Error(r.status === 401 ? 'auth' : r.status === 403 ? 'denied' : r.status === 404 ? 'norepo' : 'http' + r.status); e.status = r.status; e.detail = 'HTTP ' + r.status; return e; };
    return {
      async get(p) {
        const r = await http('GET', url(p), Object.assign({ Accept: 'application/vnd.github+json' }, H));
        if (r.status === 404) {
          if (p !== 'vault.json') return null;
          const chk = await http('GET', api.replace(/\/contents\/$/, ''), Object.assign({ Accept: 'application/vnd.github+json' }, H)); // нет файла или нет доступа к репозиторию?
          if (chk.status !== 200) throw fail(chk);
          return null;
        }
        if (r.status !== 200) throw fail(r);
        const d = JSON.parse(r.text);
        if (d.content) return { text: utf8d.decode(unb64(d.content.replace(/\s/g, ''))), tag: d.sha };
        const raw = await http('GET', url(p), Object.assign({ Accept: 'application/vnd.github.raw+json' }, H)); // файл больше 1 МБ отдаётся отдельно
        if (raw.status !== 200) throw fail(raw);
        return { text: raw.text, tag: d.sha };
      },
      async put(p, text, tag) {
        const body = { message: 'sync', content: b64utf(text) };
        if (tag) body.sha = tag;
        const r = await http('PUT', url(p), Object.assign({ Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, H), JSON.stringify(body));
        if (r.status === 409 || r.status === 422) { const e = new Error('conflict'); e.conflict = true; throw e; }
        if (r.status !== 200 && r.status !== 201) throw fail(r);
        return { tag: JSON.parse(r.text).content.sha };
      }
    };
  }
  const root = String(cfg.url || '').replace(/\/+$/, ''), H = { Authorization: 'Basic ' + b64utf(cfg.user + ':' + cfg.pass), Accept: '*/*' };
  const url = p => root + '/' + (dir + (p ? '/' + p : '')).split('/').map(encodeURIComponent).join('/');
  const fail = (r, what) => { const e = new Error(r.status === 401 ? 'auth' : r.status === 403 ? 'denied' : r.status === 507 ? 'full' : 'http' + r.status); e.status = r.status; e.detail = what + (serverSays(r) ? ': ' + serverSays(r) : ''); return e; };
  const conflict = () => { const e = new Error('conflict'); e.conflict = true; return e; };
  const PF = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>';
  const propfind = u => http('PROPFIND', u, Object.assign({ Depth: '0', 'Content-Type': 'application/xml; charset=utf-8' }, H), PF);
  const found = st => st === 207 || st === 200;
  /** Яндекс Диск отвечает 400 на чтение файла из папки, которой ещё нет. Разбираемся, что это:
     пускает ли облако вообще (корень есть всегда) и есть ли сам файл. Если файл есть — не притворяемся, что облако пустое. */
  const missing = async (p, r) => {
    const top = await propfind(root + '/');
    if (top.status === 401 || top.status === 403) throw fail(top, 'PROPFIND /');
    if (!found(top.status)) throw fail(top, 'GET ' + p + ' — 400, PROPFIND / — ' + top.status);
    const sure = () => { const e = fail(r, 'GET ' + p); e.authOk = true; return e; }; // облако пустило — дело не в логине
    const f = await propfind(url(p));
    if (found(f.status)) throw sure();
    if (f.status === 404 || f.status === 409) return true;
    const d = await propfind(url('') + '/');
    if (found(d.status)) throw sure();
    return true;
  };
  const mkdirs = async () => { // создаём папки по цепочке (адрес папки — со слешем на конце); «уже есть» — не ошибка
    const parts = (dir + '/files').split('/');
    for (let i = 1; i <= parts.length; i++) {
      const at = root + '/' + parts.slice(0, i).map(encodeURIComponent).join('/');
      let r = await http('MKCOL', at + '/', H);
      if (r.status >= 400 && r.status !== 405 && r.status !== 401 && r.status !== 403) r = await http('MKCOL', at, H); // редкий сервер хочет без слеша
      if (r.status === 401 || r.status === 403) throw fail(r, 'MKCOL ' + parts.slice(0, i).join('/'));
    }
  };
  return {
    async get(p) {
      const r = await http('GET', url(p), H);
      if (r.status === 404 || r.status === 409) return null;
      if (r.status === 400 && await missing(p, r)) return null;
      if (r.status !== 200) throw fail(r, 'GET ' + p);
      return { text: r.text, tag: r.headers.etag || '' };
    },
    async put(p, text, tag) {
      const plain = Object.assign({ 'Content-Type': 'application/octet-stream' }, H), h = Object.assign({}, plain);
      const cond = !!tag && !/^W\//.test(tag);
      if (cond) h['If-Match'] = /^".*"$/.test(tag) ? tag : '"' + tag + '"';
      const send = () => http('PUT', url(p), cond && !NO_IFMATCH[root] ? h : plain, text);
      if (cond && NO_IFMATCH[root]) { const g = await http('HEAD', url(p), H); if (g.status === 200 && g.headers.etag && etagKey(g.headers.etag) !== etagKey(tag)) throw conflict(); }
      let r = await send();
      if (cond && !NO_IFMATCH[root] && (r.status === 400 || r.status === 501)) {
        // облако не понимает «записать, только если файл не меняли» (так бывает у Яндекс Диска): сверяем сами и пишем без условия
        NO_IFMATCH[root] = 1;
        const g = await http('HEAD', url(p), H);
        if (g.status === 200 && g.headers.etag && etagKey(g.headers.etag) !== etagKey(tag)) throw conflict();
        r = await send();
      }
      if (r.status === 404 || r.status === 409 || r.status === 400) { await mkdirs(); r = await send(); } // нет папки (Яндекс отвечает и 400)
      if (r.status === 412) throw conflict();
      if (r.status < 200 || r.status > 204) throw fail(r, 'PUT ' + p);
      let etag = r.headers.etag || '';
      if (!etag && p === 'vault.json') { const g = await http('HEAD', url(p), H); etag = (g.status === 200 && g.headers.etag) || ''; }
      return { tag: etag };
    }
  };
}
function syncErrorText(e) {
  const m = (e && e.message) || '';
  if (m === 'net') return bridge ? 'Нет связи с облаком — проверьте интернет' : 'Нет связи с облаком. Если интернет есть — этот сервер не принимает запросы из браузера: подключите его в приложении на телефоне или выберите GitHub';
  if (m === 'auth') return 'Облако не приняло логин или пароль (токен)';
  if (m === 'denied') return 'Облако отказало в доступе — проверьте права токена или пароля приложения';
  if (m === 'norepo') return 'Репозиторий не найден или у токена нет к нему доступа';
  if (m === 'full') return 'В облаке закончилось место';
  if (m === 'key') return 'В облаке лежит база с другим мастер-паролем. Отключите облако и подключите заново';
  if (m === 'bad') return 'Файл в облаке повреждён или это не база «Моего сейфа»';
  if (m === 'busy') return 'Не удалось записать: облако всё время меняется. Попробуйте ещё раз';
  return 'Облако ответило ошибкой' + (/^http\d+$/.test(m) ? ' ' + m.slice(4) : '') + (e && e.detail && /^http\d+$/.test(m) ? ' (' + e.detail + ')' : '');
}

/* ----- состояние синхронизации на этом устройстве ----- */
let syncCfg = null;   // настройки подключения; на диске лежат зашифрованными
let syncMeta = { rev: '', tag: '', dirty: false, last: '', err: '', files: [] };
let syncBusy = false, syncTimer = 0, syncSeq = 0, syncApplying = false, syncLive = false;
function syncStore() {
  try {
    const r = JSON.parse(localStorage.getItem(aSync()) || 'null');
    return r && typeof r === 'object' ? r : null;
  } catch (e) { return null; }
}
function syncSaveMeta() {
  const r = syncStore();
  if (!r) return;
  r.meta = syncMeta;
  try { localStorage.setItem(aSync(), JSON.stringify(r)); } catch (e) { /* не страшно */ }
}
async function syncSaveCfg(cfg) {
  const e = await aesEnc(dek, utf8.encode(JSON.stringify(cfg)));
  syncCfg = cfg;
  localStorage.setItem(aSync(), JSON.stringify({ cfg: { iv: b64(e.iv), ct: b64(e.ct) }, meta: syncMeta }));
}
/** Вызывается после входа: читает настройки облака и запускает первую синхронизацию. */
async function syncInit() {
  syncLive = true;
  const r = syncStore();
  if (!r || !r.cfg || !dek) return;
  try {
    syncCfg = JSON.parse(utf8d.decode(await aesDec(dek, unb64(r.cfg.iv), unb64(r.cfg.ct))));
    syncMeta = Object.assign(syncMeta, r.meta || {});
    if (!Array.isArray(syncMeta.files)) syncMeta.files = [];
    await mirrorInit();
    render();
    syncSoon(800);
  } catch (e) { syncCfg = null; }
}
/** База изменилась — запомним и вскоре отправим в облако. */
function syncTouch() {
  if (syncApplying || !syncLive) return;
  syncSeq++;
  if (!syncCfg) return;
  if (!syncMeta.dirty) { syncMeta.dirty = true; syncSaveMeta(); }
  syncSoon(4000);
}
function syncSoon(ms) {
  if (!syncCfg) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncNow(); }, ms);
}
window.addEventListener('online', () => syncSoon(500));
const syncIcon = () => syncBusy ? '🔄' : syncMeta.err ? '⚠️' : '☁️';
function syncLabel() {
  if (!syncCfg) return 'Не подключено — данные только на этом устройстве';
  if (syncBusy) return 'Синхронизация…';
  if (syncMeta.err) return syncMeta.err;
  return CLOUDS[syncCfg.kind].name + (syncMeta.last ? ' · ' + syncWhen(syncMeta.last) : '');
}
function syncWhen(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return dayLabel(ymd(d)).toLowerCase() + ' в ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
const syncPlain = () => { const d = clone(state); delete d.settings.lock; return d; };
const usedReceipts = usedFiles;
const headOf = r => ({ salt: r.salt, iter: r.iter, wrapIv: r.wrapIv, wrapped: r.wrapped });
const validRemote = r => !!(r && r.app === 'my-safe' && r.salt && r.wrapped && r.iv && r.ct && r.rev);
async function decryptRemote(r, key) {
  try { return JSON.parse(utf8d.decode(await aesDec(key, unb64(r.iv), unb64(r.ct)))); } catch (e) { throw new Error('key'); }
}
/** Как люди вводят вход в облако: «ivan@yandex.ru» или «ivan», пароль с пробелом при вставке, первая буква заглавная.
   Перебираем разумные варианты (не больше четырёх) и оставляем тот, что подошёл. */
const YA_DOMAIN = /@(yandex\.(ru|com|by|kz|ua|uz|com\.tr|com\.am|com\.ge|az|co\.il|ee|lt|lv|md|tj|tm|fr)|ya\.ru|narod\.ru)$/i;
function loginVariants(cfg) {
  if (cfg.kind === 'github') return [cfg];
  const out = [], seen = {}, add = (user, pass) => { const k = user + '\n' + pass; if (user && pass && !seen[k]) { seen[k] = 1; out.push(Object.assign({}, cfg, { user, pass })); } };
  if (cfg.kind === 'yandex') {
    const login = String(cfg.user || '').trim().toLowerCase(), base = login.replace(YA_DOMAIN, ''), pass = String(cfg.pass || '').replace(/\s+/g, '');
    const users = login.indexOf('@') < 0 ? [login, login + '@yandex.ru'] : [base, login];
    users.forEach(u => add(u, pass));
    if (pass !== pass.toLowerCase()) users.forEach(u => add(u, pass.toLowerCase())); // пароли приложений Яндекса — строчные буквы
  } else {
    add(String(cfg.user || '').trim(), String(cfg.pass || ''));
    add(String(cfg.user || '').trim(), String(cfg.pass || '').trim());
  }
  return out;
}
/** Проверка входа при подключении: возвращает подошедшие настройки, облако и то, что в нём лежит. */
async function cloudLogin(cfg, allowBad) {
  let auth = null, other = null;
  const tried = []; // что пробовали и что ответило облако — показываем в подсказке
  for (const c of loginVariants(cfg).slice(0, 4)) {
    const cloud = cloudOf(c);
    try { return { cfg: c, cloud, remote: await readRemote(cloud) }; }
    catch (e) {
      if (e.message === 'bad' && allowBad) return { cfg: c, cloud, remote: { bad: true } };
      if (c.user) tried.push(c.user + (c.pass !== loginVariants(cfg)[0].pass ? ' (пароль строчными)' : '') + ': ' + (e.status || e.message) + (e.detail ? ' — ' + e.detail : ''));
      e.tried = tried;
      if (e.message === 'auth') auth = auth || e;
      else if (e.message === 'http400' && cfg.kind !== 'github' && !e.authOk) other = other || e; // Яндекс на «не тот» логин может ответить 400
      else throw e;
    }
  }
  throw auth || other || new Error('auth');
}
/** Подробная подсказка, когда облако не пустило: прямо в форме, а не в исчезающем сообщении. */
function cloudErrorBox(e, kind) {
  const box = cloudErrorBody(e, kind);
  const small = t => el('div', { class: 'muted', style: 'font-size:12px;margin-top:6px;overflow-wrap:anywhere' }, t);
  if (e && e.tried && e.tried.length > 1) box.firstChild.appendChild(el('div', null, small('Что проверили:'), e.tried.map(t => small('• ' + t))));
  else if (e && e.status) box.firstChild.appendChild(small('Ответ облака: ' + e.status + (e.detail && !/^HTTP /.test(e.detail) ? ' — ' + e.detail : '')));
  return box;
}
function cloudErrorBody(e, kind) {
  const m = (e && e.message) || '', li = t => el('li', null, t);
  if (m === 'auth' && kind === 'yandex') return el('div', { class: 'banner bad cloudErr' }, el('div', null,
    el('b', null, 'Яндекс не принял логин или пароль приложения'),
    el('ul', { style: 'margin:6px 0 0;padding-left:18px' },
      li('Нужен пароль приложения с типом «Файлы (WebDAV)» — не основной пароль и не пароль для почты.'),
      li('Пароль — 16 латинских букв. Нажмите 👁 и сверьте, что он вставился целиком.'),
      li('Логин можно писать и с @yandex.ru, и без — приложение проверит оба.'),
      li('Пароль создан только что? Яндекс иногда включает его не сразу — попробуйте ещё раз немного позже.'),
      li('Не помогло — удалите пароль «Warden» в Яндекс ID и создайте новый: Яндекс показывает его только один раз.'),
      li('Проверка без приложения: на компьютере в Проводнике — «Подключить сетевой диск», адрес https://webdav.yandex.ru, те же логин и пароль. Не пускает и там — Яндекс не принимает этот пароль.'),
      li('Включён VPN — попробуйте подключиться без него.'))));
  if (m === 'auth' && kind === 'webdav') return el('div', { class: 'banner bad cloudErr' }, el('div', null,
    el('b', null, 'Облако не приняло логин или пароль'),
    el('ul', { style: 'margin:6px 0 0;padding-left:18px' },
      li('Во многих облаках (Nextcloud, Облако Mail.ru) нужен отдельный пароль приложения, а не основной.'),
      li('Проверьте адрес: у Nextcloud он заканчивается на /remote.php/dav/files/ваш-логин.'))));
  return el('div', { class: 'banner bad cloudErr' }, el('div', null, el('b', null, syncErrorText(e))));
}

async function readRemote(cloud) {
  const g = await cloud.get('vault.json');
  if (!g) return null;
  let r = null;
  try { r = JSON.parse(g.text); } catch (e) { /* ниже */ }
  if (!validRemote(r)) throw new Error('bad');
  r.tag = g.tag;
  return r;
}
async function setBase(data) {
  const e = await aesEnc(dek, utf8.encode(JSON.stringify(data)));
  await kv.put('base', { iv: e.iv, ct: e.ct });
}
async function getBase() {
  const v = await kv.get('base');
  if (!v || !v.iv) return null;
  try { return JSON.parse(utf8d.decode(await aesDec(dek, v.iv, v.ct))); } catch (e) { return null; }
}
/** Заменяет базу на устройстве присланной из облака (или результатом слияния). */
function syncApply(data, head) {
  syncApplying = true;
  try {
    const lock = state.settings.lock, next = normalize(data);
    next.settings.lock = lock;
    state = next;
    if (head && head.wrapped !== encHead.wrapped) encHead = head; // на другом устройстве сменили мастер-пароль
    save();
    applyTheme();
    iceSync();
    if (!screens[navStack[navStack.length - 1]]) navStack = ['home'];
    render();
  } finally { syncApplying = false; }
}
async function pushFiles(cloud, known) {
  const have = {};
  known.forEach(id => { have[id] = 1; });
  const putOnce = async (name, text) => { try { await cloud.put(name, text); } catch (e) { if (!e.conflict) throw e; } };
  for (const id of usedReceipts(state)) {
    if (have[id]) continue;
    const head = await files.get(id);
    if (!head) continue;
    try {
      if (head.v === 2) { // крупное вложение: каждый кусок — отдельный файл, плюс «шапка»
        for (let i = 0; i < head.n; i++) {
          const c = await files.get(id + '#' + i);
          if (!c || !c.iv) throw new Error('chunk');
          await putOnce('files/' + id + '.' + i + '.json', JSON.stringify({ iv: b64(c.iv), ct: b64(c.ct) }));
        }
        await putOnce('files/' + id + '.json', JSON.stringify({ v: 2, n: head.n, mime: head.mime }));
      } else if (head.iv) await putOnce('files/' + id + '.json', JSON.stringify({ iv: b64(head.iv), ct: b64(head.ct) }));
      else continue; // без пароля в облако не кладём
    } catch (e) { if (e.message === 'net') throw e; continue; }
    have[id] = 1;
  }
  return Object.keys(have);
}
async function pullFiles(cloud, remoteFiles) {
  const local = {}, remote = {};
  (await files.keys()).forEach(k => { local[String(k).replace(/#\d+$/, '')] = 1; });
  remoteFiles.forEach(id => { remote[id] = 1; });
  for (const id of usedReceipts(state)) {
    if (local[id] || !remote[id]) continue;
    try {
      const g = await cloud.get('files/' + id + '.json');
      if (!g) continue;
      const d = JSON.parse(g.text);
      if (d.v === 2) {
        let ok = true;
        for (let i = 0; i < d.n && ok; i++) {
          const c = await cloud.get('files/' + id + '.' + i + '.json');
          if (!c) { ok = false; break; }
          const cd = JSON.parse(c.text), iv = unb64(cd.iv), ct = unb64(cd.ct);
          try { await aesDec(dek, iv, ct); } catch (e) { ok = false; break; } // наш ли ключ
          await files.put(id + '#' + i, { iv, ct });
        }
        if (ok) await files.put(id, { v: 2, n: d.n, mime: d.mime });
        else for (let i = 0; i < d.n; i++) await files.del(id + '#' + i);
      } else if (d.iv) {
        const iv = unb64(d.iv), ct = unb64(d.ct);
        if (DATA_RE.test(utf8d.decode(await aesDec(dek, iv, ct)))) await files.put(id, { iv, ct });
      }
    } catch (e) { if (e.message === 'net') throw e; }
  }
}
/** Одна попытка синхронизации. true — всё сошлось; false — данные успели измениться, надо повторить. */
async function syncRound(cloud, st) {
  const seq = syncSeq, mine = syncPlain();
  const remote = await readRemote(cloud);
  let merged = false;
  if (remote && remote.rev !== syncMeta.rev) {
    const theirs = await decryptRemote(remote, dek);
    const next = syncMeta.dirty ? merge3(await getBase(), mine, theirs) : theirs;
    if (seq !== syncSeq || sheets.length) return false; // пока качали, человек что-то менял или открыл форму — не подменяем данные под руками
    syncApply(next, headOf(remote));
    merged = syncMeta.dirty;
    syncMeta.rev = remote.rev; syncMeta.tag = remote.tag; syncMeta.files = remote.files || [];
    await setBase(theirs);
    syncSaveMeta();
    await pullFiles(cloud, syncMeta.files);
    cleanReceipts();
  }
  if (!remote || syncMeta.dirty || merged) {
    if (seq !== syncSeq) return false;
    const data = syncPlain(), known = await pushFiles(cloud, remote ? (remote.files || []) : []);
    const e = await aesEnc(dek, utf8.encode(JSON.stringify(data))), rev = randomHex(8), seen = remote ? remote.rev : '';
    // некоторые облака не умеют «записать, только если файл не меняли»: если отказ повторяется, а файл тот же — пишем без условия
    const tag = !remote || (st.rev === seen && st.n >= 2) ? '' : remote.tag;
    const used = {};
    usedReceipts(state).forEach(id => { used[id] = 1; });
    const body = Object.assign({ app: 'my-safe', v: 1, rev, at: new Date().toISOString(), files: known.filter(id => used[id]) }, encHead, { iv: b64(e.iv), ct: b64(e.ct) });
    let r;
    try { r = await cloud.put('vault.json', JSON.stringify(body), tag); }
    catch (e2) { if (e2.conflict) { if (st.rev === seen) st.n++; else { st.rev = seen; st.n = 1; } } throw e2; }
    syncMeta.rev = rev; syncMeta.tag = r.tag; syncMeta.files = body.files;
    await setBase(data);
    syncMeta.dirty = seq !== syncSeq;
    syncSaveMeta();
  }
  return true;
}
async function syncNow(manual) {
  if (!syncCfg || !dek || locked) return;
  if (syncBusy) return;
  if (sheets.length && !manual) { syncSoon(5000); return; }
  syncBusy = true; refreshSyncUi();
  let err = '';
  try {
    await saveChain;
    const cloud = cloudOf(syncCfg);
    let ok = false;
    const st = { rev: null, n: 0 };
    for (let i = 0; i < 5 && !ok; i++) {
      try { ok = await syncRound(cloud, st); } catch (e) { if (!e.conflict) throw e; }
    }
    if (!ok && !sheets.length) throw new Error('busy');
    syncMeta.last = new Date().toISOString();
    bump('syncs');
    if (ok) await mirrorPush(manual);
  } catch (e) { err = syncErrorText(e); }
  syncBusy = false;
  const changed = err !== syncMeta.err;
  syncMeta.err = err; syncSaveMeta();
  refreshSyncUi();
  if (manual) toast(err || (mirrorCfg && mirrorMeta.err ? 'Синхронизировано, но запасная копия не сохранилась: ' + mirrorMeta.err : 'Синхронизировано' + (mirrorCfg ? ' — и в запасное облако' : '')));
  else if (err && changed) toast('☁️ ' + err);
  if (!err && syncMeta.dirty) syncSoon(3000);
}
/** Обновляет значок и экран облака, не трогая остальное (чтобы не сбивать ввод). */
function refreshSyncUi() {
  const name = navStack[navStack.length - 1];
  if (!locked && !sheets.length && (name === 'cloud' || name === 'home' || name === 'menu')) render();
}
async function syncDisconnect() {
  clearTimeout(syncTimer);
  mirrorDrop();
  syncCfg = null;
  syncMeta = { rev: '', tag: '', dirty: false, last: '', err: '', files: [] };
  try { localStorage.removeItem(aSync()); } catch (e) { /* не страшно */ }
  await kv.clear();
}

/* ----- запасное облако: та же зашифрованная база — сразу во второе облако ----- */
let mirrorCfg = null, mirrorMeta = { rev: '', last: '', err: '', files: [] }, mirrorBusy = false;
const aMirror = () => aSync() + '-m';
function mirrorStore() {
  try { const r = JSON.parse(localStorage.getItem(aMirror()) || 'null'); return r && typeof r === 'object' ? r : null; } catch (e) { return null; }
}
function mirrorSaveMeta() {
  const r = mirrorStore();
  if (!r) return;
  r.meta = mirrorMeta;
  try { localStorage.setItem(aMirror(), JSON.stringify(r)); } catch (e) { /* не страшно */ }
}
async function mirrorSaveCfg(cfg) {
  const e = await aesEnc(dek, utf8.encode(JSON.stringify(cfg)));
  mirrorCfg = cfg;
  localStorage.setItem(aMirror(), JSON.stringify({ cfg: { iv: b64(e.iv), ct: b64(e.ct) }, meta: mirrorMeta }));
}
async function mirrorInit() {
  const r = mirrorStore();
  if (!r || !r.cfg || !dek) return;
  try {
    mirrorCfg = JSON.parse(utf8d.decode(await aesDec(dek, unb64(r.cfg.iv), unb64(r.cfg.ct))));
    mirrorMeta = Object.assign({ rev: '', last: '', err: '', files: [] }, r.meta || {});
    if (!Array.isArray(mirrorMeta.files)) mirrorMeta.files = [];
  } catch (e) { mirrorCfg = null; }
}
function mirrorDrop() {
  mirrorCfg = null;
  mirrorMeta = { rev: '', last: '', err: '', files: [] };
  try { localStorage.removeItem(aMirror()); } catch (e) { /* не страшно */ }
}
/** Кладёт во второе облако то же, что сейчас лежит в основном (после удачной синхронизации). Ошибки не прерывают основную синхронизацию. */
async function mirrorPush(manual) {
  if (!mirrorCfg || !syncCfg || !dek || mirrorBusy) return;
  const base = await getBase();
  if (!base || !syncMeta.rev) return;
  if (!manual && mirrorMeta.rev === syncMeta.rev && !mirrorMeta.err) return; // копия уже свежая
  mirrorBusy = true;
  let err = '';
  try {
    const cloud = cloudOf(mirrorCfg), rev = syncMeta.rev;
    const known = await pushFiles(cloud, mirrorMeta.files), used = {};
    usedReceipts(base).forEach(id => { used[id] = 1; });
    const e = await aesEnc(dek, utf8.encode(JSON.stringify(base)));
    const body = JSON.stringify(Object.assign({ app: 'my-safe', v: 1, rev, at: new Date().toISOString(), files: known.filter(id => used[id]) }, encHead, { iv: b64(e.iv), ct: b64(e.ct) }));
    for (let i = 0; ; i++) { // запасная копия только пишется: что там лежало — заменяем
      const g = await cloud.get('vault.json');
      try { await cloud.put('vault.json', body, g ? g.tag : ''); break; } catch (e2) { if (!e2.conflict || i >= 2) throw e2; }
    }
    mirrorMeta.rev = rev; mirrorMeta.files = known; mirrorMeta.last = new Date().toISOString();
  } catch (e) { err = syncErrorText(e); }
  mirrorBusy = false;
  const changed = err !== mirrorMeta.err;
  mirrorMeta.err = err; mirrorSaveMeta();
  if (err && changed && !manual) toast('🪞 Запасная копия: ' + err);
}
/** Поменять облака местами: запасное становится основным. */
async function mirrorSwap() {
  if (!mirrorCfg || !syncCfg) return;
  if (!confirm('Сделать «' + cloudWhere(mirrorCfg) + '» основным облаком, а «' + cloudWhere(syncCfg) + '» — запасным?')) return;
  const a = syncCfg, b = mirrorCfg;
  clearTimeout(syncTimer);
  syncMeta = { rev: '', tag: '', dirty: true, last: '', err: '', files: [] };
  await kv.clear();
  await syncSaveCfg(b);
  mirrorMeta = { rev: '', last: '', err: '', files: [] };
  await mirrorSaveCfg(a);
  render(); syncNow(true);
}
const cloudWhere = c => CLOUDS[c.kind].name + ' · ' + (c.kind === 'github' ? c.repo + ' / ' + c.dir : (c.kind === 'yandex' ? c.user + ' / ' : hostOf(c.url) + ' / ') + c.dir);
const sameCloud = (a, b) => !!(a && b) && a.kind === b.kind && cleanDir(a.dir) === cleanDir(b.dir) && (a.kind === 'github' ? a.repo.toLowerCase() === b.repo.toLowerCase() : a.url.replace(/\/+$/, '') === b.url.replace(/\/+$/, '') && (a.kind === 'yandex' ? yaUser(a.user) === yaUser(b.user) : a.user === b.user));
const yaUser = u => String(u || '').trim().toLowerCase().replace(YA_DOMAIN, '');

/* ----- подключение ----- */
/** Берёт базу из облака вместо локальной: ключ и мастер-пароль тоже становятся облачными. */
async function adoptRemote(cfg, cloud, remote, password) {
  const raw = await unwrapDek(password, remote); // неверный пароль — исключение
  const key = await importDek(raw), data = await decryptRemote(remote, key);
  await saveChain;
  await files.clear(); await kv.clear();
  mirrorDrop();
  clearDraft();
  try { if (bridge && bridge.bioClear) bridge.bioClear(); } catch (e) { /* нет оболочки */ }
  dek = key; dekRaw = raw; encHead = headOf(remote);
  syncApplying = true;
  try {
    state = normalize(data);
    state.settings.lock = { enabled: true, enc: true, bio: false, salt: '', hash: '' };
    save(); await saveChain;
  } finally { syncApplying = false; }
  localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY);
  syncMeta = { rev: remote.rev, tag: remote.tag, dirty: false, last: new Date().toISOString(), err: '', files: remote.files || [] };
  await syncSaveCfg(cfg);
  await setBase(syncPlain());
  addLog('adopt'); save();
  applyTheme(); applySecure(); navStack = ['home']; render();
  try { await pullFiles(cloud, syncMeta.files); } catch (e) { /* докачаются при следующей синхронизации */ }
}
function openCloudForm(mirror) {
  mirror = mirror === true; // кнопка передаёт сюда событие клика
  const f = { kind: mirror && syncCfg && syncCfg.kind === 'yandex' ? 'github' : 'yandex', url: '', user: '', pass: '', repo: '', token: '', dir: mirror && syncCfg ? syncCfg.dir : 'MoySeif' + (PID ? '-' + PID : '') };
  openSheet(mirror ? 'Запасное облако' : 'Подключить облако', (body, close) => {
    const inp = (k, o) => el('input', Object.assign({ value: f[k], autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: false, oninput: e => { f[k] = e.target.value; if (errBox.firstChild) errBox.textContent = ''; } }, o));
    const secret = (k, o) => { const i = inp(k, Object.assign({ type: 'password' }, o)); return el('div', { class: 'row' }, el('div', { class: 'grow' }, i),
      el('button', { type: 'button', 'aria-label': 'Показать пароль', title: 'Показать или скрыть', onclick: e => { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; e.currentTarget.classList.toggle('on', on); } }, '👁')); };
    const part = el('div'), btn = el('button', { class: 'primary', style: 'width:100%' }, 'Подключить'), errBox = el('div');
    const showErr = e2 => { errBox.textContent = ''; errBox.appendChild(cloudErrorBox(e2, f.kind)); errBox.scrollIntoView({ block: 'nearest' }); };
    const help = (...lines) => el('ol', { class: 'muted', style: 'font-size:13px;padding-left:18px;margin:0 0 12px' }, lines.map(l => el('li', null, l)));
    const draw = () => {
      part.textContent = '';
      if (f.kind === 'yandex') part.appendChild(el('div', null,
        help('Откройте id.yandex.ru → «Безопасность» → «Пароли приложений».', 'Создайте пароль типа «Файлы (WebDAV)».', 'Введите сюда логин Яндекса и этот пароль приложения (не основной пароль от аккаунта).'),
        field('Логин Яндекса', inp('user', { placeholder: 'ivanov или ivanov@yandex.ru', inputMode: 'email' })), field('Пароль приложения', secret('pass', { placeholder: '16 латинских букв' })),
        bridge ? null : el('p', { class: 'warn', style: 'font-size:13px;margin-top:0' }, 'Яндекс Диск подключается из приложения на телефоне. В браузере на компьютере он не ответит — для него выберите GitHub.')));
      else if (f.kind === 'webdav') part.appendChild(el('div', null,
        el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, 'Подойдёт любое облако с WebDAV: Nextcloud, Облако Mail.ru, Koofr, свой сервер или NAS. Адрес и пароль приложения смотрите в настройках облака.'),
        field('Адрес WebDAV', inp('url', { placeholder: 'https://cloud.example.com/remote.php/dav/files/ivan', inputMode: 'url' })),
        field('Логин', inp('user')), field('Пароль', secret('pass'))));
      else part.appendChild(el('div', null,
        help('Создайте на github.com приватный (Private) репозиторий, например my-safe, и поставьте галочку «Add a README».', 'Settings → Developer settings → Fine-grained tokens → Generate new token.', 'Repository access: только этот репозиторий. Permissions → Contents: Read and write.', 'Скопируйте токен сюда.'),
        field('Репозиторий', inp('repo', { placeholder: 'логин/my-safe' })), field('Токен', secret('token', { placeholder: 'github_pat_…' }))));
      part.appendChild(field('Папка в облаке', inp('dir', { maxLength: 80 })));
    };
    let busy = false;
    body.appendChild(el('form', { autocomplete: 'off', onsubmit: async e => {
      e.preventDefault();
      if (busy) return;
      const cfg = { kind: f.kind, dir: cleanDir(f.dir) };
      if (f.kind === 'github') {
        cfg.repo = f.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$|\/+$/g, ''); cfg.token = f.token.trim();
        if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) { toast('Репозиторий — в виде логин/название'); return; }
        if (!cfg.token) { toast('Вставьте токен'); return; }
      } else {
        cfg.url = f.kind === 'yandex' ? CLOUDS.yandex.dav : f.url.trim(); cfg.user = f.user.trim(); cfg.pass = f.pass;
        if (!/^https?:\/\/[^\s/]+/i.test(cfg.url)) { toast('Адрес должен начинаться с https://'); return; }
        if (/^http:/i.test(cfg.url) && !confirm('Адрес без https: логин и пароль от облака пойдут по сети открыто (сама база всё равно зашифрована). Продолжить?')) return;
        if (!cfg.user || !cfg.pass) { toast('Введите логин и пароль'); return; }
      }
      errBox.textContent = '';
      if (mirror) { connectMirror(cfg, close, v => { busy = v; btn.textContent = v ? 'Проверяю…' : 'Подключить'; }, showErr); return; }
      busy = true; btn.textContent = 'Проверяю…';
      try {
        const got = await cloudLogin(cfg), cloud = got.cloud, remote = got.remote;
        Object.assign(cfg, got.cfg);
        if (!remote) {
          if (!dek) { toast('В облаке пока пусто. Сначала поставьте мастер-пароль на этом устройстве'); busy = false; btn.textContent = 'Подключить'; return; }
          syncMeta = { rev: '', tag: '', dirty: true, last: '', err: '', files: [] };
          await syncSaveCfg(cfg);
          addLog('cloud'); save();
          close(); render(); syncNow(true);
          return;
        }
        let same = false;
        if (dek) { try { await decryptRemote(remote, dek); same = true; } catch (e2) { /* другой ключ */ } }
        close();
        if (same) { // это наша же база (например, облако подключают заново) — просто сливаем
          syncMeta = { rev: '', tag: '', dirty: true, last: '', err: '', files: [] };
          await kv.clear();
          await syncSaveCfg(cfg);
          addLog('cloud'); save();
          render(); syncNow(true);
        } else askAdopt(cfg, cloud, remote);
      } catch (e2) { busy = false; btn.textContent = 'Подключить'; showErr(e2); }
    } },
    mirror ? el('p', { class: 'muted', style: 'margin-top:0' }, 'Вторая копия сейфа в другом облаке. Лучше выбрать облако другой компании: если одно пропадёт или заблокирует аккаунт, база останется во втором.') : null,
    seg(Object.keys(CLOUDS).map(k => ({ value: k, label: CLOUDS[k].name })), f.kind, v => { f.kind = v; errBox.textContent = ''; draw(); }), part, errBox,
    el('p', { class: 'muted', style: 'font-size:13px;margin-top:0' }, '🔐 В облако попадает только зашифрованный файл. Логин и пароль от облака хранятся на этом устройстве, тоже зашифрованными.'), btn));
    draw();
  });
}
/** Подключить запасное облако: проверяем доступ и что не затрём чужую базу. */
async function connectMirror(cfg, close, setBusy, showErr) {
  if (sameCloud(cfg, syncCfg)) { toast('Это то же облако и папка, что и основное. Выберите другое облако или другую папку'); return; }
  setBusy(true);
  try {
    const got = await cloudLogin(cfg, true), cloud = got.cloud;
    Object.assign(cfg, got.cfg);
    let remote = got.remote, same = false;
    if (remote && !remote.bad) { try { await decryptRemote(remote, dek); same = true; } catch (e2) { /* чужая база */ } }
    if (remote && !same && !confirm('В этой папке облака уже лежит другой файл базы. Заменить его копией этого сейфа? Чтобы ничего не трогать — укажите другую папку.')) { setBusy(false); return; }
    mirrorMeta = { rev: '', last: '', err: '', files: same ? remote.files || [] : [] };
    await mirrorSaveCfg(cfg);
    addLog('cloud'); save();
    close(); render();
    await mirrorPush(true);
    render();
    toast(mirrorMeta.err ? '🪞 ' + mirrorMeta.err : '🪞 Запасная копия сохранена: ' + CLOUDS[cfg.kind].name);
  } catch (e2) { setBusy(false); if (showErr) showErr(e2); else toast(syncErrorText(e2)); }
}
/** В облаке уже лежит база с другим ключом: спрашиваем, что с ней делать. */
function askAdopt(cfg, cloud, remote) {
  openSheet('В облаке уже есть база', (body, close) => {
    const pw = el('input', { type: 'password', autocomplete: 'off' }), btn = el('button', { class: 'primary', style: 'width:100%' }, 'Загрузить из облака');
    const local = state.tx.length + state.logins.length + state.cards.length;
    let busy = false;
    body.appendChild(el('form', { onsubmit: async e => {
      e.preventDefault();
      if (busy) return;
      if (local && !confirm('Данные на этом устройстве (операций: ' + state.tx.length + ', паролей: ' + state.logins.length + ') будут заменены базой из облака. Продолжить?')) return;
      busy = true; btn.textContent = 'Расшифровываю…';
      try { await adoptRemote(cfg, cloud, remote, pw.value); close(); toast('Готово: база загружена из облака'); }
      catch (e2) { busy = false; btn.textContent = 'Загрузить из облака'; toast(e2.message === 'key' ? syncErrorText(e2) : 'Мастер-пароль не подошёл'); }
    } },
    el('p', { class: 'muted', style: 'margin-top:0' }, 'Сохранена ' + syncWhen(remote.at) + '. Введите мастер-пароль, которым она зашифрована, — на этом устройстве он станет паролем для входа.'),
    field('Мастер-пароль от базы в облаке', pw), btn));
    if (dek) body.appendChild(el('button', { class: 'danger', style: 'width:100%;margin-top:10px', onclick: async () => {
      if (!confirm('База в облаке будет ЗАМЕНЕНА данными этого устройства. На других устройствах после этого придётся подключить облако заново. Продолжить?')) return;
      close();
      try {
        syncMeta = { rev: remote.rev, tag: remote.tag, dirty: true, last: '', err: '', files: [] };
        await kv.clear(); await setBase(syncPlain());
        await syncSaveCfg(cfg);
        render(); syncNow(true);
      } catch (e2) { toast(syncErrorText(e2)); }
    } }, 'Нет, записать в облако это устройство'));
    setTimeout(() => pw.focus(), 50);
  });
}
screens.cloud = view => {
  view.appendChild(header('Облако'));
  if (!subtle) { view.appendChild(el('div', { class: 'card' }, el('p', { class: 'exp', style: 'margin:0' }, 'В этом браузере шифрование недоступно, поэтому облако не подключить.'))); return; }
  if (!syncCfg) {
    view.appendChild(el('div', { class: 'card' }, el('h2', null, '☁️ Синхронизация между устройствами'),
      el('p', { class: 'muted', style: 'margin-top:0' }, 'Бюджет и пароли будут сами сохраняться в ваше облако и появляться на всех ваших устройствах. В облако уходит только зашифрованный файл — прочитать его без мастер-пароля не сможет никто, включая владельца облака.'),
      dek ? el('button', { class: 'primary', onclick: openCloudForm }, 'Подключить облако')
        : el('div', { class: 'row', style: 'flex-wrap:wrap' }, el('button', { class: 'primary', onclick: openPasswordForm }, '🔐 Сначала поставить мастер-пароль'),
          el('button', { onclick: openCloudForm }, 'У меня уже есть база в облаке'))));
    view.appendChild(el('p', { class: 'muted', style: 'font-size:13px' }, 'Подходят Яндекс Диск, любое облако с WebDAV (Nextcloud, Mail.ru, свой сервер) и приватный репозиторий GitHub. Своего сервера у приложения нет — данные лежат только у вас.'));
    return;
  }
  view.appendChild(el('div', { class: 'card' + (syncMeta.err ? '' : ' hero') }, el('div', { class: 'l' }, cloudWhere(syncCfg)),
    el('div', { class: 'big', style: 'font-size:22px' }, syncBusy ? '🔄 Синхронизация…' : syncMeta.err ? '⚠️ Не синхронизировано' : syncMeta.dirty ? '⏳ Есть неотправленные изменения' : '✅ Всё сохранено в облаке'),
    syncMeta.err ? el('p', { class: 'exp', style: 'margin-bottom:0' }, syncMeta.err) : el('div', { class: 'l', style: 'margin-top:6px' }, syncMeta.last ? 'Последняя синхронизация: ' + syncWhen(syncMeta.last) : 'Ещё не синхронизировалось')));
  view.appendChild(el('div', { class: 'row', style: 'flex-wrap:wrap;margin-bottom:12px' },
    el('button', { class: 'primary', disabled: syncBusy, onclick: () => syncNow(true) }, '🔄 Синхронизировать сейчас'),
    el('button', { class: 'danger', onclick: async () => {
      if (!confirm('Отключить облако на этом устройстве? Данные останутся и здесь, и в облаке, но перестанут обновляться.' + (mirrorCfg ? ' Запасная копия тоже перестанет обновляться.' : ''))) return;
      await syncDisconnect(); render(); toast('Облако отключено');
    } }, 'Отключить')));
  view.appendChild(mirrorCard());
  view.appendChild(el('div', { class: 'card' }, el('h2', null, 'Как это работает'),
    el('div', { class: 'dline' }, el('span', null, '🔁'), el('div', null, 'Изменения отправляются сами через несколько секунд и при каждом входе. Без интернета всё работает как обычно — отправится позже.')),
    el('div', { class: 'dline' }, el('span', null, '📱'), el('div', null, 'На другом устройстве откройте меню ☰ → «Облако», подключите то же облако и введите ваш мастер-пароль — база загрузится.')),
    el('div', { class: 'dline' }, el('span', null, '🤝'), el('div', null, 'Если меняли на двух устройствах сразу — изменения сливаются по записям. Когда одну и ту же запись изменили в двух местах, остаётся одна правка (у паролей — более свежая).')),
    el('div', { class: 'dline' }, el('span', null, '🔐'), el('div', null, 'Файл в облаке зашифрован AES-256 вашим мастер-паролем. Забудете пароль — расшифровать базу не сможет никто.'))));
};
/** Карточка запасного облака на экране «Облако». */
function mirrorCard() {
  if (!mirrorCfg) return el('div', { class: 'card mirror' }, el('h2', null, '🪞 Запасная копия'),
    el('p', { class: 'muted', style: 'margin-top:0' }, 'Сейф будет сохраняться сразу в два облака — например, в Яндекс Диск и GitHub. Если одно облако пропадёт или заблокирует аккаунт, база останется во втором.'),
    el('button', { onclick: () => openCloudForm(true) }, '＋ Подключить второе облако'));
  const st = mirrorBusy ? '🔄 Сохраняю копию…' : mirrorMeta.err ? '⚠️ ' + mirrorMeta.err : mirrorMeta.last ? '✅ Копия от ' + syncWhen(mirrorMeta.last) + (mirrorMeta.rev === syncMeta.rev ? '' : ' — обновится после синхронизации') : '⏳ Копия ещё не сохранена';
  return el('div', { class: 'card mirror' }, el('h2', null, '🪞 Запасная копия'),
    el('div', { class: 'muted', style: 'font-size:13px' }, cloudWhere(mirrorCfg)),
    el('p', { class: mirrorMeta.err ? 'exp' : '', style: 'margin:8px 0 10px' }, st),
    el('div', { class: 'row', style: 'flex-wrap:wrap' },
      el('button', { disabled: mirrorBusy || syncBusy, onclick: async () => { await mirrorPush(true); render(); toast(mirrorMeta.err ? '🪞 ' + mirrorMeta.err : '🪞 Запасная копия обновлена'); } }, '🔄 Обновить копию'),
      el('button', { onclick: mirrorSwap }, '⇄ Сделать основным'),
      el('button', { class: 'ghost', onclick: () => { if (confirm('Отключить запасное облако? Файл в нём останется, но перестанет обновляться.')) { mirrorDrop(); render(); toast('Запасное облако отключено'); } } }, 'Отключить')),
    el('p', { class: 'muted', style: 'font-size:12px;margin:10px 0 0' }, 'Копия обновляется сама после каждой синхронизации. Если основное облако недоступно — на новом устройстве подключите запасное как обычное облако: база загрузится из него тем же мастер-паролем.'));
}
