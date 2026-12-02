"""Вариант «Phonk»: дрифт-фонк в полутемпе — 128 BPM, фа минор, Fm–Fm–D♭–E♭ (по полтакта).
Главный мотив — 808-коровья колокольня (два квадрата в отношении 540:800 Гц через полосовой фильтр):
рифф шестнадцатыми, акценты 3-3-2 идут по звукам аккорда вверх, ответ — вниз.
Структура по монтажу сторис:
  такт 1      вступление: удар и низкий гул, три звона колокольни на волнах от значка (ноты будущего риффа F–A♭–C),
              хоровой пэд раскрывается фильтром, подъём и дробь в дроп
  такты 2–3   дроп на въезде телефона: бочка и 808 с синкопами и глиссандо, клэп на 3-ю долю, трэп-хэты с дробями, рифф;
              на сменах экранов — щелчки нотами аккорда
  такт 4      «Ключ — только у тебя»: щелчок замка, рифф замолкает — только 808 и тикающие хэты, пароль набирается нотами,
              808 скользит вверх в «Войти»
  такты 5–6   «Войти»: удар, полный бит и рифф возвращаются; «29 тем» и смены тем — короткие звонкие акценты по нотам аккорда
  такт 7      пауза: удар, «остановка плёнки» у риффа и нырок 808, два зачёркивания, подъём
  такты 7–8   финальный дроп на «Только для своих» — самый плотный (рифф удвоен октавой ниже); последний удар на 14,53 с
Запуск: python v_phonk.py [выход.wav]"""
import sys
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from wk import *  # noqa

OUT = sys.argv[1] if len(sys.argv) > 1 else 'phonk.wav'
b = beat

# ---------- гармония ----------
CH = {
    'Fm': dict(pad=['F3', 'C4', 'F4', 'Ab4'], choir=['C4', 'F4', 'Ab4']),
    'Db': dict(pad=['Db3', 'Ab3', 'Db4', 'F4'], choir=['Db4', 'F4', 'Ab4']),
    'Eb': dict(pad=['Eb3', 'Bb3', 'Eb4', 'G4'], choir=['Eb4', 'G4', 'Bb4']),
}
# аккорды по долям: (начало, конец, аккорд)
PROG = [(0, 4, 'Fm'),
        (4, 6, 'Fm'), (6, 8, 'Fm'), (8, 10, 'Db'), (10, 12, 'Eb'),
        (12, 16, 'Fm'),
        (16, 18, 'Fm'), (18, 20, 'Fm'), (20, 22, 'Db'), (22, 24, 'Eb'),
        (24, 26, 'Db'),
        (26, 28, 'Fm'), (28, 30, 'Db'), (30, 31, 'Eb'), (31, 32, 'Fm')]


def chord_at(x):
    for a, e, c in PROG:
        if a <= x < e:
            return c
    return 'Fm'


def octv(nt, k):
    return nt[:-1] + str(int(nt[-1]) + k)


# рифф колокольни: ячейки по полтакта, (шестнадцатая, нота, сила). Ритм x.xx.xx. — акценты 3-3-2 на 0, 3, 6.
# На долях и восьмых — только звуки аккорда; проходящие (B♭ над Fm, A♭ и C над E♭) — на слабых шестнадцатых.
# Нота G в риффе не используется: верхний тон колокольни (×1,48) дал бы D, которого нет в фа миноре.
CELL = {
    'A': [(0, 'F5', 1.0), (2, 'C5', .55), (3, 'Ab5', .9), (5, 'C5', .55), (6, 'C6', .95)],                  # Fm: вверх F–A♭–C
    'B': [(0, 'Ab5', 1.0), (2, 'C5', .55), (3, 'Bb5', .85), (5, 'C5', .55), (6, 'F5', .95)],                # Fm: ответ вниз
    'C': [(0, 'F5', 1.0), (2, 'Db5', .55), (3, 'Ab5', .9), (5, 'Db5', .55), (6, 'Db6', .95)],               # D♭: вверх F–A♭–D♭
    'D': [(0, 'Bb5', 1.0), (2, 'Eb5', .55), (3, 'Ab5', .8), (5, 'Bb4', .55), (6, 'Eb5', .95), (7, 'C5', .6)],  # E♭: вниз и подхват
}
CELL_CHORD = dict(A='Fm', B='Fm', C='Db', D='Eb')


