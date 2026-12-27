"""Ảnh cho trang Hero và cây nâng cấp kiểu Orbital: đồ, kỹ năng, nâng cấp, khung thép, hero cỡ lớn, nền khoang giáp."""
import numpy as np
from PIL import Image
from scipy import ndimage
from tach import Atlas, cat, khoi, tach_nen, thu
import mon_1b

DO = 'luoigat buabang kiemplasma sungbaotu sungphakieu sungxungdien nonlockhi nonchihuy nontongquan giapphanluc giapkhangdoc giaptoatau ungmuoi giayrutco giaydongluc'.split()
NC = {'nc1': 'ongngam muasi thaolap nangre loimanh nhiptoc thoday giapday giaytu khoanghoi tiepmau baitu nongtay tiepsuc'.split(),
      'nc2': 'themghe khauphan tausan giapdu sungtruong quacuoi khonglui conghuong vondau daychuyen duam thuhoi lanrong nhiptim'.split()}
# mỗi hero một tấm kn_<id>.png: sáu nhánh theo bậc 4, 7, 10 rồi tới tuyệt chiêu
KY_NANG = ['0.0', '0.1', '1.0', '1.1', '2.0', '2.1', 'ult']
LON = {'an': ('nhanvat_01_an', 0), 'vy': ('nhanvat_01_vy', 1), 'bao': ('nhanvat_02_bao', 0), 'han': ('nhanvat_02_han', 1), 'loi': ('nhanvat_02_loi', 2), 'ven': ('nhanvat_03', 0), 'quang': ('nhanvat_03_quang', 1), 'chap': ('nhanvat_03', 2)}


def tach_toi(im):
    """Vật trên nền gần đen: quầng sáng giữ nguyên, chỉ bỏ phần nền liền với mép ô."""
    c = np.asarray(im.convert('RGB')).astype(np.float32); mep = np.concatenate([c[:3].reshape(-1, 3), c[-3:].reshape(-1, 3)]); nen = np.median(mep, 0)
    kc = np.abs(c - nen).max(-1); nh, _ = ndimage.label(ndimage.gaussian_filter(kc, .6) < 9); ngoai = np.unique(np.concatenate([nh[0], nh[-1], nh[:, 0], nh[:, -1]]))
    vat = ~np.isin(nh, ngoai[ngoai > 0]); k, _ = ndimage.label(vat); co = np.bincount(k.ravel()); co[0] = 0; vat = co[k] > 60
    a = np.clip((ndimage.gaussian_filter(vat.astype(np.float32), .8) - .35) / .5, 0, 1)
    return np.dstack([c / 255, a]).astype(np.float32)


