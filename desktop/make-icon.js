// Значки для Windows из ../promo/icon.svg (тот же рисунок, что у значка на телефоне):
//   build/icon.ico   — значок программы и установщика (16…256 px)
//   app/icon.png     — значок окна (256 px); app/icon-snow.png, app/icon-cap.png — «живой значок»
//   build/welcome.bmp — картинка слева на первой и последней странице установщика (164×314)
// Нужен Playwright (Chromium) и ImageMagick (convert) для BMP.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = __dirname, SVG = path.join(DIR, '..', 'promo', 'icon.svg'), OUT = path.join(DIR, 'build');
fs.mkdirSync(OUT, { recursive: true });

function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach((p, i) => {
    const e = 6 + 16 * i, s = p.size >= 256 ? 0 : p.size;
    head.writeUInt8(s, e); head.writeUInt8(s, e + 1); head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(p.buf.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += p.buf.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p.buf)]);
}

(async () => {
  const b = await chromium.launch();
  const svg = fs.readFileSync(SVG, 'utf8');
  const pngs = [];
  for (const size of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]) {
    const p = await b.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await p.setContent('<html><body style="margin:0;background:transparent">' + svg.replace('<svg ', '<svg width="' + size + '" height="' + size + '" ') + '</body></html>');
    pngs.push({ size, buf: await p.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }) });
    await p.close();
  }
  fs.writeFileSync(path.join(OUT, 'icon.ico'), ico(pngs));
  fs.writeFileSync(path.join(DIR, 'app', 'icon.png'), pngs[pngs.length - 1].buf);
  // «живой значок»: со снегом и с колпаком (рисунки — promo/live-icons.py)
  for (const n of ['snow', 'cap']) {
    const v = fs.readFileSync(path.join(DIR, '..', 'promo', 'icon-' + n + '.svg'), 'utf8');
    const p = await b.newPage({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 1 });
    await p.setContent('<html><body style="margin:0;background:transparent">' + v.replace('<svg ', '<svg width="256" height="256" ') + '</body></html>');
    fs.writeFileSync(path.join(DIR, 'app', 'icon-' + n + '.png'), await p.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: 256, height: 256 } }));
    await p.close();
  }

  // картинка для установщика: тёмный фон серии, значок, название
  const w = await b.newPage({ viewport: { width: 164, height: 314 }, deviceScaleFactor: 1 });
  await w.setContent(`<html><body style="margin:0;width:164px;height:314px;overflow:hidden;font-family:Inter,'Segoe UI',sans-serif;color:#eef3f0;
    background:radial-gradient(120% 60% at 80% 0%,rgba(166,255,61,.22),transparent 60%),linear-gradient(160deg,#0b1120,#05070d)">
    <div style="position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:18px 18px"></div>
    <div style="position:absolute;left:0;right:0;top:84px;text-align:center">
      <div style="display:inline-block;width:76px;height:76px;filter:drop-shadow(0 8px 20px rgba(47,91,214,.55))">${svg.replace('<svg ', '<svg width="76" height="76" ')}</div>
      <div style="font-weight:800;font-size:26px;letter-spacing:-.02em;margin-top:14px">Warden</div>
      <div style="font-size:11px;line-height:1.35;color:#9fb0c2;margin-top:6px;padding:0 14px">Сейф для денег,<br>паролей и людей</div>
      <div style="margin-top:22px;font:600 9px/1 'JetBrains Mono',monospace;letter-spacing:.16em;color:#a6ff3d">● ТОЛЬКО ДЛЯ СВОИХ</div>
    </div></body></html>`);
  const png = path.join(OUT, 'welcome.png');
  await w.screenshot({ path: png });
  execFileSync('convert', [png, '-type', 'TrueColor', 'BMP3:' + path.join(OUT, 'welcome.bmp')]);
  fs.unlinkSync(png);
  await b.close();
  console.log('значки: build/icon.ico (' + pngs.map(p => p.size).join(', ') + '), app/icon.png, build/welcome.bmp');
})().catch(e => { console.error(e); process.exit(1); });
