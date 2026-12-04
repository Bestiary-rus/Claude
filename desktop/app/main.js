// Warden для Windows: окно Electron вокруг safe.html и «оболочка» DesktopBridge (как AndroidBridge на телефоне):
// запросы в облако без ограничений браузера, буфер обмена с автоочисткой, ссылки во внешнем браузере.
const { app, BrowserWindow, Menu, shell, ipcMain, clipboard, net, screen, session, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');

// ---------- где хранить данные ----------
// Установленная версия — в профиле пользователя (%APPDATA%\Warden): переустановка и удаление программы их не трогают.
// Переносная версия — рядом с Warden.exe, в папке Warden-data (если рядом лежит portable.txt или такая папка уже есть).
function pickDataDir() {
  if (process.env.WARDEN_DATA) return process.env.WARDEN_DATA;          // для проверок
  const exeDir = path.dirname(app.getPath('exe'));
  const local = path.join(exeDir, 'Warden-data');
  if (fs.existsSync(path.join(exeDir, 'portable.txt')) || fs.existsSync(local)) {
    try {
      fs.mkdirSync(local, { recursive: true });
      fs.accessSync(local, fs.constants.W_OK);
      return local;
    } catch (e) { /* папка только для чтения (например, открыли прямо из архива) — берём профиль */ }
  }
  return null;
}
const dataDir = pickDataDir();
if (dataDir) app.setPath('userData', dataDir);
app.setAppUserModelId('ru.wandemin.warden');

// одна копия программы: вторая просто поднимает уже открытое окно (иначе две копии делили бы одну базу)
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); }
  });
  app.whenReady().then(start);
}

// ---------- окно: размер и положение запоминаются ----------
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
function loadBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(boundsFile(), 'utf8'));
    const ok = screen.getAllDisplays().some(d => {
      const a = d.workArea;
      return b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 80;
    });
    // v2 — с версии 1.9 приложение на ПК широкое; размер окна от прежней «телефонной» версии (480 пикселей) не берём
    return ok && b.v === 2 && b.width >= 360 && b.height >= 560 ? b : null;
  } catch (e) { return null; }
}
function saveBounds(win) {
  try {
    const b = Object.assign(win.isMaximized() ? Object.assign({}, win.getNormalBounds(), { maximized: true }) : win.getBounds(), { v: 2 });
    fs.writeFileSync(boundsFile(), JSON.stringify(b));
  } catch (e) { /* не страшно */ }
}

function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea;
  const saved = loadBounds();
  // полноценное окно для ПК: почти весь экран (на небольших мониторах — развернуть целиком)
  const w = Math.min(1480, Math.round(wa.width * 0.9)), h = Math.min(940, Math.round(wa.height * 0.9));
  const bounds = saved || { width: w, height: h, x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), maximized: wa.width <= 1366 };
  const win = new BrowserWindow({
    x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
    minWidth: 400, minHeight: 560,
    show: false,
    backgroundColor: '#0b0d12',
    autoHideMenuBar: true,
    title: 'Warden',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
    },
  });
  if (bounds.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', () => saveBounds(win));
  win.loadFile(path.join(__dirname, 'safe.html'));

  const wc = win.webContents;
  // полоса прокрутки — тонкая и полупрозрачная, под любую тему (белая системная слепила бы в тёмных темах)
  wc.on('dom-ready', () => wc.insertCSS('::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-track{background:transparent}' +
    '::-webkit-scrollbar-thumb{background:rgba(128,128,128,.38);border-radius:10px;border:2px solid transparent;background-clip:content-box}' +
    '::-webkit-scrollbar-thumb:hover{background-color:rgba(128,128,128,.6)}::-webkit-scrollbar-corner{background:transparent}').catch(() => {}));
  // ссылки на сайты — во внешнем браузере; никакой навигации внутри окна
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); }
  });
  wc.on('will-attach-webview', e => e.preventDefault());

  // меню по правой кнопке: вырезать / копировать / вставить
  wc.on('context-menu', (e, p) => {
    const t = [];
    if (p.isEditable) {
      t.push({ role: 'cut', label: 'Вырезать', enabled: p.editFlags.canCut },
        { role: 'copy', label: 'Копировать', enabled: p.editFlags.canCopy },
        { role: 'paste', label: 'Вставить', enabled: p.editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll', label: 'Выделить всё' });
    } else if (p.selectionText && p.selectionText.trim()) {
      t.push({ role: 'copy', label: 'Копировать' });
    }
    if (t.length) Menu.buildFromTemplate(t).popup({ window: win });
  });

  // масштаб: Ctrl + «+» / «−» / «0»
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || !(i.control || i.meta)) return;
    const z = wc.getZoomLevel();
    if (i.key === '=' || i.key === '+') { wc.setZoomLevel(Math.min(z + 0.5, 4)); e.preventDefault(); }
    else if (i.key === '-') { wc.setZoomLevel(Math.max(z - 0.5, -3)); e.preventDefault(); }
    else if (i.key === '0') { wc.setZoomLevel(0); e.preventDefault(); }
  });
  return win;
}