# ---------- свои инструменты ----------
COW = 800.0 / 540.0      # отношение частот двух квадратов у 808-колокольни (≈ на 22 цента уже квинты — металлический звон)


def cowbell(note, vel=1.0, tau=0.10, dur=0.5, pan=0.0, bright=1.0):
    """808-колокольня: два квадрата (нижний — нота, верхний ×1,48) → полосовой фильтр → двухступенчатый спад."""
    n = ns(dur)
    t = tt(n)
    f1 = hz(note)
    x = pulse(f1, n, RNG.random()) + 0.85 * pulse(f1 * COW, n, RNG.random())
    x = bp(x, f1 * 0.75, 4300 * bright, 2)
    x = lp(x, 6000, 1)
    k = (540.0 / f1) ** 0.5                           # нота ниже — звон длиннее (как у сэмпла, сыгранного ниже)
    e = (0.55 * np.exp(-t / 0.012) + 0.45 * np.exp(-t / (tau * k))) * (1 - np.exp(-t / 0.0004))
    y = np.tanh(1.8 * x * e) / np.tanh(1.8)
    return stereo(fade(y * 0.55 * vel, 0.0, 0.03), pan)


GRIT_DC = np.mean(np.tanh(12.0 * (np.sin(np.linspace(0, 2 * np.pi, 4096, endpoint=False)) + 0.15)))   # среднее «зерна» за период


def line808(evs, b_end, tau=1.2, punch=0.8, ptau=0.010, drive=2.3, grit=1.6, glo=350, body=1.0):
    """808-бас одной непрерывной линией: фаза не рвётся, ноты скользят (глиссандо).
    evs = [(доля, нота, удар, глиссандо_с)]: удар=True — новая атака с «панчем» высоты; False — нота тянется и только скользит.
    Насыщение несимметричное (чётные и нечётные гармоники) + слой «зерна» glo–1800 Гц — чтобы бас был слышен в телефоне.
    body — уровень самого баса (саб и бас) отдельно от «зерна»."""
    t0 = b(evs[0][0])
    n = ns(b(b_end) - t0)
    lf = np.zeros(n)
    a = np.zeros(n)
    prev, level, hits = None, 0.0, []
    for i, (bt, note, hit, gl) in enumerate(evs):
        s = int(round((b(bt) - t0) * SR))
        e = int(round((b(evs[i + 1][0]) - t0) * SR)) if i + 1 < len(evs) else n
        t = tt(e - s)
        f = np.log(hz(note))
        seg = f + (prev - f) * np.exp(-t / gl) if (prev is not None and gl > 0) else np.full(e - s, f)
        if hit:
            seg = seg + np.log1p(punch * np.exp(-t / ptau))
            g = (1 - np.exp(-t / 0.0011)) * np.exp(-t / tau)
            if s > 0:                                  # хвост предыдущей ноты уходит в ноль за 4 мс до удара
                k = min(s, ns(0.004))
                a[s - k:s] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
            hits.append(t0 + s / SR)
        else:
            g = level * np.exp(-t / tau)
        lf[s:e], a[s:e] = seg, g
        level, prev = g[-1], f
    r = ns(0.04)
    a[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    sn = np.sin(2 * np.pi * np.cumsum(np.exp(lf)) / SR)
    x = sn * a
    bias = 0.08 * a
    y = (np.tanh(drive * (x + bias)) - np.tanh(drive * bias)) / np.tanh(drive)
    y = hp(y, 24, 2)
    # «зерно»: тот же синус, жёстко насыщенный (почти квадрат — гармоники до ~2 кГц даже у F1), с огибающей ноты
    gr = lp(hp((np.tanh(12.0 * (sn + 0.15)) - GRIT_DC) * a, glo, 2), 1800, 2)
    return t0, body * y + grit * gr, hits


def dive808(note='F2', dur=0.75, to=0.22, drive=2.0):
    """808 «ныряет» вниз, как остановка плёнки."""
    n = ns(dur)
    t = tt(n)
    f = hz(note) * (to + (1 - to) * np.exp(-t / (dur * 0.33)))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.0015, dur * 0.4, 0.0, 0.05)
    y = np.tanh(drive * x) / np.tanh(drive)
    return hp(y, 24, 2) + 1.2 * lp(hp(np.tanh(6.0 * x), 350, 2), 1800, 2)


