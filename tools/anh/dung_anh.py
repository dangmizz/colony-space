"""Dựng mọi ảnh game từ ảnh gốc trong art-src. Chạy: npm run anh
art-src/ (không lên kho) -> public/art/*.webp + *.json. Số đo cắt nằm ở cat.json."""
import json, subprocess, sys, time
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.signal import fftconvolve
import ban_do, mon_1b, mon_2, mon_3
from tach import Atlas, cat, den_nen, hsv, khoi, lop_den, tach_nen, thu

O = Path(__file__).resolve().parent
GOC = O.parent.parent
SRC, RA = GOC / 'art-src', GOC / 'public' / 'art'
C = json.loads((O / 'cat.json').read_text('utf8'))
PX = C['px_moi_diem']; XOAY = C['xoay']
RA.mkdir(parents=True, exist_ok=True)
kho = {}


def tam(tep):
    if tep not in kho:
        r, v = tach_nen(Image.open(SRC / tep))
        kho[tep] = (r, v)
    return kho[tep]


def ghi(ten, atlas, meta):
    d = atlas.xuat(RA / ten, meta)
    (RA / f'{ten}.json').write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), 'utf8')
    print(f'{ten}: {d["w"]}x{d["h"]}, {(RA / f"{ten}.webp").stat().st_size // 1024} KB, {len(d["frames"])} khung')


def lop_nong(rgba, co, nong, goc):
    """Thép tối nằm về phía miệng nòng: dùng để nhuộm đỏ khi Nóng Nòng."""
    h, s, v = hsv(rgba[..., :3])
    H, W = v.shape; yy, xx = np.mgrid[0:H, 0:W]
    g = np.radians(goc); c, sn = np.cos(g), np.sin(g)
    m = np.mean(nong, 0)
    doc = (xx - m[0]) * c + (yy - m[1]) * sn          # 0 ở miệng nòng, âm về phía thân
    ngang = np.min([np.abs(-(xx - p[0]) * sn + (yy - p[1]) * c) for p in nong], 0)
    dai = 150 if abs(goc) < 80 else 110
    a = np.clip(1 + doc / dai, 0, 1) * (ngang < 40) * np.clip((.62 - v) / .15, 0, 1) * np.clip((.5 - s) / .15, 0, 1)
    a = ndimage.gaussian_filter(a, 2) * rgba[..., 3]
    sang = np.clip(v * 1.5 + .25, 0, 1)
    return np.dstack([sang, sang, sang, a]).astype(np.float32)


