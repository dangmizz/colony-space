"""Bảng soi tháp cấp 3 và cấp 4: thân ghép đầu ở 4 hướng, chấm đỏ là đầu nòng. python tools/anh/soi_thap4.py <ra.png>"""
import json, sys
from PIL import Image, ImageDraw
Z = 2; O = 150; o = Image.new('RGB', (O * 2 * 6, 300 * 4), '#6d6d70'); d = ImageDraw.Draw(o); i = 0
def dat(at, im, ten, cx, cy):
    x, y, w, h, nx, ny = at['frames'][ten]; k = Z / at['px']; m = im.crop((x, y, x + w, y + h)).resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    o.paste(m, (round(cx - nx * k), round(cy - ny * k)), m)
def o_moi():
    global i; p = (i % 12 * O + O // 2, i // 12 * 300 + 240); i += 1; return p
for t in ('sungmay', 'laser', 'frozen', 'barrack', 'drone'):
    at = json.load(open(f'public/art/{t}.json', encoding='utf8')); im = Image.open(f'public/art/{t}.webp').convert('RGBA')
    for cap in ('3', '4a', '4b'):
        if t == 'barrack':
            for s in ('mo', 'dong'): dat(at, im, f'{cap}.{s}', *o_moi())
        elif t == 'drone':
            x, y = o_moi(); dat(at, im, f'{cap}.than', x, y); q = at['cap'][cap]; b = q.get('bay', 1); px = at['px']; at['px'] = px * b
            for a, c in q['cho']: dat(at, im, f'{cap}.bom', x + a * Z, y + (c + q.get('bomY', 5.6) / b) * Z); dat(at, im, f'{cap}.drone', x + a * Z, y + c * Z)
            at['px'] = px
        else:
            q = at['cap'][cap]
            for h in (q['dau'] or ['']):
                x, y = o_moi(); dat(at, im, f'{cap}.than', x, y)
                if h:
                    px, py = x + q['pivot'][0] * Z, y + q['pivot'][1] * Z; dat(at, im, f'{cap}.{h}', px, py)
                    for a, b in q['dau'][h]['nong']: d.ellipse((px + a * Z - 2, py + b * Z - 2, px + a * Z + 2, py + b * Z + 2), fill='red')
o.save(sys.argv[1])