HATF = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0]    # шесть «металлических» генераторов 808


def thats(dur=0.07, tau=0.026, bright=1.0):
    """Трэп-хэт: металл из шести квадратов 808 + шум, полоса 5–12 кГц, короткий спад."""
    n = ns(dur)
    t = tt(n)
    metal = sum(pulse(f * 2.0, n, RNG.random()) for f in HATF)
    x = 0.6 * bp(metal, 5000, 12000, 2) + 0.5 * hp(noise(n), 6000, 2) * bright
    x *= np.exp(-t / tau) * (1 - np.exp(-t / 0.0004))
    return fade(x * 0.7, 0.0, 0.01)


def pkick(f0=220, ta=0.05, click=1.0, dur=0.3, drive=2.2, knock=0.55):
    """Короткая плотная бочка с щелчком — тело оставляет место 808; «стук» 600→260 Гц и щелчок 1–5 кГц слышны в телефоне.
    Тело короткое (ta=0,05): на 52 Гц оно почти в унисон с 808 на A♭1 и в противофазе гасило бы её саб; саб отдаёт 808."""
    x = hp(kick(f0=f0, f1=52, tp=0.02, ta=ta, click=click, drive=drive, dur=dur), 32, 2)
    n = len(x)
    t = tt(n)
    kf = 260 + 340 * np.exp(-t / 0.007)
    x += knock * np.sin(2 * np.pi * np.cumsum(kf) / SR) * np.exp(-t / 0.018) * (1 - np.exp(-t / 0.0005))
    x += 0.45 * knock * bp(noise(n), 1200, 5000, 2) * np.exp(-t / 0.005)
    return fade(x, 0.0, 0.02)


def snap(dur=0.5):
    """Клэп + малый + хлёсткий щелчок — удар на 3-ю долю."""
    n = ns(dur)
    t = tt(n)
    x = clap(dur)
    s = snare(min(dur, 0.3), f=205)
    x[:len(s)] += 0.55 * s
    x += 0.5 * bp(noise(n), 3000, 9000, 2) * np.exp(-t / 0.007)
    return fade(x, 0.0, 0.04)


VOW = {'a': ((750, 1.0, 120), (1150, 0.5, 140), (2700, 0.18, 220)),
       'o': ((450, 1.0, 90), (850, 0.45, 110), (2600, 0.08, 200))}


def choir(notes, dur, vowel='a', voices=4, det=9.0, a=0.5, r=0.4, seed=1):
    """Хоровой пэд: расстроенные пилы с лёгким вибрато через полосы формант гласной."""
    n = ns(dur)
    t = tt(n)
    rng = np.random.default_rng(seed)
    src = np.zeros((2, n))
    for nt in notes:
        f = hz(nt)
        for v in range(voices):
            k = (v - (voices - 1) / 2) / ((voices - 1) / 2)
            vib = 1 + 0.0035 * np.sin(2 * np.pi * (4.6 + 0.8 * rng.random()) * t + 6.28 * rng.random())
            src += stereo(saw(f * 2 ** (k * det / 1200) * vib, n, rng.random()), 0.7 * k)
    out = np.zeros_like(src)
    for fc, g, bw in VOW[vowel]:
        out += g * bp(src, fc - bw, fc + bw, 1)
    out = lp(out, 3200, 2) / (len(notes) * voices) ** 0.5
    return out * env(n, a, 10.0, 1.0, r)


