"""Các món Phase 2: Ruồi Quét, hiệu ứng laser. Gọi từ dung_anh.py."""
import numpy as np
from PIL import Image
from tach import Atlas, cat, khoi, lop_den, thu
from mon_1b import manh_vo


def ruoiquet(D):
    """Thân trước, thân sau và một lá cánh; bốn cánh đập do game ghép ở bốn khớp."""
    PX = D['px_moi_diem']; at = Atlas(1024); d = D['ruoiquet']; r, v = D['tam']('enemies/ruoiquet.png'); nh, ks = khoi(v, 4); meta = {}
    k = d['rong'] / 396 * PX
    for h, so in (('F', 1), ('B', 2)):
        q = d[h]; m, x0, y0 = cat(r, nh, *ks[so]); neo = (q['neo'][0] - x0, q['neo'][1] - y0)
        if 'giu' in q:  # bỏ bốn cánh dính liền: chỉ giữ đa giác thân
            from PIL import ImageDraw
            g = Image.new('L', (m.shape[1], m.shape[0])); ImageDraw.Draw(g).polygon([(a - x0, b - y0) for a, b in q['giu']], fill=1); m[..., 3] *= np.asarray(g)
        at.them(f'{h}.than', thu(m, k), (neo[0] * k, neo[1] * k)); at.them(f'{h}.than.den', thu(lop_den(m, 340, 25, .6, .6), k), (neo[0] * k, neo[1] * k))
        meta[h] = [[round((a - q['neo'][0]) * k / PX, 2), round((b - q['neo'][1]) * k / PX, 2), g] for a, b, g in q['khop']]
        if h == 'F': meta['manh'] = manh_vo(at, m, neo, k, PX, 7)
    m, x0, y0 = cat(r, nh, *ks[3]); kc = k * .82; at.them('canh', thu(m, kc), ((1262 - x0) * kc, (490 - y0) * kc))
    D['ghi']('ruoiquet', at, {'px': PX, **meta})


def fx3(D):
    """Hiệu ứng laser, cắt từ tấm hiệu ứng đã chốt (nền xanh đen)."""
    at = Atlas(1024); a = np.asarray(Image.open(D['SRC'] / 'concept/fx_laser.png').convert('RGB')).astype(np.float32) / 255
    nen = np.median(a[:60].reshape(-1, 3), 0)
    for ten, (x0, y0, x1, y1), neo, k in (('chop', (100, 85, 300, 280), (216, 205), .5), ('cham', (815, 130, 985, 275), (898, 212), .6), ('toe', (1235, 90, 1435, 275), (1328, 245), .5), ('nut', (795, 605, 1360, 950), (1085, 775), .5)):
        m = np.clip((a[y0:y1, x0:x1] - nen - .025) / (1 - nen), 0, 1); al = np.clip(m.max(-1) * 1.15, 0, 1); h, w = al.shape; yy, xx = np.mgrid[0:h, 0:w]
        al *= np.clip(np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / 10, 0, 1)
        at.them(ten, thu(np.dstack([np.where(al[..., None] > 1e-3, np.clip(m / np.maximum(al[..., None], 1e-3), 0, 1), 0), al]).astype(np.float32), k), ((neo[0] - x0) * k, (neo[1] - y0) * k))
    D['ghi']('fx3', at, {'px': 3})


def dich2(D):
    """Sâu Muối, Máy Hàn và boss Máy Gặt Muối: ảnh trọn hai hướng (boss thêm khung K bị kẹt lưỡi)."""
    PX = D['px_moi_diem']
    for ten in ('saumuoi', 'mayhan', 'maygat'):
        d = D[ten]; at = Atlas(1024 if ten != 'maygat' else 2048); meta = {}; r, v = D['tam'](f'enemies/{ten}.png'); nh, ks = khoi(v, len(d['huong'])); k = d['k'] * PX
        for h, x in zip(d['huong'], ks):
            m, x0, y0 = cat(r, nh, *x); q = d[h]; neo = (q['neo'][0] - x0, q['neo'][1] - y0)
            at.them(f'{h}.than', thu(m, k), (neo[0] * k, neo[1] * k)); at.them(f'{h}.than.den', thu(lop_den(m, *d.get('den', [340, 25, .6, .6])), k * .5), (neo[0] * k / 2, neo[1] * k / 2))
            meta[h] = [[round((a - q['neo'][0]) * d['k'], 1), round((b - q['neo'][1]) * d['k'], 1)] for a, b in q.get('diem', [])]
            if h == 'F': meta['manh'] = manh_vo(at, m, neo, k, PX, d['manh'])
        D['ghi'](ten, at, {'px': PX, **meta})


def tuabin(D):
    PX = D['px_moi_diem']; at = Atlas(1024); r, v = D['tam']('maps/tuabin.png'); nh, ks = khoi(v, 4); d = D['tuabin']; k = d['k'] * PX
    for ten, i, neo in (('than', 1, (553, 686)), ('canh', 2, (936, 553)), ('la', 3, (1200, 539))):
        m, x0, y0 = cat(r, nh, *ks[i]); n = ((neo[0] - x0) * k, (neo[1] - y0) * k); at.them(ten, thu(m, k), n)
        if ten == 'than': at.them('than.den', thu(lop_den(m, 22, 58), k * .5), (n[0] / 2, n[1] / 2))
    D['ghi']('tuabin', at, {'px': PX})
