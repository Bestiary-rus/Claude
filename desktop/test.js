// Проверка оболочки для ПК в Linux — тот же main.js, preload.js и safe.html, что внутри Windows-сборки.
//   sh build.sh  (или хотя бы: cp ../safe.html app/)  →  xvfb-run -a node test.js
const { _electron: electron } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), crypto = require('crypto');
const APP = path.join(__dirname, 'app');
const BIN = require(path.join(__dirname, 'node_modules', 'electron'));
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok  ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const AUTH = 'Basic ' + Buffer.from('ivan:secret').toString('base64');

// Облако WebDAV без CORS — как настоящий Яндекс Диск: запрос из окна браузера к нему не пройдёт
const store = {}, dirs = { '/': 1, '/dav': 1 }, log = [];
const dav = http.createServer((q, s) => {
  const p = decodeURIComponent(q.url).replace(/(.)\/+$/, '$1'), parent = p.replace(/\/[^/]*$/, '') || '/';
  log.push(q.method + ' ' + p + (q.headers.origin ? ' origin=' + q.headers.origin : ''));
  if (q.headers.authorization !== AUTH) { s.writeHead(401); return s.end(); }
  const chunks = [];
  q.on('data', c => chunks.push(c)); q.on('end', () => {
    const body = Buffer.concat(chunks);
    if (q.method === 'MKCOL') { if (dirs[p]) { s.writeHead(405); return s.end(); } if (!dirs[parent]) { s.writeHead(409); return s.end(); } dirs[p] = 1; s.writeHead(201); return s.end(); }
    if (q.method === 'GET' || q.method === 'HEAD') { const f = store[p]; if (!f) { s.writeHead(404); return s.end(); } s.writeHead(200, { ETag: f.etag }); return s.end(q.method === 'HEAD' ? undefined : f.body); }
    if (q.method === 'PUT') {
      if (!dirs[parent]) { s.writeHead(409); return s.end(); }
      const f = store[p], im = q.headers['if-match'];
      if (im && (!f || f.etag !== im)) { s.writeHead(412); return s.end(); }
      const etag = '"' + crypto.randomBytes(6).toString('hex') + '"';
      store[p] = { body, etag }; s.writeHead(f ? 204 : 201, { ETag: etag }); return s.end();
    }
    s.writeHead(405); s.end();
  });
}).listen(8791, '127.0.0.1');

async function launch(env) {
  const app = await electron.launch({ executablePath: BIN, args: ['--no-sandbox', APP], env: Object.assign({}, process.env, env) });
  const win = await app.firstWindow();
  win.on('pageerror', e => console.log('  ошибка на странице:', e.message));
  win.on('dialog', d => d.accept());
  await win.waitForLoadState('domcontentloaded');
  return { app, win };
}
// на ПК меню разделов всегда слева (#drawer), нижней панели нет
const nav = (p, id) => p.click('#drawer [data-go="' + id + '"]');
const MENU = { 'Облако': 'cloud', 'Настройки': 'settings', 'О приложении': 'about' };
const more = (p, t) => nav(p, MENU[t]);