def thap(ten):
    at = Atlas(); caps = {}; duong = lambda f: f if '/' in f else f'towers/{ten}/{f}'
    for cap, d in C[ten].items():
        t = d['than']; r, v = tam(duong(t['tep'])); nh, ks = khoi(v, t.get('n', 3))
        r = mon_1b.bo_hong(r)
        k = C['be_rong_diem'] / t['rong'] * PX; C['xoay'] = d.get('xoay', XOAY); mau = d.get('den', [[22, 58]])
        def den(m):
            q = [lop_den(m, *b) for b in mau]; o = q[0]
            for p in q[1:]: o = np.where(p[..., 3:] > o[..., 3:], p, o)
            return o
        m, x0, y0 = cat(r, nh, *ks[t['so']])
        neo = ((t['dat'][0] - x0) * k, (t['dat'][1] - y0) * k)
        at.them(f'{cap}.than', thu(m, k), neo)
        at.them(f'{cap}.than.den', thu(den(m), k * .5), (neo[0] / 2, neo[1] / 2))
        co = [(t['co'][i] - t['dat'][i]) * k / PX for i in (0, 1)]
        xo = [C['xoay'][i] * k / PX for i in (0, 1)]
        cc = {'pivot': [round(co[0] + xo[0], 2), round(co[1] + xo[1], 2)], 'dau': {}}
        for h, q in d['dau'].items():
            r, v = tam(duong(q['tep'])); nh, ks = khoi(v, q.get('n', 3))
            r = mon_1b.bo_hong(r)
            m, x0, y0 = cat(r, nh, *ks[q['so']])
            kk = k * q['k']; px, py = q['co'][0] + C['xoay'][0] / q['k'], q['co'][1] + C['xoay'][1] / q['k']
            nong = [(a - x0, b - y0) for a, b in q['nong']]
            if 'cat' in q:
                hh, ss, vv = hsv(m[..., :3]); yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]
                xa = np.min([np.hypot(xx - a, yy - b) for a, b in nong], 0)
                co_ = (yy > q['cat'] - y0) & (np.abs(xx - q['co'][0] + x0) < 75) & (xa > 38)
                m[..., 3] *= 1 - ndimage.gaussian_filter(co_.astype(np.float32), .8)
            neo = ((px - x0) * kk, (py - y0) * kk)
            at.them(f'{cap}.{h}', thu(m, kk), neo)
            at.them(f'{cap}.{h}.den', thu(den(m), kk * .5), (neo[0] / 2, neo[1] / 2))
            if ten == 'sungmay': at.them(f'{cap}.{h}.nong', thu(lop_nong(m, None, nong, q.get('goc_nong', q['goc'])), kk * .5), (neo[0] / 2, neo[1] / 2))
            cc['dau'][h] = {'goc': q['goc'], 'nong': [[round((a - px) * kk / PX, 2), round((b - py) * kk / PX, 2)] for a, b in q['nong']]}
        caps[cap] = cc
    ghi(ten, at, {'px': PX, 'cap': caps})


def dat_khop(anh, mau, ti_le=(1.,)):
    """Tìm chỗ mẫu khớp nhất trên ảnh (tổng bình phương sai khác, có mặt nạ). Trả về (tỉ lệ, x, y)."""
    I = anh[..., :3] * anh[..., 3:]; tot = None
    for k in ti_le:
        T = thu(mau, k); m = (T[..., 3] > .9).astype(np.float32)
        ss = 0
        for c in range(3):
            i, t = I[..., c], T[..., c] * m
            ss = ss + fftconvolve(i * i, m[::-1, ::-1], 'valid') - 2 * fftconvolve(i, t[::-1, ::-1], 'valid') + (t * t).sum()
        ss = ss / m.sum(); y, x = np.unravel_index(np.argmin(ss), ss.shape)
        if tot is None or ss[y, x] < tot[0]: tot = (ss[y, x], k, x, y)
    return tot


