/* ---------- праздничные эффекты тем: снег, блины, лепестки, звёзды, салют, листья; гирлянда; отсчёт до праздника ----------
   Всё рисуется на одном прозрачном холсте поверх экрана (не мешает нажатиям), ~30 кадров в секунду. */
const FX = { cv: null, ctx: null, raf: 0, last: 0, parts: [], extra: [], w: 0, h: 0, dpr: 1, dark: true, t: 0, kind: '', next: 0, next2: 0 };
const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const fxR = (a, b) => a + Math.random() * (b - a);
const fxPick = a => a[Math.floor(Math.random() * a.length)];

/** Включает или выключает эффекты под тему. Вызывается из applyTheme. */
function themeFx(t) {
  const root = document.documentElement, on = state.settings.fx !== false;
  root.setAttribute('data-ny', t.ny ? '1' : '');
  root.setAttribute('data-hol', t.hol || '');
  const gl = !!(t.garland && on);
  root.setAttribute('data-garland', gl ? '1' : '');
  let g = document.getElementById('garland');
  if (gl && !g && document.body) document.body.appendChild(g = el('div', { id: 'garland', 'aria-hidden': 'true' }));
  if (!gl && g) g.remove();
  if (t.fx && FX_KINDS[t.fx] && on && !reducedMotion()) fxStart(t.fx, !t.light); else fxStop();
}

function fxStart(kind, dark) {
  if (!document.body) return;
  if (FX.kind !== kind || FX.dark !== dark) { FX.parts = []; FX.extra = []; FX.next = FX.next2 = 0; }
  FX.kind = kind; FX.dark = dark;
  if (!FX.cv) {
    FX.cv = el('canvas', { id: 'snow', 'aria-hidden': 'true' });
    document.body.appendChild(FX.cv);
    FX.ctx = FX.cv.getContext('2d');
    window.addEventListener('resize', fxSize);
  }
  fxSize();
  if (!FX.raf) { FX.last = 0; FX.raf = requestAnimationFrame(fxTick); }
}
function fxStop() {
  if (FX.raf) cancelAnimationFrame(FX.raf);
  FX.raf = 0; FX.kind = '';
  if (FX.cv) { window.removeEventListener('resize', fxSize); FX.cv.remove(); FX.cv = FX.ctx = null; FX.parts = []; FX.extra = []; }
}
function fxSize() {
  if (!FX.cv) return;
  FX.dpr = Math.min(2, window.devicePixelRatio || 1);
  FX.w = window.innerWidth; FX.h = window.innerHeight;
  FX.cv.width = Math.round(FX.w * FX.dpr); FX.cv.height = Math.round(FX.h * FX.dpr);
  const k = FX_KINDS[FX.kind];
  if (!k || !k.dens) return;
  const n = Math.max(k.min, Math.min(k.max, Math.round(FX.w * FX.h / k.dens)));
  while (FX.parts.length < n) FX.parts.push(k.make(false));
  FX.parts.length = n;
}
function fxTick(ts) {
  FX.raf = requestAnimationFrame(fxTick);
  if (FX.last && ts - FX.last < 32) return; // ~30 кадров в секунду — больше не нужно, батарея целее
  const dt = FX.last ? Math.min(0.1, (ts - FX.last) / 1000) : 0.016;
  FX.last = ts; FX.t += dt;
  const c = FX.ctx, d = FX.dpr, k = FX_KINDS[FX.kind];
  if (!c || !k) return;
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, FX.w, FX.h);
  if (k.tick) { k.tick(c, dt); return; }
  // всё, что падает: качается, крутится, ветер то сильнее, то слабее
  const wind = Math.sin(FX.t * 0.23) * 10 + Math.sin(FX.t * 0.07) * 6;
  FX.parts.forEach((f, i) => {
    f.y += f.vy * dt; f.ph += f.sw * dt; f.rot += f.vr * dt; f.fp += f.fs * dt;
    const x = f.x + Math.sin(f.ph) * f.amp + wind * f.wk;
    if (f.y > FX.h + f.r * 3 + 10) { FX.parts[i] = k.make(true); return; }
    if (x < -40) f.x += FX.w + 80; else if (x > FX.w + 40) f.x -= FX.w + 80;
    k.draw(c, f, x);
  });
}
/** Общая заготовка падающей частицы. */
const fxFall = (top, r, vy, o) => Object.assign({ x: Math.random() * FX.w, y: top ? -12 - r * 3 - Math.random() * 40 : Math.random() * FX.h, r, vy,
  ph: Math.random() * 6.28, sw: 0.6 + Math.random() * 1.4, amp: 6 + Math.random() * 18, wk: r / 2, a: 0.45 + Math.random() * 0.5,
  rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 1.2, fp: Math.random() * 6.28, fs: 0 }, o || {});

