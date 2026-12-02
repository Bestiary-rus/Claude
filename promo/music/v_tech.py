"""Вариант «Tech»: чистая электроника для презентации продукта — 128 BPM, фа минор, Fm–D♭–A♭–E♭.
Структура по монтажу сторис:
  такт 1      вступление: удар, звон на волнах от значка, пэд раскрывается, подъём в дроп
  такты 2–3   дроп на въезде телефона: бочка, клэп, хэты, басовые щипки, арпеджио; щелчки на смене экранов
  такт 4      «Ключ — только у тебя»: щелчок замка, музыка сжимается до тикающих хэтов и баса; пароль набирается нотами
  такты 5–6   «Войти» — звон и возврат полного ритма; смены тем звенят восходящей мелодией
  такт 7      пауза: всё уходит, два зачёркивания, подъём — финальный дроп на «Только для своих»
  такт 8      финал и последний аккорд на 14,53 с
Запуск: python v_tech.py [выход.wav]"""
import sys
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from wk import *  # noqa

OUT = sys.argv[1] if len(sys.argv) > 1 else 'tech.wav'
b = beat

CH = {
    'Fm': dict(pad=['F3', 'C4', 'Eb4', 'Ab4'], bass='F2', sub='F1', arp=['F4', 'Ab4', 'C5', 'Eb5']),
    'Db': dict(pad=['Db3', 'Ab3', 'C4', 'F4'], bass='Db2', sub='Db2', arp=['Db4', 'F4', 'Ab4', 'C5']),
    'Ab': dict(pad=['Ab2', 'Eb3', 'C4', 'G4'], bass='Ab2', sub='Ab1', arp=['Ab4', 'C5', 'Eb5', 'G5']),
    'Eb': dict(pad=['Eb3', 'Bb3', 'F4', 'G4'], bass='Eb2', sub='Eb2', arp=['Eb4', 'G4', 'Bb4', 'F5']),
}
# аккорды по долям: (начало, конец, аккорд)
PROG = [(0, 4, 'Fm'), (4, 6, 'Fm'), (6, 8, 'Db'), (8, 10, 'Ab'), (10, 12, 'Eb'),
        (12, 14, 'Fm'), (14, 16, 'Db'), (16, 18, 'Ab'), (18, 20, 'Eb'), (20, 22, 'Fm'), (22, 24, 'Db'),
        (24, 26, 'Db'), (26, 28, 'Fm'), (28, 30, 'Db'), (30, 31, 'Eb'), (31, 32, 'Fm')]


def chord_at(x):
    for a, e, c in PROG:
        if a <= x < e:
            return c
    return 'Fm'


M = Mix()
kicks = []

# ===== барабаны =====
def drum_bar(b0, b1, clap_on=True, open_on=True, hat_gain=1.0, kick_gain=1.0):
    for k in np.arange(b0, b1, 1.0):
        M.add('kick', kick(f1=hz('F1'), ta=0.12, dur=0.3), b(k), 0.95 * kick_gain)
        kicks.append(b(k))
        if clap_on and int(k) % 2 == 1:
            M.add('clap', clap(), b(k), 0.5)
        for s, v in zip((0, .25, .5, .75), (.5, .28, .85, .33)):
            if s == .5 and open_on:
                M.add('hats', hat(True), b(k + s), 0.16 * hat_gain, pan=0.15)
            else:
                M.add('hats', hat(False), b(k + s), 0.2 * v * hat_gain, pan=-0.2 if s in (.25, .75) else 0.1)


drum_bar(4, 12)                                   # дроп
drum_bar(12, 15.5, clap_on=False, open_on=False, hat_gain=0.9, kick_gain=0.85)   # «ключ»: тикают хэты
drum_bar(16, 24)                                  # после «Войти» и темы
drum_bar(26, 31, hat_gain=1.2)                    # финальный дроп
M.add('kick', kick(f0=190, f1=hz('F1'), ta=0.42, drive=2.2), b(31), 1.0); kicks.append(b(31))
M.add('clap', clap(0.9), b(31), 0.55)

