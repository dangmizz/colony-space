"""Các món Phase 1B: nhân vật ghép khớp, địch, tháp, trạm, hiệu ứng, biểu tượng, ảnh màn hình. Gọi từ dung_anh.py."""
import json
import numpy as np
from PIL import Image
from scipy import ndimage
from tach import Atlas, cat, den_nen, khoi, lop_den, thu


def bo_hong(m):
    """Xoá nền hồng còn lọt trong khe hở của vật."""
    r, g, b = m[..., 0], m[..., 1], m[..., 2]
    m = m.copy(); m[..., 3][ndimage.binary_dilation((r > .8) & (g < .4) & (b > .45), iterations=2)] = 0
    return m


def vien(m, day, mau):
    """Bóng loe đều quanh mảnh, vẽ nằm dưới mọi mảnh để thành viền ngoài của cả hình."""
    le = int(np.ceil(day)) + 2; a = np.pad(m[..., 3], le)
    d = ndimage.distance_transform_edt(a < .5); al = np.clip(day - d + .5, 0, 1)
    return np.dstack([np.full(a.shape, c / 255) for c in mau] + [al]).astype(np.float32), le


def manh_vo(at, m, neo, k, px, n=9):
    """Chẻ vỏ máy thành n mảnh kiểu Voronoi. Trả về tâm mảnh so với chân (điểm bản đồ)."""
    rng = np.random.default_rng(84); ys, xs = np.nonzero(m[..., 3] > .9); p = np.stack([xs, ys], 1)[::7]
    t = p[rng.choice(len(p), n, False)].astype(float)
    for _ in range(8):
        g = np.argmin(((p[:, None] - t[None]) ** 2).sum(-1), 1); t = np.array([p[g == q].mean(0) for q in range(n)])
    yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]; g = ((xx[..., None] - t[:, 0]) ** 2 + (yy[..., None] - t[:, 1]) ** 2).argmin(-1)
    for q in range(n): c = m.copy(); c[..., 3] *= g == q; at.them(f'manh{q}', thu(c, k), tuple(t[q] * k))
    return [[round((t[q][0] - neo[0]) * k / px, 1), round((t[q][1] - neo[1]) * k / px, 1)] for q in range(n)]


def nguoi(D):
    """An, Vy, lính: mỗi mảnh neo ở khớp, kèm viền tối. Số khớp nằm ở cat.json."""
    at = Atlas(2048); PX = D['px_moi_diem']; meta = {}
    for ten, d in D['nguoi'].items():
        r, v = D['tam'](d['tep']); r = bo_hong(r); nh, ks = khoi(v, 12); H = r.shape[0]; meta[ten] = {}
        for h in 'FB':
            q = d[h]; ds = [x for x in ks if (x[1][0].start < H / 2 - 12) == (h == 'F')]; kk = d['cao'] / d['px'] * PX; out = []
            for t in q['thu_tu']:
                g = q[t]; m, x0, y0 = cat(r, nh, *ds[g['so']]); ax, ay = g['khop'][0] - x0, g['khop'][1] - y0
                for (bx, by, R) in g.get('xoa', []):
                    yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]; m[..., 3] *= np.clip(np.hypot(xx - bx + x0, yy - by + y0) - R, 0, 1)
                if g.get('lat'): m = m[:, ::-1]; ax = m.shape[1] - ax
                k = g['k'] * kk; m = thu(m, k); ax, ay = ax * k, ay * k
                at.them(f'{ten}.{h}.{t}', m, (ax, ay))
                w, le = vien(m, .75 * PX, (0x16, 0x11, 0x0d)); at.them(f'{ten}.{h}.{t}.vien', thu(w, .5), ((ax + le) / 2, (ay + le) / 2))
                e = {'t': t, 'x': round((g['dat'][0] - q['goc'][0]) * kk / PX, 2), 'y': round((g['dat'][1] - q['goc'][1]) * kk / PX, 2)}
                if 'xoay' in g: e['r'] = g['xoay']
                if 'nong' in g: e['nong'] = [round((g['nong'][i] - g['khop'][i]) * k / PX, 2) for i in (0, 1)]
                out.append(e)
            meta[ten][h] = out
    D['ghi']('nguoi', at, {'px': PX, 'nguoi': meta})


