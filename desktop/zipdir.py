#!/usr/bin/env python3
"""Архив переносной версии. Имена с отметкой UTF-8 — «Как запустить.txt» в проводнике Windows читается правильно
(обычный zip из Linux пишет имена без отметки, и Windows показывает кракозябры).
   python3 zipdir.py dist/Warden dist/Warden-1.8.1-portable.zip"""
import os
import sys
import zipfile

src, out = sys.argv[1], sys.argv[2]
base = os.path.dirname(os.path.abspath(src))
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for root, dirs, files in os.walk(src):
        dirs.sort()
        for f in sorted(files):
            p = os.path.join(root, f)
            z.write(p, os.path.relpath(p, base))