# дроби малого барабана перед дропами (громкость нарастает)
def roll(b0, b1, step, g0, g1, hpf=300):
    ks = np.arange(b0, b1 - 1e-9, step)
    for i, k in enumerate(ks):
        v = g0 + (g1 - g0) * i / max(1, len(ks) - 1)
        M.add('roll', hp(snare(0.25), max(hpf, 1000), 4), b(k), v, pan=0.1 * ((-1) ** i))   # без тона тела — только шорох


roll(2, 3, .25, .10, .22)
roll(3, 4, .125, .22, .55)
roll(15, 15.5, .125, .1, .3)
roll(23.5, 24, .125, .2, .45)
roll(25, 26, .125, .15, .7, hpf=600)
for k, nt in ((11.5, 'Eb3'), (11.75, 'Bb2')):     # переход в «ключ» — два тома, в строй аккорда E♭
    M.add('drums2', tom(hz(nt)), b(k), 0.45, pan=0.25 if nt == 'Eb3' else -0.25)

# ===== бас =====
for a, e, c in PROG:
    if a < 4 or 24 <= a < 26:
        continue
    if 12 <= a < 16:                              # «ключ»: тянущийся тёмный бас
        M.add('bass', reese(CH[c]['bass'], b(e - a), cutoff=520), b(a), 0.42)
        continue
    for k in np.arange(a, e, 1.0):
        if k >= 31:
            break
        M.add('bass', bass_pluck(CH[c]['bass'], 0.2), b(k + .5), 0.5)
        M.add('bass', hp(np.tanh(3.0 * bass_pluck(CH[c]['bass'], 0.2, cutoff=2400)), 220, 2), b(k + .5), 0.6)   # «зерно» для динамика телефона
        if int(k) % 2 == 1:
            M.add('bass', bass_pluck(CH[c]['bass'], 0.12, cutoff=1500, tau=0.06), b(k + .75), 0.3)
    M.add('sub', sub(CH[c]['sub'], b(min(e, 31) - a)), b(a), 0.34)
M.add('sub', sub('F1', 0.4, r=0.3), b(31), 0.42)
M.add('bass', reese('Db2', b(2), cutoff=260), b(24), 0.16)          # пауза: только гул

# ===== пэд =====
# вступление: аккорд раскрывается фильтром
intro = supersaw(['F3', 'C4', 'Eb4', 'Ab4', 'G5'], b(4) + 0.3, lpf=8000, a=0.5, r=0.3, seed=2)   # G — октавой выше, без секунды G4–Ab4
intro = sweep(intro, lambda s: 320 * (3000 / 320) ** min(1, s / b(4)), 'lp24', res=0.25)
M.add('pad', intro, 0.0, 0.2)
for a, e, c in PROG:
    if a < 4:
        continue
    lpf = 1300 if 12 <= a < 16 else (900 if 24 <= a < 26 else 2600)
    g = 0.30 if not (24 <= a < 26) else 0.12
    if a == 31:
        M.add('pad', supersaw(['F3', 'C4', 'F4', 'Ab4', 'C5'], 0.5, lpf=3200, a=0.005, r=0.42, seed=7), b(a), 0.55)   # последний аккорд
        continue
    M.add('pad', hp(supersaw(CH[c]['pad'], b(e - a) + 0.25, lpf=lpf, a=0.05 if a in (4, 16, 26) else 0.12, r=0.3, seed=a), 250, 2), b(a), g)
# аккордовый удар на дропах
for k, c in ((4, 'Fm'), (16, 'Ab'), (26, 'Fm')):
    M.add('stab', supersaw([n.replace('3', '4') for n in CH[c]['pad']], 0.5, lpf=5000, a=0.003, r=0.35, seed=k), b(k), 0.38)

# ===== арпеджио (шестнадцатые, щипки) =====
PAT = [0, 2, 1, 3, 2, 0, 3, 1]
def arp(b0, b1, g=0.24, octave_up=False):
    i = 0
    for k in np.arange(b0, b1 - 1e-9, .25):
        c = chord_at(k)
        nt = CH[c]['arp'][PAT[i % 8]]
        if octave_up:
            nt = nt[:-1] + str(int(nt[-1]) + 1)
        acc = 1.0 if i % 4 == 0 else (0.8 if i % 2 == 0 else 0.62)
        M.add('arp', pluck(nt, 0.26, pan=0.35 * np.sin(i * 0.7)), b(k), g * acc)
        i += 1