def tape_stop(x, T):
    """Остановка плёнки: скорость падает до нуля за T секунд — высота съезжает вниз."""
    st = stereo(x)
    n = ns(T)
    t = tt(n)
    pos = (t - t * t / (2 * T)) * SR
    out = np.stack([np.interp(pos, np.arange(st.shape[1]), st[c]) for c in range(2)])
    return fade(out * np.linspace(1, 0, n) ** 0.7, 0.0, 0.01)


M = Mix()
kicks = []


# ===== барабаны =====
def K(bt, g=1.0, **kw):
    M.add('kick', pkick(**kw), b(bt), 0.9 * g)
    kicks.append(b(bt))


def S(bt, g=1.0, dur=0.5):
    M.add('clap', snap(dur), b(bt), 0.55 * g)


CYC_K = [(0, 1.0), (1.5, 0.9), (3, 0.95), (4, 1.0), (5, 0.9), (7, 0.95), (7.5, 0.75)]   # синкопы бочки на два такта
CYC_S = [2, 6]                                                                          # клэп на 3-ю долю такта
for c0 in (4, 16):
    for k, g in CYC_K:
        K(c0 + k, g)
    for s in CYC_S:
        S(c0 + s)
S(16, 0.8)                                     # «Войти» — удар с клэпом
K(24, 1.1)                                     # пауза — удар, дальше тишина
S(24, 0.6, 0.35)                               # короткий и тише: пауза должна провалиться, чтобы финал выстрелил
for k, g in ((26, 1.1), (27, 1.0), (28, 1.0), (29, 0.95), (30.5, 0.85)):   # финал
    K(k, g)
S(26, 1.1, 0.7)
S(30)
K(31, 1.15, ta=0.06, dur=0.6)                  # последний удар: тело короткое — 52 Гц не бьётся с 808 на F1 (биения 8 Гц)
S(31, 1.1, 0.9)


def hat16(b0, b1, vel=1.0, rolls=()):
    """Трэп-хэты шестнадцатыми; rolls = [(доля, длина, шаг)] — дроби тридцать вторыми или триолями."""
    spans = [(r0, r0 + L) for r0, L, _ in rolls]
    for k in np.arange(b0, b1 - 1e-9, 0.25):
        if any(a - 1e-9 <= k < e - 1e-9 for a, e in spans):
            continue
        p = int(round((k % 1) * 4)) % 4
        M.add('hats', thats(), b(k), 0.18 * (0.9, 0.45, 0.7, 0.5)[p] * vel, pan=0.12 if p % 2 else -0.08)
    for r0, L, st in rolls:
        ks = np.arange(r0, r0 + L - 1e-9, st)
        for j, k in enumerate(ks):
            v = 0.3 + 0.55 * j / max(1, len(ks) - 1)
            M.add('hats', thats(0.05, 0.018), b(k), 0.18 * v * vel, pan=0.25 * np.sin(1.3 * j))


for c0 in (4, 16):
    hat16(c0, c0 + 8, rolls=[(c0 + 1.75, .25, .125), (c0 + 3.5, .5, .125), (c0 + 7, 1.0, 1 / 6)])
for k in np.arange(12, 16 - 1e-9, 0.5):        # «ключ»: хэты тикают, как часы — тик слева, так справа
    M.add('hats', thats(0.06, 0.02, 0.8), b(k), 0.16, pan=-0.35 if int(round(k * 2)) % 2 == 0 else 0.35)
hat16(26, 31, vel=1.1, rolls=[(27.5, .5, .125), (29.75, .25, .125), (30.5, .5, .125)])
for k in (28.5, 29.5):
    M.add('hats', hat(True, dur=0.3), b(k), 0.1, pan=0.2)


def roll(b0, b1, step, g0, g1, hpf=350):
    """Дробь малого барабана с нарастанием."""
    ks = np.arange(b0, b1 - 1e-9, step)
    for i, k in enumerate(ks):
        M.add('roll', hp(snare(0.22), hpf), b(k), g0 + (g1 - g0) * i / max(1, len(ks) - 1), pan=0.1 * (-1) ** i)


