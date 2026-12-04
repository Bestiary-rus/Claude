#!/usr/bin/env python3
"""«Живой значок» Warden: варианты со снегом (декабрь, каникулы) и с праздничным колпаком (день рождения).
Пишет из одних и тех же фигур:
  android/res/drawable/ic_launcher_fg_{snow,cap}.xml  — передний слой адаптивного значка
  android/res/mipmap-anydpi-v26/ic_launcher_{snow,cap}.xml
  android/res/drawable/icon_{snow,cap}.xml            — обычный (не адаптивный) значок
  promo/icon-{snow,cap}.svg                           — для Windows (desktop/make-icon.js) и превью
Запуск: python3 promo/live-icons.py"""
import math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'res')
f2 = lambda v: ('%.2f' % v).rstrip('0').rstrip('.')

# ----- фигуры в координатах щита переднего слоя (щит: вершина 54,30; плечи 32,38 и 76,38) -----
SHIELD = 'M54,30L76,38V56C76,71 67,83 54,88C41,83 32,71 32,56V38Z'

def edge(x):
    return 30 + 8 * min(1, abs(x - 54) / 22)

def snow_cap(dy=0.0):
    """Снежная шапка по верхнему краю щита: неровный низ и сосульки-капли."""
    xs = [31 + i * 0.5 for i in range(int((77 - 31) / 0.5) + 1)]
    up = [(x, edge(x) - 1.7 + dy) for x in xs]
    drips = [(37.5, 2.6), (45.5, 1.8), (51.5, 2.9), (60.5, 2.2), (68.5, 3.0), (74, 1.6)]
    low = []
    for x in reversed(xs):
        y = edge(x) + 2.4 + 0.55 * math.sin(x * 1.3) + dy
        for cx, h in drips:
            y += h * math.exp(-((x - cx) / 1.1) ** 2)
        if abs(x - 31) < 0.01 or abs(x - 77) < 0.01:
            y = edge(x) + 0.6 + dy
        low.append((x, y))
    pts = up + low
    return 'M' + ' L'.join(f2(x) + ',' + f2(y) for x, y in pts) + 'Z'

# ----- Android VectorDrawable -----
GRAD = '''<aapt:attr xmlns:aapt="http://schemas.android.com/aapt" name="android:fillColor">
            <gradient android:type="linear" android:startX="{x1}" android:startY="{y1}" android:endX="{x2}" android:endY="{y2}">
                <item android:offset="0" android:color="{c1}" />
                <item android:offset="1" android:color="{c2}" />
            </gradient>
        </aapt:attr>'''

def v_path(d, fill=None, grad=None, stroke=None, sw=None, alpha=None):
    a = ['android:pathData="%s"' % d]
    if fill: a.append('android:fillColor="%s"' % fill)
    if stroke: a.append('android:strokeColor="%s" android:strokeWidth="%s" android:strokeLineCap="round"' % (stroke, sw))
    if alpha is not None: a.append('android:fillAlpha="%s"' % alpha)
    if grad:
        return '<path %s>\n        %s\n    </path>' % (' '.join(a), GRAD.format(**grad))
    return '<path %s />' % ' '.join(a)

def v_group(body, **t):
    keys = {'sx': 'scaleX', 'sy': 'scaleY', 'px': 'pivotX', 'py': 'pivotY', 'tx': 'translateX', 'ty': 'translateY', 'rot': 'rotation'}
    attrs = ' '.join('android:%s="%s"' % (keys[k], f2(v)) for k, v in t.items())
    return '<group %s>\n%s\n</group>' % (attrs, body)

def vector(body):
    return ('<?xml version="1.0" encoding="utf-8"?>\n<!-- создано promo/live-icons.py -->\n'
            '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" '
            'android:viewportWidth="108" android:viewportHeight="108">\n%s\n</vector>\n' % body)

SH_GRAD = dict(x1=32, y1=30, x2=76, y2=88, c1='#FF6B97FF', c2='#FF2F5BD6')
def shield_v():
    return '\n'.join([v_path(SHIELD, grad=SH_GRAD),
        v_path('M54,52m-8,0a8,8 0,1 1,16 0a8,8 0,1 1,-16 0', '#FFEAF1FF'),
        v_path('M54,52m-3.5,0a3.5,3.5 0,1 1,7 0a3.5,3.5 0,1 1,-7 0', '#FF17233E'),
        v_path('M50.5,54.5h7l-1.8,14h-3.4z', '#FFEAF1FF')])

def circle(cx, cy, r):
    return 'M%s,%sm-%s,0a%s,%s 0,1 1,%s,0a%s,%s 0,1 1,-%s,0' % (f2(cx), f2(cy), f2(r), f2(r), f2(r), f2(2 * r), f2(r), f2(r), f2(2 * r))