arp(4, 12)
arp(16, 24, g=0.19)
arp(26, 31, g=0.24)
arp(26, 31, g=0.09, octave_up=True)
for k in np.arange(26, 31, 1.0):
    c = chord_at(k)
    M.add('stab', supersaw([n[:-1] + str(int(n[-1]) + 1) for n in CH[c]['pad']], 0.2, lpf=4200, a=0.003, r=0.12, seed=int(k)), b(k + .5), 0.16)

# ===== звуки монтажа =====
M.add('boom', boom(2.0, f0=80, f1=hz('F1'), tau=0.75), EV['start'], 0.75)                      # появление значка
M.add('fx', crash(2.0, 0.8), EV['start'], 0.12)
for t0, nt in zip(EV['rings'], ('F5', 'C6', 'F6')):                                    # волны от значка
    M.add('bell', fm_bell(nt, 1.6, ratio=3.5, index=3.0, decay=0.7, pan=0.0), t0, 0.2)
M.add('fx', riser(b(2), 300, 9000, ('F3', 'F5'), 0.18), b(2), 0.34)
M.add('fx', rev_crash(1.2), EV['drop'] - 1.2, 0.3)
M.add('fx', whoosh(0.5, 400, 5500, True, 0.2, -0.7), EV['fly'] - 0.05, 0.22)            # значок улетает в шапку

M.add('boom', boom(1.6, f0=75, f1=hz('F1'), tau=0.7), EV['drop'], 0.6)                         # дроп
M.add('fx', crash(2.2, 1.0), EV['drop'], 0.42)
M.add('fx', whoosh(0.45, 300, 4500, True, 0, 0), EV['drop'] - 0.02, 0.2)               # въезд телефона
M.add('fx', crash(1.6, 0.6), b(8), 0.14)
for t0, nt in zip(EV['sections'], ('Ab6', 'C7', 'Eb7', 'G6')):                         # смена экранов
    M.add('ui', tick(hz(nt)), t0, 0.32, pan=0.1)

M.add('fx', bolt(), EV['lock'], 0.9)                                                   # замок
M.add('boom', boom(1.2, f0=62, f1=hz('F1'), tau=0.45), EV['lock'], 0.45)
for t0, nt in zip(EV['dots'], ('F5', 'G5', 'Ab5', 'C6', 'Db6', 'Eb6', 'F6', 'G6', 'Ab6')):   # пароль набирается нотами
    M.add('ui', key_click(nt), t0, 0.62, pan=-0.15)
M.add('fx', riser(b(1.5), 400, 7000, ('C4', 'C6'), 0.12), b(14), 0.24)
M.add('fx', rev_crash(0.9), EV['unlock'] - 0.9, 0.26)

for i, nt in enumerate(('Ab5', 'C6', 'Eb6', 'Ab6')):                                   # «Войти»: звон
    M.add('bell', fm_bell(nt, 0.95, ratio=2.0, index=2.2, itau=0.15, decay=0.4, pan=(-0.4, -0.1, 0.15, 0.4)[i]), EV['unlock'] + i * 0.035, 0.2)
M.add('boom', boom(1.3, f0=70, f1=hz('F1'), tau=0.5), EV['unlock'], 0.42)
M.add('fx', crash(2.0, 0.9), EV['unlock'], 0.24)
M.add('fx', whoosh(0.4, 600, 7000, True, -0.3, 0.3), EV['unlock'] - 0.03, 0.14)

M.add('fx', crash(1.5, 0.6), b(20), 0.12)
for i, (t0, nt) in enumerate(zip(EV['flips'], ('G5', 'Ab5', 'C6', 'F6', 'Ab6'))):     # смены тем: восходящая мелодия
    M.add('ui', whoosh(0.22, 1500, 9000, True, -0.5 if i % 2 else 0.5, 0.5 if i % 2 else -0.5, 0.25), t0 - 0.08, 0.16)
    M.add('bell', fm_bell(nt, 1.2, ratio=3.0, index=1.8, itau=0.08, decay=0.45, pan=0.3 if i % 2 else -0.3), t0, 0.28)