roll(3, 4, .125, .08, .45)                     # в первый дроп
roll(25.5, 26, .125, .15, .55, hpf=600)        # в финальный дроп — только последние полдоли, пауза остаётся пустой

# ===== 808 =====
# (доля, нота, удар, глиссандо): синкопы вместе с бочкой, скольжения между нотами аккорда
CYC808 = [(0, 'F1', True, 0), (1.5, 'F2', True, 0), (3, 'C2', True, .03), (4, 'Db2', True, .05), (5, 'Ab1', True, .03),
          (6, 'Eb2', False, .09), (7, 'Eb2', True, 0), (7.5, 'Bb1', True, .03)]
LOCK808 = [(12, 'F1', True, 0), (13.5, 'Ab1', True, .04), (14.5, 'C2', True, .04), (15.5, 'F2', False, .16)]   # слайд вверх в «Войти»
FIN808 = [(26, 'F1', True, 0), (27, 'F2', True, 0), (28, 'Db2', True, .04), (29, 'Ab1', True, .03),
          (30, 'Eb2', False, .09), (30.5, 'Eb2', True, 0), (31, 'F1', True, .035)]  # последний удар — короткое скольжение вниз, садится на F1 за ~0,1 с
t0_, x_, _ = line808([(0, 'F1', True, 0)], 3.2, tau=0.7, punch=0.5, grit=0.8)   # вступление: низкий гул под значком
M.add('808', x_, t0_, 0.5)
# «Зерна» много во всех частях — иначе в телефоне 808 тонет под риффом. Оно начинается с 500 Гц: ниже динамик телефона
# почти не звучит, а полосу 250–500 Гц «зерно» только забивало бы. body 1.1 — саб, который отдала короткая бочка.
KW808 = dict(grit=2.8, glo=500, body=1.1)
for evs, end, kw in (([(c + 4, *r) for c, *r in CYC808], 12, KW808),
                     (LOCK808, 16, KW808),
                     ([(c + 16, *r) for c, *r in CYC808], 24, KW808),
                     (FIN808, 32, KW808)):
    for bt, nt, *_ in evs:
        assert nt[:-1] in {'Fm': 'F Ab C', 'Db': 'Db F Ab', 'Eb': 'Eb G Bb'}[chord_at(bt)].split(), (bt, nt)
    t0_, x_, _ = line808(evs, end, **kw)
    M.add('808', x_, t0_, 1.0)
M.add('808', dive808('F2'), b(24), 0.6)       # пауза: 808 ныряет вниз

# ===== рифф колокольни =====
def riff(c0, cell, g=1.0, upto=8, oc=0, bus='cow', spread=0.18):
    for pos, nt, v in CELL[cell]:
        if pos >= upto:
            continue
        nt = octv(nt, oc) if oc else nt
        acc = v > 0.8
        pan = (0.0 if acc else spread * (-1) ** pos) if not oc else spread * (-1) ** pos
        M.add(bus, cowbell(nt, vel=v, tau=0.13 if acc else 0.075, pan=pan), b(c0 + pos / 4), g)


DROP_CELLS = [(4, 'A'), (6, 'B'), (8, 'C'), (10, 'D'), (16, 'A'), (18, 'B'), (20, 'C'), (22, 'D'), (26, 'A'), (28, 'C')]
for c0, cell in DROP_CELLS:
    assert CELL_CHORD[cell] == chord_at(c0 + 0.01), (c0, cell)
    riff(c0, cell, upto=7 if c0 == 10 else 8)  # перед «ключом» без подхвата — рифф замолкает на сильной доле
riff(30, 'D', upto=4)
for c0, cell in ((26, 'A'), (28, 'C')):       # финал: рифф удвоен октавой ниже, удвоение разнесено по стерео
    riff(c0, cell, g=0.42, oc=-1, bus='cow2', spread=0.45)
