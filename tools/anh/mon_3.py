"""Các món Phase 3: mười địch và hai boss của Cao Nguyên Nấm, Duyên Hải Cát; Lôi và Vện theo khung; vật thể bản đồ; hiệu ứng điện. Gọi từ dung_anh.py."""
import numpy as np
from PIL import Image
from tach import Atlas, cat, khoi, lop_den, thu
from mon_1b import bo_hong, manh_vo, vien


BO4 = (('dich_bac', ('maybang', 'soithep', 'xetangco', 'phasong')), ('dich_sg', ('casau', 'vebinh', 'ongnano', 'kelai')), ('tau', ('tau1', 'tau2', 'tau3', 'tau4', 'tau5')), ('tongquan', ('tongquan',)))


def dich4(D): dich3(D, BO4)


def dich3(D, cac_bo=None):
    """Ảnh trọn hai hướng: F lấy từ hình đã chốt, B vẽ thêm. Cỡ B kéo theo diện tích của F."""
    PX = D['px_moi_diem']
    for bo, ten_ds in cac_bo or (('dich_nam', ('baotu', 'namno', 'doiquang', 'khigai', 'rebo')), ('dich_cat', ('robotkhien', 'cuathep', 'rancat', 'dronekhien', 'cotkhien')), ('menam', ('menam',)), ('cuaxac', ('cuaxac',))):
        at = Atlas(2048); meta = {}
        for ten in ten_ds:
            d = D['dich3'][ten]; meta[ten] = {}; dt = 0
            for h in ('F', 'B', 'K', 'V', 'S', 'D'):
                if h not in d: continue
                r, v = D['tam'](d[h][0]); r = bo_hong(r)
                if len(d[h]) == 2: x0, y0, x1, y1 = d[h][1]; m = r[y0:y1, x0:x1].copy()  # cả bầy: cắt theo khung chữ nhật
                else: nh, ks = khoi(v, d[h][1]); m, x0, y0 = cat(r, nh, *ks[d[h][2]])
                if 'sang' in d: m[..., :3] = np.clip(m[..., :3], 0, None) ** (1 / d['sang'])  # thân quá tối so với nền trận: nâng vùng tối, giữ vùng sáng
                H, W = m.shape[:2]; s = (m[..., 3] > .5).sum()
                if h == 'F': k = d['cao'] / H * PX; dt = s * k * k; d['_k'] = k
                elif h == 'B': k = (dt / s) ** .5
                elif h == 'D': k = D['dich3'][ten]['_k']
                elif h == 'S': k = d['cao'] * 1.07 / H * PX
                neo = (W / 2, H / 2) if d['bay'] else (W / 2, H * .86)
                if h == 'K': neo = (W * .49, H * .84)
                at.them(f'{ten}.{h}.than', thu(m, k), (neo[0] * k, neo[1] * k)); at.them(f'{ten}.{h}.than.den', thu(lop_den(m, *d['den']), k * .5), (neo[0] * k / 2, neo[1] * k / 2))
                if h == 'F':
                    a2 = Atlas(8); meta[ten]['manh'] = manh_vo(a2, m, neo, k, PX, d['manh'])
                    for t, im, ne in a2.mon: at.mon.append((f'{ten}.{t}', im, ne))
        D['ghi'](bo, at, {'px': PX, 'dich': meta})


def khung(D):
    """Lôi (bay) và Vện (chó máy): mỗi dáng một khung, kèm viền tối như các hero khác."""
    PX = D['px_moi_diem']; at = Atlas(2048)
    for ten, d in D['khung'].items():
        r, v = D['tam'](f'heroes/{ten}.png'); r = bo_hong(r); nh, ks = khoi(v, d['n'])
        if 'F' not in d:  # hai hàng đều đặn: hàng trên là F, hàng dưới là B
            hang = sorted(range(d['n']), key=lambda i: (ks[i][1][0].start > v.shape[0] * .45, ks[i][1][1].start)); d['F'], d['B'] = hang[:4], hang[4:]
        k = d['cao'] / (ks[d['F'][0]][1][0].stop - ks[d['F'][0]][1][0].start) * PX
        for h in 'FB':
            for i, so in enumerate(d[h]):
                m, x0, y0 = cat(r, nh, *ks[so]); H, W = m.shape[:2]; neo = (W * .5, H - 14); m = thu(m, k); w, le = vien(m, .75 * PX, (0x16, 0x11, 0x0d))
                at.them(f'{ten}.{h}{i}', m, (neo[0] * k, neo[1] * k)); at.them(f'{ten}.{h}{i}.vien', thu(w, .5), ((neo[0] * k + le) / 2, (neo[1] * k + le) / 2))
    D['ghi']('khung', at, {'px': PX})


