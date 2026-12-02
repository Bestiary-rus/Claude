"""Warden · инструменты для музыки к сторис.

Всё синтезируется с нуля (numpy + scipy + pedalboard): никаких чужих треков и сэмплов,
поэтому у музыки нет чужих прав и ВК не за что глушить звук.

Темп 128 BPM: 8 тактов = ровно 15 секунд. Монтаж сторис (promo/story.html) выровнен по этой сетке,
моменты монтажа собраны в EV — по ним расставлены удары и звуки интерфейса.
"""
import re
import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d
import pedalboard as pb

SR = 48000
BPM = 128.0
B = 60.0 / BPM          # доля, с (0.46875)
BAR = 4 * B             # такт, с (1.875)
DUR = 15.0
TAIL = 3.0              # запас под хвосты ревербераций при сведении
N = int(round(DUR * SR))


def beat(x):
    return x * B


# ---------- моменты монтажа сторис (секунды) — те же числа стоят в story.html ----------
EV = dict(
    start=0.0,                                   # значок появляется
    rings=[0.0, beat(1), beat(2)],               # волны от значка
    fly=1.50,                                    # значок улетает в шапку
    drop=beat(4),                                # 1.875 — въезжает телефон, первый заголовок
    sections=[beat(7), beat(8), beat(9), beat(10)],   # пароли, люди, календарь, карты
    lock=beat(12),                               # 5.625 — экран блокировки, «Ключ — только у тебя»
    dots=[beat(13.5) + i * B / 4 for i in range(9)],  # ввод пароля шестнадцатыми
    unlock=beat(16),                             # 7.5 — «Войти», разблокировка
    themes=beat(18),                             # 8.4375 — «29 тем»
    flips=[beat(19), beat(20), beat(21), beat(22), beat(23)],   # смены темы
    brk=beat(24),                                # 11.25 — телефон уходит, пауза
    strikes=[beat(24.5), beat(25)],              # зачёркивание RuStore и Google Play
    final=beat(26),                              # 12.1875 — «Только для своих.»
    chip=beat(27),                               # 12.65625 — «Релиз скоро»
    shine=13.60,                                 # блик по надписи
    end=beat(31),                                # 14.53125 — последний удар
)

RNG = np.random.default_rng(20261202)


# ---------- ноты ----------
_NI = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6,
       'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def midi(name):
    mt = re.fullmatch(r'([A-G][b#]?)(-?\d)', name)
    return 12 * (int(mt.group(2)) + 1) + _NI[mt.group(1)]


def hz(x):
    x = midi(x) if isinstance(x, str) else x
    return 440.0 * 2 ** ((x - 69) / 12)


def tt(n):
    return np.arange(n) / SR


def ns(sec):
    return max(1, int(round(sec * SR)))


def noise(n, rng=RNG):
    return rng.standard_normal(n)


# ---------- генераторы (PolyBLEP — без «цифровой грязи» на высоких нотах) ----------
def _blep(ph, dt):
    y = np.zeros_like(ph)
    a = ph < dt
    x = ph[a] / dt[a]
    y[a] = x + x - x * x - 1.0
    b = ph > 1.0 - dt
    x = (ph[b] - 1.0) / dt[b]
    y[b] = x * x + x + x + 1.0
    return y


def _phase(f, n, ph0):
    f = np.full(n, float(f)) if np.isscalar(f) else np.asarray(f, float)[:n]
    dt = f / SR
    ph = (ph0 + np.concatenate([[0.0], np.cumsum(dt)[:-1]])) % 1.0
    return ph, dt


def saw(f, n, ph0=0.0):
    ph, dt = _phase(f, n, ph0)
    return 2.0 * ph - 1.0 - _blep(ph, dt)


def pulse(f, n, ph0=0.0, pw=0.5):
    return 0.5 * (saw(f, n, ph0) - saw(f, n, (ph0 + pw) % 1.0))


def sine(f, n, ph0=0.0):
    f = np.full(n, float(f)) if np.isscalar(f) else np.asarray(f, float)[:n]
    return np.sin(2 * np.pi * (np.cumsum(f) / SR) + ph0)


def tri(f, n, ph0=0.0):
    ph, _ = _phase(f, n, ph0)
    return 2.0 * np.abs(2.0 * ph - 1.0) - 1.0