riff(30, 'D', g=0.42, oc=-1, upto=4, bus='cow2', spread=0.45)
M.add('cow', cowbell('F5', vel=1.1, tau=0.4, dur=1.6), b(31), 1.0)      # последняя нота
M.add('cow2', cowbell('F4', vel=1.0, tau=0.45, dur=1.6), b(31), 0.5)
# пауза: рифф «останавливается, как плёнка»
src = np.zeros((2, ns(0.6)))
for pos, nt, v in CELL['A']:
    cb = cowbell(nt, vel=v, tau=0.12)
    i0 = ns(pos * B / 4)
    L = min(cb.shape[1], src.shape[1] - i0)
    if L > 0:
        src[:, i0:i0 + L] += cb[:, :L]
M.add('cow', tape_stop(src, 0.5), b(24), 0.9)

# ===== пэды =====
intro = supersaw(CH['Fm']['pad'], b(4) + 0.2, lpf=6000, a=0.6, r=0.2, seed=2)
intro = sweep(intro, lambda s: 280 * (2400 / 280) ** min(1, s / b(4)), 'lp24', res=0.2)
M.add('pad', intro, 0.0, 0.32)
ch = choir(CH['Fm']['choir'], b(4) + 0.15, 'o', a=1.0, r=0.15, seed=3)
M.add('choir', sweep(ch, lambda s: 500 * (3000 / 500) ** min(1, s / b(4)), 'lp12', res=0.1), 0.0, 0.5)
for a_, e_, c in PROG:
    if a_ < 4 or 12 <= a_ < 16 or a_ >= 31:
        continue
    if 24 <= a_ < 26:                          # пауза: тёмный хор на D♭ поднимается к финалу и гаснет ровно к доле 26 (D♭ не лезет в Fm финала)
        ch = choir(CH[c]['choir'], b(1.75), 'a', a=0.7, r=0.06, seed=11)
        M.add('choir', sweep(ch, lambda s: 400 * (2800 / 400) ** min(1, s / b(1.75)), 'lp12', res=0.1), b(24.25), 0.45)
        continue
    fin = 1.3 if a_ >= 26 else 1.0              # финал плотнее
    M.add('pad', supersaw(CH[c]['pad'], b(e_ - a_) + 0.03, lpf=1300, a=0.06, r=0.09, seed=a_), b(a_), 0.26 * fin)
    M.add('choir', choir(CH[c]['choir'], b(e_ - a_) + 0.03, 'a', a=0.12, r=0.09, seed=a_), b(a_), 0.28 * fin)
M.add('pad', supersaw(['F3', 'C4', 'F4', 'Ab4'], 0.55, lpf=2400, a=0.004, r=0.45, seed=31), b(31), 0.4)   # последний аккорд
M.add('choir', choir(['C4', 'F4', 'Ab4'], 0.5, 'a', a=0.01, r=0.4, seed=31), b(31), 0.4)

# ===== звуки монтажа =====
M.add('boom', boom(0.9, f0=80, f1=33, tau=0.25), EV['start'], 0.65)                    # появление значка: короткий — хвост не бьётся с гулом 808 на F1
M.add('kick', pkick(), EV['start'], 0.8)                                               # …и щелчок со «стуком» бочки: ясная атака без длинного саба
M.add('fx', crash(2.4, 0.9), EV['start'], 0.10)
for t0, nt in zip(EV['rings'], ('F5', 'Ab5', 'C6')):                                  # волны: звоны колокольни
    M.add('ring', cowbell(nt, vel=1.0, tau=0.32, dur=1.6), t0, 0.5)
M.add('fx', whoosh(0.5, 400, 5500, True, 0.2, -0.7), EV['fly'] - 0.05, 0.2)            # значок улетает в шапку
M.add('fx', riser(b(2), 300, 8000, ('F3', 'F5'), 0.15), b(2), 0.3)
M.add('fx', rev_crash(1.1), EV['drop'] - 1.1, 0.3)