def vatthe(D):
    """Cổng, máy phát, cẩu, container, cờ gió, khóm bào tử."""
    PX = D['px_moi_diem']; at = Atlas(1024); r, v = D['tam']('maps/vatthe.png'); r = bo_hong(r)
    for ten, (x0, y0, x1, y1), cao in (('cong0', (25, 40, 370, 445), 46), ('cong1', (400, 190, 748, 445), 29), ('may0', (815, 50, 1112, 465), 58), ('may1', (1195, 50, 1495, 465), 58), ('cau', (38, 538, 372, 975), 92), ('thung', (420, 618, 750, 910), 38), ('gio', (832, 565, 1125, 945), 56), ('bao', (1170, 635, 1498, 895), 34)):
        m = r[y0:y1, x0:x1]; k = cao / (y1 - y0) * PX; H, W = m.shape[:2]; at.them(ten, thu(m, k), (W / 2 * k, H * .86 * k))
        if ten in ('may1', 'bao', 'cong1'): at.them(f'{ten}.den', thu(lop_den(m, *{'may1': (22, 58), 'bao': (55, 95, .5, .55), 'cong1': (340, 25, .6, .6)}[ten]), k * .5), (W / 4 * k, H * .43 * k))
    D['ghi']('vatthe', at, {'px': PX})


def vatthe4(D):
    """Vật thể Phase 4: toa tàu không người lái, cột báo tàu, trụ mini của Chập, hố băng, rào, bè nổi, hải đăng."""
    PX = D['px_moi_diem']; at = Atlas(1024); r, v = D['tam']('maps/vatthe4.png'); r = bo_hong(r)
    for ten, (x0, y0, x1, y1), cao, day in (('tauhoa', (30, 95, 442, 444), 78, .62), ('bao0', (510, 64, 696, 454), 58, .93), ('bao1', (887, 64, 1070, 454), 58, .93), ('trumini', (1236, 138, 1457, 421), 32, .84), ('hobang', (21, 648, 400, 883), 52, .5), ('rao', (442, 626, 745, 879), 32, .8), ('be', (799, 625, 1183, 887), 60, .45), ('haidang', (1274, 499, 1448, 935), 104, .93)):
        m = r[y0:y1, x0:x1]; k = cao / (y1 - y0) * PX; H, W = m.shape[:2]; at.them(ten, thu(m, k), (W / 2 * k, H * day * k))
        if ten in ('bao1', 'haidang', 'trumini', 'rao'): at.them(f'{ten}.den', thu(lop_den(m, *{'bao1': (340, 25, .6, .6), 'trumini': (255, 300, .35, .6)}.get(ten, (22, 58))), k * .5), (W / 4 * k, H * day / 2 * k))
    D['ghi']('vatthe4', at, {'px': PX})


def fx4(D):
    """Hiệu ứng điện cắt từ tấm hiệu ứng đã chốt."""
    at = Atlas(1024); a = np.asarray(Image.open(D['SRC'] / 'concept/fx_dien.png').convert('RGB')).astype(np.float32) / 255; nen = np.median(a[:60].reshape(-1, 3), 0); f = a.shape[1] / 500
    for ten, (x0, y0, x1, y1), k in (('cham', (92, 22, 160, 60), .6), ('vong', (228, 10, 442, 68), .7), ('set0', (22, 86, 186, 142), .5), ('set1', (208, 86, 356, 142), .5), ('nut', (116, 160, 384, 222), .6), ('vom', (78, 242, 186, 314), .5), ('bung', (252, 228, 424, 318), .55)):
        x0, y0, x1, y1 = (int(q * f) for q in (x0, y0, x1, y1)); m = np.clip((a[y0:y1, x0:x1] - nen - .03) / (1 - nen), 0, 1); al = np.clip(m.max(-1) * 1.15, 0, 1); h, w = al.shape; yy, xx = np.mgrid[0:h, 0:w]
        al *= np.clip(np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / 10, 0, 1)
        at.them(ten, thu(np.dstack([np.where(al[..., None] > 1e-3, np.clip(m / np.maximum(al[..., None], 1e-3), 0, 1), 0), al]).astype(np.float32), k), (w / 2 * k, h / 2 * k))
    D['ghi']('fx4', at, {'px': 3})