# ---------- огибающие ----------
def env(n, a=0.003, d=0.2, s=0.0, r=0.02):
    """Атака (линейно) → спад к уровню s (экспонента с постоянной d) → затухание r в конце."""
    t = tt(n)
    e = np.empty(n)
    na = min(n, max(1, int(a * SR)))
    e[:na] = np.sin(np.linspace(0, np.pi / 2, na, endpoint=False)) ** 2
    if n > na:
        e[na:] = s + (1 - s) * np.exp(-(t[na:] - t[na]) / max(d, 1e-4))
    nr = min(n, int(r * SR))
    if nr > 0:
        e[-nr:] *= np.cos(np.linspace(0, np.pi / 2, nr)) ** 2
    return e


def fade(x, a=0.002, r=0.01):
    n = x.shape[-1]
    g = np.ones(n)
    na, nr = min(n, int(a * SR)), min(n, int(r * SR))
    if na:
        g[:na] = np.linspace(0, 1, na)
    if nr:
        g[-nr:] *= np.linspace(1, 0, nr)
    return x * g


# ---------- фильтры ----------
def _sos(kind, f, order):
    if kind == 'bandpass':
        lo, hi = f
        return signal.butter(order, [max(10, lo), min(hi, SR * 0.45)], kind, fs=SR, output='sos')
    return signal.butter(order, min(max(10, f), SR * 0.45), kind, fs=SR, output='sos')


def lp(x, f, order=2):
    return signal.sosfilt(_sos('lowpass', f, order), x, axis=-1)


def hp(x, f, order=2):
    return signal.sosfilt(_sos('highpass', f, order), x, axis=-1)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(_sos('bandpass', (lo, hi), order), x, axis=-1)


_MODES = {'lp24': pb.LadderFilter.Mode.LPF24, 'lp12': pb.LadderFilter.Mode.LPF12, 'hp24': pb.LadderFilter.Mode.HPF24,
          'hp12': pb.LadderFilter.Mode.HPF12, 'bp24': pb.LadderFilter.Mode.BPF24, 'bp12': pb.LadderFilter.Mode.BPF12}


def sweep(x, cut, mode='lp24', res=0.2, drive=1.0, block=128):
    """Фильтр с движущейся частотой среза. cut — функция времени (с от начала звука) → Гц."""
    st = np.atleast_2d(x).astype(np.float32)
    flt = pb.LadderFilter(mode=_MODES[mode], cutoff_hz=1000, resonance=res, drive=drive)
    out = np.zeros_like(st)
    for i in range(0, st.shape[1], block):
        flt.cutoff_hz = float(np.clip(cut((i + block / 2) / SR), 20, SR * 0.45))
        out[:, i:i + block] = flt.process(st[:, i:i + block], SR, reset=(i == 0))
    return out if np.ndim(x) == 2 else out[0]


# ---------- стерео ----------
def stereo(x, pan=0.0):
    """Моно → стерео с панорамой (равная мощность, по центру — без потери уровня)."""
    if np.ndim(x) == 2:
        return x
    th = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(th) * np.sqrt(2), x * np.sin(th) * np.sqrt(2)])


def width(x, w=1.0):
    st = stereo(x)
    m, s = (st[0] + st[1]) / 2, (st[0] - st[1]) / 2 * w
    return np.stack([m + s, m - s])


def haas(x, ms=12.0, pan=0.0):
    """Псевдостерео для моно-звука: задержка одного канала."""
    d = int(ms / 1000 * SR)
    y = np.concatenate([x, np.zeros(d)])
    z = np.concatenate([np.zeros(d), x])
    st = np.stack([y, z]) if pan >= 0 else np.stack([z, y])
    return st


# ---------- пространство ----------
_IRC = {}


def ir(rt=2.2, pre=0.02, bright=0.5, seed=3):
    """Импульс зала: декоррелированный шум, низы гаснут медленнее верхов."""
    key = (round(rt, 3), round(pre, 3), round(bright, 3), seed)
    if key in _IRC:
        return _IRC[key]
    n = ns(rt * 1.15)
    t = tt(n)
    rng = np.random.default_rng(seed)
    out = np.zeros((2, n))
    for c in range(2):
        z = rng.standard_normal(n)
        lo = lp(z, 2200) * np.exp(-6.91 * t / rt)
        hi = hp(z, 2200) * np.exp(-6.91 * t / (rt * (0.30 + 0.45 * bright)))
        e = lo + hi * (0.55 + 0.6 * bright)
        e *= 1 - np.exp(-t / 0.008)
        out[c] = e
    out = np.concatenate([np.zeros((2, ns(pre))), out], axis=1)
    out /= np.sqrt(np.sum(out ** 2) / 2)
    _IRC[key] = out
    return out