M.add('boom', boom(1.6, f0=75, f1=32, tau=0.6), EV['drop'], 0.5)                       # дроп
M.add('fx', crash(2.2, 1.0), EV['drop'], 0.3)
M.add('fx', whoosh(0.45, 300, 4500, True, 0, 0), EV['drop'] - 0.02, 0.18)
for t0, nt in zip(EV['sections'], ('F6', 'Ab6', 'Db7', 'Eb7')):                        # смены экранов
    assert nt[:-1] in {'Fm': 'F Ab C Eb', 'Db': 'Db F Ab', 'Eb': 'Eb G Bb'}[chord_at(t0 / B)].split()
    M.add('ui', tick(hz(nt)), t0, 0.3, pan=0.1)

M.add('fx', bolt(), EV['lock'], 0.6)                                                  # замок
M.add('boom', boom(1.2, f0=62, f1=34, tau=0.45), EV['lock'], 0.4)
for t0, nt in zip(EV['dots'], ('F5', 'Ab5', 'C6', 'Eb6', 'F6', 'Ab6', 'C7', 'Eb7', 'F7')):   # пароль: арпеджио Fm7 вверх
    M.add('ui', key_click(nt), t0, 0.55, pan=-0.15)
M.add('fx', riser(b(2), 400, 7000, ('C4', 'C6'), 0.1), b(14), 0.2)
M.add('fx', rev_crash(0.9), EV['unlock'] - 0.9, 0.26)

M.add('boom', boom(1.3, f0=70, f1=34, tau=0.5), EV['unlock'], 0.45)                    # «Войти»
M.add('fx', crash(2.0, 0.9), EV['unlock'], 0.26)
M.add('fx', whoosh(0.4, 600, 7000, True, -0.3, 0.3), EV['unlock'] - 0.03, 0.14)

M.add('fx', crash(1.4, 0.5), EV['themes'], 0.12)                                       # «29 тем»
for i, (t0, nt) in enumerate(zip(EV['flips'], ('C6', 'F6', 'Ab6', 'Bb6', 'Eb7'))):    # смены тем: звон по нотам аккорда
    M.add('ui', whoosh(0.2, 1500, 9000, True, -0.5 if i % 2 else 0.5, 0.5 if i % 2 else -0.5, 0.25), t0 - 0.07, 0.12)
    M.add('bell', fm_bell(nt, 1.0, ratio=3.0, index=1.8, itau=0.06, decay=0.35, pan=0.3 if i % 2 else -0.3), t0, 0.26)

M.add('fx', rev_crash(0.8), EV['brk'] - 0.8, 0.22)                                    # пауза
M.add('fx', crash(1.2, 0.35), EV['brk'], 0.2)
M.add('boom', boom(1.8, f0=90, f1=26, tau=0.8), EV['brk'], 0.45)
M.add('fx', whoosh(0.6, 5000, 250, False, 0, 0), EV['brk'] - 0.1, 0.16)
for t0 in EV['strikes']:                                                              # зачёркивания
    M.add('fx', slash(), t0 - 0.004, 0.95)
    M.add('ui', tick(1800, 0.05, click=1.0), t0, 0.35)
M.add('fx', riser(b(1) + 0.02, 600, 10000, ('C5', 'C6'), 0.15), b(25), 0.3)
M.add('fx', rev_crash(b(1)), EV['final'] - b(1), 0.3)

M.add('boom', boom(2.2, f0=82, f1=30, tau=0.9, drive=2.0), EV['final'], 0.65)          # «Только для своих»
M.add('fx', crash(2.4, 1.1), EV['final'], 0.32)
M.add('fx', crash(1.6, 0.6), b(28), 0.14)                                             # финал: сильная доля 8-го такта
M.add('ui', pop(), EV['chip'], 0.4)                                                   # «Релиз скоро»
M.add('bell', fm_bell('C7', 1.0, ratio=2.0, index=1.2, decay=0.35), EV['chip'] + 0.02, 0.16)
M.add('bell', sparkle(('Ab6', 'Db7', 'F7', 'Ab7', 'F7', 'Db7', 'Ab6')), EV['shine'], 0.24)   # блик: звуки D♭
M.add('boom', boom(0.7, f0=80, f1=34, tau=0.2, drive=2.0), EV['end'], 0.6)              # последний удар
M.add('fx', crash(1.0, 0.4), EV['end'], 0.3)