def dich(D):
    """Chuột Máy (thân, chân rời) và Xe Ủi (hai ảnh trọn)."""
    PX = D['px_moi_diem']; khop = D['dat_khop']
    at = Atlas(1024); meta = {}; d = D['chuotmay']; r, v = D['tam']('enemies/chuotmay.png'); nh, ks = khoi(v, 8); k = d['dai'] / 442 * PX
    for h in 'FB':
        ds = [x for x in ks if (x[1][0].start < 512) == (h == 'F')]; P = [cat(r, nh, *x) for x in ds]; full, fx, fy = P[0]; neo = (d[h]['neo'][0] - fx, d[h]['neo'][1] - fy)
        phu = np.zeros(full.shape[:2], bool); xep = []
        for j, (m, x0, y0) in enumerate(P[1:]):
            ss, _, bx, by = khop(full, m[:min(m.shape[0], full.shape[0]), :min(m.shape[1], full.shape[1])]); xep.append((m, bx, by)); hh, ww = m.shape[:2]; o = phu[by:by + hh, bx:bx + ww]; o |= m[:o.shape[0], :o.shape[1], 3] > .4
            print(f'  chuột {h}{j}: lệch {ss:.4f}')
        con = full.copy(); con[..., 3][ndimage.binary_dilation(phu, iterations=4)] = 0; n2, n = ndimage.label(con[..., 3] > .5); ob = ndimage.find_objects(n2); xa = []
        for i in range(1, n + 1):
            if (n2 == i).sum() > 500: m, x, y = cat(con, n2, i, ob[i - 1], 2); xa.append((m, x, y))
        than, bx, by = xep[0]; at.them(f'{h}.than', thu(than, k), ((neo[0] - bx) * k, (neo[1] - by) * k)); at.them(f'{h}.than.den', thu(lop_den(than, 340, 25, .6, .6), k), ((neo[0] - bx) * k, (neo[1] - by) * k))
        ch = []
        for i, (m, x, y) in enumerate(xa): at.them(f'{h}.xa{i}', thu(m, k), (m.shape[1] / 2 * k, 0)); ch.append({'n': f'xa{i}', 'x': round((x + m.shape[1] / 2 - neo[0]) * k / PX, 2), 'y': round((y - neo[1]) * k / PX, 2)})
        for i, (m, x, y) in enumerate(xep[1:]):
            jx, jy = d[h]['khop'][i]; jx -= P[2 + i][1]; jy -= P[2 + i][2]
            at.them(f'{h}.gan{i}', thu(m, k), (jx * k, jy * k)); ch.append({'n': f'gan{i}', 'x': round((x + jx - neo[0]) * k / PX, 2), 'y': round((y + jy - neo[1]) * k / PX, 2)})
        meta[h] = ch
        if h == 'F': meta['manh'] = manh_vo(at, than, (neo[0] - bx, neo[1] - by), k, PX, 7)
    D['ghi']('chuotmay', at, {'px': PX, **meta})
    at = Atlas(1024); meta = {}; d = D['xeui']; r, v = D['tam']('enemies/xeui.png'); nh, ks = khoi(v, 2); k = d['dai'] / 627 * PX
    for h, x in zip('FB', ks):
        m, x0, y0 = cat(r, nh, *x); neo = (d[h]['neo'][0] - x0, d[h]['neo'][1] - y0)
        at.them(f'{h}.than', thu(m, k), (neo[0] * k, neo[1] * k)); at.them(f'{h}.than.den', thu(lop_den(m, 340, 25, .6, .6), k), (neo[0] * k, neo[1] * k))
        meta[h] = [[round((a - d[h]['neo'][0]) * k / PX, 1), round((b - d[h]['neo'][1]) * k / PX, 1)] for a, b in d[h]['khoi']]
        if h == 'F': meta['manh'] = manh_vo(at, m, neo, k, PX, 12)
    D['ghi']('xeui', at, {'px': PX, **meta})