/* ----- снег ----- */
function snowFlake(top) {
  const r = 0.8 + Math.pow(Math.random(), 2.2) * 3.4; // много мелких, мало крупных
  return fxFall(top, r, 14 + r * 11 + Math.random() * 10, { star: r > 2.9 });
}
function drawFlake(c, f, x, col) {
  if (f.star) { // крупная снежинка — шесть лучиков
    c.save(); c.translate(x, f.y); c.rotate(f.rot);
    c.strokeStyle = 'rgba(' + col + ',' + f.a + ')'; c.lineWidth = 1; c.lineCap = 'round';
    c.beginPath();
    for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3, R = f.r * 1.9; c.moveTo(0, 0); c.lineTo(Math.cos(an) * R, Math.sin(an) * R); }
    c.stroke(); c.restore();
  } else {
    c.fillStyle = 'rgba(' + col + ',' + f.a + ')';
    c.beginPath(); c.arc(x, f.y, f.r, 0, 6.2832); c.fill();
  }
}
const snowCol = () => FX.dark ? '255,255,255' : '96,148,210';

/* ----- Масленица: блины переворачиваются в полёте ----- */
function pancake(top) {
  if (Math.random() < 0.3) return snowFlake(top); // конец зимы — ещё снежок
  const r = fxR(9, 17);
  return fxFall(top, r, fxR(24, 40), { pan: 1, wk: 0.4, vr: (Math.random() - 0.5) * 0.8, fs: fxR(1.2, 2.6), a: 1,
    spots: Array.from({ length: 6 }, () => ({ a: Math.random() * 6.28, d: Math.random() * 0.7, s: fxR(0.1, 0.2) })) });
}
function drawPancake(c, f, x) {
  if (!f.pan) return drawFlake(c, f, x, FX.dark ? '255,255,255' : '170,190,215');
  const k = Math.cos(f.fp), sy = Math.max(0.16, Math.abs(k)), top = k > 0;
  c.save(); c.translate(x, f.y); c.rotate(f.rot); c.scale(1, sy);
  const g = c.createRadialGradient(-f.r * 0.25, -f.r * 0.25, f.r * 0.1, 0, 0, f.r);
  g.addColorStop(0, top ? '#ffd98a' : '#ffe6ad'); g.addColorStop(0.75, top ? '#f2ae47' : '#f6cc7c'); g.addColorStop(1, top ? '#c9771f' : '#e0a24c');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, f.r, 0, 6.2832); c.fill();
  if (top) { // поджаристые пятнышки
    c.fillStyle = 'rgba(160,82,20,.55)';
    f.spots.forEach(s => { c.beginPath(); c.arc(Math.cos(s.a) * s.d * f.r, Math.sin(s.a) * s.d * f.r, s.s * f.r, 0, 6.2832); c.fill(); });
  }
  c.restore();
}

