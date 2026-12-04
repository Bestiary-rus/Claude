// Проверка оболочки для ПК в Linux — тот же main.js, preload.js и safe.html, что внутри Windows-сборки.
//   sh build.sh  (или хотя бы: cp ../safe.html app/)  →  xvfb-run -a node test.js
const { _electron: electron } = require('playwright');
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http'), crypto = require('crypto');
const APP = path.join(__dirname, 'app');
const BIN = require(path.join(__dirname, 'node_modules', 'electron'));
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok  ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// «Интернет» для проверки: локальный сервер считает каждый запрос — программа не должна прислать ни одного
const hits = [];
const srv = http.createServer((q, s) => { hits.push(q.method + ' ' + q.url); s.writeHead(200, { 'Content-Type': 'text/plain' }); s.end('ok'); }).listen(8791, '127.0.0.1');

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
const MENU = { 'Копия базы': 'backup', 'Настройки': 'settings', 'О приложении': 'about' };
const more = (p, t) => nav(p, MENU[t]);

(async () => {
  const D1 = fs.mkdtempSync(path.join(os.tmpdir(), 'warden-a-'));
  let { app, win } = await launch({ WARDEN_DATA: D1 });
  assert(await win.title() === 'Warden', 'окно открылось, заголовок «Warden»');
  assert(await app.evaluate(({ app }) => app.getPath('userData')) === D1, 'данные — в заданной папке');
  const api = await win.evaluate(() => ({ keys: Object.keys(window.DesktopBridge || {}).sort().join(','), node: typeof require + '/' + typeof process }));
  assert(api.keys === 'copy,openUrl,platform,saveBegin,saveChunk,saveEnd,screenShots,setAppIcon', 'на странице есть DesktopBridge, без запросов в сеть: ' + api.keys);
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

  // 1. без интернета: страница не может выйти в сеть (CSP), а программа отменяет любые запросы (даже из окна без CSP),
  //    кроме картинок значков сайтов с favicon.yandex.net
  await app.evaluate(({ session }) => { global.__sent = []; session.defaultSession.webRequest.onSendHeaders(d => global.__sent.push(d.resourceType + ' ' + d.url)); });
  const fromPage = await win.evaluate(async () => {
    const f = await fetch('http://127.0.0.1:8791/page-fetch').then(() => 'ok', () => 'blocked');
    const img = await new Promise(res => { const i = new Image(); i.onload = () => res('ok'); i.onerror = () => res('blocked'); i.src = 'http://127.0.0.1:8791/page-img.png'; });
    return f + ',' + img;
  });
  assert(fromPage === 'blocked,blocked', 'страница не выходит в сеть: ' + fromPage);
  const fromMain = await app.evaluate(async ({ BrowserWindow }) => {
    const w = new BrowserWindow({ show: false });
    try { await w.loadURL('http://127.0.0.1:8791/window'); return 'loaded'; } catch (e) { return String(e.message || e).includes('BLOCKED') ? 'blocked' : String(e.message || e); } finally { w.destroy(); }
  });
  assert(fromMain === 'blocked', 'программа отменяет запросы в сеть на уровне Electron: ' + fromMain);
  assert(!hits.length, 'на «сервер» не пришло ни одного запроса: ' + hits.join(' '));
  await win.evaluate(() => new Promise(res => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = 'https://favicon.yandex.net/favicon/v2/vk.com?size=32'; }));
  const favMain = await app.evaluate(async ({ BrowserWindow }) => {
    const w = new BrowserWindow({ show: false });
    try { await w.loadURL('https://favicon.yandex.net/favicon/v2/vk.com?size=32'); return 'loaded'; } catch (e) { return String(e.message || e).includes('BLOCKED') ? 'blocked' : String(e.message || e); } finally { w.destroy(); }
  });
  const sent = await app.evaluate(() => global.__sent);
  assert(sent.join() === 'image https://favicon.yandex.net/favicon/v2/vk.com?size=32' && favMain === 'blocked',
    'в сеть пропускается только картинка значка сайта, даже страница того же сервиса не открывается: ' + sent.join(' | '));

  // 2. пароль, запись и копия базы через окно «Сохранить как» (в проверке — сразу в папку)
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
  const BK = path.join(D1, 'flash');
  fs.mkdirSync(BK);
  // окно «Сохранить как»: сначала отменяем, потом выбираем «флешку»
  await app.evaluate(({ dialog }) => { global.__asked = []; dialog.showSaveDialog = async (w, o) => { global.__asked.push(o); return { canceled: true }; }; });
  await more(win, 'Копия базы');
  assert(/Как хранить на флешке/.test(await win.textContent('#view')) && /Переносная версия для Windows/.test(await win.textContent('#view')), 'экран «Копия базы» с советом про переносную версию');
  await win.click('#view button:has-text("Сохранить копию")');
  await sleep(800);
  const asked = await app.evaluate(() => global.__asked);
  assert(asked.length === 1 && /Warden-\d{4}-\d{2}-\d{2}\.warden$/.test(asked[0].defaultPath) && asked[0].filters[0].extensions[0] === 'warden', 'окно «Сохранить как» с именем копии: ' + path.basename(asked[0].defaultPath));
  assert(/Ещё не сохраняли/.test(await win.textContent('#view')), 'отменили окно — копия не считается сохранённой');
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, path.join(BK, 'Warden-flash.warden'));
  await win.click('#view button:has-text("Сохранить копию")');
  await win.waitForFunction(() => /Сегодня/.test(document.querySelector('#view').textContent), null, { timeout: 15000 });
  const dl = { f: path.join(BK, 'Warden-flash.warden') };
  assert(fs.existsSync(dl.f) && /Копия сохранена/.test(await win.textContent('#toast')), 'копия записана в выбранное место');
  const bk = fs.readFileSync(dl.f);
  assert(bk.slice(0, 16).toString() === 'WARDEN-BACKUP-4\n' && !/S3cret-pass|ivan@example/.test(bk.toString('utf8')), 'в копии только шифр — пароля и логина в открытом виде нет');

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
  srv.close();
  console.log('ALL OK');
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