def bogi():
    r, v = tam('enemies/bogi.png'); H, W = v.shape; at = Atlas(1024); meta = {}
    for ten, o, neo0 in (('F', 0, (315, 368)), ('B', 1, (312, 842))):
        y0, y1 = o * H // 2, (o + 1) * H // 2
        o1 = r[y0:y1, :W * 38 // 100].copy(); than = r[y0:y1, W * 38 // 100:W * 66 // 100].copy(); chan = r[y0:y1, W * 66 // 100:].copy()
        for m in (o1, than, chan): m[..., 3] *= 1
        nh, ks = khoi(than[..., 3] > .5, 1); than, *_ = cat(than, nh, *ks[0])
        ss, kt, bx, by = dat_khop(o1, than, np.arange(.9, 1.03, .01)); than = thu(than, kt)
        nx, ny = neo0[0], neo0[1] - y0
        k = 27 / 332 * PX
        phu = np.zeros(o1.shape[:2], bool)
        hh, ww = than.shape[:2]; phu[by:by + hh, bx:bx + ww] |= than[..., 3] > .5
        print(f'  bọ {ten}: thân tỉ lệ {kt:.2f} lệch {ss:.4f}', end='')
        nh, ks = khoi(chan[..., 3] > .5, 3)
        chan_ds = []
        for j, (i, ob) in enumerate(ks):
            c, *_ = cat(chan, nh, i, ob); ss, kc, cx, cy = dat_khop(o1, c, np.arange(.9, 1.06, .02)); c = thu(c, kc)
            phu[cy:cy + c.shape[0], cx:cx + c.shape[1]] |= c[..., 3] > .5
            chan_ds.append((f'{ten}.gan{j}', c, cx, cy)); print(f', chân {j} {ss:.4f}', end='')
        print()
        con = o1.copy(); con[..., 3][ndimage.binary_dilation(phu, iterations=2)] = 0
        nh, n = ndimage.label(con[..., 3] > .5); ob = ndimage.find_objects(nh); j = 0
        for i in range(1, n + 1):
            dt = (nh == i).sum(); xx = (ob[i - 1][1].start + ob[i - 1][1].stop) / 2
            if dt > 1500 and xx > bx + ww * .7:
                c, cx, cy = cat(con, nh, i, ob[i - 1], 2); chan_ds.append((f'{ten}.xa{j}', c, cx, cy)); j += 1
        at.them(f'{ten}.than', thu(than, k), ((nx - bx) * k, (ny - by) * k))
        at.them(f'{ten}.than.den', thu(lop_den(than, 340, 25, .6, .6), k), ((nx - bx) * k, (ny - by) * k))
        for t, c, cx, cy in chan_ds: at.them(t, thu(c, k), ((nx - cx) * k, (ny - cy) * k))
        trang = than.copy(); trang[..., :3] = 1; at.them(f'{ten}.trang', thu(trang, k * .5), ((nx - bx) * k / 2, (ny - by) * k / 2))
        meta[ten] = [c[0].split('.')[1] for c in chan_ds]
        if ten == 'F':  # mảnh vỡ: chẻ vỏ thành 9 mảnh kiểu Voronoi
            rng = np.random.default_rng(84); ys, xs = np.nonzero(than[..., 3] > .9)
            tam_ = np.stack([xs, ys], 1)[rng.choice(len(xs), 9, False)].astype(float); p = np.stack([xs, ys], 1)
            for _ in range(8):
                g = np.argmin(((p[:, None] - tam_[None]) ** 2).sum(-1), 1); tam_ = np.array([p[g == q].mean(0) for q in range(9)])
            yy, xx = np.mgrid[0:hh, 0:ww]; d = (xx[..., None] - tam_[:, 0]) ** 2 + (yy[..., None] - tam_[:, 1]) ** 2; g = d.argmin(-1)
            for q in range(9):
                c = than.copy(); c[..., 3] *= g == q; at.them(f'manh{q}', thu(c, k), tuple(tam_[q] * k))
            meta['manh'] = [[round((tam_[q][0] + bx - nx) * k / PX, 1), round((tam_[q][1] + by - ny) * k / PX, 1)] for q in range(9)]
    ghi('bogi', at, {'px': PX, **meta})


def fx():
    """Chớp nòng, vệt đạn, tia lửa, quầng, hơi: từ tấm nền đen, cộng thêm vài hình tròn mờ dựng bằng công thức."""
    a = den_nen(Image.open(SRC / 'towers/sungmay/sungmay_vfx.png')); H, W = a.shape[:2]; at = Atlas(1024); k = .5
    hang = [('chop0', 0, 0), ('chop1', 1, 0), ('chop2', 2, 0), ('vet', 3, 0), ('tia0', 0, 1), ('tia1', 1, 1), ('tia2', 2, 1)]
    for ten, c, h in hang:
        m = a[int(H * (.04 + .33 * h)):int(H * (.33 + .33 * h)), W * c // 4:W * (c + 1) // 4]
        o = m[..., 3] > .1; ys, xs = np.nonzero(o); w = m[..., 3] ** 4
        cy = (w * np.arange(m.shape[0])[:, None]).sum() / w.sum(); cx = (w * np.arange(m.shape[1])).sum() / w.sum()
        neo = (xs.min() + (xs.max() - xs.min()) * .1, cy) if ten.startswith('chop') else (cx, cy)
        at.them(ten, thu(m, k), (neo[0] * k, neo[1] * k))
    n = 128; yy, xx = np.mgrid[0:n, 0:n] - (n - 1) / 2; d = np.hypot(xx, yy) / (n / 2)
    def tron(ten, al, m=(1, 1, 1)): at.them(ten, np.dstack([np.full((n, n), c) for c in m] + [np.clip(al, 0, 1)]).astype(np.float32), (n / 2, n / 2))
    tron('quang', np.clip(1 - d, 0, 1) ** 2.2)
    tron('bong', np.clip(1 - d, 0, 1) ** .9 * .9, (0, 0, 0))
    tron('vong', np.exp(-((d - .88) / .045) ** 2))
    rng = np.random.default_rng(7); nhieu = ndimage.zoom(rng.random((9, 9)), n / 9, order=3)[:n, :n]
    tron('khoi', np.clip(1 - d * (1 + .5 * (nhieu - .5)), 0, 1) ** 1.3 * (.6 + .5 * nhieu) * np.clip((1 - d) * 5, 0, 1))
    tron('chay', np.clip(1.15 - d * (1 + .9 * (nhieu - .5)), 0, 1) ** 1.2 * .85 * np.clip((1 - d) * 5, 0, 1), (.05, .04, .035))
    cot = np.exp(-(xx / (n * .2)) ** 2) * np.clip((yy + n / 2) / (n * .5), 0, 1) * np.clip((n / 2 - yy) / 6, 0, 1); tron('cot', cot)
    ghi('fx', at, {'px': 3})


def lay_goc(im, x0, y0, x1, y1): return np.asarray(im.crop((x0, y0, x1, y1)).convert('RGB')).astype(np.float32) / 255


def san(tep):
    return np.asarray(Image.open(SRC / tep).convert('RGB').resize((2400, 1350), Image.LANCZOS)).astype(np.float32) / 255


def nen():
    """Góc nền màn thử 1A (thu1a.json)."""
    T = json.loads((O / 'thu1a.json').read_text('utf8'))
    (RA / 'nen.json').write_text(json.dumps(T, ensure_ascii=False), 'utf8')
    ve_nen(san('maps/goc_muoi.png'), [T['duong']], T['boGoc'], T['rongDuong'], [T['thap']], T['be'], T['tram'], T['matDuong'], 'nen')


MAT = {6: '#8F9A97', 7: '#9AA08E', 8: '#94879A', 9: '#B4A38C', 10: '#77809A', 11: '#B0A48F', 12: '#A3968A', 13: '#9FA9B0', 14: '#A3AEB8', 15: '#A79E9C', 16: '#8F98A3', 17: '#8B8479', 18: '#7F8F8C', 19: '#8E8476', 20: '#858A94'}  # màu mặt đường theo màn
LE = (100, 50)  # mép thêm quanh bản đồ 800×450, khớp BLEED trong src/art/sprite/maps.ts


def nen_man(chi=None):
    """Nền các màn: đường và bãi đáp vẽ khớp src/data/levels/*.json. Đổi đường hoặc ô thì chạy lại: npm run anh -- nen_man3 (mỗi màn một phần, chạy song song)"""
    for i, tep in ((1, 'maps/goc_muoi.png'), (2, 'maps/kenh_can.png'), (3, 'maps/tuabin_nen.png'), (4, 'maps/nhamay_nen.png'), *((n, f'maps/man{n}.png') for n in range(5, 21))):
        if chi and i != chi: continue
        if (SRC / f'maps/man{i}_tunhien.png').exists():  # nền vẽ trọn cả đường và bãi: toạ độ trong levelN.json dò theo ảnh (ảnh dời xuống 14 điểm cho đường khỏi nằm dưới khung chữ), không vẽ thêm gì
            t = Image.open(SRC / f'maps/man{i}_tunhien.png').convert('RGB'); t = t.resize((3000, round(3000 * t.height / t.width)), Image.LANCZOS); t = Image.fromarray(np.pad(np.asarray(t), ((42, 0), (0, 0), (0, 0)), mode='reflect')[:1650]); p = RA / f'man_{i}.webp'; t.save(p, quality=86, method=6); print(f'man_{i}: ảnh tự nhiên, {p.stat().st_size // 1024} KB'); continue
        if not (SRC / tep).exists(): print(f'Thiếu {tep}, bỏ qua'); continue
        L = json.loads((GOC / f'src/data/levels/level{i}.json').read_text('utf8')); s = san(tep) if i < 5 else np.asarray(Image.open(SRC / tep).convert('RGB').resize((3000, 1650), Image.LANCZOS)).astype(np.float32) / 255  # từ màn 5: ảnh phủ trọn cả mép
        if i == 2:  # nới lòng kênh thêm 14 điểm cho vừa xà lan
            yy, xx = np.mgrid[0:1350, 0:2400].astype(np.float32); v = yy - (322 - .52 * (xx / 3 - 617)) * 3
            goc = np.where(v < -30, yy, np.where(v < 72, yy - (v + 30) * 42 / 102, yy - 42)); s = np.dstack([ndimage.map_coordinates(s[..., c], [goc, xx], order=1, mode='nearest') for c in range(3)])
        if i < 5: s = np.pad(s, ((LE[1] * 3,) * 2, (LE[0] * 3,) * 2, (0, 0)), mode='reflect')  # nối thêm mép: màn hình điện thoại dài hơn bản đồ
        def cat_duoi(p):  # từ màn 5: đường vẽ dừng dưới chân trạm, khỏi lòi ra sau lưng nó
            (x0, y0), (x1, y1) = p[-2:]; return p if i < 5 or x1 < 800 else p[:-1] + [[796, y0 + (y1 - y0) * (796 - x0) / (x1 - x0)]]
        ve_nen(s, [cat_duoi(p['points']) for p in L['paths']], L['cornerRadius'], L['roadWidth'], [(q['x'], q['y']) for q in L['slots'] if 'barge' not in q], 56, None, {str(i): MAT.get(i, '#A9A3A2')}, 'man', LE)


def ve_nen(san, cac_duong, R, rong_duong, cac_be, be, tram, mat_duong, ten_ra, le=(0, 0)):
    """Đường vẽ khớp dữ liệu đường đi; bệ tháp và bãi đáp cắt từ hình đã chốt."""
    S = 3; W, H = (800 + 2 * le[0]) * S, (450 + 2 * le[1]) * S
    cac_duong = [[(x + le[0], y + le[1]) for x, y in P] for P in cac_duong]; cac_be = [(x + le[0], y + le[1]) for x, y in cac_be]
    cu = Image.open(SRC / 'concept/nen_01_dong_bang_muoi.png'); f = S * 800 / cu.width
    # đường bo góc giống src/core/path.ts
    cac = []
    for P in cac_duong:
        P = np.array(P, float); pts = [P[0]]
        for a, b, c in zip(P, P[1:], P[2:]):
            u, v = (b - a), (c - b); r = min(R, np.hypot(*u) / 2, np.hypot(*v) / 2); p, q = b - u / np.hypot(*u) * r, b + v / np.hypot(*v) * r
            pts += [(1 - t) ** 2 * p + 2 * (1 - t) * t * b + t * t * q for t in np.linspace(0, 1, 25)]
        cac.append(np.array(pts + [P[-1]]))
    doan = []
    for i, pts in enumerate(cac):   # đoạn chung của hai đường chỉ vẽ một lần
        s = 0.
        for a, b in zip(pts, pts[1:]):
            L = np.hypot(*(b - a)); chung = i > 0 and L > 1e-6 and any(np.hypot(*(q - b)) < .3 for q in cac[0]) and any(np.hypot(*(q - a)) < .3 for q in cac[0])
            if L > 1e-6 and not chung: doan.append((a, b, s))
            s += L
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / S
    d = np.full((H, W), 1e9, np.float32); doc = np.zeros((H, W), np.float32); ben = np.zeros((H, W), np.float32)
    for a, b, s in doan:
        v = b - a; L = np.hypot(*v)
        x0, x1 = (int(max(0, (f_(a[0], b[0]) + e * 60) * S)) for f_, e in ((min, -1), (max, 1))); y0, y1 = (int(max(0, (f_(a[1], b[1]) + e * 60) * S)) for f_, e in ((min, -1), (max, 1)))
        o_ = np.s_[y0:y1, x0:x1]; X, Y = xx[o_], yy[o_]
        t = np.clip(((X - a[0]) * v[0] + (Y - a[1]) * v[1]) / L ** 2, 0, 1); dd = np.hypot(X - a[0] - v[0] * t, Y - a[1] - v[1] * t)
        o = dd < d[o_]; d[o_][o] = dd[o]; doc[o_][o] = (s + t * L)[o]; ben[o_][o] = ((X - a[0]) * v[1] - (Y - a[1]) * v[0])[o]
    ben = np.where(ben > 0, d, -d); r0 = rong_duong / 2; via = 4.6
    rng = np.random.default_rng(84)
    nhieu = sum(ndimage.zoom(rng.random((H // c + 2, W // c + 2)), c, order=1)[:H, :W] * w for c, w in ((4, .25), (13, .35), (60, .4)))
    # mặt đường: vân từ ảnh đã chốt, lát theo toạ độ dọc/ngang đường
    van = lay_goc(cu, 545, 172, 835, 224); van = van / van.mean((0, 1)); van = np.concatenate([van, van[:, ::-1]], 1)
    kx = (doc * S / f * 1.0) % van.shape[1]; ky = (ben / r0 * .5 + .5) * (van.shape[0] - 1)
    mat = np.dstack([ndimage.map_coordinates(van[..., c], [np.clip(ky, 0, van.shape[0] - 1), kx], order=1, mode='wrap') for c in range(3)])
    noi = np.exp(-(((doc + 30) % 74 - 37) / .45) ** 2) * .28                       # khe nối tấm
    ria = np.clip((d - (r0 - 5)) / 5, 0, 1)                                          # rìa trong tối nhẹ
    muoi = np.clip((nhieu - .62 + ria * .3) * 4, 0, 1) * np.clip((d - (r0 - 6)) / 6, 0, 1) * .55
    al = lambda x: np.clip(x * S / 1.4 + .5, 0, 1)[..., None]
    bong = np.clip(1 - (d - r0 - via) / 9, 0, 1) ** 1.6 * .55 * (d > r0)
    goc = san * (1 - bong[..., None])
    # gờ thép hai bên
    v = (d - r0) / via; go = np.array([.155, .15, .15]) * (1.0 + .5 * np.exp(-((v - .12) / .1) ** 2) + .75 * np.exp(-((v - .9) / .09) ** 2))[..., None]
    go = go * (.85 + .3 * nhieu)[..., None] * (1 - .5 * np.exp(-((doc % 26 - 13) / .5) ** 2))[..., None]
    goc = goc + (go - goc) * al(r0 + via - d)
    den = np.exp(-(np.clip(np.abs((doc % 26) - 0.) - 2.1, 0, None) / .45) ** 2) + np.exp(-(np.clip(np.abs((doc % 26) - 26.) - 2.1, 0, None) / .45) ** 2)
    den = np.clip(den, 0, 1) * np.exp(-(np.clip(np.abs(d - r0 - via * .5) - .75, 0, None) / .4) ** 2)
    loang = ndimage.gaussian_filter(den, 9) * 2.6 + ndimage.gaussian_filter(den, 26) * 3.2
    ho_phach = np.array([1., .66, .2])
    def dan(anh, hinh, cx, cy, k, mat_na):   # dán một mảnh cắt từ hình đã chốt
        h, w = hinh.shape[:2]; q = thu(np.dstack([hinh, mat_na(h, w)]).astype(np.float32), k); h, w = q.shape[:2]
        y, x = round(cy * S - h / 2), round(cx * S - w / 2); o = anh[y:y + h, x:x + w]; a = q[..., 3:]; anh[y:y + h, x:x + w] = o * (1 - a) + q[..., :3] * a
    def elip(h, w): yy, xx = np.mgrid[0:h, 0:w]; e = np.hypot((xx - (w - 1) / 2) / (w / 2), (yy - (h - 1) / 2) / (h / 2)); return np.clip((1 - e) * w / 2 / 2, 0, 1)
    def bat_giac(h, w):
        yy, xx = np.mgrid[0:h, 0:w]; x, y = np.abs(xx / (w - 1) * 2 - 1), np.abs(yy / (h - 1) * 2 - 1)
        return np.clip(np.minimum(np.minimum(1 - x, 1 - y), 1.44 - x - y) * w / 4, 0, 1)
    for ten, mau in mat_duong.items():
        m = np.array([int(mau[i:i + 2], 16) / 255 for i in (1, 3, 5)])
        dg = m * mat * (1 - noi[..., None]) * (1 - .22 * ria[..., None]) * (.93 + .14 * nhieu)[..., None]
        dg = dg + (np.clip(m * 1.35, 0, .93) - dg) * muoi[..., None]
        anh = goc + (dg - goc) * al(r0 - d)
        anh = anh + (1 - anh) * np.clip(loang[..., None] * ho_phach * .33, 0, 1)
        anh = anh + (np.array([1., .74, .3]) - anh) * den[..., None]
        for bx, by in cac_be: dan(anh, lay_goc(cu, 725, 254, 854, 344), bx, by, f * be / 61.7, elip)
        if tram: dan(anh, lay_goc(cu, 1384, 530, 1625, 735), *tram, f * .8, bat_giac)
        p = RA / f'{ten_ra}_{ten}.webp'; Image.fromarray((np.clip(anh, 0, 1) * 255 + .5).astype('uint8')).save(p, quality=86, method=6)
        q = np.clip(anh, 0, 1)[(d < r0 - 6)].mean(0); print(f'{ten_ra}_{ten}: {W}x{H}, {p.stat().st_size // 1024} KB, mặt đường trung bình #' + ''.join(f'{int(c * 255):02X}' for c in q))


D = {**C, 'tam': tam, 'ghi': ghi, 'dat_khop': dat_khop, 'SRC': SRC, 'RA': RA}
PHAN = {'sungmay': lambda: thap('sungmay'), 'bogi': bogi, 'fx': fx, 'nen': nen, 'frozen': lambda: thap('frozen'), **{f'nen_man{i}': (lambda i=i: nen_man(i)) for i in range(1, 21)}, 'laserbeam': lambda: thap('laserbeam'), 'shockwave': lambda: thap('shockwave'), 'tesla': lambda: thap('tesla'), 'laser': lambda: thap('laser'),
        **{t: (lambda t=t: getattr(mon_1b, t)(D)) for t in ('nguoi', 'dich', 'drone', 'barrack', 'tram', 'fx2', 'bieu_tuong', 'chan_dung', 'ket', 'man_hinh')},
        **{t: (lambda t=t: getattr(mon_2, t)(D)) for t in ('ruoiquet', 'fx3', 'dich2', 'tuabin')}, **{t: (lambda t=t: getattr(mon_3, t)(D)) for t in ('dich3', 'dich4', 'khung', 'vatthe', 'vatthe4', 'fx4')}, 'vietnam': lambda: ban_do.ban_do(D)}
if __name__ == '__main__':
    t0 = time.time(); chon = sys.argv[1:]
    if len(chon) == 1: PHAN[chon[0]]()
    else:  # mỗi phần một tiến trình, chạy cùng lúc
        ds = [subprocess.Popen([sys.executable, '-X', 'utf8', __file__, c]) for c in (chon or PHAN)]
        if any([p.wait() for p in ds]): sys.exit('Có phần bị lỗi, xem dòng báo ở trên.')
        print(f'Xong sau {time.time() - t0:.1f} giây.')