def drone(D):
    PX = D['px_moi_diem']; at = Atlas(1024); caps = {}
    for cap, d in D['drone'].items():
        if 'cho' in d:  # cấp 4: chỗ đậu đo tay trên ảnh
            r, v = D['tam'](f'towers/drone/{d["tep"]}'); nh, ks = khoi(v, 5); r = bo_hong(r); k = D['be_rong_diem'] / d['rong'] * PX
            (than, bx, by), (dr, _, _), (bom, _, _) = [cat(r, nh, *ks[i]) for i in d['khoi']]; n = ((d['dat'][0] - bx) * k, (d['dat'][1] - by) * k)
            at.them(f'{cap}.than', thu(than, k), n); at.them(f'{cap}.than.den', thu(lop_den(than, 15, 58), k * .5), (n[0] / 2, n[1] / 2))
            kd = d['drone_rong'] / dr.shape[1] * PX * d['bay']; at.them(f'{cap}.drone', thu(dr, kd), (dr.shape[1] / 2 * kd, dr.shape[0] * .55 * kd))
            kb = d['bom_rong'] / bom.shape[1] * PX * d['bay']; at.them(f'{cap}.bom', thu(bom, kb), (bom.shape[1] / 2 * kb, bom.shape[0] / 2 * kb))
            caps[cap] = {'cho': [[round((x - d['dat'][0]) * k / PX, 1), round((y - d['dat'][1]) * k / PX, 1)] for x, y in d['cho']], 'bomY': d['bomY'] * d['bay'], 'bay': d['bay']}
            continue
        r, v = D['tam'](f'towers/drone/{d["tep"]}'); nh, ks = khoi(v, 4); (full, fx, fy), (than, bx, by), (dr, dx, dy), (bom, ox, oy) = [cat(r, nh, *x) for x in ks]
        k = D['be_rong_diem'] / d['rong'] * PX; dat = (d['dat'][0] - bx, d['dat'][1] - by)
        at.them(f'{cap}.than', thu(than, k), (dat[0] * k, dat[1] * k)); at.them(f'{cap}.than.den', thu(lop_den(than, 15, 58), k * .5), (dat[0] * k / 2, dat[1] * k / 2))
        kd = d['drone_rong'] / dr.shape[1] * PX; at.them(f'{cap}.drone', thu(dr, kd), (dr.shape[1] / 2 * kd, dr.shape[0] * .55 * kd))
        kb = 6.5 / bom.shape[1] * PX; at.them(f'{cap}.bom', thu(bom, kb), (bom.shape[1] / 2 * kb, bom.shape[0] / 2 * kb))
        # tìm chỗ thân và từng drone trên ảnh tháp đủ
        P = np.zeros((full.shape[0] + 80, full.shape[1] + 80, 4), np.float32); P[40:-40, 40:-40] = full
        T = than if than.shape[0] <= P.shape[0] else than[:P.shape[0]]
        _, _, tx, ty = D['dat_khop'](P, T); cho = []; Q = P.copy()
        for _ in range(d['so']):
            ss, kk, x, y = D['dat_khop'](Q, dr, d.get('ti_le', (1.,))); hh, ww = int(dr.shape[0] * kk), int(dr.shape[1] * kk); Q[y:y + hh, x:x + ww] = (1, 0, 1, 1)
            cho.append([round((x + ww / 2 - tx - dat[0]) * k / PX, 1), round((y + hh * .55 - ty - dat[1]) * k / PX, 1)]); print(f'  drone {cap}: lệch {ss:.4f} tại {cho[-1]}')
        caps[cap] = {'cho': cho}
    D['ghi']('drone', at, {'px': PX, 'cap': caps})


def barrack(D):
    PX = D['px_moi_diem']; at = Atlas(1024)
    for cap, d in D['barrack'].items():
        r, v = D['tam'](f'towers/barrack/{d["tep"]}'); r = bo_hong(r); nh, ks = khoi(v, d.get('n', 3)); k = D['be_rong_diem'] / d['rong'] * PX; g = [cat(r, nh, *ks[i]) for i in d.get('so', [0, 1])]
        for ten, (m, x0, y0) in zip(('mo', 'dong'), g):
            neo = (d['dat'][0] - g[0][1], d['dat'][1] - g[0][2])
            at.them(f'{cap}.{ten}', thu(m, k), (neo[0] * k, neo[1] * k))
            a, b = lop_den(m, 22, 58), lop_den(m, 170, 215, .3); a[..., :3] = np.where((b[..., 3] > a[..., 3])[..., None], b[..., :3], a[..., :3]); a[..., 3] = np.maximum(a[..., 3], b[..., 3])
            at.them(f'{cap}.{ten}.den', thu(a, k * .5), (neo[0] * k / 2, neo[1] * k / 2))
    D['ghi']('barrack', at, {'px': PX})


