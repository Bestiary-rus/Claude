// Рендер сторис ВКонтакте: promo/story.html → promo/build/story/
//   node promo/story.js                      → warden-story.mp4 (1080×1920, 30 к/с, 15 с, H.264) + последний кадр отдельной картинкой
//   node promo/story.js --stills 0.6,3.4,7   → кадры в эти секунды (PNG) и лист stills-sheet.png для просмотра
// Каждый кадр строится заново по времени (window.__seek), поэтому видео не зависит от скорости машины.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const ROOT = __dirname, OUT = path.join(ROOT, 'build', 'story');
fs.mkdirSync(OUT, { recursive: true });
const FPS = 30, DUR = 15, N = FPS * DUR;
const args = process.argv.slice(2);

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('ошибка на странице: ' + e.message));
  await p.goto('file://' + path.join(ROOT, 'story.html'));
  await p.evaluate(() => window.__ready);
  const bad = await p.evaluate(() => [...document.images].filter(i => !i.naturalWidth).map(i => i.getAttribute('src')));
  if (bad.length) console.log('не загрузились картинки: ' + bad.join(', '));
  const seek = t => p.evaluate(t => window.__seek(t), t);

  const si = args.indexOf('--stills');
  if (si >= 0) {
    const ts = args[si + 1].split(',').map(Number), names = [];
    for (const t of ts) {
      await seek(t);
      const n = 'still-' + t.toFixed(2) + '.png'; names.push([n, t]);
      await p.screenshot({ path: path.join(OUT, n) });
    }
    // лист для просмотра: кадры в ряд, под каждым — время
    const cols = Math.min(6, names.length), html = '<body style="margin:0;background:#202634;font:600 22px sans-serif;color:#fff"><div style="display:grid;grid-template-columns:repeat(' + cols + ',360px);gap:14px;padding:14px">' +
      names.map(([n, t]) => '<div><img src="' + n + '" style="width:360px;display:block"><div style="padding:6px 2px">' + t.toFixed(2) + ' с</div></div>').join('') + '</div></body>';
    fs.writeFileSync(path.join(OUT, 'stills-sheet.html'), html);
    const v = await b.newPage({ viewport: { width: 14 + cols * 374, height: 400 }, deviceScaleFactor: 1 });
    await v.goto('file://' + path.join(OUT, 'stills-sheet.html')); await v.waitForLoadState('load');
    await v.screenshot({ path: path.join(OUT, 'stills-sheet.png'), fullPage: true });
    console.log('кадры: ' + names.map(x => x[0]).join(' ') + '\nлист: build/story/stills-sheet.png');
    await b.close(); return;
  }

  // видео: кадры PNG идут в ffmpeg через канал, на диск не пишутся
  const mp4 = path.join(OUT, 'warden-story.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-f', 'lavfi', '-t', String(DUR), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-map', '0:v', '-map', '1:a',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(process.env.CRF || 18), '-profile:v', 'high', '-level', '4.1',
    '-x264-params', 'aq-mode=3', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', '-r', String(FPS), mp4], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg завершился с кодом ' + c))));
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    await seek(i / FPS);
    const buf = await p.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 75 === 0) console.log('кадр ' + i + '/' + N + ' · ' + Math.round((Date.now() - t0) / 1000) + ' с');
  }
  ff.stdin.end(); await done;
  // последний кадр — отдельной картинкой (подойдёт как сторис-фото)
  await seek(14.8); await p.screenshot({ path: path.join(OUT, 'warden-story-final.png') });
  console.log('готово: build/story/warden-story.mp4 (' + (fs.statSync(mp4).size / 1e6).toFixed(1) + ' МБ) за ' + Math.round((Date.now() - t0) / 1000) + ' с');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
