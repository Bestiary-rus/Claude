#!/usr/bin/env python3
"""Готовит постеры к публикации: 3200×1800 → 2560×1440 (максимум, который ВКонтакте хранит без пережатия размера).
Запуск: python3 promo/export.py   (после node promo/render.js --all)  →  promo/build/final/warden-0N-….png + общий лист sheet.png"""
import glob, os, re
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC, DST = os.path.join(ROOT, 'build', 'out'), os.path.join(ROOT, 'build', 'final')
os.makedirs(DST, exist_ok=True)
for old in glob.glob(os.path.join(DST, '*.png')):
    os.remove(old)
files = sorted(f for f in glob.glob(os.path.join(SRC, 'p[0-9]*.png')) if not re.search(r'-(preview|zoom|thumb)\.png$', f))
thumbs = []
for f in files:
    name = os.path.basename(f)[:-4]                       # p3-security
    n, slug = re.match(r'p(\d+)-(.*)', name).groups()
    im = Image.open(f).convert('RGB')
    assert im.size == (3200, 1800), (f, im.size)
    out = os.path.join(DST, 'warden-%02d-%s.png' % (int(n), slug))
    im.resize((2560, 1440), Image.LANCZOS).save(out, optimize=True)
    thumbs.append(im.resize((800, 450), Image.LANCZOS))
    print('%s  %.1f МБ' % (os.path.relpath(out, ROOT), os.path.getsize(out) / 1e6))
# общий лист: вся серия на одной картинке — посмотреть разом
if thumbs:
    cols = 2; rows = (len(thumbs) + cols - 1) // cols; gap = 16
    sheet = Image.new('RGB', (cols * 800 + (cols + 1) * gap, rows * 450 + (rows + 1) * gap), (20, 24, 34))
    for i, t in enumerate(thumbs):
        sheet.paste(t, (gap + (i % cols) * (800 + gap), gap + (i // cols) * (450 + gap)))
    sheet.save(os.path.join(ROOT, 'build', 'series-sheet.png'))
    print('лист серии: build/series-sheet.png')