def o_vuong(q, co, le=.0):
    """Đặt vật vào giữa ô vuông cỡ co, vừa khít theo cạnh dài."""
    ys, xs = np.nonzero(q[..., 3] > .1); q = q[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; q = thu(q, co * (1 - le) / max(q.shape[:2]))
    return q, (q.shape[1] / 2, q.shape[0] / 2)


def luoi(im, cot, hang, y0=0, y1=None):
    W, H = im.size; y1 = y1 or H
    for i in range(cot * hang): yield i, im.crop((round(i % cot * W / cot), round(y0 + i // cot * (y1 - y0) / hang), round((i % cot + 1) * W / cot), round(y0 + (i // cot + 1) * (y1 - y0) / hang)))


def do(D):
    at = Atlas(1024); im = Image.open(D['SRC'] / 'menu/do.png')
    for i, o in luoi(im, 5, 3): q, neo = o_vuong(tach_toi(o), 176); at.them(DO[i], q, neo)
    D['ghi']('do', at, {'px': 1})


def menu(D):
    at = Atlas(2048); S = D['SRC'] / 'menu'
    for tep, ten in NC.items():
        a, b = Image.open(S / f'{tep}_a.png').convert('RGB'), Image.open(S / f'{tep}_b.png').convert('RGB'); im = Image.new('RGB', (1672, 720)); im.paste(b, (392, 0)); im.paste(a.crop((0, 0, 960, 720)), (0, 0))
        q = tach_toi(im); nh, _ = ndimage.label(ndimage.binary_dilation(q[..., 3] > .1, iterations=5)); ds = ndimage.find_objects(nh)
        for i in range(14):  # vật lấn sang ô bên nên gom theo khối, không cắt theo lưới
            cua = [k + 1 for k, o in enumerate(ds) if int((o[1].start + o[1].stop) / 2 * 7 / 1672) == i % 7 and int((o[0].start + o[0].stop) / 2 / 360) == i // 7]
            m = q.copy(); m[..., 3] *= np.isin(nh, cua); m, neo = o_vuong(m, 200); at.them(f'nc.{ten[i]}', m, neo)
    im = Image.open(S / 'khung.png').convert('RGB'); c = np.asarray(im).astype(np.float32); hong = (np.minimum(c[..., 0], c[..., 2]) - c[..., 1]) > 70
    vat = ~hong; r = c / 255.; trong = ndimage.binary_erosion(vat, iterations=2); idx = ndimage.distance_transform_edt(~trong, return_distances=False, return_indices=True); r = r[idx[0], idx[1]]
    r = np.dstack([r, np.clip((ndimage.gaussian_filter(trong.astype(np.float32), .7) - .2) / .6, 0, 1)]).astype(np.float32)
    nh, ks = khoi(vat, 7); hop = {}
    for i, o in ks: cx, cy = (o[1].start + o[1].stop) / 2, (o[0].start + o[0].stop) / 2; hop[('bang' if cy < 540 and cx < 560 else 'cot' if cx < 950 else 'o' if cy < 280 else 'vong') if cy < 540 else ('ten' if cx < 510 else 'nut' if cx < 880 else 'nut2')] = (i, o)
    for ten, (i, o) in hop.items(): m, _, _ = cat(r, nh, i, o, 1); m = m if ten in ('ten', 'nut', 'nut2') else rong(m); at.them(f'k.{ten}', m, (m.shape[1] / 2, m.shape[0] / 2))
    im = Image.open(S / 'bang_nhanh.jpg').convert('RGB')
    for t, x in zip(('vk', 'hero', 'db', 'pu'), (22, 274, 519, 762)): m = np.asarray(im.crop((x, 82, x + 220, 182))) / 255.; at.them(f'canh.{t}', np.dstack([m, np.ones(m.shape[:2])]).astype(np.float32), (110, 50))
    D['ghi']('menu', at, {'px': 1})


def kynang(D):
    at = Atlas(2048); S = D['SRC'] / 'menu'
    for p in sorted(S.glob('kn_*.png')):
        im = Image.open(p).convert('RGB'); toi = np.asarray(im).max(-1) < 14; x = khoang(~toi.all(0)); y = khoang(~toi.all(1))
        for i, t in enumerate(KY_NANG):
            (x0, x1), (y0, y1) = x[i % 4], y[i // 4]; c = min(x1 - x0, y1 - y0) - 6; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; o = im.crop((round(cx - c / 2), round(cy - c / 2), round(cx + c / 2), round(cy + c / 2))).resize((184, 184), Image.LANCZOS)
            yy, xx = np.mgrid[0:184, 0:184]; a = np.clip(91.5 - np.hypot(xx - 91.5, yy - 91.5), 0, 1); at.them(f'kn.{p.stem[3:]}.{t}', np.dstack([np.asarray(o) / 255., a]).astype(np.float32), (92, 92))
    D['ghi']('kynang', at, {'px': 1})


def rong(m):
    """Khoét lòng khung để nền phía sau hiện ra."""
    h, w = m.shape[:2]; kc = np.abs(m[..., :3] - m[h // 2, w // 2, :3]).max(-1); nh, _ = ndimage.label(kc < .055); k = ndimage.binary_erosion(ndimage.binary_closing(nh == nh[h // 2, w // 2], iterations=3))
    m = m.copy(); m[..., 3] *= 1 - ndimage.gaussian_filter(k.astype(np.float32), .7); return m


def khoang(co):
    """Các đoạn True liền nhau dài hơn 100 điểm ảnh."""
    nh, n = ndimage.label(co); return [(o[0].start, o[0].stop) for o in ndimage.find_objects(nh) if o[0].stop - o[0].start > 100]


def heroto(D):
    at = Atlas(2048)
    for ten, (tep, so) in LON.items():
        r, v = D['tam'](f'concept/{tep}.png'); nh, ks = khoi(v, 3); m, _, _ = cat(mon_1b.bo_hong(r), nh, *ks[so]); m = thu(m, 440 / 715)
        ys, xs = np.nonzero(m[..., 3] > .1); at.them(ten, m, ((xs.min() + xs.max()) / 2, ys.max()))
    D['ghi']('heroto', at, {'px': 1})
    im = Image.open(D['SRC'] / 'menu/khoang.png').convert('RGB'); im.save(D['RA'] / 'khoang.webp', quality=86, method=6); print('khoang', im.size, (D['RA'] / 'khoang.webp').stat().st_size // 1024, 'KB')
