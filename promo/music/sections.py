"""Громкость по частям трека (LUFS): вступление должно быть тише дропа, пауза — заметно тише, финал — самым громким.
   python sections.py трек.wav ..."""
import sys
import numpy as np
from scipy.io import wavfile
import pyloudnorm as pyln
PARTS = [('вступление', 0.10, 1.80), ('дроп 1', 1.90, 5.55), ('«ключ»', 5.70, 7.45), ('«Войти» и темы', 7.55, 11.20),
         ('пауза', 11.30, 12.15), ('финал', 12.20, 14.45)]
for path in sys.argv[1:]:
    sr, x = wavfile.read(path)
    x = x.astype(float) / 32768.0
    m = pyln.Meter(sr, block_size=0.4)
    vals = [(nm, m.integrated_loudness(x[int(a * sr):int(b * sr)])) for nm, a, b in PARTS]
    d1 = dict(vals)['дроп 1']
    print(path.rsplit('/', 1)[-1] + ': ' + ' · '.join(f'{nm} {v:.1f}' for nm, v in vals) + f'  |  пауза к дропу {dict(vals)["пауза"] - d1:+.1f} LU, финал к дропу {dict(vals)["финал"] - d1:+.1f} LU')
