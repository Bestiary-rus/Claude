"""Проверка трека без прослушивания: громкость, пики, баланс частот, стерео, попадание ударов в монтаж.
Запуск: python qa.py трек.wav [картинка.png] — печатает замечания и рисует спектрограмму с отметками монтажа."""
import sys
import numpy as np
from scipy import signal
from scipy.io import wavfile
import pyloudnorm as pyln
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from wk import EV, SR, B

path = sys.argv[1]
png = sys.argv[2] if len(sys.argv) > 2 else path.rsplit('.', 1)[0] + '-qa.png'
sr, x = wavfile.read(path)
x = x.astype(float) / 32768.0
assert sr == SR, sr
L, R = x[:, 0], x[:, 1]
mono = (L + R) / 2
dur = len(mono) / sr
notes = []

meter = pyln.Meter(sr)
lufs = meter.integrated_loudness(x)
up = signal.resample_poly(x, 4, 1, axis=0)
tp = 20 * np.log10(np.max(np.abs(up)) + 1e-12)
sp = 20 * np.log10(np.max(np.abs(x)) + 1e-12)
rms = 20 * np.log10(np.sqrt(np.mean(mono ** 2)) + 1e-12)
# кратковременная громкость (окно 3 с, шаг 0.5 с)
st = []
for i in range(0, len(mono) - 3 * sr, sr // 2):
    st.append(meter.integrated_loudness(x[i:i + 3 * sr]))
corr = np.corrcoef(L, R)[0, 1]
lowL, lowR = signal.sosfilt(signal.butter(4, 150, 'low', fs=sr, output='sos'), [L, R])
corr_low = np.corrcoef(lowL, lowR)[0, 1]
# баланс по полосам (доля энергии)
f, P = signal.welch(mono, sr, nperseg=8192)
bands = [('саб <60', 20, 60), ('бас 60–250', 60, 250), ('низкая середина 250–1k', 250, 1000), ('середина 1–4k', 1000, 4000),
         ('верх 4–10k', 4000, 10000), ('воздух >10k', 10000, 20000)]
tot = np.sum(P[(f >= 20) & (f <= 20000)])
bal = [(nm, 100 * np.sum(P[(f >= a) & (f < b)]) / tot) for nm, a, b in bands]

print(f'файл: {path}  ·  {dur:.3f} с  ·  {sr} Гц')
print(f'громкость: {lufs:.1f} LUFS (цель −14)  ·  кратковременная: от {min(st):.1f} до {max(st):.1f} LUFS')
print(f'пики: истинный {tp:.2f} dBTP (цель ≤ −1.0)  ·  по сэмплам {sp:.2f} dBFS  ·  пик-фактор {sp - rms:.1f} дБ')
print(f'стерео: корреляция {corr:.2f} (весь трек), {corr_low:.2f} (ниже 150 Гц — должно быть ≈1)')
print('баланс: ' + ' · '.join(f'{nm} {v:.0f}%' for nm, v in bal))
if abs(lufs + 14) > 1.0: notes.append(f'громкость {lufs:.1f} LUFS далеко от −14')
if tp > -0.9: notes.append(f'истинный пик {tp:.2f} dBTP выше −1')
if corr_low < 0.95: notes.append('низ не в моно')
if abs(dur - 15.0) > 0.002: notes.append(f'длительность {dur:.3f} ≠ 15.000')
if np.max(np.abs(mono[-int(0.02 * sr):])) > 0.01: notes.append('конец обрывается не в тишину')

# атаки: спектральный поток, попадание в моменты монтажа
hop = 256
PAD = int(0.2 * sr)        # тишина спереди: иначе у удара на 0,000 с нет «до» и он выглядит слабым
fr, tm, Z = signal.stft(np.concatenate([np.zeros(PAD), mono]), sr, nperseg=1024, noverlap=1024 - hop)
tm = tm - PAD / sr
mag = np.log1p(np.abs(Z) * 50)
flux = np.maximum(0, np.diff(mag, axis=1)).sum(axis=0)
flux = np.concatenate([[0], flux])
fl_t = tm
base = np.median(flux)


def onset_near(t0, win=0.035):
    m = (fl_t >= t0 - win) & (fl_t <= t0 + win)
    if not np.any(m):
        return 0.0, 0.0
    i = np.argmax(flux * m)
    return flux[i] / (base + 1e-9), fl_t[i] - t0


checks = [('появление значка', EV['start']), ('дроп: телефон', EV['drop'])] + \
         [(f'смена экрана {i + 1}', t) for i, t in enumerate(EV['sections'])] + \
         [('замок', EV['lock']), ('первая точка пароля', EV['dots'][0]), ('разблокировка', EV['unlock']), ('«29 тем»', EV['themes'])] + \
         [(f'смена темы {i + 1}', t) for i, t in enumerate(EV['flips'])] + \
         [('пауза', EV['brk']), ('зачёркивание 1', EV['strikes'][0]), ('зачёркивание 2', EV['strikes'][1]),
          ('«Только для своих»', EV['final']), ('«Релиз скоро»', EV['chip']), ('последний удар', EV['end'])]
print('удары в моменты монтажа (сила атаки к медиане; сдвиг, мс):')
weak = []
for nm, t0 in checks:
    s, dt = onset_near(t0)
    flag = '' if s >= 3 else '  ← слабо'
    if s < 3:
        weak.append(nm)
    print(f'   {t0:6.3f} с  {nm:22s} {s:5.1f}×  {dt * 1000:+5.0f} мс{flag}')
if weak:
    notes.append('слабые атаки: ' + ', '.join(weak))
# щелчки: резкие выбросы ВЧ-составляющей против окружения (20 мс) — вне сетки шестнадцатых и моментов монтажа
from scipy.ndimage import median_filter
hpm = signal.sosfilt(signal.butter(4, 9000, 'high', fs=sr, output='sos'), mono)
d = np.abs(np.diff(hpm))
loc = median_filter(d, int(0.02 * sr))
cand = np.where((d / (loc + 1e-7) > 12) & (d > 10 ** (-40 / 20)))[0] / sr      # тише −40 дБ — неслышимо
# музыкальные удары: шестнадцатые, тридцать вторые (дроби хэтов), триоли и моменты монтажа
grid = np.concatenate([np.arange(0, dur + B, B / 8), np.arange(0, dur + B, B / 6), [t for _, t in checks], EV['dots'], EV['rings']])
clicks = sorted({round(t, 2) for t in cand if np.min(np.abs(grid - t)) > 0.006})
print('щелчки вне ритмической сетки: ' + (', '.join(f'{t:.2f} с' for t in clicks[:12]) + (' …' if len(clicks) > 12 else '') if clicks else 'нет'))
if clicks:
    notes.append(f'возможные щелчки: {len(clicks)}')
print('ЗАМЕЧАНИЯ: ' + ('; '.join(notes) if notes else 'нет'))

# картинка: спектрограмма + огибающая громкости + отметки монтажа
fig, (a1, a2) = plt.subplots(2, 1, figsize=(18, 8), sharex=True, gridspec_kw={'height_ratios': [3, 1]})
fS, tS, S = signal.spectrogram(mono, sr, nperseg=2048, noverlap=2048 - 512)
a1.pcolormesh(tS, fS, 10 * np.log10(S + 1e-12), shading='auto', cmap='magma', vmin=-110, vmax=-30)
a1.set_yscale('symlog', linthresh=200)
a1.set_ylim(30, 20000)
a1.set_ylabel('Гц')
for nm, t0 in checks:
    a1.axvline(t0, color='#a6ff3d', lw=0.8, alpha=0.8)
    a1.text(t0 + 0.02, 15000, nm, color='#a6ff3d', fontsize=6.5, rotation=90, va='top')
for k in range(0, 33):
    a2.axvline(k * B, color='#555', lw=0.4 if k % 4 else 1.0)
w = int(0.02 * sr)
env_db = 20 * np.log10(np.sqrt(np.convolve(mono ** 2, np.ones(w) / w, mode='same')) + 1e-9)
a2.plot(np.arange(len(mono)) / sr, env_db, color='#3b6cf6', lw=0.6)
a2.set_ylim(-60, 0)
a2.set_ylabel('дБ')
a2.set_xlabel('секунды (вертикали — доли и такты 128 BPM)')
a2.set_xlim(0, dur)
fig.suptitle(f'{path.rsplit("/", 1)[-1]} — {lufs:.1f} LUFS, {tp:.1f} dBTP', fontsize=10)
fig.tight_layout()
fig.savefig(png, dpi=110)
print('картинка: ' + png)