# ===== сведение =====
n = M.n
for k, g in (('pad', duck(n, kicks, 0.55, 0.14)), ('choir', duck(n, kicks, 0.45, 0.16)),
             ('808', duck(n, kicks, 0.5, 0.05)), ('cow', duck(n, kicks, 0.12, 0.06))):
    M.bus(k)[:] *= g
ring = M.bus('ring')
ring += pingpong(ring, d=0.75 * B, fb=0.4, taps=5, lpf=4500) * 0.4
hall = reverb(hp(M.bus('pad') * 0.25 + M.bus('choir') * 0.35 + M.bus('cow') * 0.22 + M.bus('cow2') * 0.15 + ring * 0.5
                 + M.bus('bell') * 0.45 + M.bus('ui') * 0.2 + M.bus('fx') * 0.08, 400, 2), rt=2.4, pre=0.02, bright=0.45)
plate = reverb(hp(M.bus('clap') * 0.25 + M.bus('roll') * 0.25, 300, 2), rt=1.0, pre=0.01, bright=0.6, seed=5)
TRIM = dict(kick=0.45, clap=4.0, hats=6.7, roll=1.2, **{'808': 0.41}, cow=1.8, cow2=1.2, pad=1.5, choir=0.88,
            fx=1.0, boom=0.25, bell=1.8, ui=1.6, ring=1.0)
for k, g in TRIM.items():
    if k in M.b:
        M.b[k] *= g
hall *= 1.4
plate *= 1.3
mix = sum(M.bus(k) for k in M.b) + hall + plate


def _db(x):
    return 20 * np.log10(np.sqrt(np.mean(x[:, :N] ** 2)) + 1e-12)


print('уровни шин (RMS, dB): ' + ' · '.join(f'{k} {_db(M.b[k]):.1f}' for k in sorted(M.b, key=lambda k: -_db(M.b[k])))
      + f' · hall {_db(hall):.1f} · plate {_db(plate):.1f}')
if __import__('os').environ.get('PHONK_BANDS'):     # отладка: доля энергии каждой шины по полосам (до мастеринга)
    from scipy import signal as _sg
    _BANDS = ((20, 60), (60, 250), (250, 1000), (1000, 4000), (4000, 10000), (10000, 20000))

    def _be(x):
        f, P = _sg.welch((x[0, :N] + x[1, :N]) / 2, SR, nperseg=8192)
        return np.array([np.sum(P[(f >= lo) & (f < hi)]) for lo, hi in _BANDS])
    def _tel(x):                                    # «динамик телефона»: всё ниже ~300 Гц почти не звучит
        return np.mean(hp((x[0, :N] + x[1, :N]) / 2, 300, 4) ** 2)
    rows = {k: _be(M.b[k]) for k in M.b}
    rows.update(hall=_be(hall), plate=_be(plate))
    tels = {k: _tel(M.b[k]) for k in M.b}
    tels.update(hall=_tel(hall), plate=_tel(plate))
    tot, ttot = _be(mix).sum(), _tel(mix)
    print('шина     саб   бас  н.сер  сер  верх  возд  (% всей энергии) | телефон, %')
    for k, v in sorted(rows.items(), key=lambda kv: -kv[1].sum()):
        print(f'{k:7s} ' + ' '.join(f'{100 * e / tot:5.1f}' for e in v) + f'  | {100 * tels[k] / ttot:5.1f}')
    print('микс    ' + ' '.join(f'{100 * e / tot:5.1f}' for e in _be(mix)))
# −12 дБ до мастера: микс приходит с запасом, «склейка» (порог −18 дБ) почти не работает и не сплющивает
# контраст «пауза → финальный дроп»; громкость всё равно выставляет master (−14 LUFS), пики держит лимитер
out = master(mix * 10 ** (-12 / 20), lufs=-14.0, ceiling=-1.0)
write_wav(OUT, out)
print('записано: ' + OUT)