(async () => {
  const D1 = fs.mkdtempSync(path.join(os.tmpdir(), 'warden-a-'));
  let { app, win } = await launch({ WARDEN_DATA: D1 });
  assert(await win.title() === 'Warden', 'окно открылось, заголовок «Warden»');
  assert(await app.evaluate(({ app }) => app.getPath('userData')) === D1, 'данные — в заданной папке');
  const api = await win.evaluate(() => ({ keys: Object.keys(window.DesktopBridge || {}).sort().join(','), node: typeof require + '/' + typeof process }));
  assert(api.keys === 'copy,http,openUrl,platform,screenShots,setAppIcon', 'на странице есть DesktopBridge: ' + api.keys);
  // живой значок: окно меняет значок, чужие имена — обычный значок
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; global.__icons = []; const o = w.setIcon.bind(w); w.setIcon = f => { global.__icons.push(String(f).split(/[\\/]/).pop()); o(f); }; });
  await win.evaluate(() => { DesktopBridge.setAppIcon('snow'); DesktopBridge.setAppIcon('cap'); DesktopBridge.setAppIcon('../evil'); DesktopBridge.setAppIcon(''); });
  await new Promise(r => setTimeout(r, 400));
  const icons = await app.evaluate(() => global.__icons.join(','));
  assert(icons === 'icon-snow.png,icon-cap.png,icon.png,icon.png', 'живой значок окна: ' + icons);
  assert(api.node === 'undefined/undefined', 'у страницы нет доступа к Node.js');
  await win.evaluate(() => { localStorage.setItem('my-safe-consent', '1'); location.reload(); });
  await win.waitForSelector('#view .head');

  // 0. полноценная версия для ПК: окно широкое, меню слева, без нижней панели
  const b0 = await app.evaluate(({ BrowserWindow, screen }) => ({ b: BrowserWindow.getAllWindows()[0].getBounds(), wa: screen.getPrimaryDisplay().workArea }));
  assert(b0.b.width >= Math.min(1000, b0.wa.width * 0.85), 'окно открывается широким: ' + b0.b.width + '×' + b0.b.height + ' (экран ' + b0.wa.width + '×' + b0.wa.height + ')');
  const lay = await win.evaluate(() => ({ drawer: document.querySelector('#drawer').getBoundingClientRect().width, nav: getComputedStyle(document.querySelector('#nav')).display,
    view: document.querySelector('#view').getBoundingClientRect().width }));
  assert(lay.drawer > 200 && lay.nav === 'none' && lay.view > 700, 'раскладка для ПК: меню слева, экран во всю ширину, без нижней панели ' + JSON.stringify(lay));

  // 0.1 QR-код 2FA на экране: Warden на миг прячется, снимает экран и находит код (снимок никуда не уходит)
  const qrUrl = await win.evaluate(() => { qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; const q = qrcode(0, 'M'); q.addData('otpauth://totp/Почта:me?secret=JBSWY3DPEHPK3PXP'); q.make(); return q.createDataURL(6, 24); });
  await app.evaluate(({ BrowserWindow }, u) => new Promise(ok => {
    global.__qrWin = new BrowserWindow({ x: 20, y: 20, width: 420, height: 420, show: true, frame: false });
    global.__qrWin.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;background:#fff"><img src="' + u + '">')).then(() => setTimeout(ok, 500));
  }), qrUrl);
  const found = await win.evaluate(async () => {
    const shots = await window.DesktopBridge.screenShots();
    for (const s of shots) {
      const i = new Image(); await new Promise(r => { i.onload = r; i.src = s; });
      const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(i, 0, 0);
      const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      if (r) return { n: shots.length, text: r.data };
    }
    return { n: shots.length, text: '' };
  });
  const shown = await app.evaluate(({ BrowserWindow }) => { global.__qrWin.destroy(); return BrowserWindow.getAllWindows().every(w => w.isVisible()); });
  assert(found.n >= 1 && found.text === 'otpauth://totp/Почта:me?secret=JBSWY3DPEHPK3PXP', 'снимок экрана: QR-код 2FA найден (экранов: ' + found.n + ')');
  assert(shown, 'после снимка окно Warden снова на месте');

  // 1. мост запросов: облако без CORS (как Яндекс Диск) отвечает, UTF-8 и заголовки целы
  // (для справки: Electron и сам не применяет CORS к страницам file:// — мост нужен, чтобы не зависеть от этой особенности
  //  и чтобы приложение знало, что облако доступно, — без него оно показывало ложное «Яндекс Диск — только на телефоне»)
  await app.evaluate(({ ipcMain }) => { global.__httpCalls = 0; ipcMain.on('warden:http', () => { global.__httpCalls++; }); });
  const viaBridge = await win.evaluate(a => new Promise(res => {
    const old = window.__http;
    window.__http = (id, st, h, b) => { window.__http = old; res({ id, st, etag: JSON.parse(h).etag || '' }); };
    window.DesktopBridge.http(7, 'PUT', 'http://127.0.0.1:8791/dav/x.txt', JSON.stringify({ Authorization: a, 'Content-Type': 'text/plain' }), 'привет, облако');
  }), AUTH);
  assert(viaBridge.id === 7 && viaBridge.st === 201 && viaBridge.etag, 'через мост PUT прошёл: 201 и ETag');
  const back = await win.evaluate(a => new Promise(res => {
    const old = window.__http;
    window.__http = (id, st, h, b) => { window.__http = old; res({ st, text: new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0))) }); };
    window.DesktopBridge.http(8, 'GET', 'http://127.0.0.1:8791/dav/x.txt', JSON.stringify({ Authorization: a }), null);
  }), AUTH);
  assert(back.st === 200 && back.text === 'привет, облако', 'через мост GET вернул тот же текст (UTF-8 цел)');
  const bad = await win.evaluate(() => new Promise(res => {
    const old = window.__http;
    window.__http = (id, st) => { window.__http = old; res(st); };
    window.DesktopBridge.http(9, 'GET', 'file:///etc/passwd', '{}', null);
  }));
  assert(bad === 0, 'мост не ходит по file:// — только http(s)');

  // 2. вся синхронизация через интерфейс: пароль, запись, облако WebDAV без CORS
  await nav(win, 'vault');
  await win.click('text=Поставить мастер-пароль');
  const pw = win.locator('.sheet input[type=password]');
  await pw.nth(0).fill('correct horse 42'); await pw.nth(1).fill('correct horse 42');
  await win.click('.sheet button.primary'); await win.waitForSelector('.sheet', { state: 'detached' });
  await win.click('#drawer .dadd');
  await win.fill('.sheet input[placeholder^="Например: Госуслуги"]', 'Почта');
  await win.fill('.sheet input[placeholder^="Логин, почта"]', 'ivan@example.com');
  await win.fill('.sheet input.mono[type=password]', 'S3cret-pass!');
  await win.click('.sheet button.primary:has-text("Сохранить")'); await win.waitForSelector('.sheet', { state: 'detached' });
  await more(win, 'Облако');
  await win.click('text=Подключить облако');
  await win.click('.sheet .seg button:has-text("Яндекс")');
  const ya = await win.evaluate(() => document.querySelector('.sheet').innerText);
  assert(/Пароль приложения/.test(ya) && !/не ответит/.test(ya), 'Яндекс Диск предлагается без ложного «только на телефоне»');
  await win.click('.sheet .seg button:has-text("WebDAV")');
  await win.fill('.sheet input[placeholder^="https://cloud"]', 'http://127.0.0.1:8791/dav');
  const ins = win.locator('.sheet label.f input');
  await ins.nth(1).fill('ivan'); await ins.nth(2).fill('secret');
  await win.click('.sheet button.primary');
  await win.waitForSelector('.sheet', { state: 'detached' });
  await more(win, 'Облако'); await win.click('text=Синхронизировать сейчас');
  await win.waitForSelector('text=Всё сохранено в облаке', { timeout: 20000 });
  const vault = Object.keys(store).find(k => /vault\.json$/.test(k));
  assert(vault, 'база ушла в облако без CORS: ' + vault);
  const raw = store[vault].body.toString();
  assert(!/S3cret-pass|ivan@example/.test(raw), 'в облаке только шифр — пароля и логина в открытом виде нет');
  const calls = await app.evaluate(() => global.__httpCalls);
  assert(calls >= 5, 'синхронизация шла через мост программы (' + calls + ' запросов)');
  assert(!log.some(l => /^OPTIONS/.test(l)), 'без предварительных CORS-запросов');

  // 3. буфер обмена: пароль стирается через заданное время, даже без фокуса
  await win.evaluate(() => window.DesktopBridge.copy('секрет-42', 1));
  assert(await app.evaluate(({ clipboard }) => clipboard.readText()) === 'секрет-42', 'пароль скопирован в буфер');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].blur());
  await sleep(1600);
  assert(await app.evaluate(({ clipboard }) => clipboard.readText()) === '', 'через 1 с буфер очищен (окно не в фокусе)');
  await win.evaluate(() => window.DesktopBridge.copy('обычный текст', 0));
  await sleep(1300);
  assert(await app.evaluate(({ clipboard }) => clipboard.readText()) === 'обычный текст', 'без таймера текст в буфере остаётся');
  await win.evaluate(() => window.DesktopBridge.copy('пароль-1', 30));
  await app.evaluate(({ clipboard }) => clipboard.writeText('другое, скопированное позже'));
  await win.evaluate(() => window.DesktopBridge.copy('пароль-2', 1));
  await app.evaluate(({ clipboard }) => clipboard.writeText('скопировал сам человек'));
  await sleep(1300);
  assert(await app.evaluate(({ clipboard }) => clipboard.readText()) === 'скопировал сам человек', 'чужое содержимое буфера не стирается');

  // 4. ссылки — только во внешний браузер и только http(s)
  await app.evaluate(({ shell }) => { global.__opened = []; shell.openExternal = u => { global.__opened.push(u); return Promise.resolve(); }; });
  await win.evaluate(() => { window.DesktopBridge.openUrl('https://example.com/a'); window.DesktopBridge.openUrl('file:///etc/passwd'); window.open('https://example.org/b', '_blank'); window.open('file:///etc/hosts'); });
  await sleep(500);
  const opened = await app.evaluate(() => global.__opened);
  assert(JSON.stringify(opened) === JSON.stringify(['https://example.com/a', 'https://example.org/b']), 'внешние ссылки открываются в браузере, file:// — нет: ' + JSON.stringify(opened));
  assert((await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) === 1, 'новых окон внутри программы не появилось');

  // 5. подписи для ПК
  await more(win, 'Настройки');
  const st = await win.textContent('#view');
  assert(/Вход по отпечатку работает в приложении на телефоне/.test(st) && !/нужен Android 9/.test(st), 'в настройках нет ложного «отпечатка» для ПК');
  await more(win, 'О приложении');
  assert(/приложение для Windows/.test(await win.textContent('#view')), '«О приложении»: приложение для Windows');

  // 6. вторая копия программы не запускается, а поднимает первую
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
  const second = spawn(BIN, ['--no-sandbox', APP], { env: Object.assign({}, process.env, { WARDEN_DATA: D1 }) });
  const code = await new Promise(r => { const t = setTimeout(() => r('висит'), 15000); second.on('exit', c => { clearTimeout(t); r(c); }); });
  assert(code === 0, 'вторая копия сразу закрылась (код ' + code + ')');
  await sleep(400);
  assert(await app.evaluate(({ BrowserWindow }) => !BrowserWindow.getAllWindows()[0].isMinimized()), 'окно первой копии развернулось');

  // 7. размер окна запоминается
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 120, y: 80, width: 520, height: 700 }));
  await sleep(300);
  await app.close();
  const wb = JSON.parse(fs.readFileSync(path.join(D1, 'window.json'), 'utf8'));
  assert(wb.width === 520 && wb.height === 700, 'размер окна сохранён: ' + wb.width + '×' + wb.height);
  ({ app, win } = await launch({ WARDEN_DATA: D1 }));
  const b2 = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds());
  assert(b2.width === 520 && b2.height === 700, 'при следующем запуске окно того же размера');
  // размер окна от прежней «телефонной» версии (без отметки v2) не берётся — окно сразу широкое
  await app.close();
  fs.writeFileSync(path.join(D1, 'window.json'), JSON.stringify({ x: 100, y: 60, width: 480, height: 900 }));
  ({ app, win } = await launch({ WARDEN_DATA: D1 }));
  const b3 = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBounds());
  assert(b3.width > 900, 'узкое окно от версии 1.8 не переносится: ' + b3.width + '×' + b3.height);
  await win.waitForSelector('#lock:not([hidden]), #lock input', { timeout: 8000 }).catch(() => {});
  const locked = await win.evaluate(() => !!document.querySelector('#lock') && !document.getElementById('lock').hidden);
  assert(locked, 'после перезапуска база закрыта мастер-паролем');
  await win.fill('#lock input[type=password]', 'correct horse 42'); await win.press('#lock input[type=password]', 'Enter');
  await nav(win, 'vault');
  assert(/Почта/.test(await win.textContent('#view')), 'после ввода пароля запись на месте');
  await app.close();

  // 8. переносной режим: portable.txt рядом с программой → данные в Warden-data рядом
  const exeDir = path.dirname(BIN), marker = path.join(exeDir, 'portable.txt'), pdata = path.join(exeDir, 'Warden-data');
  fs.writeFileSync(marker, 'portable');
  try {
    const env = Object.assign({}, process.env); delete env.WARDEN_DATA;
    ({ app, win } = await launch(env));
    assert(await app.evaluate(({ app }) => app.getPath('userData')) === pdata, 'переносной режим: данные рядом с программой, в Warden-data');
    await app.close();
  } finally { fs.rmSync(marker, { force: true }); fs.rmSync(pdata, { recursive: true, force: true }); }
  {
    const env = Object.assign({}, process.env); delete env.WARDEN_DATA;
    ({ app, win } = await launch(env));
    const ud = await app.evaluate(({ app }) => app.getPath('userData'));
    assert(/[\\/]Warden$/.test(ud) && !ud.startsWith(exeDir), 'обычный режим: данные в профиле пользователя (' + ud + ')');
    await app.close();
  }
  dav.close();
  console.log('ALL OK');
})().catch(e => { console.error(e); dav.close(); process.exit(1); });
