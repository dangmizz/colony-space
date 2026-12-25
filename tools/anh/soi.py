"""Bảng soi: ghép lại thân + đầu bốn hướng của từng cấp và Bọ Gỉ từ atlas, đúng như game vẽ. python soi.py <ra.png>"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
A = Path(__file__).resolve().parent.parent.parent / 'public/art'
def nap(t): return json.loads((A / f'{t}.json').read_text('utf8')), Image.open(A / f'{t}.webp').convert('RGBA')
def ve(nen, d, im, ten, x, y, k=1.):
    a, b, w, h, nx, ny = d['frames'][ten]; q = im.crop((a, b, a + w, b + h))
    if k != 1: q = q.resize((round(w * k), round(h * k)))
    nen.alpha_composite(q, (round(x - nx * k), round(y - ny * k)))
d, im = nap('sungmay'); P = d['px']; caps = d['cap']
nen = Image.new('RGBA', (1500, 400 * len(caps) + 260), (70, 72, 78, 255))
for r, (c, q) in enumerate(caps.items()):
    for i, h in enumerate(('R', 'D', 'U', 'UR')):
        x, y = 180 + i * 370, 320 + r * 400
        ve(nen, d, im, f'{c}.than', x, y); px, py = x + q['pivot'][0] * P, y + q['pivot'][1] * P
        ve(nen, d, im, f'{c}.{h}', px, py)
        for m in q['dau'][h]['nong']:
            nen.paste((0, 255, 255, 255), (round(px + m[0] * P) - 3, round(py + m[1] * P) - 3, round(px + m[0] * P) + 3, round(py + m[1] * P) + 3))
        nen.paste((255, 0, 255, 255), (round(px) - 2, round(py) - 2, round(px) + 2, round(py) + 2))
d, im = nap('bogi'); y = nen.height - 60
for i, t in enumerate('FB'):
    x = 120 + i * 220
    for c in d[t]:
        if c.startswith('xa'): ve(nen, d, im, f'{t}.{c}', x, y)
    ve(nen, d, im, f'{t}.than', x, y)
    for c in d[t]:
        if c.startswith('gan'): ve(nen, d, im, f'{t}.{c}', x, y)
for q in range(9):
    ve(nen, d, im, f'manh{q}', 560 + d['manh'][q][0] * P * 1.35, y + d['manh'][q][1] * P * 1.35)
d, im = nap('fx'); x = 800
for t in d['frames']:
    ve(nen, d, im, t, x, y - 30, .5); x += 56
nen.convert('RGB').save(sys.argv[1])