def flake(cx, cy, r):
    d = ''
    for k in range(3):
        an = k * math.pi / 3
        d += 'M%s,%sL%s,%s' % (f2(cx - math.cos(an) * r), f2(cy - math.sin(an) * r), f2(cx + math.cos(an) * r), f2(cy + math.sin(an) * r))
    return d

SNOW_DOTS = [(31, 47, 1.6), (79.5, 50, 1.3), (36, 72, 1.2), (73, 76, 1.5), (27.5, 61, 1.1), (82, 63, 1.2), (44, 81, 0.9)]
SNOW_FLAKES = [(81, 40.5, 3), (27.5, 41.5, 2.3)]
CONFETTI = [(33, 40, 1.7, '#FFFF5D8F'), (75.5, 42, 1.5, '#FFFFD23F'), (30.5, 61, 1.5, '#FF4FD08E'), (78, 65, 1.7, '#FF5AD1FF'),
            (40, 80, 1.3, '#FFB57BFF'), (69, 81, 1.4, '#FFFFD23F'), (27, 49, 1.1, '#FFFFFFFF'), (82, 53, 1.1, '#FFFF5D8F')]
BARS = [('M36,30.5l3.2,-1.2l0.6,1.5l-3.2,1.2z', '#FFFFD23F'), ('M71,31l2.6,2.2l-1,1.2l-2.6,-2.2z', '#FF5AD1FF'),
        ('M24.5,70l3.2,0.6l-0.3,1.6l-3.2,-0.6z', '#FFFF5D8F'), ('M80.5,73.5l2.6,-2l1,1.3l-2.6,2z', '#FF4FD08E')]

def hat_v():
    """Колпак с горошком и помпоном; основание — 47..61 по x на высоте 38.5."""
    return '\n'.join([
        v_path('M47,38.5L54,21.5L61,38.5Q54,41.6 47,38.5Z', grad=dict(x1=47, y1=22, x2=61, y2=40, c1='#FFFF7AA8', c2='#FFE8336B')),
        v_path('M54,21.5L61,38.5Q57.6,40 54.5,40.2L54,21.5Z', '#FF000000', alpha='0.12'),
        v_path(circle(52.3, 33, 1.3) + circle(56.6, 29.2, 1.05) + circle(53.6, 25.9, 0.85) + circle(57.4, 35.6, 1.15) + circle(49.6, 36.6, 0.95), '#FFFFD23F'),
        v_path('M46.4,38.2Q54,42.4 61.6,38.2L61.8,40Q54,44.3 46.2,40Z', '#FFFFD23F'),
        v_path(circle(54, 21.2, 2.7), '#FFFFF4C2'),
        v_path(circle(53.2, 20.4, 1.1), '#FFFFFFFF')])

def write(path, text):
    with open(path, 'w', encoding='utf-8') as fh:
        fh.write(text)

def android():
    snow = '\n'.join([v_path(snow_cap(0.8), '#FF9FB8E8', alpha='0.55'), v_path(snow_cap(), '#FFF6F9FF')])
    dots = v_path(''.join(circle(x, y, r) for x, y, r in SNOW_DOTS), '#FFFFFFFF', alpha='0.9')
    flakes = v_path(''.join(flake(x, y, r) for x, y, r in SNOW_FLAKES), stroke='#FFFFFFFF', sw='0.9')
    conf = '\n'.join([v_path(circle(x, y, r), c) for x, y, r, c in CONFETTI] + [v_path(d, c) for d, c in BARS])
    # передний слой: снег — щит как обычно, шапка в тех же координатах; колпак — щит меньше, колпак сверху
    fg_snow = v_group(shield_v() + '\n' + snow, sx=1.05, sy=1.05, px=54, py=59, ty=-5) + '\n' + dots + '\n' + flakes
    fg_cap = v_group(shield_v(), sx=0.82, sy=0.82, px=54, py=59, ty=4) + '\n' + conf + '\n' + v_group(hat_v(), sx=0.9, sy=0.9, rot=14, px=54, py=38.5, ty=0.7)
    write(os.path.join(RES, 'drawable', 'ic_launcher_fg_snow.xml'), vector(fg_snow))
    write(os.path.join(RES, 'drawable', 'ic_launcher_fg_cap.xml'), vector(fg_cap))
    for n in ('snow', 'cap'):
        write(os.path.join(RES, 'mipmap-anydpi-v26', 'ic_launcher_%s.xml' % n),
              '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
              '    <background android:drawable="@drawable/ic_launcher_bg" />\n    <foreground android:drawable="@drawable/ic_launcher_fg_%s" />\n</adaptive-icon>\n' % n)
    # обычный значок: тёмный квадрат во всю площадь + те же слои крупнее (как drawable/icon.xml)
    bg = v_path('M0,0h108v108h-108z', grad=dict(x1=0, y1=0, x2=108, y2=108, c1='#FF1B2A4A', c2='#FF0B1020'))
    write(os.path.join(RES, 'drawable', 'icon_snow.xml'), vector(bg + '\n' + v_group(fg_snow, sx=1.25, sy=1.25, px=54, py=54)))
    write(os.path.join(RES, 'drawable', 'icon_cap.xml'), vector(bg + '\n' + v_group(fg_cap, sx=1.25, sy=1.25, px=54, py=54)))

