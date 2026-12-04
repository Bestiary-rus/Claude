/* ---------- праздничные эффекты тем: снег, гирлянда, отсчёт до Нового года ---------- */
const FX = { cv: null, ctx: null, raf: 0, last: 0, flakes: [], w: 0, h: 0, dpr: 1, dark: true, t: 0 };
const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/** Включает или выключает эффекты под тему. Вызывается из applyTheme. */
function themeFx(t) {
  const root = document.documentElement, on = state.settings.fx !== false;
  root.setAttribute('data-ny', t.ny ? '1' : '');
  const gl = !!(t.garland && on);
  root.setAttribute('data-garland', gl ? '1' : '');
  let g = document.getElementById('garland');
  if (gl && !g && document.body) document.body.appendChild(g = el('div', { id: 'garland', 'aria-hidden': 'true' }));
  if (!gl && g) g.remove();
  if (t.fx === 'snow' && on && !reducedMotion()) snowStart(!t.light); else snowStop();
}

function snowStart(dark) {
  FX.dark = dark;
  if (!document.body) return;
  if (!FX.cv) {
    FX.cv = el('canvas', { id: 'snow', 'aria-hidden': 'true' });
    document.body.appendChild(FX.cv);
    FX.ctx = FX.cv.getContext('2d');
    window.addEventListener('resize', snowSize);
    snowSize();
  }
  if (!FX.raf) { FX.last = 0; FX.raf = requestAnimationFrame(snowTick); }
}
function snowStop() {
  if (FX.raf) cancelAnimationFrame(FX.raf);
  FX.raf = 0;
  if (FX.cv) { window.removeEventListener('resize', snowSize); FX.cv.remove(); FX.cv = FX.ctx = null; FX.flakes = []; }
}
function snowFlake(top) {
  const r = 0.8 + Math.pow(Math.random(), 2.2) * 3.4; // много мелких, мало крупных
  return { x: Math.random() * FX.w, y: top ? -10 - Math.random() * 40 : Math.random() * FX.h, r,
    vy: 14 + r * 11 + Math.random() * 10, ph: Math.random() * 6.28, sw: 0.6 + Math.random() * 1.4, amp: 6 + Math.random() * 18,
    a: 0.45 + Math.random() * 0.5, star: r > 2.9, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 1.2 };
}
function snowSize() {
  if (!FX.cv) return;
  FX.dpr = Math.min(2, window.devicePixelRatio || 1);
  FX.w = window.innerWidth; FX.h = window.innerHeight;
  FX.cv.width = Math.round(FX.w * FX.dpr); FX.cv.height = Math.round(FX.h * FX.dpr);
  const n = Math.max(24, Math.min(90, Math.round(FX.w * FX.h / 9000)));
  while (FX.flakes.length < n) FX.flakes.push(snowFlake(false));
  FX.flakes.length = n;
}
function snowTick(ts) {
  FX.raf = requestAnimationFrame(snowTick);
  if (FX.last && ts - FX.last < 32) return; // ~30 кадров в секунду — снегу больше не нужно, батарея целее
  const dt = FX.last ? Math.min(0.1, (ts - FX.last) / 1000) : 0.016;
  FX.last = ts; FX.t += dt;
  const c = FX.ctx, d = FX.dpr, wind = Math.sin(FX.t * 0.23) * 10 + Math.sin(FX.t * 0.07) * 6;
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, FX.w, FX.h);
  const col = FX.dark ? '255,255,255' : '96,148,210';
  FX.flakes.forEach((f, i) => {
    f.y += f.vy * dt; f.ph += f.sw * dt; f.rot += f.vr * dt;
    const x = f.x + Math.sin(f.ph) * f.amp + wind * (f.r / 2);
    if (f.y > FX.h + 8) { FX.flakes[i] = snowFlake(true); return; }
    if (x < -20) f.x += FX.w + 40; else if (x > FX.w + 20) f.x -= FX.w + 40;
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
  });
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
  return t && t.ny ? el('div', { class: 'nypill' }, nyCountdown()) : null;
}
/** В декабре и на каникулах один раз предлагает новогоднюю тему. */
function nyBanner(view) {
  const d = new Date(), m = d.getMonth(), season = m === 11 ? d.getFullYear() + 1 : d.getFullYear();
  const cur = THEMES[state.settings.theme];
  if (!(m === 11 || (m === 0 && d.getDate() <= 8)) || (cur && cur.ny) || state.settings.nyOffer === season || curProfile.kid) return;
  view.appendChild(el('div', { class: 'banner nyban' },
    el('div', { class: 'grow' }, el('b', null, '🎄 Новогодняя тема'), el('div', { class: 'muted', style: 'font-size:13px' }, 'Падающий снег, гирлянда и отсчёт до праздника')),
    el('button', { class: 'small primary', onclick: () => { state.settings.nyOffer = season; state.counters.themes++; state.settings.theme = 'newyear'; applyTheme(); commit(); toast('🎄 Новогодняя тема включена. Сменить — в настройках'); } }, 'Включить'),
    el('button', { class: 'small', 'aria-label': 'Скрыть', onclick: () => { state.settings.nyOffer = season; commit(); } }, '✕')));
}
