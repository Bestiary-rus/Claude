"""Вариант «Cinematic»: гибрид трейлера и презентации Apple — 128 BPM, фа минор, без «четыре в пол».
Ритм держит остинато шестнадцатыми (стаккато струнных, акценты 3-3-2) и тайко на ключевых долях;
низкие «браамы» (стопка расстроенных пил, медленно открывающийся фильтр, перегруз) на дропе и в финале;
большие удары (бум + тарелка + аккорд + тайко) на сменах сцен.
Гармония: Fm — D♭ — E♭ | замок Fm — D♭ — E♭ → «Войти» A♭ | E♭ — Fm — D♭ | пауза D♭ | финал Fm — D♭ — E♭ — Fm.
Структура по монтажу сторис:
  такт 1      вступление: мягкий удар и колокола на волнах от значка, остинато пробивается сквозь фильтр,
              дробь тайко и подъём в дроп
  такты 2–3   дроп на въезде телефона: БРААМ Fm, тайко в полутемпе, остинато в две октавы (в такте 3 — и третья),
              медь marcato на акцентах 3-3-2; смены экранов — удары томов, щелчки нотами аккорда и короткие аккорды
  такт 4      «Ключ — только у тебя»: удар и щелчок замка, музыка сжимается: тиканье часов, сердцебиение (саб + стук),
              пароль набирается колокольчиками (C–F–A♭ | F–A♭–D♭ | E♭–G–B♭), тремоло струнных растёт к «Войти»
  такты 5–6   «Войти»: удар, сияющие колокола в ля-бемоль мажоре, всё раскрывается; «29 тем» и смены тем —
              короткие акценты (тайко + аккорд + щелчок) и восходящая мелодия колоколов B♭–E♭–C–F–A♭–D♭
  такт 7      пауза: удар — и всё, кроме гула, проваливается почти в тишину (−20 дБ, вместе с хвостами зала);
              два зачёркивания, шепардовский подъём, дробь
  такты 7–8   финал «Только для своих» — самый широкий и громкий: браамы Fm–D♭–E♭, медь, хор, остинато в три октавы;
              «Релиз скоро», блик, последний удар на 14,53 с с хвостом, который гаснет к 15 с
Перед каждым большим ударом — короткая «пустота» (перевёрнутая тарелка и подъёмы обрываются за 50 мс), на каждом
моменте монтажа — яркая атака: удар слышен и на динамике телефона, и по замерам qa.py.
Запуск: python v_cinematic.py [выход.wav]"""
import re
import sys
import numpy as np
from scipy import signal
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from wk import *  # noqa

OUT = sys.argv[1] if len(sys.argv) > 1 else 'cinematic.wav'
b = beat
RG = np.random.default_rng(20261203)

# ---------- гармония ----------
# lo — нижний слой остинато (виолончели), hi — верхний (альты/скрипки), pad — струнная подложка,
# br — стопка для браама, choir — хор финала, sub — нота саба (вся линия саба — 35–52 Гц)
CH = {
    'Fm': dict(lo=['F2', 'C3', 'F3', 'Ab3'], hi=['F3', 'C4', 'F4', 'Ab4'], pad=['F3', 'C4', 'F4', 'Ab4'],
               br=['F1', 'C2', 'F2', 'C3', 'F3', 'Ab3'], choir=['C4', 'F4', 'Ab4', 'C5'], sub='F1'),
    'Db': dict(lo=['Db2', 'Ab2', 'Db3', 'F3'], hi=['Db3', 'Ab3', 'Db4', 'F4'], pad=['Db3', 'Ab3', 'Db4', 'F4'],
               br=['Db2', 'Ab2', 'Db3', 'F3', 'Ab3'], choir=['Db4', 'F4', 'Ab4', 'Db5'], sub='Db1'),
    'Ab': dict(lo=['Ab2', 'Eb3', 'Ab3', 'C4'], hi=['Ab3', 'Eb4', 'Ab4', 'C5'], pad=['Ab2', 'Eb3', 'Ab3', 'C4', 'Eb4'],
               br=['Ab1', 'Eb2', 'Ab2', 'Eb3', 'C4'], choir=['C4', 'Eb4', 'Ab4', 'C5'], sub='Ab1'),
    'Eb': dict(lo=['Eb2', 'Bb2', 'Eb3', 'G3'], hi=['Eb3', 'Bb3', 'Eb4', 'G4'], pad=['Eb3', 'Bb3', 'Eb4', 'G4'],
               br=['Eb2', 'Bb2', 'Eb3', 'G3', 'Bb3'], choir=['Eb4', 'G4', 'Bb4', 'Eb5'], sub='Eb1'),
}
# аккорды по долям: (начало, конец, аккорд)
PROG = [(0, 4, 'Fm'),
        (4, 8, 'Fm'), (8, 10, 'Db'), (10, 12, 'Eb'),
        (12, 14, 'Fm'), (14, 15, 'Db'), (15, 16, 'Eb'),
        (16, 18, 'Ab'), (18, 20, 'Eb'), (20, 22, 'Fm'), (22, 24, 'Db'),
        (24, 26, 'Db'),
        (26, 28, 'Fm'), (28, 30, 'Db'), (30, 31, 'Eb'), (31, 32, 'Fm')]


def chord_at(x):
    for a, e, c in PROG:
        if a <= x + 1e-9 < e:
            return c
    return 'Fm'


def sh(nt, o):
    """Нота на o октав выше/ниже."""
    m_ = re.fullmatch(r'([A-G][b#]?)(-?\d)', nt)
    return m_.group(1) + str(int(m_.group(2)) + o)


def buf(dur):
    return np.zeros((2, ns(dur)))


def put(B_, x, t0, g=1.0, pan=0.0):
    st = stereo(np.asarray(x, float), pan) * g
    i0 = int(round(t0 * SR))
    L = min(st.shape[1], B_.shape[1] - i0)
    if L > 0:
        B_[:, i0:i0 + L] += st[:, :L]


