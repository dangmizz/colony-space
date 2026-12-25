"""Bản đồ Việt Nam của màn chọn màn. Hình đất nước, bờ biển, đảo: dữ liệu địa lý (vietnam.json). Chất liệu: các tấm vẽ đã có. Gọi từ dung_anh.py."""
import json
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw
from scipy import ndimage as nd

K = 3.1  # điểm ảnh mỗi đơn vị bản đồ


def ban_do(D):
    rng = np.random.default_rng(84); goc = Path(__file__).parent
    M = json.loads((goc / '../../src/data/map.json').read_text('utf8')); G = json.loads((goc / 'vietnam.json').read_text('utf8'))
    u = M['unit'] * K; W = round((M['lon1'] - M['lon0']) * M['cos'] * u); H = round((M['lat1'] - M['lat0']) * u)
    P = lambda lon, lat: ((lon - M['lon0']) * M['cos'] * u, (M['lat1'] - lat) * u)
    def mat_na(ds):
        im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
        for p in ds: d.polygon([P(*q) for q in p], fill=255)
        return np.asarray(im).astype(np.float32) / 255
    vn = mat_na(G['vn']); khac = np.clip(mat_na(G['khac']) - vn, 0, 1)
    dao = Image.new('L', (W, H)); dd = ImageDraw.Draw(dao)
    for p in G['truongsa_net'] + G['hoangsa_net']: dd.polygon([P(*q) for q in p], fill=255)
    # đảo nhỏ vẽ to hơn thật cho thấy được
    for nhom in ('hoangsa', 'truongsa'):
        for i, (lon, lat) in enumerate(G[nhom].values()): x, y = P(lon, lat); r = 9 + (i * 7) % 5; dd.polygon([(x + np.cos(a) * r * (1 + .28 * np.sin(a * 3 + i)), y + np.sin(a) * r * .68 * (1 + .2 * np.cos(a * 2 + i * 2))) for a in np.linspace(0, 6.28, 18)], fill=255)
    for lon, lat, r in ((109.12, 15.38, 7), (107.73, 20.13, 7), (108.94, 10.52, 8)): x, y = P(lon, lat); dd.ellipse((x - r, y - r * .7, x + r, y + r * .7), fill=255)
    dao = np.asarray(dao).astype(np.float32) / 255
    on = np.zeros((H, W), np.float32)
    def nhieu(c): h, w = H // c + 3, W // c + 3; return nd.zoom(rng.random((h, w), dtype=np.float32), c, order=3)[:H, :W]
    lan = [(nhieu(c), a) for c, a in ((180, .5), (80, .28), (34, .14), (14, .08))]; on = sum(n * a for n, a in lan)
    # mép đất gợn nhẹ cho bớt cứng, sai số dưới nửa ki-lô-mét ở cỡ này không đáng kể
    dat = np.clip(nd.gaussian_filter(np.maximum(vn, dao), 1.1) * 2.6 - .8, 0, 1)
    trong = nd.distance_transform_edt(vn > .5) / u  # độ cách mép, tính theo độ vĩ
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); lon = xx / u / M['cos'] + M['lon0']; lat = M['lat1'] - yy / u
    bien_dong = nd.distance_transform_edt(np.maximum(vn, khac) > .5) / u  # cách biển
    S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    gon = (on - .5) * 1.6
    # trọng số vùng
    nam = 1 - S(10.75, 11.25, lat + gon * .5 + (lon - 106.5) * .35); bac = S(16.6, 18.4, lat + gon)
    cao = S(.32, .62, bien_dong + gon * .22) * S(11.2, 11.8, lat + gon * .4) * (1 - S(15.6, 16.6, lat + gon)); cat = 1.0
    w = np.stack([nam, (1 - nam) * bac, (1 - nam) * (1 - bac) * cao, (1 - nam) * (1 - bac) * (1 - cao) * cat])
    def tam(f): return Image.open(D['SRC'] / f).convert('RGB')
    def lat_kin(im, hop, k):
        """Lát kín bằng cách soi gương một mảnh sạch, rồi pha hai lớp lệch nhau cho khỏi lộ nhịp."""
        m = im.crop(hop); m = m.resize((max(8, round(m.width * k)), max(8, round(m.height * k))), Image.LANCZOS); a = np.asarray(m).astype(np.float32) / 255
        a = np.concatenate([a, a[:, ::-1]], 1); a = np.concatenate([a, a[::-1]], 0); h, w_ = a.shape[:2]
        L = lambda ox, oy: np.tile(a, (H // h + 2, W // w_ + 2, 1))[oy:oy + H, ox:ox + W]
        q = S(.42, .58, lan[1][0])[..., None]; return L(0, 0) * (1 - q) + L(w_ // 3, h // 3) * q
    vung = tam('ui/bandovung.png'); cat_ = lat_kin(tam('maps/man9.png'), (220, 200, 1380, 700), .62); nam_ = lat_kin(tam('maps/man5.png'), (420, 170, 1240, 700), .6)
    tuyet = lat_kin(vung, (250, 40, 860, 215), .62); bun = lat_kin(vung, (420, 1030, 610, 1095), .9)
    # tuyết: lấy sắc và chút vân của tấm vẽ, khối núi để phần đổ bóng lo, khỏi lộ hoạ tiết soi gương
    mem = nd.gaussian_filter(tuyet, (5, 5, 0)); tuyet = np.array([.74, .79, .86]) * (.8 + on * .36)[..., None] + (mem - mem.mean((0, 1))) * .22 + (tuyet - mem) * .3
    nam_ = np.clip(nam_ * np.array([1.45, 1.7, 1.15]), 0, 1); bun = np.clip((bun - bun.mean((0, 1))) * 1.6 + np.array([.33, .37, .19]) * (.72 + on * .5)[..., None], 0, 1); cat_ = np.clip(cat_ * 1.12, 0, 1)
    base = bun * w[0][..., None] + tuyet * w[1][..., None] + nam_ * w[2][..., None] + cat_ * w[3][..., None]
    # Sài Gòn Ngập: đất sậm, loang nước
    ngap = (1 - S(.45, .95, np.hypot(lon - 106.72, (lat - 11.05) * 1.05) + gon * .35)) * (1 - nam * .35); nuoc = S(.47, .56, lan[2][0] * .6 + lan[1][0] * .4)[..., None]; phu = np.array([.24, .235, .22]) * (.7 + on * .6)[..., None] * (1 - nuoc) + np.array([.075, .20, .245]) * nuoc; base = base * (1 - ngap[..., None] * .92) + phu * ngap[..., None] * .92
    # bệ núi: đất xa biển thì cao, đồng bằng sông Hồng và miền Tây thì phẳng
    hong = 1 - S(.35, 1.1, np.hypot((lon - 106.1), (lat - 20.7)))
    cao_do = S(.12, 1.3, bien_dong) * (1 - nam) * (1 - hong * .9); cao_do = cao_do * (1 + bac * .55); nui = np.abs(sum((n - .5) * a for n, a in lan)) * 2; hgt = cao_do * (1 - nui * 1.5) * 60 + nd.gaussian_filter(lan[2][0], 2) * cao_do * 16
    gy, gx = np.gradient(nd.gaussian_filter(hgt, 2.2)); bong = np.clip(1 - (gx * .5 + gy * .75) * .8, .45, 1.6)
    base = np.clip(base * bong[..., None], 0, 1)
    # các cụm vẽ sẵn: dán vào đúng vùng, viền tan dần
    def dan(im, hop, at, rong, mo=.24, chi=None):
        nonlocal base
        m = im.crop(hop); k = rong * u / m.width; m = np.asarray(m.resize((round(m.width * k), round(m.height * k)), Image.LANCZOS)).astype(np.float32) / 255; h, w_ = m.shape[:2]; x, y = P(*at); x = round(x - w_ / 2); y = round(y - h / 2)
        Y, X = np.mgrid[0:h, 0:w_]; r = np.hypot((X / w_ - .5) * 2, (Y / h - .5) * 2) + (nd.zoom(rng.random((h // 24 + 2, w_ // 24 + 2)), 24, order=3)[:h, :w_] - .5) * .5; a = 1 - S(1 - mo * 2, 1, r)
        y0, x0 = max(0, y), max(0, x); y1, x1 = min(H, y + h), min(W, x + w_); a = a[y0 - y:y1 - y, x0 - x:x1 - x, None]; base[y0:y1, x0:x1] = base[y0:y1, x0:x1] * (1 - a) + m[y0 - y:y1 - y, x0 - x:x1 - x] * a
    # ruộng muối, đồng lúa miền Tây
    for hop, at, r in (((500, 1080, 1000, 1270), (105.5, 9.62), .95), ((80, 950, 330, 1090), (105.05, 9.1), .6), ((270, 1290, 560, 1450), (106.25, 9.95), .7), ((80, 950, 330, 1090), (105.2, 10.45), .75), ((500, 1080, 1000, 1270), (105.95, 10.3), .85), ((280, 940, 440, 1000), (105.75, 9.95), .5)): dan(vung, hop, at, r)
    # phố ngập Sài Gòn
    dan(vung, (150, 660, 850, 930), (106.72, 11.0), 1.55, .3)
    # cao nguyên: bậc thang và nấm
    for hop, at, r in (((560, 410, 930, 580), (108.0, 14.35), 1.35), ((170, 560, 640, 720), (107.95, 13.4), 1.35), ((560, 410, 930, 580), (107.95, 12.45), 1.4), ((340, 500, 640, 640), (108.2, 11.8), 1.0), ((170, 560, 420, 690), (108.1, 15.1), .7)): dan(vung, hop, at, r)
    # duyên hải: cồn cát, làng chài
    for hop, at, r in (((420, 250, 820, 400), (108.35, 11.25), .7), ((180, 320, 420, 480), (108.95, 14.55), .5), ((420, 250, 820, 400), (109.05, 13.3), .5), ((180, 320, 420, 480), (108.35, 15.75), .5)): dan(vung, hop, at, r)
    # phương bắc: dãy núi tuyết, hồ băng
    for hop, at, r in (((330, 0, 960, 210), (104.0, 22.2), 2.0), ((120, 30, 640, 280), (105.7, 22.3), 1.6), ((330, 0, 960, 210), (103.6, 21.2), 1.5), ((120, 30, 640, 280), (104.9, 20.3), 1.3), ((330, 0, 960, 210), (105.1, 19.1), 1.1), ((120, 30, 640, 280), (106.7, 21.6), 1.1)): dan(vung, hop, at, r, .34)
    base = np.clip(base, 0, 1)
    # biển
    b = np.asarray(tam('maps/bien.png').crop((130, 90, 1540, 850)).resize((W, round(W * 760 / 1410)), Image.LANCZOS)).astype(np.float32) / 255; b = np.concatenate([b, b[::-1], b], 0)[:H]
    xa = nd.distance_transform_edt((np.maximum(dat, khac) < .5)) / u; xad = nd.distance_transform_edt(dat < .5) / u
    b = b * (1.05 - .35 * S(.2, 3.2, xad))[..., None] + np.array([.08, .22, .22]) * (np.exp(-xad / .2) * .55)[..., None]
    # nước ngoài: nền tối phẳng, chìm sau
    ng = np.clip(np.array([.115, .125, .135]) * (.85 + on * .5)[..., None] * np.clip(bong, .8, 1.2)[..., None], 0, 1); a = nd.gaussian_filter(khac, .8)[..., None]; o = b * (1 - a) + ng * a
    # chân vách, bọt sóng
    sau = 11; vach = np.zeros_like(dat)
    for i in range(1, sau): vach = np.maximum(vach, np.roll(dat, i, 0))
    bot = np.exp(-((nd.distance_transform_edt(np.maximum(dat, vach) < .5) - 3 - lan[3][0] * 6) / 2.2) ** 2) * (khac < .5); o = o + bot[..., None] * np.array([.62, .68, .66]) * (.25 + .5 * lan[3][0])[..., None]
    da = np.array([.27, .225, .185]) * (.55 + lan[3][0] * .9)[..., None]; v = np.clip(vach - dat, 0, 1)[..., None]; o = o * (1 - v) + da * v
    # viền đất sáng phía trên, viền biên giới
    ria = np.clip(1 - trong * u / 5, 0, 1) * (vn > .5); base = base * (1 + .35 * ria[..., None]); bien = np.clip(1 - np.abs(nd.distance_transform_edt(vn < .5) - 2.5) / 2.5, 0, 1) * khac; o = o + bien[..., None] * np.array([.9, .6, .22]) * .8
    d3 = np.where((dao > .3)[..., None] & (vn < .5)[..., None], np.array([.80, .66, .42]) * (.8 + lan[3][0] * .4)[..., None], base); lon_ = nd.gaussian_filter((nd.distance_transform_edt(dao > .5) > 4).astype(np.float32), 1)[..., None]; d3 = d3 * (1 - lon_) + np.array([.36, .46, .2]) * lon_
    o = o * (1 - dat[..., None]) + d3 * dat[..., None]
    # tối dần về mép ảnh, hợp với nền quanh bản đồ
    m = np.minimum(np.minimum(xx, W - 1 - xx), np.minimum(yy, H - 1 - yy)) / (1.1 * u); t = S(0, 1, m)[..., None]; NEN = np.array([10, 22, 28]) / 255; o = o * t + NEN * (1 - t)
    im = Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)); f = D['RA'] / 'vietnam.webp'; im.save(f, quality=80, method=5); print(f'vietnam: {im.size}, {f.stat().st_size // 1024} KB')