M.add('fx', rev_crash(0.9), EV['brk'] - 0.9, 0.26)                                     # пауза
M.add('kick', kick(f0=200, ta=0.18, drive=2.4), EV['brk'], 0.9)
M.add('clap', clap(0.8), EV['brk'], 0.6)
M.add('boom', boom(2.4, f0=95, f1=hz('F1'), tau=1.1), EV['brk'], 0.55)
M.add('fx', whoosh(0.6, 5000, 250, False, 0, 0), EV['brk'] - 0.15, 0.2)                # телефон уходит вниз
for t0 in EV['strikes']:                                                               # зачёркивания
    M.add('fx', slash(), t0 - 0.004, 0.5)
    M.add('ui', tick(1800, 0.05, click=1.0), t0, 0.35)
M.add('fx', riser(b(1) + 0.02, 600, 10000, ('C5', 'C6'), 0.15), b(25), 0.3)
M.add('fx', rev_crash(b(1)), EV['final'] - b(1), 0.3)

M.add('boom', boom(2.2, f0=82, f1=hz('F1'), tau=0.95, drive=2.0), EV['final'], 0.75)           # «Только для своих»
M.add('fx', crash(2.4, 1.1), EV['final'], 0.32)
M.add('ui', pop(), EV['chip'], 0.4)                                                    # «Релиз скоро»
M.add('bell', fm_bell('C7', 1.0, ratio=2.0, index=1.2, decay=0.35), EV['chip'] + 0.02, 0.16)
M.add('bell', sparkle(), EV['shine'], 0.26)                                            # блик по надписи
M.add('boom', boom(0.6, f0=80, f1=hz('F1'), tau=0.16, drive=2.0), EV['end'], 0.7)               # последний удар
M.add('fx', crash(0.6, 0.22), EV['end'], 0.3)

# ===== сведение =====
n = M.n
dk = duck(n, kicks, depth=0.62, rel=0.13)
dsub = duck(n, kicks, depth=0.85, rel=0.11)
for k, g in (('pad', dk), ('stab', np.ones(n)), ('arp', duck(n, kicks, 0.35, 0.1)), ('bass', duck(n, kicks, 0.3, 0.08)), ('sub', dsub)):
    M.bus(k)[:] *= g
arp_bus = M.bus('arp')
arp_bus += pingpong(arp_bus, fb=0.36) * 0.32
hall = reverb(M.bus('pad') * 0.30 + arp_bus * 0.22 + M.bus('bell') * 0.45 + M.bus('ui') * 0.22 + M.bus('fx') * 0.10 + M.bus('stab') * 0.3,
              rt=2.7, pre=0.025, bright=0.5)
plate = reverb(M.bus('clap') * 0.22 + M.bus('roll') * 0.25 + M.bus('drums2') * 0.2, rt=1.1, pre=0.01, bright=0.65, seed=5)
TRIM = dict(kick=0.5, clap=3.6, hats=3.0, roll=0.5, drums2=1.4, bass=0.9, sub=0.4, pad=2.3, stab=2.0, arp=3.8,
            fx=1.1, boom=0.28, bell=1.8, ui=1.8)
for k, g in TRIM.items():
    if k in M.b:
        M.b[k] *= g
hall *= 1.6
plate *= 1.4
mix = sum(M.bus(k) for k in M.b) + hall + plate
def _db(x):
    return 20 * np.log10(np.sqrt(np.mean(x[:, :N] ** 2)) + 1e-12)
print('уровни шин (RMS, dB): ' + ' · '.join(f'{k} {_db(M.b[k]):.1f}' for k in sorted(M.b, key=lambda k: -_db(M.b[k]))) + f' · hall {_db(hall):.1f} · plate {_db(plate):.1f}')
out = master(mix, lufs=-14.0, ceiling=-1.0)
write_wav(OUT, out)
print('записано: ' + OUT)