/* ----- 8 Марта: лепестки тюльпанов и пушистая мимоза ----- */
const PETALS = ['#ff6f9a', '#ff8fb1', '#e94a7a', '#ffc2d4', '#f2557f', '#ffffff'];
function petal(top) {
  if (Math.random() < 0.3) { const r = fxR(2.2, 4.2); return fxFall(top, r, fxR(18, 30), { mim: 1, a: fxR(0.75, 1) }); }
  const r = fxR(6, 11);
  return fxFall(top, r, fxR(20, 34), { pet: fxPick(PETALS), wk: 0.6, vr: (Math.random() - 0.5) * 2.2, fs: fxR(1.5, 3.2), a: fxR(0.75, 0.95), amp: fxR(14, 30) });
}
function drawPetal(c, f, x) {
  if (f.mim) { // шарик мимозы
    const g = c.createRadialGradient(x - f.r * 0.3, f.y - f.r * 0.3, 0, x, f.y, f.r * 1.3);
    g.addColorStop(0, 'rgba(255,240,120,' + f.a + ')'); g.addColorStop(0.6, 'rgba(255,207,40,' + f.a + ')'); g.addColorStop(1, 'rgba(255,190,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, f.y, f.r * 1.3, 0, 6.2832); c.fill();
    return;
  }
  c.save(); c.translate(x, f.y); c.rotate(f.rot); c.scale(Math.max(0.25, Math.abs(Math.cos(f.fp))), 1);
  c.globalAlpha = f.a; c.fillStyle = f.pet;
  c.beginPath(); c.moveTo(0, -f.r);
  c.bezierCurveTo(f.r * 0.9, -f.r * 0.6, f.r * 0.75, f.r * 0.7, 0, f.r);
  c.bezierCurveTo(-f.r * 0.75, f.r * 0.7, -f.r * 0.9, -f.r * 0.6, 0, -f.r);
  c.fill();
  c.globalAlpha = f.a * 0.35; c.strokeStyle = '#fff'; c.lineWidth = 0.8;
  c.beginPath(); c.moveTo(0, -f.r * 0.7); c.lineTo(0, f.r * 0.7); c.stroke();
  c.restore();
}

/* ----- Золотая осень: кружатся листья ----- */
const LEAVES = ['#e2631d', '#f0a020', '#c8381a', '#d9862a', '#a8551a', '#f2c230'];
function leaf(top) {
  const r = fxR(7, 13);
  return fxFall(top, r, fxR(22, 38), { col: fxPick(LEAVES), wk: 0.9, vr: (Math.random() - 0.5) * 2.6, fs: fxR(1, 2.4), a: fxR(0.8, 1), amp: fxR(18, 40) });
}
// силуэт кленового листа (правая половина, от верхушки к черешку; левая — зеркально)
const MAPLE = [[0, -1], [0.13, -0.66], [0.3, -0.76], [0.27, -0.42], [0.6, -0.56], [0.5, -0.25], [0.95, -0.17], [0.66, 0.07], [0.76, 0.3], [0.36, 0.22], [0.16, 0.44], [0.05, 0.38]];
function drawLeaf(c, f, x) {
  c.save(); c.translate(x, f.y); c.rotate(f.rot); c.scale(Math.max(0.3, Math.abs(Math.cos(f.fp))), 1);
  c.globalAlpha = f.a; c.fillStyle = f.col;
  const r = f.r * 1.15;
  c.beginPath();
  MAPLE.forEach((q, i) => i ? c.lineTo(q[0] * r, q[1] * r) : c.moveTo(q[0] * r, q[1] * r));
  for (let i = MAPLE.length - 1; i > 0; i--) c.lineTo(-MAPLE[i][0] * r, MAPLE[i][1] * r);
  c.closePath(); c.fill();
  c.strokeStyle = 'rgba(110,45,10,.55)'; c.lineWidth = 0.9; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, -r * 0.7); c.lineTo(0, r * 0.95);       // жилка и черешок
  c.moveTo(0, 0.1 * r); c.lineTo(r * 0.55, -r * 0.35); c.moveTo(0, 0.1 * r); c.lineTo(-r * 0.55, -r * 0.35); c.stroke();
  c.restore();
}