def reverb(x, rt=2.2, pre=0.02, bright=0.5, seed=3):
    st = stereo(x)
    h = ir(rt, pre, bright, seed)
    n = st.shape[1]
    return np.stack([signal.fftconvolve(st[c], h[c])[:n] for c in range(2)])


def pingpong(x, d=0.75 * B, fb=0.42, taps=6, lpf=5000):
    """Задержка «пинг-понг»: повторы по очереди слева и справа, каждый темнее."""
    st = stereo(x)
    mono = (st[0] + st[1]) / 2
    y = np.zeros_like(st)
    tap = mono
    for k in range(1, taps + 1):
        tap = lp(tap, lpf, 1) * fb
        sh = int(round(k * d * SR))
        if sh >= len(tap):
            break
        y[k % 2, sh:] += tap[:-sh]
    return y


def duck(n, times, depth=0.6, rel=0.14, att=0.004):
    """«Качание» от бочки (сайдчейн): громкость проседает в момент удара и возвращается."""
    g = np.ones(n)
    for t0 in times:
        i0 = int(round(t0 * SR))
        if i0 >= n or i0 < 0:
            continue
        L = min(ns(rel * 6), n - i0)
        s = np.arange(L) / SR
        shape = 1 - depth * (1 - np.exp(-s / att)) * np.exp(-s / rel)
        if i0 > 0:   # мягкий заход за 3 мс до удара
            k = min(i0, ns(0.003))
            g[i0 - k:i0] = np.minimum(g[i0 - k:i0], 1 - depth * np.linspace(0, 0.35, k))
        g[i0:i0 + L] = np.minimum(g[i0:i0 + L], shape)
    return g


# ---------- барабаны ----------
def kick(f0=170, f1=50, tp=0.03, ta=0.22, click=0.6, drive=1.8, dur=0.5):
    n = ns(dur)
    t = tt(n)
    f = f1 + (f0 - f1) * np.exp(-t / tp)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / ta) * (1 - np.exp(-t / 0.0008))
    clk = hp(noise(n), 2500, 2) * np.exp(-t / 0.0035) * click
    x = np.tanh(drive * (body + clk)) / np.tanh(drive)
    return fade(x, 0.0, 0.03)


def clap(dur=0.55, tone=1.0):
    n = ns(dur)
    t = tt(n)
    z = noise(n)
    e = np.zeros(n)
    for o in (0.0, 0.0085, 0.0175, 0.027):
        e += np.where(t >= o, np.exp(-(t - o) / 0.0055), 0)
    e += np.where(t >= 0.027, 0.55 * np.exp(-(t - 0.027) / 0.12), 0)
    x = bp(z, 900, 3200, 2) * e + bp(z, 300, 900, 1) * np.exp(-t / 0.025) * 0.35 * tone
    return fade(x / 2.2, 0.0, 0.05)


def snare(dur=0.35, f=190):
    n = ns(dur)
    t = tt(n)
    nz = hp(noise(n), 1400, 2) * np.exp(-t / 0.11)
    body = (np.sin(2 * np.pi * f * t) * 0.8 + np.sin(2 * np.pi * f * 1.72 * t) * 0.35) * np.exp(-t / 0.045)
    return fade(np.tanh(1.4 * (nz * 0.65 + body)) * 0.8, 0.0, 0.03)


_HATF = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0]


def hat(open_=False, dur=None, bright=1.0):
    dur = dur or (0.38 if open_ else 0.07)
    n = ns(dur)
    t = tt(n)
    metal = sum(pulse(f * 2.0, n, RNG.random()) for f in _HATF)
    x = 0.55 * bp(metal, 6500, 14000, 2) + 0.6 * hp(noise(n), 8000, 2) * bright
    x *= np.exp(-t / (0.16 if open_ else 0.022)) * (1 - np.exp(-t / 0.0005))
    return fade(x * 0.7, 0.0, 0.01)


