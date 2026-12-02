// Рендер промо-постеров: HTML 1600×900 → PNG 3200×1800.
//   node promo/render.js p2-all-in-one            → promo/build/out/p2-all-in-one.png (+ уменьшенный -preview.png для быстрого просмотра)
//   node promo/render.js p2-all-in-one --zoom 0,0,800,450   → build/out/p2-all-in-one-zoom.png: область холста крупно (x,y,ширина,высота в px холста)
//   node promo/render.js --all                    → все p*.html
// После рендера печатает замечания: битые картинки, текст у края или за краем холста, обрезанный текст, запрещённые слова.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = __dirname, OUT = path.join(ROOT, 'build', 'out');
fs.mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2);
const zi = args.indexOf('--zoom'), zoom = zi >= 0 ? args[zi + 1].split(',').map(Number) : null;
let names = args.filter((a, i) => !a.startsWith('--') && !(zi >= 0 && i === zi + 1)).map(n => n.replace(/\.html$/, ''));
if (args.includes('--all')) names = fs.readdirSync(ROOT).filter(f => /^p\d.*\.html$/.test(f)).map(f => f.replace(/\.html$/, '')).sort();
if (!names.length) { console.log('Какой постер рендерить? Например: node promo/render.js p2-all-in-one'); process.exit(1); }

(async () => {
  const b = await chromium.launch();
  let bad = 0;
  for (const name of names) {
    const file = path.join(ROOT, name + '.html');
    if (!fs.existsSync(file)) { console.log('нет файла ' + file); bad++; continue; }
    const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
    p.on('pageerror', e => console.log('  ошибка на странице: ' + e.message));
    await p.goto('file://' + file); await p.waitForLoadState('load');
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250);
    if (zoom) {
      const [x, y, w, h] = zoom;
      await p.screenshot({ path: path.join(OUT, name + '-zoom.png'), clip: { x, y, width: w, height: h } });
      console.log(name + ': увеличенный фрагмент → build/out/' + name + '-zoom.png');
      await p.close(); continue;
    }
    await p.screenshot({ path: path.join(OUT, name + '.png') });
    // замечания
    const notes = await p.evaluate(() => {
      const out = [], W = 1600, H = 900, M = 28;
      document.querySelectorAll('img').forEach(i => { if (!i.naturalWidth) out.push('картинка не загрузилась: ' + i.getAttribute('src')); });
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null), seen = new Set();
      while (walk.nextNode()) {
        const n = walk.currentNode, t = n.nodeValue.trim(), e = n.parentElement;
        if (!t || !e || e.closest('[data-bleed],script,style')) continue;
        const cs = getComputedStyle(e);
        if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        const q = t.length > 46 ? t.slice(0, 45) + '…' : t;
        for (const rc of r.getClientRects()) {
          if (!rc.width || !rc.height) continue;
          if (rc.right < 0 || rc.bottom < 0 || rc.left > W || rc.top > H) { if (!seen.has(q)) { seen.add(q); out.push('текст целиком за холстом: «' + q + '»'); } break; }
          if (rc.left < M || rc.top < M || rc.right > W - M || rc.bottom > H - M) { if (!seen.has(q)) { seen.add(q); out.push('текст у самого края или обрезан краем холста: «' + q + '» (' + Math.round(rc.left) + ',' + Math.round(rc.top) + ' – ' + Math.round(rc.right) + ',' + Math.round(rc.bottom) + ')'); } break; }
        }
        // обрезан родителем с overflow:hidden
        for (let a = e; a && a !== document.body; a = a.parentElement) {
          const s = getComputedStyle(a);
          if (s.overflow !== 'visible' && !a.hasAttribute('data-clip-ok') && (a.scrollWidth > a.clientWidth + 1 || a.scrollHeight > a.clientHeight + 1)) {
            const ar = a.getBoundingClientRect(), tr = r.getBoundingClientRect();
            if (tr.right > ar.right + 1 || tr.bottom > ar.bottom + 1 || tr.left < ar.left - 1 || tr.top < ar.top - 1) { const k = 'clip:' + q; if (!seen.has(k)) { seen.add(k); out.push('текст обрезан своим контейнером: «' + q + '»'); } }
            break;
          }
        }
      }
      const all = document.body.innerText;
      const m = all.match(/б[аэе]нгер|banger|топчик|имба|пушка/i);
      if (m) out.push('запрещённое слово в тексте: «' + m[0] + '»');
      if (/[A-Za-z]{3,}/.test(all.replace(/Warden|AES|GCM|PBKDF2|SHA|RuStore|Google Play|Android|Windows|WebDAV|GitHub|2FA|TOTP|QR|Wi[-‑]Fi|PDF|CSV|vCard|Bitwarden|Chrome|Firefox|LastPass|KeePass|Nextcloud|Mail\.ru|APK|exe|HTML|DEMO|USER|WARDEN|COFFEE|Home_5G|example|demo|gamer|work|com|grom|dasha|oleg|ru|gosuslugi|Telegram|VISA|Mastercard|Linux/gi, ''))) {
        const w = all.replace(/Warden|AES|GCM|PBKDF2|SHA|RuStore|Google Play|Android|Windows|WebDAV|GitHub|2FA|TOTP|QR|Wi[-‑]Fi|PDF|CSV|vCard|Bitwarden|Chrome|Firefox|LastPass|KeePass|Nextcloud|Mail\.ru|APK|exe|HTML|DEMO|USER|WARDEN|COFFEE|Home_5G|example|demo|gamer|work|com|grom|dasha|oleg|ru|gosuslugi|Telegram|VISA|Mastercard|Linux/gi, '').match(/[A-Za-z]{3,}/g);
        out.push('латиница в тексте (проверьте, что это намеренно): ' + [...new Set(w)].slice(0, 8).join(', '));
      }
      return out;
    });
    // уменьшенная копия для быстрого просмотра
    const pv = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    await pv.goto('file://' + file); await pv.waitForLoadState('load'); await pv.evaluate(() => document.fonts.ready); await pv.waitForTimeout(200);
    await pv.screenshot({ path: path.join(OUT, name + '-preview.png') }); await pv.close();
    console.log(name + ': build/out/' + name + '.png' + (notes.length ? '\n  ЗАМЕЧАНИЯ:\n   - ' + notes.join('\n   - ') : '  — замечаний нет'));
    if (notes.length) bad++;
    await p.close();
  }
  await b.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