def peq(x, f0, gain_db, q=1.0):
    """Колокольный эквалайзер (RBJ): подъём/провал вокруг f0."""
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * f0 / SR
    al = np.sin(w0) / (2 * q)
    bb = np.array([1 + al * A, -2 * np.cos(w0), 1 - al * A])
    aa = np.array([1 + al / A, -2 * np.cos(w0), 1 - al / A])
    return signal.lfilter(bb / aa[0], aa / aa[0], x, axis=-1)


# ===================== инструменты =====================
def spic(note, dur=0.17, tau=0.062, bright=1.0, rng=RG):
    """Спиккато струнных: три чуть расстроенных пилы (смычковая «пила»), щелчок смычка,
    яркая атака и быстрый спад — стаккато, а не «синтезаторный щипок»."""
    n = ns(dur)
    t = tt(n)
    f = hz(note)
    x = np.zeros(n)
    for d, g in ((-7.0, 0.8), (0.0, 1.0), (6.0, 0.8)):
        x += g * saw(f * 2 ** ((d + rng.uniform(-1.5, 1.5)) / 1200), n, rng.random())
    x /= 2.6
    cut = min(8000.0, max(2200.0, f * 11)) * bright
    y = lp(x, cut, 2)
    y += (lp(x, min(12000.0, cut * 1.8), 2) - y) * np.exp(-t / 0.014)
    bow = bp(rng.standard_normal(n), 2000, 8000, 1) * np.exp(-t / 0.008) * 0.16
    return (y + bow) * env(n, 0.005, tau, 0.0, 0.025)