def tram(D):
    PX = D['px_moi_diem']; at = Atlas(1024); r, v = D['tam']('maps/tram.png'); nh, ks = khoi(v, 4); d = D['tram']
    for (ten, neo, k), x in zip(d['mon'], ks):
        m, x0, y0 = cat(r, nh, *x); k *= PX; n = ((neo[0] - x0) * k, (neo[1] - y0) * k); at.them(ten, thu(m, k), n); at.them(ten + '.den', thu(lop_den(m, 22, 58), k * .5), (n[0] / 2, n[1] / 2))
    D['ghi']('tram', at, {'px': PX})


def fx2(D):
    """Nổ của drone và băng, từ tấm nền đen 4×2 ô."""
    at = Atlas(2048)
    for tep, k, ten in (('towers/drone/drone_vfx.png', .5, ['no0', 'no1', 'no2', 'vongno', 'tialua0', 'tialua1', None, 'quangno']),
                        ('towers/frozen/frozen_vfx.png', .5, ['phun', 'manhbang', 'trungbang', 'vongsuong', 'vo', 'bang0', 'bang1', 'may'])):
        a = den_nen(Image.open(D['SRC'] / tep)); H, W = a.shape[:2]
        for i, t in enumerate(ten):
            if not t: continue
            m = a[H * (i // 4) // 2:H * (i // 4 + 1) // 2, W * (i % 4) // 4:W * (i % 4 + 1) // 4].copy(); h, w = m.shape[:2]
            yy, xx = np.mgrid[0:h, 0:w]; m[..., 3] *= np.clip(np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / 14, 0, 1); m[..., 3] = np.clip(m[..., 3] - .03, 0, 1)
            s = m[..., 3] ** 2; cx, cy = (s * xx).sum() / s.sum(), (s * yy).sum() / s.sum(); co = m[..., 3] > .1
            if t == 'phun': cx = np.nonzero(co.any(0))[0].min()
            at.them(t, thu(m, k), (cx * k, cy * k))
    D['ghi']('fx2', at, {'px': 3})


def bieu_tuong(D):
    """Biểu tượng phẳng và chân dung, cắt từ hai hình giao diện đã chốt."""
    at = Atlas(1024); C = D['SRC'] / 'concept'; anh = {t: np.asarray(Image.open(C / f'{t}.png').convert('RGB')).astype(np.float32) / 255 for t in ('ui_trongtran', 'ui_the')}
    for ten, (tep, x0, y0, x1, y1, kieu) in D['bieu_tuong'].items():
        m = anh[tep][y0:y1, x0:x1]; h, w = m.shape[:2]
        if kieu == 'phang':
            s = m.max(-1); a = np.clip((s - .34) / .36, 0, 1); nh, n = ndimage.label(a > .3); co = np.bincount(nh.ravel()); co[0] = 0; a = a * ndimage.binary_dilation(np.isin(nh, np.nonzero(co > 40)[0]), iterations=2)
            q = np.dstack([np.ones((h, w, 3)), a])
        elif kieu == 'mau': a = np.clip((m.max(-1) - .2) / .2, 0, 1); q = np.dstack([m, a])
        else: q = np.dstack([m, np.ones((h, w))])
        k = min(1.6, 116 / max(h, w)) if kieu != 'anh' else 1.; at.them(ten, thu(q.astype(np.float32), k), (w / 2 * k, h / 2 * k))
    D['ghi']('ui', at, {'px': 3})


# hero lộ mặt: chân dung cắt từ tranh riêng (tệp, x, y, cạnh)
MAT = {'bao': ('heroes/bao_mat.png', 295, 75, 880), 'an': ('heroes/an_mat.png', 295, 75, 880), 'vy': ('heroes/vy_mat.png', 835, 0, 640), 'han': ('heroes/han_mat.png', 295, 75, 880), 'loi': ('heroes/loi_mat.png', 270, 60, 900), 'quang': ('heroes/quang_mat.png', 275, 60, 900), 'luon': ('enemies/thaigiam.png', 300, 505, 250)}


def chan_dung(D):
    """Chân dung vuông của An và Vy cho nút hero, thoại bộ đàm: cắt từ hình đủ trong tấm nhân vật."""
    at = Atlas(512); S = 176
    for ten, (dx, dy, c) in D['chan_dung'].items():
        if ten in MAT:
            tep, x, y, c = MAT[ten]; r, _ = D['tam'](tep); r = bo_hong(r[y:y + c, x:x + c]) if ten == 'luon' else r[y:y + c, x:x + c]; at.them(ten, thu(r.copy(), S / c), (S / 2, S / 2)); continue
        r, v = D['tam'](D['nguoi'][ten]['tep'] if ten in D['nguoi'] else f'heroes/{ten}.png'); r = bo_hong(r); nh, ks = khoi(v, 12); ds = [x for x in ks if x[1][0].start < r.shape[0] / 2 - 12]
        m, x0, y0 = cat(r, nh, *ds[0]); w = m.shape[1]; o = np.zeros((c, c, 4), np.float32); x = int(w * dx - c / 2); h = min(c, m.shape[0] - dy)
        a, b = max(0, x), min(w, x + c); y = max(0, -dy); o[y:y + h, a - x:b - x] = m[max(0, dy):max(0, dy) + min(h, c - y), a:b]
        at.them(ten, thu(o, S / c), (S / 2, S / 2))
    D['ghi']('chandung', at, {'px': 3})


def ket(D):
    """Bốn tranh của hai cái kết."""
    for i in range(4):
        im = Image.open(D['SRC'] / f'ui/ket{i}.png').convert('RGB'); W, H = im.size; h = round(W * 164 / 300); im = im.crop((0, (H - h) // 2, W, (H + h) // 2)) if h < H else im
        im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS).save(D['RA'] / f'ket{i}.webp', quality=82, method=6)


def man_hinh(D):
    """Ảnh màn mở máy, truyện tranh, bản đồ vùng, biểu tượng cài đặt."""
    S, RA = D['SRC'], D['RA']
    def luu(im, ten, q=84): im.convert('RGB').save(RA / f'{ten}.webp', quality=q, method=6); print(f'{ten}: {im.size}, {(RA / f"{ten}.webp").stat().st_size // 1024} KB')
    luu(Image.open(S / 'ui/momay.png'), 'momay');
    im = Image.open(S / 'ui/truyen.png'); W, H = im.size; g = D['truyen_ria']
    toi = np.asarray(im.convert('L'))[:, g + 4:W // 2 - g].max(1) < 40; giua = [y for y in range(int(H * .4), int(H * .6)) if toi[y]]; hang = ((g, giua[0] - 3), (giua[-1] + 4, H - g))
    for i in range(4):
        x = (i % 2) * W // 2; luu(im.crop((x + g, hang[i // 2][0], x + W // 2 - g, hang[i // 2][1])), f'truyen{i}')
    ket(D)
    o = Image.open(S / 'concept/tram.png').convert('RGB').crop(tuple(D['icon'])); nen = (0x1a, 0x18, 0x17)
    f = RA.parent / 'icons'; f.mkdir(exist_ok=True)
    def ve(ten, co, le):
        t = round(co * (1 - 2 * le)); a = Image.new('RGB', (co, co), nen); b = o.resize((t, t), Image.LANCZOS)
        n = np.zeros((t, t)); yy, xx = np.mgrid[0:t, 0:t]; r = t * .21; q = np.hypot(np.maximum(np.abs(xx - t / 2) - t / 2 + r, 0), np.maximum(np.abs(yy - t / 2) - t / 2 + r, 0)); n = np.clip(r - q, 0, 1)
        a.paste(b, ((co - t) // 2,) * 2, Image.fromarray((n * 255).astype('uint8'))); a.save(f / ten)
    ve('icon-192.png', 192, .02); ve('icon-512.png', 512, .02); ve('maskable-512.png', 512, .12); ve('apple-touch-icon.png', 180, .05); print('Đã vẽ 4 biểu tượng cài đặt')