// ---------- DesktopBridge: обработчики ----------
// запросы в облако (WebDAV, Яндекс Диск, GitHub) — из основного процесса: ограничения браузера (CORS) им не мешают
ipcMain.on('warden:http', async (e, q) => {
  const id = Number(q && q.id) || 0;
  const reply = (status, headers, b64) => {
    if (e.sender.isDestroyed()) return;
    e.sender.executeJavaScript('window.__http && window.__http(' + id + ',' + (status | 0) + ',' + JSON.stringify(headers) + ',' + JSON.stringify(b64) + ')').catch(() => {});
  };
  const url = String(q && q.url || '');
  if (!/^https?:\/\//i.test(url)) return reply(0, '{}', '');
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 120000);
  try {
    let headers = {};
    try { headers = JSON.parse(q.headers || '{}'); } catch (err) { /* без заголовков */ }
    const r = await net.fetch(url, {
      method: String(q.method || 'GET').toUpperCase(),
      headers,
      body: q.body == null ? undefined : String(q.body),
      redirect: 'follow',
      signal: ac.signal,
    });
    const buf = Buffer.from(await r.arrayBuffer());
    const h = {};
    r.headers.forEach((v, k) => { h[k.toLowerCase()] = v; });
    reply(r.status, JSON.stringify(h), buf.toString('base64'));
  } catch (err) {
    reply(0, '{}', '');
  } finally { clearTimeout(timer); }
});

// буфер обмена: пароль стирается через заданное время, даже если окно свёрнуто или не в фокусе
let clipTimer = null, clipSecret = null;
function clearClipNow() {
  try { if (clipSecret !== null && clipboard.readText() === clipSecret) clipboard.clear(); } catch (e) { /* не страшно */ }
  clipSecret = null;
}
ipcMain.on('warden:icon', (e, name) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  const file = path.join(__dirname, /^(snow|cap)$/.test(name) ? 'icon-' + name + '.png' : 'icon.png');
  if (w && fs.existsSync(file)) w.setIcon(file);
});
ipcMain.on('warden:copy', (e, q) => {
  const text = String(q && q.text != null ? q.text : ''), n = Math.min(Math.max(Number(q && q.seconds) || 0, 0), 3600);
  clipboard.writeText(text);
  clearTimeout(clipTimer); clipTimer = null; clipSecret = null;
  if (n > 0) { clipSecret = text; clipTimer = setTimeout(clearClipNow, n * 1000); }
});

ipcMain.on('warden:open', (e, url) => {
  url = String(url || '');
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
});

// снимок экрана для поиска QR-кода 2FA: окно на миг прячется, чтобы не закрывать код; снимки не сохраняются и никуда не уходят
ipcMain.handle('warden:screens', async e => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const ds = screen.getAllDisplays();
  const width = Math.max(...ds.map(d => Math.round(d.size.width * d.scaleFactor)));
  const height = Math.max(...ds.map(d => Math.round(d.size.height * d.scaleFactor)));
  const hide = !!win && win.isVisible();
  if (hide) { win.hide(); await new Promise(r => setTimeout(r, 450)); }
  try {
    const src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height } });
    return src.map(s => s.thumbnail).filter(t => !t.isEmpty()).map(t => t.toDataURL());
  } catch (err) {
    return [];
  } finally {
    if (hide) { win.show(); win.focus(); }
  }
});

// ---------- запуск ----------
function start() {
  Menu.setApplicationMenu(null);
  const ses = session.defaultSession;
  // разрешаем только то, что нужно приложению
  // камера — только видео, для сканера QR-кодов 2FA
  ses.setPermissionRequestHandler((wc, perm, cb, d) => cb(['clipboard-sanitized-write', 'clipboard-read', 'fullscreen'].includes(perm)
    || (perm === 'media' && !!d && Array.isArray(d.mediaTypes) && d.mediaTypes.length > 0 && d.mediaTypes.every(t => t === 'video'))));
  // сохранение копий и вложений — через обычное окно «Сохранить как»
  ses.on('will-download', (e, item) => {
    item.setSaveDialogOptions({ title: 'Сохранить файл', buttonLabel: 'Сохранить', defaultPath: path.join(app.getPath('downloads'), item.getFilename()) });
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}

// закрываем программу — пароль не остаётся в буфере обмена
app.on('will-quit', () => { if (clipTimer) { clearTimeout(clipTimer); clearClipNow(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