/* ----- День космонавтики: мерцают звёзды, пролетают метеоры и ракета ----- */
function starsTick(c, dt) {
  if (!FX.parts.length) {
    const n = Math.max(40, Math.min(140, Math.round(FX.w * FX.h / 5000)));
    for (let i = 0; i < n; i++) FX.parts.push({ x: Math.random() * FX.w, y: Math.random() * FX.h, r: 0.4 + Math.pow(Math.random(), 3) * 1.4, ph: Math.random() * 6.28, sp: fxR(0.8, 2.6), a: fxR(0.35, 0.85) });
    FX.next = FX.t + fxR(1.5, 4); FX.next2 = FX.t + 2;
  }
  const col = FX.dark ? '255,255,255' : '60,80,160';
  FX.parts.forEach(s => {
    const al = s.a * (0.5 + 0.5 * Math.sin(FX.t * s.sp + s.ph));
    c.fillStyle = 'rgba(' + col + ',' + al.toFixed(3) + ')';
    c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.2832); c.fill();
    if (s.r > 1.35 && al > 0.5) { c.strokeStyle = 'rgba(' + col + ',' + (al * 0.6).toFixed(3) + ')'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(s.x - s.r * 3, s.y); c.lineTo(s.x + s.r * 3, s.y); c.moveTo(s.x, s.y - s.r * 3); c.lineTo(s.x, s.y + s.r * 3); c.stroke(); }
  });
  if (FX.t > FX.next) { // метеор
    FX.next = FX.t + fxR(3, 7);
    const sp = fxR(420, 640), an = fxR(0.45, 0.75);
    FX.extra.push({ m: 1, x: fxR(0.2, 1.1) * FX.w, y: fxR(-0.05, 0.35) * FX.h, vx: -Math.cos(an) * sp, vy: Math.sin(an) * sp, life: fxR(0.7, 1.1), max: 1 });
  }
  if (FX.t > FX.next2) { // ракета
    FX.next2 = FX.t + fxR(9, 15);
    const sp = fxR(150, 210), an = fxR(-1.25, -0.95);
    FX.extra.push({ rk: 1, x: fxR(0.05, 0.55) * FX.w, y: FX.h + 30, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: 12, max: 12 });
  }
  FX.extra = FX.extra.filter(o => {
    o.x += o.vx * dt; o.y += o.vy * dt; o.life -= dt;
    if (o.m) {
      const al = Math.max(0, Math.min(1, o.life * 2)), tx = o.x - o.vx * 0.16, ty = o.y - o.vy * 0.16;
      const g = c.createLinearGradient(o.x, o.y, tx, ty);
      g.addColorStop(0, 'rgba(' + col + ',' + al + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
      c.strokeStyle = g; c.lineWidth = 1.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(o.x, o.y); c.lineTo(tx, ty); c.stroke();
      return o.life > 0;
    }
    if (o.fl) { // искры из сопла
      const al = Math.max(0, o.life / o.max);
      c.fillStyle = 'rgba(255,' + Math.round(120 + 100 * al) + ',40,' + (al * 0.8).toFixed(3) + ')';
      c.beginPath(); c.arc(o.x, o.y, 1 + 2.2 * al, 0, 6.2832); c.fill();
      return o.life > 0;
    }
    drawRocket(c, o);
    const back = Math.atan2(o.vy, o.vx) + Math.PI;
    for (let k = 0; k < 2; k++) FX.extra.push({ fl: 1, x: o.x + Math.cos(back) * 16, y: o.y + Math.sin(back) * 16, vx: Math.cos(back + fxR(-0.35, 0.35)) * fxR(40, 90), vy: Math.sin(back + fxR(-0.35, 0.35)) * fxR(40, 90), life: fxR(0.3, 0.6), max: 0.6 });
    return o.life > 0 && o.y > -60 && o.x < FX.w + 60;
  });
}
function drawRocket(c, o) {
  c.save(); c.translate(o.x, o.y); c.rotate(Math.atan2(o.vy, o.vx) + Math.PI / 2);
  const fl = 6 + Math.sin(FX.t * 40) * 2;
  c.fillStyle = '#ffb02e'; c.beginPath(); c.moveTo(-3.5, 12); c.lineTo(0, 12 + fl + 4); c.lineTo(3.5, 12); c.fill();        // пламя
  c.fillStyle = '#d8342c'; c.beginPath(); c.moveTo(-5, 6); c.lineTo(-10, 14); c.lineTo(-4, 12); c.fill(); c.beginPath(); c.moveTo(5, 6); c.lineTo(10, 14); c.lineTo(4, 12); c.fill(); // крылья
  c.fillStyle = '#f2f4f8'; c.beginPath(); c.moveTo(0, -16); c.bezierCurveTo(6, -9, 6, 4, 4.5, 12); c.lineTo(-4.5, 12); c.bezierCurveTo(-6, 4, -6, -9, 0, -16); c.fill();   // корпус
  c.fillStyle = '#d8342c'; c.beginPath(); c.moveTo(0, -16); c.bezierCurveTo(3.4, -12, 4.4, -9, 4.8, -7); c.lineTo(-4.8, -7); c.bezierCurveTo(-4.4, -9, -3.4, -12, 0, -16); c.fill(); // нос
  c.fillStyle = '#4aa8ff'; c.beginPath(); c.arc(0, -1, 2.4, 0, 6.2832); c.fill();   // иллюминатор
  c.restore();
}