def crash(dur=2.4, decay=1.0):
    n = ns(dur)
    t = tt(n)
    metal = sum(pulse(f * 3.17, n, RNG.random()) for f in _HATF)
    x = 0.5 * hp(noise(n), 3500, 2) * np.exp(-t / decay) + 0.35 * bp(metal, 5000, 15000, 2) * np.exp(-t / (decay * 0.7))
    x *= 1 - np.exp(-t / 0.002)
    return fade(x, 0.0, 0.2)


def rev_crash(dur=1.2):
    """Перевёрнутая тарелка: нарастает и обрывается точно в момент удара (ставить на t_удара − dur)."""
    c = crash(dur + 0.4, 0.55)[:ns(dur)]
    return fade(c[::-1] * np.linspace(0.2, 1, ns(dur)) ** 1.5, 0.05, 0.004)


def tom(f=120, dur=0.4):
    n = ns(dur)
    t = tt(n)
    ff = f * (1 + 0.6 * np.exp(-t / 0.02))
    x = np.sin(2 * np.pi * np.cumsum(ff) / SR) * np.exp(-t / 0.16) + hp(noise(n), 2000) * np.exp(-t / 0.01) * 0.15
    return fade(np.tanh(1.3 * x), 0.0, 0.03)


# ---------- синтезаторы ----------
def supersaw(notes, dur, voices=7, detune=16.0, lpf=2400, a=0.2, r=0.35, seed=1):
    """Аккорд «суперпилой»: на каждую ноту 7 расстроенных пил, разнесённых по стерео."""
    n = ns(dur)
    rng = np.random.default_rng(seed)
    out = np.zeros((2, n))
    for nt in notes:
        f = hz(nt)
        for v in range(voices):
            k = (v - (voices - 1) / 2) / ((voices - 1) / 2)
            det = k * detune * (0.6 + 0.4 * abs(k))
            x = saw(f * 2 ** (det / 1200), n, rng.random())
            pan = k * 0.85
            out += stereo(x, pan) * (0.55 if v != (voices - 1) // 2 else 0.8)
    out /= (len(notes) * voices) ** 0.5 * 1.6
    out = lp(out, lpf, 2)
    return out * env(n, a, 10.0, 1.0, r)


def pluck(note, dur=0.28, bright=7000, dark=650, ftau=0.055, tau=0.16, det=7.0, pan=0.0):
    """Щипок: яркий в начале, быстро темнеет (смесь яркой и тёмной копии по огибающей)."""
    n = ns(dur)
    t = tt(n)
    f = hz(note)
    x = saw(f * 2 ** (det / 1200), n, RNG.random()) + saw(f * 2 ** (-det / 1200), n, RNG.random()) + 0.4 * pulse(f * 2, n, RNG.random(), 0.3)
    br, dk = lp(x, bright, 2), lp(x, dark, 2)
    y = dk + (br - dk) * np.exp(-t / ftau)
    y *= env(n, 0.002, tau, 0.0, 0.02)
    return stereo(y * 0.42, pan)


def fm_bell(note, dur=1.8, ratio=3.5, index=5.0, itau=0.22, decay=0.85, pan=0.0):
    n = ns(dur)
    t = tt(n)
    f = hz(note) if isinstance(note, str) else float(note)
    mod = np.sin(2 * np.pi * f * ratio * t) * index * np.exp(-t / itau)
    x = np.sin(2 * np.pi * f * t + mod) * env(n, 0.002, decay, 0.0, 0.05)
    x += 0.25 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t / (decay * 0.5))
    return stereo(x * 0.5, pan)


def sub(note, dur, a=0.004, r=0.03, drive=1.2):
    n = ns(dur)
    x = sine(hz(note), n) * env(n, a, 10.0, 1.0, r)
    return np.tanh(drive * x) / np.tanh(drive)


def bass_pluck(note, dur=0.22, cutoff=1100, tau=0.11):
    """Басовый щипок «тек-хаус»: пила + квадрат через фильтр с быстрым закрытием + саб."""
    n = ns(dur)
    t = tt(n)
    f = hz(note)
    x = 0.6 * saw(f, n, RNG.random()) + 0.4 * pulse(f, n, RNG.random(), 0.42)
    br, dk = lp(x, cutoff * 2.8, 2), lp(x, cutoff * 0.45, 2)
    y = (dk + (br - dk) * np.exp(-t / 0.045)) * env(n, 0.002, tau, 0.25, 0.03)
    y += 0.9 * sine(f, n) * env(n, 0.003, tau * 1.6, 0.4, 0.03)
    return np.tanh(1.5 * y) / np.tanh(1.5) * 0.8


