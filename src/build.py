"""Собирает budget.html из частей в src/: один самодостаточный файл."""
import glob, os
here = os.path.dirname(os.path.abspath(__file__))
read = lambda p: open(os.path.join(here, p), encoding='utf-8').read()
js = '\n'.join(read(os.path.relpath(p, here)) for p in sorted(glob.glob(os.path.join(here, 'js', '*.js'))))
html = (read('index.html').replace('/*CSS*/', read('style.css')).replace('/*VENDOR1*/', read('vendor/jsbarcode.min.js'))
        .replace('/*VENDOR2*/', read('vendor/qrcode.js')).replace('/*JS*/', js))
open(os.path.join(here, '..', 'budget.html'), 'w', encoding='utf-8').write(html)
print('budget.html:', len(html.encode('utf-8')), 'bytes')