/* ----- День Победы: праздничный салют ----- */
const SALUTE = [['#ff3b3b', '#ffd34d'], ['#ffd34d', '#ffffff'], ['#ff9b2f', '#ffd34d'], ['#ffffff', '#ff3b3b'], ['#5ad1ff', '#ffffff'], ['#ff5ab4', '#ffd34d']];
function saluteTick(c, dt) {
  const sparks = FX.extra;
  if (FX.t > FX.next && FX.parts.length + sparks.length < 520) {
    FX.next = FX.t + fxR(0.6, 1.5);
    FX.parts.push({ x: fxR(0.12, 0.88) * FX.w, y: FX.h + 6, vy: -fxR(420, 560) * Math.min(1, FX.h / 800 + 0.25), ty: fxR(0.1, 0.36) * FX.h, cols: fxPick(SALUTE) });
  }
  c.globalCompositeOperation = FX.dark ? 'lighter' : 'source-over';
  FX.parts = FX.parts.filter(r => {
    r.vy += 260 * dt; r.y += r.vy * dt;
    if (r.y <= r.ty || r.vy > -60) { // взрыв
      const n = Math.round(fxR(56, 84)), sp = fxR(120, 195), ring = Math.random() < 0.5;
      for (let k = 0; k < n; k++) {
        const an = k / n * 6.2832 + fxR(-0.05, 0.05), v = sp * (ring ? fxR(0.92, 1) : Math.sqrt(Math.random()));
        sparks.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, life: fxR(1.1, 1.9), max: 1.9, col: k % 3 ? r.cols[0] : r.cols[1] });
      }
      return false;
    }
    c.fillStyle = 'rgba(255,220,150,.9)'; c.beginPath(); c.arc(r.x, r.y, 1.8, 0, 6.2832); c.fill();
    c.strokeStyle = 'rgba(255,200,120,.35)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(r.x, r.y); c.lineTo(r.x, r.y - r.vy * 0.05); c.stroke();
    return true;
  });
  FX.extra = sparks.filter(s => {
    s.px = s.x; s.py = s.y;
    const drag = Math.max(0, 1 - 1.5 * dt);
    s.vx *= drag; s.vy = s.vy * drag + 70 * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    let al = Math.max(0, Math.min(1, s.life / (s.max * 0.6)));
    if (s.life < 0.45 && Math.random() < 0.35) al *= 0.2; // мерцание в конце
    c.globalAlpha = al;
    c.strokeStyle = s.col; c.lineWidth = 1.9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(s.px - s.vx * 0.03, s.py - s.vy * 0.03); c.lineTo(s.x, s.y); c.stroke();
    return s.life > 0;
  });
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}

const FX_KINDS = {
  snow: { name: '❄️ Падающий снег', dens: 9000, min: 24, max: 90, make: snowFlake, draw: (c, f, x) => drawFlake(c, f, x, snowCol()) },
  pancakes: { name: '🥞 Падающие блины', dens: 22000, min: 12, max: 40, make: pancake, draw: drawPancake },
  petals: { name: '🌷 Лепестки и мимоза', dens: 15000, min: 16, max: 54, make: petal, draw: drawPetal },
  leaves: { name: '🍁 Кружатся листья', dens: 20000, min: 12, max: 40, make: leaf, draw: drawLeaf },
  stars: { name: '✨ Звёзды, метеоры и ракета', tick: starsTick },
  salute: { name: '🎆 Праздничный салют', tick: saluteTick }
};