def reese(note, dur, cutoff=420, det=14.0):
    n = ns(dur)
    f = hz(note)
    x = saw(f * 2 ** (det / 1200), n, RNG.random()) + saw(f * 2 ** (-det / 1200), n, RNG.random())
    x = lp(x, cutoff, 2) * 0.55 + sine(f, n) * 0.8
    return np.tanh(1.4 * x) / np.tanh(1.4) * env(n, 0.01, 10.0, 1.0, 0.05) * 0.75


# ---------- звуковые эффекты ----------
def whoosh(dur=0.5, f0=250, f1=6000, up=True, pan0=-0.6, pan1=0.6, res=0.35):
    n = ns(dur)
    t = tt(n)
    a, b = (f0, f1) if up else (f1, f0)
    y = sweep(noise(n), lambda s: a * (b / a) ** min(1, s / dur), 'bp12', res=res)
    y *= np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    pan = pan0 + (pan1 - pan0) * t / dur
    th = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    return np.stack([y * np.cos(th), y * np.sin(th)]) * 1.6


def riser(dur=1.0, f0=300, f1=9000, pitch=('F3', 'F5'), tone=0.25):
    n = ns(dur)
    t = tt(n)
    y = sweep(noise(n), lambda s: f0 * (f1 / f0) ** min(1, s / dur) ** 1.4, 'bp12', res=0.45)
    p0, p1 = hz(pitch[0]), hz(pitch[1])
    ff = p0 * (p1 / p0) ** ((t / dur) ** 1.6)
    y += tone * lp(saw(ff, n) + saw(ff * 1.005, n), 3500, 2)
    y *= (t / dur) ** 2.2
    return fade(width(stereo(y), 1.0) * 0.8, 0.0, 0.004)


def boom(dur=2.0, f0=78, f1=31, tau=0.9, drive=1.6):
    n = ns(dur)
    t = tt(n)
    f = f1 + (f0 - f1) * np.exp(-t / 0.18)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / tau) * (1 - np.exp(-t / 0.002))
    x += lp(noise(n), 180, 2) * np.exp(-t / 0.08) * 0.8
    return fade(np.tanh(drive * x) / np.tanh(drive), 0.0, 0.2)


def tick(f=2300, dur=0.06, click=0.5):
    n = ns(dur)
    t = tt(n)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.014) + hp(noise(n), 3500) * np.exp(-t / 0.0018) * click
    return fade(x * 0.6, 0.0005, 0.01)


def key_click(note, dur=0.12):
    """Клавиша ввода пароля: мягкий щелчок + короткий тон нужной высоты."""
    n = ns(dur)
    t = tt(n)
    f = hz(note)
    x = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 2 * t)) * np.exp(-t / 0.035)
    x += bp(noise(n), 2500, 7000) * np.exp(-t / 0.0025) * 0.7
    return fade(x * 0.5, 0.0005, 0.02)


def pop(dur=0.14, f0=380, f1=1350):
    n = ns(dur)
    t = tt(n)
    ff = f1 + (f0 - f1) * np.exp(-t / 0.012)
    x = np.sin(2 * np.pi * np.cumsum(ff) / SR) * np.exp(-t / 0.045) + hp(noise(n), 3000) * np.exp(-t / 0.002) * 0.4
    return fade(x * 0.7, 0.0005, 0.02)


def slash(dur=0.24):
    """Зачёркивание: шорох вниз по частоте + глухой «тук»."""
    n = ns(dur)
    t = tt(n)
    y = sweep(noise(n), lambda s: 9000 * (1400 / 9000) ** min(1, s / (dur * 0.8)), 'bp12', res=0.3)
    y *= np.exp(-t / 0.07) * (1 - np.exp(-t / 0.003))
    th = np.sin(2 * np.pi * 105 * t) * np.exp(-t / 0.05) * 0.8
    return fade((y * 1.5 + th) * 0.6, 0.0, 0.02)