def ens(notes, dur, a=0.3, r=0.4, lpf=2600, det=9.0, voices=5, vib=5.0, seed=0, spread=0.8):
    """Струнная группа: на ноту несколько пил со своей расстройкой и вибрато, разнесённых по стерео."""
    n = ns(dur)
    t = tt(n)
    rng = np.random.default_rng(seed)
    out = np.zeros((2, n))
    vin = np.clip(t / 0.35, 0, 1)
    for nt in notes:
        f = hz(nt)
        for v in range(voices):
            k = (v - (voices - 1) / 2) / ((voices - 1) / 2)
            cents = k * det + vib * vin * np.sin(2 * np.pi * (5.0 + rng.random()) * t + rng.random() * 6.283)
            x = saw(f * 2 ** (cents / 1200), n, rng.random())
            out += stereo(x, k * spread) * (0.8 if v != voices // 2 else 1.0)
    out /= np.sqrt(len(notes) * voices) * 1.6
    out = lp(out, lpf, 2)
    return out * env(n, a, 10.0, 1.0, r)


def trem(x, step=None, depth=0.6):
    """Тремоло смычком: быстрые повторы тридцать вторыми."""
    step = step or b(0.125)
    ph = (tt(x.shape[-1]) / step) % 1.0
    return x * (1 - depth * np.sin(np.pi * ph) ** 2)


def choir(notes, dur, a=0.35, r=0.45, seed=0):
    """Хор «а»: струнная группа с широким вибрато через три форманты гласной."""
    x = ens(notes, dur, a=a, r=r, lpf=6000, det=12.0, voices=5, vib=9.0, seed=seed)
    y = bp(x, 550, 1000, 1) + 0.6 * bp(x, 1000, 1400, 1) + 0.3 * bp(x, 2400, 3200, 1)
    return y * 1.8


def stab(notes, dur=0.45, tau=0.14, lpf=5000, seed=0):
    """Короткий аккорд-удар (медь + струнные marcato): яркая атака, быстро темнеет."""
    n = ns(dur)
    t = tt(n)
    x = ens(notes, dur, a=0.003, r=0.08, lpf=lpf, det=11.0, voices=5, vib=0.0, seed=seed)
    dk = lp(x, 1100, 2)
    y = dk + (x - dk) * np.exp(-t / 0.07)
    return y * env(n, 0.002, tau, 0.1, 0.1)


def braam(notes, dur, att=0.08, t_open=0.75, f0=160.0, f1=2400.0, res=0.3, drive=3.2, det=16.0, voices=5,
          hold=0.5, tail=0.55, seed=0):
    """Браам: стопка расстроенных пил с заходом высоты снизу (как медь), фильтр медленно открывается
    и чуть прикрывается к концу, затем перегруз — рычание, которое слышно и на телефоне."""
    n = ns(dur)
    t = tt(n)
    rng = np.random.default_rng(seed)
    bend = 2 ** (-45 * np.exp(-t / 0.07) / 1200)
    out = np.zeros((2, n))
    for nt in notes:
        f = hz(nt)
        for v in range(voices):
            k = (v - (voices - 1) / 2) / ((voices - 1) / 2)
            x = saw(f * bend * 2 ** ((k * det + rng.uniform(-2, 2)) / 1200), n, rng.random())
            out += stereo(x, k * 0.75) * (1.0 if v == voices // 2 else 0.75)
    out /= np.sqrt(len(notes) * voices)
    rel = max(1e-3, dur - t_open)

    def cut(s):
        return f0 * (f1 / f0) ** (min(1.0, s / t_open) ** 0.7) * (1 - 0.5 * min(1.0, max(0.0, s - t_open) / rel))
    y = sweep(out, cut, 'lp24', res=res, drive=1.0)
    y = lp(np.tanh(drive * y) / np.tanh(drive), 5200, 2)
    e = np.clip(t / att, 0, 1) ** 1.5 * np.where(t < hold, 1.0, np.exp(-(t - hold) / tail))
    return fade(y * e, 0.0, 0.08)


def taiko(f=60.0, dur=1.3, decay=0.42, slap=1.0, drive=1.5, rng=RG):
    """Тайко: мембрана с падающей высотой и неровными обертонами (1 : 1,59 : 2,14 : 2,65),
    шлепок кожи и щелчок палочки."""
    n = ns(dur)
    t = tt(n)
    ff = f * (1 + 0.8 * np.exp(-t / 0.02))
    ph = 2 * np.pi * np.cumsum(ff) / SR
    body = (np.sin(ph) * np.exp(-t / decay)
            + 0.42 * np.sin(1.59 * ph + 0.5) * np.exp(-t / (decay * 0.40))
            + 0.22 * np.sin(2.14 * ph + 1.3) * np.exp(-t / (decay * 0.22))
            + 0.12 * np.sin(2.65 * ph + 2.1) * np.exp(-t / (decay * 0.15)))
    body *= 1 - np.exp(-t / 0.0012)
    z = rng.standard_normal(n)
    skin = bp(z, 150, 1200, 2) * np.exp(-t / 0.028) * 0.7 * slap
    stick = bp(z, 1800, 6000, 1) * np.exp(-t / 0.0035) * 0.35 * slap
    x = body + skin + stick
    return fade(np.tanh(drive * x) / np.tanh(drive), 0.0, 0.08)


def taiko_ens(f=58.0, size=3, dur=1.4, decay=0.45, rng=RG):
    """Ансамбль тайко: несколько барабанов чуть врозь по высоте, времени и панораме."""
    offs = (0.0, 0.007, 0.012, 0.004)
    tun = (1.0, 1.05, 0.955, 1.10)
    pans = (0.0, -0.5, 0.5, 0.25)
    gs = (1.0, 0.7, 0.7, 0.5)
    out = np.zeros((2, ns(dur + 0.02)))
    for j in range(size):
        x = stereo(taiko(f * tun[j], dur, decay, rng=rng), pans[j]) * gs[j]
        i0 = int(round(offs[j] * SR))
        out[:, i0:i0 + x.shape[1]] += x[:, :out.shape[1] - i0]
    return out / (1 + 0.45 * (size - 1))


def big_snare():
    """Гибридный «трейлерный» малый: малый + хлопок (комната добавится на сведении)."""
    s = snare(0.45, f=180) * 0.8
    c = clap(0.6) * 0.9
    s = np.concatenate([s, np.zeros(len(c) - len(s))]) if len(c) > len(s) else s
    return s[:len(c)] + c


def heart(note='F1', g2=0.62):
    """Сердцебиение: два глухих толчка «тук-тук» в сабе, строй — нота аккорда. Чтобы его было слышно и на телефоне
    (динамик срезает всё ниже ~300 Гц), у толчка есть 3-я и 4-я гармоники, «стук» 150–1000 Гц и плотный перегруз."""
    n = ns(0.75)
    t = tt(n)
    x = np.zeros(n)
    for o, g in ((0.0, 1.0), (0.165, g2)):
        m = t >= o
        s = t[m] - o
        ff = hz(note) * (1 + 0.75 * np.exp(-s / 0.028))
        ph = 2 * np.pi * np.cumsum(ff) / SR
        x[m] += ((np.sin(ph) + 0.3 * np.sin(2 * ph + 0.4) + 0.6 * np.sin(3 * ph + 0.9) + 0.5 * np.sin(4 * ph))
                 * np.exp(-s / 0.09) * (1 - np.exp(-s / 0.004)) * g)
        x[m] += lp(RG.standard_normal(int(m.sum())), 320, 2) * np.exp(-s / 0.02) * 0.25 * g
        x[m] += bp(RG.standard_normal(int(m.sum())), 150, 1000, 2) * np.exp(-s / 0.03) * 1.5 * g      # стук
    return fade(np.tanh(3.0 * x) / np.tanh(3.0), 0.0, 0.05)


def clock_tick(f=3300.0, rng=RG):
    """Часы: короткий щелчок механизма с металлическим призвуком."""
    n = ns(0.07)
    t = tt(n)
    x = bp(rng.standard_normal(n), f * 0.6, f * 1.6, 2) * np.exp(-t / 0.003)
    x += (np.sin(2 * np.pi * f * t) * 0.5 + np.sin(2 * np.pi * f * 1.51 * t) * 0.22) * np.exp(-t / 0.008)
    x += np.sin(2 * np.pi * f * 0.25 * t) * np.exp(-t / 0.012) * 0.35          # деревянный «тук» корпуса
    return fade(x, 0.0002, 0.01)


def hum(notes, dur, lpf=300.0, seed=0):
    """Низкий гул паузы: синус + тёмные пилы, медленно «дышит» в четвертях."""
    n = ns(dur)
    t = tt(n)
    rng = np.random.default_rng(seed)
    x = np.zeros(n)
    for nt in notes:
        f = hz(nt)
        x += sine(f, n) + 0.55 * lp(saw(f * 1.003, n, rng.random()) + saw(f * 0.997, n, rng.random()), lpf, 2)
    x *= 1 + 0.18 * np.sin(2 * np.pi * (BPM / 60) * t)
    x = np.tanh(1.2 * x) / np.tanh(1.2)
    return x * env(n, 0.06, 10.0, 1.0, 0.25)


def shepard(dur, rate=1.6, f_lo=55.0, octs=7, center=520.0, sigma=1.0, seed=0):
    """Шепардовский подъём: октавные тоны бесконечно ползут вверх, окно по высоте прячет их появление и уход."""
    n = ns(dur)
    t = tt(n)
    rng = np.random.default_rng(seed)
    out = np.zeros((2, n))
    for k in range(octs):
        pos = (k + rate * t) % octs
        f = f_lo * 2 ** pos
        w = np.exp(-0.5 * (np.log2(f / center) / sigma) ** 2)
        for c, d in ((0, -4.0), (1, 4.0)):
            ph = 2 * np.pi * np.cumsum(f * 2 ** (d / 1200)) / SR + rng.random() * 6.283
            out[c] += w * (np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph))
    return out / 2.0


def sparkle2(notes, step=0.05, seed=9, decay=0.3):
    """Россыпь высоких колокольчиков по нотам аккорда."""
    rng = np.random.default_rng(seed)
    out = np.zeros((2, ns(step * len(notes) + 1.4)))
    for i, nt in enumerate(notes):
        x = fm_bell(nt, 1.2, ratio=2.0, index=1.4, itau=0.08, decay=decay, pan=rng.uniform(-0.7, 0.7))
        put(out, x, i * step, 0.6 + 0.4 * rng.random())
    return out * 0.5


def bsub(note, dur, a=0.012, r=0.08, drive=1.8):
    """Саб с гармониками: синус + тёмная пила через мягкое насыщение (на телефоне слышны обертона)."""
    n = ns(dur)
    f = hz(note)
    x = sine(f, n) + 0.25 * lp(saw(f, n, RG.random()), 240, 2)
    return np.tanh(drive * x) / np.tanh(drive) * env(n, a, 10.0, 1.0, r)


def snap(dur=0.12, body=1.0, rng=RG):
    """Акцент монтажа: короткий яркий шумовой удар (как щелчок плети) — подчёркивает момент, не перекрывая музыку."""
    n = ns(dur)
    t = tt(n)
    z = rng.standard_normal(n)
    x = hp(z, 1800, 2) * np.exp(-t / 0.011) + bp(z, 600, 2400, 1) * np.exp(-t / 0.02) * 0.45 * body
    return fade(x * (1 - np.exp(-t / 0.0004)), 0.0, 0.02) * 0.6


def shaker(tau=0.018, rng=RG):
    """Шейкер гибридной перкуссии: шум 5–14 кГц с мягкой атакой."""
    n = ns(0.09)
    t = tt(n)
    x = bp(rng.standard_normal(n), 5000, 14000, 2) * (1 - np.exp(-t / 0.004)) * np.exp(-t / tau)
    return fade(x, 0.0, 0.01)


def bolt2():
    """Щелчок сейфового замка (как bolt() из wk, но в строе фа минора): глухой удар C2 и два щелчка засова со звоном C7."""
    n = ns(0.5)
    t = tt(n)
    x = np.sin(2 * np.pi * hz('C2') * t) * np.exp(-t / 0.07) * 0.9
    for o, g in ((0.0, 1.0), (0.034, 0.65)):
        m = t >= o
        x[m] += bp(RG.standard_normal(n), 1800, 6500)[m] * np.exp(-(t[m] - o) / 0.006) * g
        x[m] += np.sin(2 * np.pi * hz('C7') * (t[m] - o)) * np.exp(-(t[m] - o) / 0.02) * 0.25 * g
    return fade(np.tanh(1.3 * x) * 0.8, 0.0, 0.05)


def lead_in(t_hit, dur=0.9, g=0.25, gap=0.05):
    """Перевёрнутая тарелка в удар — обрывается за gap до него: короткая «пустота» делает удар сильнее."""
    M.add('fx', rev_crash(dur), t_hit - gap - dur, g)


# ===================== партии =====================
# громкость шин на сведении (паузные шины p_hit/p_fx собираются уже с этими множителями)
TR0 = dict(ost=2.4, taiko=0.42, snare=1.6, boom=0.38, braam=0.7, sub=0.74, pad=0.95, choir=1.5, stab=1.5,
            bell=1.5, ui=1.4, fx=1.2, tick=1.4, heart=0.6, hum=0.5, shaker=1.0, snap=1.0, brass=1.5)
M = Mix()
lows = []          # большие низкие удары — по ним «приседают» саб и подложка
XF = 0.12          # смена аккорда в подложке/хоре: старый гаснет за 0.12 с от границы (с 0.3 с первые ~100 мс он звучал
                   # громче нового и тёрся с ним полутоном: C4–D♭4 на Fm→D♭, G4–A♭4 на E♭→Fm); хвост даёт зал

LO_PAT = [0, 0, 0, 0, 0, 0, 0, 0]          # виолончели: тоника шестнадцатыми
HI_PAT = [0, 1, 2, 0, 1, 2, 3, 1]          # альты: R-5-8 R-5-8 3-5 — группировка 3-3-2
ACC = [1.0, 0.55, 0.62, 0.92, 0.55, 0.62, 0.92, 0.6]
SHK = [0.45, 0.25, 0.8, 0.3]               # шейкер: акцент на «и»


def ost_note(k, layer, oct_=0):
    pos = int(round((k % 2) / 0.25)) % 8
    nt = CH[chord_at(k)][layer][(LO_PAT if layer == 'lo' else HI_PAT)[pos]]
    return (sh(nt, oct_) if oct_ else nt), ACC[pos]


def ostinato(b0, b1, layer='lo', g=1.0, oct_=0, pan=0.0, tau=0.062, bright=1.0, cresc=None, bus='ost'):
    for k in np.arange(b0, b1 - 1e-9, 0.25):
        nt, acc = ost_note(k, layer, oct_)
        gg = g * acc * (cresc(k) if cresc else 1.0)
        x = spic(nt, 0.17, tau * (1.25 if acc > 0.9 else 1.0), bright)
        M.add(bus, x, b(k) + RG.uniform(-0.0015, 0.0015), gg, pan=pan)


def shakers(b0, b1, g=1.0, cresc=None):
    for k in np.arange(b0, b1 - 1e-9, 0.25):
        v = SHK[int(round((k % 1) / 0.25)) % 4] * (cresc(k) if cresc else 1.0)
        M.add('shaker', shaker(), b(k), g * v, pan=0.3 if int(round(k * 4)) % 2 else -0.15)


GROOVE = [(0, 'L', 1.0), (3, 'M', 0.42), (6, 'L', 0.68), (8, 'S', 0.85), (8, 'L', 0.5),
          (10, 'M', 0.36), (11, 'M', 0.5), (14, 'L', 0.6), (15, 'H', 0.3)]


def drum(kind, t0, v, pan=None, bus='taiko'):
    if kind == 'L':
        M.add(bus, taiko_ens(hz('C2'), 3), t0, 0.9 * v)
        if v >= 0.55:
            lows.append(t0)
    elif kind == 'M':
        M.add(bus, taiko(hz('Ab2'), 0.8, 0.22, slap=1.3), t0, 0.55 * v, pan=-0.3 if pan is None else pan)
    elif kind == 'H':
        M.add(bus, taiko(hz('Eb3'), 0.6, 0.14, slap=1.5), t0, 0.45 * v, pan=0.35 if pan is None else pan)
    elif kind == 'S':
        M.add('snare', big_snare(), t0, 0.6 * v)


def groove(b0, b1, skip=(), scale=1.0):
    for bar0 in range(int(b0 // 4) * 4, int(np.ceil(b1)), 4):
        for pos, kind, v in GROOVE:
            k = bar0 + pos / 4
            if b0 - 1e-9 <= k < b1 - 1e-9 and not any(abs(k - s) < 1e-6 for s in skip):
                drum(kind, b(k), v * scale)


def brass(b0, b1, g=0.2):
    """Медь marcato на акцентах остинато 3-3-2: короткие аккорды октавой выше подложки (трубы/валторны)."""
    for k in np.arange(b0, b1 - 1e-9, 0.25):
        pos = int(round((k % 2) / 0.25)) % 8
        if pos in (0, 3, 6):
            notes = [sh(x, 1) for x in CH[chord_at(k)]['pad'][1:]]
            M.add('brass', stab(notes, 0.22, tau=0.07, lpf=5200, seed=int(k * 4)), b(k), g * (1.0 if pos == 0 else 0.8))


def accent(t0, g=1.0, body=1.0):
    M.add('snap', snap(body=body), t0, g)


def big_hit(t0, chord, size=1.0, bright=1.0, seed=0):
    """Большой удар смены сцены: бум + ансамбль тайко + тарелка + аккорд + яркий щелчок."""
    M.add('boom', boom(1.6 + 0.8 * size, f0=82, f1=32, tau=0.5 + 0.4 * size, drive=1.8), t0, 0.7 * size)
    M.add('taiko', taiko_ens(hz('C2'), 3, dur=1.6, decay=0.55), t0, 1.0 * size)
    M.add('fx', crash(2.6, 1.0 + 0.4 * size), t0, 0.36 * size * bright)
    notes = [sh(x, 1) for x in CH[chord]['pad']] if bright > 1.0 else CH[chord]['pad']
    M.add('stab', stab(notes, 0.6, tau=0.2, lpf=4200 * bright, seed=seed), t0, 0.55 * size)
    accent(t0, 0.9 * size)
    lows.append(t0)


# ---------- такт 1: вступление ----------
M.add('boom', boom(2.4, f0=68, f1=32, tau=0.8, drive=1.5), 0.0, 0.45)            # появление значка
M.add('taiko', taiko_ens(hz('C2'), 2, dur=1.6, decay=0.6), 0.0, 0.5)
M.add('fx', crash(2.6, 1.3), 0.0, 0.1)
accent(0.0, 0.5)
lows.append(0.0)
for i, (t0, nt) in enumerate(zip(EV['rings'], ('F5', 'C6', 'F6'))):                # волны от значка — колокола
    # ratio 2 → обертоны f, 3f, 5f (5f ≈ −14 дБ и гаснет за 60 мс); при ratio 3.5 и index 2.4 главными были 2.5f/4.5f —
    # для F5/C6/F6 это A6, E7, D8: верх звучал как до мажор поверх A♭3 подложки
    x = fm_bell(nt, 2.2, ratio=2.0, index=1.3, itau=0.06, decay=0.85, pan=(-0.2, 0.2, 0.0)[i])
    M.add('bell', x, t0, 0.30 - 0.04 * i)
    M.add('echo', x, t0, 0.2)
p = ens(['F2', 'C3', 'F3', 'Ab3', 'C4'], b(4) + 0.5, a=1.0, r=0.45, lpf=7000, seed=11)   # подложка раскрывается
p = sweep(p, lambda s: 220 * (3200 / 220) ** min(1.0, s / b(4)), 'lp24', res=0.15)
M.add('pad', p, 0.0, 0.55)
M.add('sub', bsub('F1', b(4), a=0.6, r=0.1), 0.0, 0.3)
ib = buf(b(4) + 0.4)                                                                 # остинато сквозь фильтр
for k in np.arange(0, 4, 0.25):
    nt, acc = ost_note(k, 'lo')
    put(ib, spic(nt), b(k), acc * (0.45 + 0.55 * k / 4), pan=0.25)
    if k >= 2:
        nt, acc = ost_note(k, 'hi')
        put(ib, spic(nt), b(k), 0.7 * acc * (k - 1.75) / 2.25, pan=-0.3)
ib = sweep(ib, lambda s: 280 * (7000 / 280) ** min(1.0, (s / b(4)) ** 1.4), 'lp24', res=0.12)
M.add('ost', ib, 0.0, 1.0)
shakers(2, 4, g=0.7, cresc=lambda k: 0.2 + 0.8 * (k - 2) / 2)
M.add('fx', whoosh(0.55, 350, 5000, True, 0.3, -0.7), EV['fly'] - 0.08, 0.2)       # значок улетает в шапку
for k, kind, v in ((2.0, 'L', 0.5), (2.5, 'M', 0.4), (3.0, 'M', 0.5), (3.25, 'M', 0.55), (3.5, 'H', 0.65), (3.75, 'H', 0.8)):
    drum(kind, b(k), v)                                                              # дробь в дроп
M.add('fx', riser(b(2) - 0.06, 300, 8000, ('F3', 'F5'), 0.08), b(2), 0.3)
lead_in(EV['drop'], 1.1, 0.25)

# ---------- такты 2–3: дроп ----------
big_hit(EV['drop'], 'Fm', 1.0, seed=4)
M.add('braam', braam(CH['Fm']['br'], b(3), att=0.06, t_open=0.8, hold=0.5, tail=0.5, seed=4), EV['drop'], 0.75)
M.add('fx', whoosh(0.45, 300, 4500, True, 0, 0), EV['drop'] - 0.47, 0.15)          # въезд телефона — до удара
ostinato(4, 12, 'lo', g=0.7, pan=0.25)
ostinato(4, 12, 'hi', g=0.8, pan=-0.3)
brass(5, 12, 0.8)
ostinato(8, 12, 'hi', g=0.22, oct_=1, pan=0.4, bright=0.8)                             # такт 3: скрипки октавой выше
shakers(4, 12)
groove(4, 12, skip=(4,))
for a, e, c in PROG:
    if 4 <= a < 12:
        M.add('pad', ens(CH[c]['pad'], b(e - a) + XF, a=0.1, r=XF, lpf=2600, seed=a), b(a), 0.24)
        M.add('sub', bsub(CH[c]['sub'], b(e - a) + 0.03, r=0.04), b(a), 0.42)
for i, (t0, kind, nt) in enumerate(zip(EV['sections'], ('H', 'L', 'M', 'L'), ('C7', 'Db7', 'F7', 'Eb7'))):
    c = chord_at(t0 / B)                                                             # смены экранов
    if kind != 'L':
        drum(kind, t0, 0.8)
    M.add('ui', tick(hz(nt), 0.07, click=0.8), t0, 0.3, pan=(0.25, -0.25)[i % 2])
    M.add('stab', stab(CH[c]['pad'], 0.3, tau=0.09, seed=20 + i), t0, 0.22)
    accent(t0, 0.45)
M.add('fx', crash(1.8, 0.7), EV['sections'][1], 0.14)
lead_in(EV['lock'], 0.6, 0.2)

# ---------- такт 4: замок ----------
big_hit(EV['lock'], 'Fm', 0.85, bright=0.8, seed=12)
M.add('fx', bolt2(), EV['lock'], 0.55)
for i, k in enumerate(np.arange(12.5, 16, 0.5)):                                      # часы: «так» — «тик»
    M.add('tick', clock_tick(hz('Ab7') if i % 2 else hz('F7')), b(k), 0.4 + 0.25 * (k - 12) / 4, pan=0.2 if i % 2 else -0.2)
for k, g, nt in ((13, 0.55, 'F1'), (14, 0.7, 'F1'), (15, 0.85, 'Eb1')):                # сердцебиение
    M.add('heart', heart(nt), b(k), g)
tr = buf(b(4) + 0.4)                                                                 # тремоло растёт к «Войти»
for a, e, c in PROG:
    if 12 <= a < 16:
        put(tr, trem(ens(CH[c]['pad'], b(e - a) + 0.12, a=0.06, r=0.1, lpf=2000, det=8.0, seed=30 + a), depth=0.7), b(a - 12))
tr *= 0.25 + 0.75 * np.clip(tt(tr.shape[1]) / b(4), 0, 1) ** 1.6
tr = sweep(tr, lambda s: 600 * (4000 / 600) ** (min(1.0, s / b(4)) ** 1.3), 'lp24', res=0.15)
M.add('pad', tr, EV['lock'], 0.95)                    # единственная гармония такта — должна быть слышна над щелчками
ostinato(15, 16, 'lo', g=0.7, pan=0.25, cresc=lambda k: 0.3 + 0.7 * (k - 15))       # пульс возвращается
DOTS = ('C5', 'F5', 'Ab5', 'F5', 'Ab5', 'Db6', 'Eb6', 'G6', 'Bb6')                      # Fm | D♭ | E♭ — по звукам аккорда
for i, (t0, nt) in enumerate(zip(EV['dots'], DOTS)):
    M.add('bell', fm_bell(nt, 1.0, ratio=2.0, index=1.8, itau=0.05, decay=0.3, pan=-0.35 + 0.08 * i), t0, 0.22 + 0.015 * i)
    M.add('ui', key_click(nt, 0.1), t0, 0.35 if i else 0.6)
    accent(t0, 0.3 if i else 0.5, body=0.3)
M.add('fx', riser(b(2) - 0.06, 400, 7000, ('C4', 'C6'), 0.0), b(14), 0.18)
lead_in(EV['unlock'], 0.9, 0.25)

# ---------- такты 5–6: «Войти» и темы ----------
big_hit(EV['unlock'], 'Ab', 1.0, bright=1.2, seed=16)
for i, nt in enumerate(('Ab5', 'C6', 'Eb6', 'Ab6', 'C7', 'Eb7')):                     # сияющие колокола
    M.add('bell', fm_bell(nt, 2.4, ratio=2.0, index=2.4, itau=0.12, decay=0.6, pan=(-0.6, -0.35, -0.1, 0.1, 0.35, 0.6)[i]),
          EV['unlock'] + i * 0.03, 0.34 - 0.03 * i)
# E♭ — общий звук A♭ и E♭: не трётся со следующим аккордом. index 1.4: металлический призвук остаётся (2.5f = G5, 4.5f = F6),
# а боковые 9.5f/11.5f (G♭7, A7 — вне лада) уходят ниже −20 дБ (при index 3.0 были −6 дБ на атаке)
M.add('bell', fm_bell('Eb4', 2.8, ratio=3.5, index=1.4, itau=0.15, decay=1.4), EV['unlock'], 0.3)
M.add('bell', sparkle2(('Eb7', 'Ab7', 'C7', 'Eb7', 'Ab6', 'C7')), EV['unlock'] + 0.12, 0.25)
M.add('fx', whoosh(0.45, 500, 7000, True, -0.4, 0.4), EV['unlock'] - 0.47, 0.12)
ostinato(16, 24, 'lo', g=0.6, pan=0.25)
ostinato(16, 24, 'hi', g=0.72, pan=-0.3)
shakers(16, 24, g=0.9)
groove(16, 24, skip=(16,), scale=0.85)
for a, e, c in PROG:
    if 16 <= a < 24:
        x = ens(CH[c]['pad'], b(e - a) + XF, a=0.1 if a > 16 else 0.4, r=XF, lpf=3000, seed=a)
        if a == 16:
            x = sweep(x, lambda s: 900 * (4500 / 900) ** min(1.0, s / b(2)), 'lp24', res=0.1)   # раскрытие
        M.add('pad', x, b(a), 0.3)
        M.add('sub', bsub(CH[c]['sub'], b(e - a) + 0.03, r=0.04), b(a), 0.42)
FLIP = list(zip([EV['themes']] + EV['flips'], ('L', 'M', 'L', 'M', 'L', 'H'), ('Bb5', 'Eb6', 'C6', 'F6', 'Ab6', 'Db7')))
for i, (t0, kind, nt) in enumerate(FLIP):                                            # «29 тем» и смены тем
    c = chord_at(t0 / B)
    if kind != 'L':
        drum(kind, t0, 0.8)
    M.add('stab', stab(CH[c]['pad'], 0.32, tau=0.1, seed=40 + i), t0, 0.3)
    M.add('bell', fm_bell(nt, 1.4, ratio=2.0, index=2.0, itau=0.07, decay=0.35, pan=(-0.3, 0.3)[i % 2]), t0, 0.18)
    M.add('ui', whoosh(0.22, 1500, 8000, True, -0.5 if i % 2 else 0.5, 0.5 if i % 2 else -0.5, 0.25), t0 - 0.23, 0.08)
    accent(t0, 0.5)
M.add('fx', crash(2.0, 0.8), EV['themes'], 0.14)
for k, kind, v in ((23.5, 'M', 0.55), (23.75, 'H', 0.7)):
    drum(kind, b(k), v)
lead_in(EV['brk'], 0.9, 0.25)

# ---------- такт 7: пауза ----------
# удар (шина p_hit), затем всё остальное на сведении проваливается почти в тишину — остаются гул и звуки паузы (p_fx)
# хвосты удара короткие (бум 0.18 с, тайко 0.2 с, тарелка 0.2 с): иначе они сами заполняют паузу и провала не слышно
M.add('p_hit', boom(1.4, f0=90, f1=28, tau=0.18, drive=1.6) * 0.55 * TR0['boom'], EV['brk'])
M.add('p_hit', taiko_ens(hz('Db2'), 3, dur=1.2, decay=0.2) * 0.85 * TR0['taiko'], EV['brk'])
lows.append(EV['brk'])
M.add('p_hit', crash(1.0, 0.2) * 0.25 * TR0['fx'], EV['brk'])
M.add('p_hit', snap() * 0.8 * TR0['snap'], EV['brk'])
M.add('p_hit', stab(CH['Db']['pad'], 0.35, tau=0.08, seed=24) * 0.35 * TR0['stab'], EV['brk'])
M.add('p_hit', whoosh(0.6, 5000, 250, False, 0, 0) * 0.12 * TR0['fx'], EV['brk'] + 0.02)     # телефон уходит вниз
M.add('hum', hum(['Db2', 'Ab2'], b(2) + 0.1, lpf=240.0), EV['brk'], 0.2)                       # провал: низкий гул
for i, t0 in enumerate(EV['strikes']):                                                 # два зачёркивания
    M.add('p_fx', slash() * 0.45 * TR0['fx'], t0 - 0.004)
    M.add('p_fx', tick(hz('Ab6'), 0.05, click=1.0) * 0.3 * TR0['ui'], t0)
    M.add('p_fx', taiko(hz('Ab2'), 0.5, 0.15, slap=1.3) * 0.12 * TR0['taiko'], t0, pan=(-0.3, 0.3)[i])
    M.add('p_fx', snap() * 0.45 * TR0['snap'], t0)                                 # щелчок — короткий, паузу не заполняет
sp = shepard(b(1.5) - 0.04, rate=1.6)                                                  # шепардовский подъём
sp *= np.linspace(0, 1, sp.shape[1]) ** 2.2
M.add('p_fx', fade(sp, 0.05, 0.004) * 0.35 * TR0['fx'], EV['strikes'][0])
M.add('p_fx', riser(b(1.5) - 0.06, 500, 9000, ('C5', 'C6'), 0.0) * 0.25 * TR0['fx'], EV['strikes'][0])
M.add('p_fx', rev_crash(b(1)) * 0.28 * TR0['fx'], EV['final'] - 0.05 - b(1))
for k, kind, v in ((25.5, 'M', 0.45), (25.75, 'H', 0.6), (25.875, 'H', 0.7)):
    drum(kind, b(k), v * TR0['taiko'], bus='p_fx')

# ---------- такты 7–8: финал ----------
big_hit(EV['final'], 'Fm', 1.25, bright=1.2, seed=26)
M.add('taiko', taiko_ens(hz('F2'), 3, dur=1.2, decay=0.35), EV['final'], 0.45)
M.add('fx', crash(3.0, 1.4), EV['final'], 0.18)
# в финале середину (300–3000 Гц) держит остинато: браамы на 2.4 дБ тише прежнего, остинато на 1.6 дБ громче —
# иначе браамы и хор закрывали шестнадцатые и кульминация теряла ритмический драйв
M.add('braam', braam(CH['Fm']['br'] + ['C4'], b(2) + 0.1, att=0.05, t_open=0.6, hold=0.55, tail=0.35, drive=3.6, seed=26), EV['final'], 0.68)
M.add('braam', braam(CH['Db']['br'], b(2) + 0.1, att=0.06, t_open=0.6, hold=0.6, tail=0.35, seed=28), b(28), 0.54)
M.add('braam', braam(CH['Eb']['br'], b(1) + 0.05, att=0.04, t_open=0.35, hold=0.3, tail=0.2, seed=30), b(30), 0.51)
ostinato(26, 31, 'lo', g=0.82, pan=0.25)
ostinato(26, 31, 'hi', g=0.96, pan=-0.3)
ostinato(26, 31, 'hi', g=0.38, oct_=1, pan=0.4, bright=0.8)                           # скрипки октавой выше
brass(26.75, 31, 0.6)
shakers(26, 31, g=1.1)
groove(26, 31, skip=(26,))
for a, e, c in PROG:
    # подложка и хор доходят до последнего Fm (он звенит до конца трека). E♭ гаснет за 60 мс ДО последнего удара —
    # короткая «пустота», как у перевёрнутой тарелки: иначе его G4 ещё ~150 мс тёрся полутоном с A♭4 удара
    if 26 <= a < 32:
        tl, rl = (0.0, 0.06) if e == 31 else ((0.3, 0.3) if a == 31 else (XF, XF))
        M.add('pad', width(ens(CH[c]['pad'] + [sh(CH[c]['pad'][1], 1)], b(e - a) + tl, a=0.02 if a == 31 else 0.08, r=rl,
                               lpf=3200, seed=a), 1.4), b(a), 0.34)
        M.add('choir', choir(CH[c]['choir'], b(e - a) + tl, a=0.02 if a == 31 else (0.2 if a == 26 else 0.12), r=rl, seed=a),
              b(a), 0.21)
        if a < 31:                                                                     # у последнего удара свой саб
            M.add('sub', bsub(CH[c]['sub'], b(e - a) + 0.03, r=0.04), b(a), 0.45)
M.add('ui', pop(), EV['chip'], 0.5)                                                    # «Релиз скоро»
M.add('bell', fm_bell('C7', 1.2, ratio=2.0, index=1.4, decay=0.4), EV['chip'] + 0.01, 0.22)
drum('H', EV['chip'], 0.9)
accent(EV['chip'], 0.8)
M.add('bell', sparkle2(('F6', 'Ab6', 'Db7', 'F7', 'Ab7', 'Db7', 'F7')), EV['shine'], 0.28)   # блик (D♭)
lead_in(EV['end'], 0.6, 0.22)
big_hit(EV['end'], 'Fm', 1.1, seed=31)                                                  # последний удар
M.add('braam', braam(['F1', 'F2', 'C3', 'F3', 'Ab3'], 0.6, att=0.01, t_open=0.15, f0=400, f1=2400, hold=0.1, tail=0.25, seed=31), EV['end'], 0.7)
for i, nt in enumerate(('F5', 'C6', 'F6')):                                              # без мажорной терции A сверху
    M.add('bell', fm_bell(nt, 1.2, ratio=2.0, index=1.3, itau=0.06, decay=0.6), EV['end'] + 0.01 * i, 0.2)
M.add('sub', bsub('F1', 0.5, r=0.3), EV['end'], 0.5)

# ===================== сведение =====================
n = M.n
lowT = sorted(set(lows))
for k, g in (('sub', duck(n, lowT, 0.75, 0.16)), ('pad', duck(n, lowT, 0.4, 0.2)), ('choir', duck(n, lowT, 0.4, 0.2)),
             ('ost', duck(n, lowT, 0.25, 0.12)), ('hum', duck(n, lowT, 0.6, 0.2))):
    if k in M.b:
        M.b[k] *= g
M.b['ost'] = peq(peq(hp(M.b['ost'], 95, 2), 330, -3.5, 0.8), 2600, 2.5, 1.2)       # меньше «коробки», больше смычка
M.b['pad'] = hp(M.b['pad'], 200, 2)
M.b['brass'] = hp(M.b['brass'], 280, 2)
M.b['braam'] = peq(peq(peq(hp(M.b['braam'], 32, 2), 300, -3.0, 0.8), 700, 2.0, 0.9), 1600, 3.0, 1.0)   # меньше «каши», больше рыка
M.b['bell'] = hp(M.b['bell'] + pingpong(M.bus('echo'), d=0.75 * B, fb=0.4) * 0.6, 280, 2)
del M.b['echo']
PAUSE = ('hum', 'p_hit', 'p_fx')
cut = np.ones(n)                       # пауза: всё, кроме звуков паузы, проваливается почти в тишину (−20 дБ)
i0, i1 = int(round((EV['brk'] + 0.07) * SR)), int(round((EV['final'] - 0.003) * SR))
cut[i0:i1] = 0.1
cut[i0:i0 + ns(0.09)] = np.linspace(1, 0.1, ns(0.09))
for k in M.b:
    if k not in PAUSE:
        M.b[k] *= cut
hall = reverb(M.bus('pad') * 0.3 + M.bus('ost') * 0.12 + M.bus('bell') * 0.5 + M.bus('stab') * 0.3 + M.bus('taiko') * 0.16
              + M.bus('snare') * 0.25 + M.bus('braam') * 0.08 + M.bus('choir') * 0.4 + M.bus('ui') * 0.2 + M.bus('fx') * 0.1
              + M.bus('tick') * 0.25 + M.bus('snap') * 0.2 + M.bus('brass') * 0.25, rt=3.0, pre=0.03, bright=0.6) * cut
hall += reverb(hp(M.bus('p_hit') * 0.2 + M.bus('p_fx') * 0.3, 180, 2), rt=3.0, pre=0.03, bright=0.6)   # в паузе зал без гула
room = reverb(M.bus('taiko') * 0.2 + M.bus('snare') * 0.35 + M.bus('shaker') * 0.3, rt=1.2, pre=0.01, bright=0.6, seed=5) * cut
for k, g in TR0.items():
    if k in M.b:
        M.b[k] *= g
hall *= 1.3
room *= 1.0
mix = sum(M.bus(k) for k in M.b) + hall + room


def _db(x):
    return 20 * np.log10(np.sqrt(np.mean(x[:, :N] ** 2)) + 1e-12)


print('уровни шин (RMS, dB): ' + ' · '.join(f'{k} {_db(M.b[k]):.1f}' for k in sorted(M.b, key=lambda k: -_db(M.b[k])))
      + f' · hall {_db(hall):.1f} · room {_db(room):.1f}')
# низ строго в моно (ниже ~160 Гц), затем предуровень −22 LUFS: компрессор мастеринга лишь «склеивает», не сминая удары
mm, ss = (mix[0] + mix[1]) / 2, hp((mix[0] - mix[1]) / 2, 160, 4)
mix = np.stack([mm + ss, mm - ss])
import pyloudnorm as pyln  # noqa: E402
pre = pyln.Meter(SR).integrated_loudness(mix[:, :N].T)
mix *= 10 ** ((-22.0 - pre) / 20)
print(f'сумма до мастеринга: {pre:.1f} LUFS → −22 LUFS, пик {20 * np.log10(np.max(np.abs(mix)) + 1e-12):.1f} dB')
out = master(mix, lufs=-14.0, ceiling=-1.0)
write_wav(OUT, out)
print('записано: ' + OUT)