/* ---------- праздники года: когда предлагать тему и что писать на главной ---------- */
/** Православная Пасха по новому стилю (1900–2099). */
function orthodoxEaster(y) {
  const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7, s = d + e + 114;
  return addDays(y + '-' + pad(Math.floor(s / 31)) + '-' + pad(s % 31 + 1), 13);
}
const MASL_DAYS = ['Встреча', 'Заигрыш', 'Лакомка', 'Разгуляй', 'Тёщины вечёрки', 'Золовкины посиделки', 'Прощёное воскресенье'];
/** Праздники: [первый день, последний день] в году y, за сколько дней предлагать тему, что писать до и во время. */
const THEME_HOLS = [
  { id: 'maslenitsa', theme: 'maslenitsa', name: '🥞 Масленица', desc: 'Падающие блины и тёплое весеннее солнце', offer: 7,
    range: y => { const e = orthodoxEaster(y); return [addDays(e, -55), addDays(e, -49)]; },
    before: n => '🥞 До Масленицы ' + daysWord(n), during: (s, i) => '🥞 Масленица: ' + MASL_DAYS[i] + (i === 6 ? ' — простите и простимся!' : '') },
  { id: 'march8', theme: 'march8', name: '🌷 8 Марта', desc: 'Лепестки тюльпанов и пушистая мимоза', offer: 8,
    range: y => [y + '-03-08', y + '-03-08'], before: n => '🌷 До 8 Марта ' + daysWord(n), during: () => '🌷 С 8 Марта! С праздником весны!' },
  { id: 'cosmos', theme: 'cosmos', name: '🚀 День космонавтики', desc: 'Мерцающие звёзды, метеоры и ракета', offer: 6,
    range: y => [y + '-04-12', y + '-04-12'], before: n => '🚀 До Дня космонавтики ' + daysWord(n), during: () => '🚀 С Днём космонавтики! «Поехали!»' },
  { id: 'victory', theme: 'victory', name: '🎆 День Победы', desc: 'Праздничный салют и георгиевская лента', offer: 8,
    range: y => [y + '-05-09', y + '-05-09'], before: n => '🎆 До Дня Победы ' + daysWord(n), during: () => '🎆 С Днём Победы!' },
  { id: 'autumn', theme: 'autumn', name: '🍁 Золотая осень', desc: 'Кружатся кленовые листья — к 1 сентября', offer: 7,
    range: y => [y + '-09-01', y + '-09-01'], before: n => '📚 До 1 сентября ' + daysWord(n), during: () => '📚 С Днём знаний!' }
];
/** Какой праздник рядом: { h, start, end, n } — n дней до начала (0 — идёт сейчас). Смотрит ближайший в пределах lead дней. */
function holidayNear(h, today, lead) {
  const t = today || todayStr(), y = +t.slice(0, 4);
  for (const yy of [y, y + 1]) {
    const r = h.range(yy);
    if (t > r[1]) continue;
    const n = t >= r[0] ? 0 : daysBetween(t, r[0]);
    return n <= lead ? { h, start: r[0], end: r[1], n } : null;
  }
  return null;
}
/** Строка на карточке баланса для праздничной темы (или null — до праздника далеко). */
function holidayLine(id, today) {
  const t = today || todayStr(), h = THEME_HOLS.find(x => x.id === id);
  if (!h) return null;
  const near = holidayNear(h, t, 60);
  if (!near) return null;
  return near.n ? near.h.before(near.n) : near.h.during(t, daysBetween(near.start, t));
}