def bolt():
    """Щелчок сейфового замка: глухой удар и два металлических щелчка засова."""
    n = ns(0.5)
    t = tt(n)
    x = np.sin(2 * np.pi * 62 * t) * np.exp(-t / 0.07) * 0.9
    for o, g in ((0.0, 1.0), (0.034, 0.65)):
        m = t >= o
        x[m] += bp(noise(n), 1800, 6500)[m] * np.exp(-(t[m] - o) / 0.006) * g
        x[m] += np.sin(2 * np.pi * 2650 * (t[m] - o)) * np.exp(-(t[m] - o) / 0.02) * 0.25 * g
    return fade(np.tanh(1.3 * x) * 0.8, 0.0, 0.05)


def sparkle(notes=('C7', 'Eb7', 'F7', 'Ab7', 'C8', 'Eb7', 'G7'), step=0.045, seed=9):
    rng = np.random.default_rng(seed)
    total = step * len(notes) + 1.2
    out = np.zeros((2, ns(total)))
    for i, nt in enumerate(notes):
        b_ = fm_bell(nt, 1.0, ratio=2.0, index=1.5, itau=0.1, decay=0.25, pan=rng.uniform(-0.7, 0.7))
        i0 = ns(i * step)
        out[:, i0:i0 + b_.shape[1]] += b_[:, :out.shape[1] - i0] * (0.6 + 0.4 * rng.random())
    return out * 0.5


# ---------- сведение ----------
class Mix:
    """Набор шин (дорожек); у каждой шины свои обработки и посылы на реверберацию."""

    def __init__(self, dur=DUR + TAIL):
        self.n = ns(dur)
        self.b = {}

    def bus(self, k):
        if k not in self.b:
            self.b[k] = np.zeros((2, self.n))
        return self.b[k]

    def add(self, k, x, t0, g=1.0, pan=0.0):
        st = stereo(np.asarray(x, float), pan) * g
        i0 = int(round(t0 * SR))
        if i0 < 0:
            st, i0 = st[:, -i0:], 0
        L = min(st.shape[1], self.n - i0)
        if L > 0:
            self.bus(k)[:, i0:i0 + L] += st[:, :L]


def limiter(x, ceiling_db=-1.0, look=0.004, rel=0.09):
    """Предельник с заглядыванием вперёд по пикам с 4-кратной передискретизацией (межсэмпловые пики)."""
    c = 10 ** (ceiling_db / 20)
    up = signal.resample_poly(x, 4, 1, axis=-1)
    n = x.shape[1]
    pk = np.max(np.abs(up), axis=0)[:n * 4].reshape(n, 4).max(axis=1)
    need = np.minimum(1.0, c / np.maximum(pk, 1e-9))
    L = ns(look)
    g = minimum_filter1d(need, size=2 * L + 1, mode='nearest')
    a = np.exp(-1.0 / (rel * SR))
    gs = np.empty(n)
    cur = 1.0
    for i in range(n):           # быстрое «вниз», плавное «вверх»
        v = g[i]
        cur = v if v < cur else a * cur + (1 - a) * v
        gs[i] = cur
    # сглаживаем ступеньки «вниз» коротким окном, не выходя за нужный уровень
    k = ns(0.0015)
    gs = np.minimum(gs, np.convolve(gs, np.ones(k) / k, mode='same'))
    return x * gs


def master(x, lufs=-14.0, ceiling=-1.0):
    """Мастеринг: срез инфранизов, моно-низ, мягкая «склейка» компрессором, громкость −14 LUFS, пики ≤ −1 dBTP."""
    import pyloudnorm as pyln
    x = hp(x, 28, 2)
    m, s = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2
    s = hp(s, 140, 2)                      # бас строго по центру — не пропадёт на моно-динамике телефона
    x = np.stack([m + s, m - s])
    x = pb.Compressor(threshold_db=-18, ratio=1.8, attack_ms=18, release_ms=160)(x.astype(np.float32), SR).astype(float)
    meter = pyln.Meter(SR)
    g = 1.0
    for _ in range(5):
        y = limiter(x * g, ceiling - 0.2)
        L = meter.integrated_loudness(y[:, :N].T)
        g *= 10 ** ((lufs - L) / 20)
    y = limiter(x * g, ceiling - 0.2)[:, :N]
    k = ns(0.42)                           # хвосты гаснут к 15,0 с — без обрыва
    y[:, -k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    return y


def write_wav(path, x):
    from scipy.io import wavfile
    y = np.clip(x, -1, 1)
    wavfile.write(path, SR, (y.T * 32767).astype(np.int16))
