"""Собирает APK из результата aapt2 и classes.dex; несжатые файлы выравнивает по 4 байта."""
import sys, zipfile
base, dex, out = sys.argv[1:4]
with zipfile.ZipFile(base) as src, zipfile.ZipFile(out, 'w') as dst:
    items = [(i.filename, src.read(i.filename), i.compress_type) for i in src.infolist()]
    items.append(('classes.dex', open(dex, 'rb').read(), zipfile.ZIP_DEFLATED))
    for name, data, comp in items:
        zi = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
        zi.compress_type = comp
        zi.external_attr = 0o644 << 16
        if comp == zipfile.ZIP_STORED:
            pad = -(dst.fp.tell() + 30 + len(name.encode())) % 4
            zi.extra = b'\0' * pad
        dst.writestr(zi, data)