/** Отсчёт до Нового года для главного экрана (только в праздничных темах). */
function nyCountdown(now) {
  const d = now || new Date(), y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  if (m === 0 && day <= 8) return '🎉 С Новым ' + y + ' годом!';
  const n = Math.round((Date.UTC(y + 1, 0, 1) - Date.UTC(y, m, day)) / 864e5);
  if (n <= 1) return '🎆 Сегодня новогодняя ночь!';
  return '🎄 До Нового года ' + n + ' ' + plural(n, 'день', 'дня', 'дней');
}
function nyPill() {
  const t = THEMES[state.settings.theme];
  if (myBirthday() && myBirthday() === todayStr().slice(5)) return el('div', { class: 'nypill' }, '🎂 С днём рождения! 🎉');
  if (!t) return null;
  const s = t.ny ? nyCountdown() : t.hol ? holidayLine(t.hol) : null;
  return s ? el('div', { class: 'nypill' }, s) : null;
}
/** Праздник, тему которого сейчас стоит предложить (или null). */
const holidayOffers = today => THEME_HOLS.map(h => holidayNear(h, today || todayStr(), h.offer)).filter(Boolean);
const holidayOffer = today => holidayOffers(today)[0] || null;
/** В декабре — новогоднюю тему, перед другими праздниками — их тему. Один раз за праздник. */
function nyBanner(view) {
  if (curProfile.kid) return;
  const d = new Date(), m = d.getMonth(), cur = THEMES[state.settings.theme];
  if (m === 11 || (m === 0 && d.getDate() <= 8)) {
    const season = m === 11 ? d.getFullYear() + 1 : d.getFullYear();
    if ((cur && cur.ny) || state.settings.nyOffer === season) return;
    view.appendChild(el('div', { class: 'banner nyban' },
      el('div', { class: 'grow' }, el('b', null, '🎄 Новогодняя тема'), el('div', { class: 'muted', style: 'font-size:13px' }, 'Падающий снег, гирлянда и отсчёт до праздника')),
      el('button', { class: 'small primary', onclick: () => { state.settings.nyOffer = season; state.counters.themes++; state.settings.theme = 'newyear'; applyTheme(); commit(); toast('🎄 Новогодняя тема включена. Сменить — в настройках'); } }, 'Включить'),
      el('button', { class: 'small', 'aria-label': 'Скрыть', onclick: () => { state.settings.nyOffer = season; commit(); } }, '✕')));
    return;
  }
  const seen = state.settings.holSeen || (state.settings.holSeen = []), keyOf = x => x.h.id + x.start.slice(0, 4);
  const near = holidayOffers().find(x => state.settings.theme !== x.h.theme && seen.indexOf(keyOf(x)) < 0);
  if (!near) return;
  const h = near.h, key = keyOf(near);
  const mark = () => { seen.push(key); if (seen.length > 12) seen.shift(); };
  view.appendChild(el('div', { class: 'banner nyban holban' },
    el('div', { class: 'grow' }, el('b', null, h.name + ' — праздничная тема'), el('div', { class: 'muted', style: 'font-size:13px' }, h.desc)),
    el('button', { class: 'small primary', onclick: () => { mark(); state.counters.themes++; state.settings.theme = h.theme; applyTheme(); commit(); toast(h.name + ': тема включена. Сменить — в настройках'); } }, 'Включить'),
    el('button', { class: 'small', 'aria-label': 'Скрыть', onclick: () => { mark(); commit(); } }, '✕')));
}

/* ---------- живой значок: со снегом в декабре и на каникулах, с колпаком в день рождения ---------- */
/** День рождения владельца (ММ-ДД): из настроек или из своей медкарты. */
const myBirthday = () => state.settings.myBd || ((state.medcards.find(c => c.me) || {}).bd || '').slice(5);
function liveIconName(today) {
  if (state.settings.liveIcon === false) return '';
  const md = (today || todayStr()).slice(5);
  if (myBirthday() && myBirthday() === md) return 'cap';
  if (md >= '12-01' || md <= '01-08') return 'snow';
  return '';
}
const FAVICON = { snow: '❄️', cap: '🎉' };
let liveIconSet = null;
/** Сообщает оболочке, какой значок поставить (на телефоне он сменится, когда приложение уйдёт в фон). */
function liveIcon() {
  if (locked || (typeof decoyMode !== 'undefined' && decoyMode)) return; // обманный сейф значок не трогает
  const n = liveIconName();
  if (n === liveIconSet) return;
  liveIconSet = n;
  try { if (bridge && bridge.setAppIcon) bridge.setAppIcon(n); } catch (e) { /* старая оболочка */ }
  const link = document.querySelector('link[rel="icon"]'); // в браузере — значок вкладки
  if (link) {
    if (!link.dataset.base) link.dataset.base = link.href;
    link.href = !FAVICON[n] ? link.dataset.base : link.dataset.base.replace(/%3C\/svg%3E$/, encodeURIComponent('<text x="60" y="44" font-size="46">' + FAVICON[n] + '</text></svg>'));
  }
}
