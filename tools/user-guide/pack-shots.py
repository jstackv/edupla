"""Compress raw captures (PNG, 2880px) into print-ready JPEGs (1700px wide) under tools/user-guide/shots/."""
import os, sys, glob
from PIL import Image
SRC = os.environ.get('SHOTS', '/tmp/guide-shots'); DST = os.path.join(os.path.dirname(__file__), 'shots')
only = sys.argv[1:]
n = 0
for role in os.listdir(SRC):
    for f in glob.glob(f'{SRC}/{role}/*.png'):
        id_ = os.path.basename(f)[:-4]
        if only and f'{role}/{id_}' not in only and role not in only: continue
        os.makedirs(f'{DST}/{role}', exist_ok=True)
        im = Image.open(f).convert('RGB'); w = 1500
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        im.save(f'{DST}/{role}/{id_}.jpg', quality=80, optimize=True); n += 1
print('packed', n, 'images;', round(sum(os.path.getsize(p) for p in glob.glob(DST + '/*/*.jpg')) / 1e6, 1), 'MB total')