# ----- SVG (Windows, превью) -----
def s_path(d, fill='none', stroke=None, sw=None, op=None):
    a = 'd="%s" fill="%s"' % (d, fill)
    if stroke: a += ' stroke="%s" stroke-width="%s" stroke-linecap="round"' % (stroke, sw)
    if op is not None: a += ' fill-opacity="%s"' % op
    return '<path %s/>' % a

def s_group(body, sx=1, px=0, py=0, tx=0, ty=0, rot=0):
    # тот же порядок, что у VectorDrawable: (p - pivot) · масштаб, поворот, + pivot + сдвиг
    return '<g transform="translate(%s %s) rotate(%s) scale(%s) translate(%s %s)">%s</g>' % (f2(px + tx), f2(py + ty), f2(rot), f2(sx), f2(-px), f2(-py), body)

def svg():
    c = lambda h: '#' + h[3:].lower()
    shield = (s_path(SHIELD, 'url(#sh)') + '<circle cx="54" cy="52" r="8" fill="#eaf1ff"/><circle cx="54" cy="52" r="3.5" fill="#17233e"/>'
              + s_path('M50.5,54.5h7l-1.8,14h-3.4z', '#eaf1ff'))
    hat = (s_path('M47,38.5L54,21.5L61,38.5Q54,41.6 47,38.5Z', 'url(#hat)') + s_path('M54,21.5L61,38.5Q57.6,40 54.5,40.2L54,21.5Z', '#000', op=0.12)
           + s_path(circle(52.3, 33, 1.3) + circle(56.6, 29.2, 1.05) + circle(53.6, 25.9, 0.85) + circle(57.4, 35.6, 1.15) + circle(49.6, 36.6, 0.95), '#ffd23f')
           + s_path('M46.4,38.2Q54,42.4 61.6,38.2L61.8,40Q54,44.3 46.2,40Z', '#ffd23f') + s_path(circle(54, 21.2, 2.7), '#fff4c2') + s_path(circle(53.2, 20.4, 1.1), '#fff'))
    variants = {
        'snow': s_group(shield + s_path(snow_cap(0.8), '#9fb8e8', op=0.55) + s_path(snow_cap(), '#f6f9ff'), sx=1.05, px=54, py=59, ty=-5)
                + s_path(''.join(circle(x, y, r) for x, y, r in SNOW_DOTS), '#fff', op=0.9)
                + s_path(''.join(flake(x, y, r) for x, y, r in SNOW_FLAKES), stroke='#fff', sw=0.9),
        'cap': s_group(shield, sx=0.82, px=54, py=59, ty=4) + ''.join(s_path(circle(x, y, r), c(col)) for x, y, r, col in CONFETTI)
               + ''.join(s_path(d, c(col)) for d, col in BARS) + s_group(hat, sx=0.9, px=54, py=38.5, ty=0.7, rot=14),
    }
    for n, body in variants.items():
        write(os.path.join(ROOT, 'promo', 'icon-%s.svg' % n), '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72">
  <!-- «живой значок» Warden: создано promo/live-icons.py из тех же фигур, что android/res/drawable/ic_launcher_fg_%s.xml -->
  <defs>
    <linearGradient id="bg" x1="18" y1="18" x2="90" y2="90" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#1b2a4a"/><stop offset="1" stop-color="#0a0e1a"/></linearGradient>
    <linearGradient id="sh" x1="32" y1="30" x2="76" y2="88" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6b97ff"/><stop offset="1" stop-color="#2f5bd6"/></linearGradient>
    <linearGradient id="hat" x1="47" y1="22" x2="61" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff7aa8"/><stop offset="1" stop-color="#e8336b"/></linearGradient>
    <clipPath id="r"><rect x="18" y="18" width="72" height="72" rx="17"/></clipPath>
  </defs>
  <g clip-path="url(#r)">
    <rect x="18" y="18" width="72" height="72" fill="url(#bg)"/>
    %s
    <rect x="18.5" y="18.5" width="71" height="71" rx="16.5" fill="none" stroke="#ffffff" stroke-opacity=".12"/>
  </g>
</svg>
''' % (n, body))

android()
svg()
print('живой значок: android/res (snow, cap) и promo/icon-snow.svg, promo/icon-cap.svg')
