"""Các bước ảnh dùng chung: tách nền phẳng, tách khối, lớp đèn, xếp atlas."""
import numpy as np
from PIL import Image
from scipy import ndimage


def tach_nen(im: Image.Image, nguong=15.0):
    """Ảnh trên nền phẳng -> RGBA float (0..1) đã khử viền màu nền."""
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    H, W, _ = rgb.shape
    # nền hơi loang: khớp mặt bậc hai theo vòng mép ảnh
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = xx / W - .5, yy / H - .5
    A = np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], -1)
    mep = np.zeros((H, W), bool); mep[:24] = mep[-24:] = True; mep[:, :24] = mep[:, -24:] = True
    he, *_ = np.linalg.lstsq(A[mep], rgb[mep], rcond=None)
    nen_mau = A @ he
    kc = np.abs(rgb - nen_mau).max(-1)
    nhan, _ = ndimage.label(kc < nguong)
    ngoai = np.unique(np.concatenate([nhan[0], nhan[-1], nhan[:, 0], nhan[:, -1]]))
    nen = np.isin(nhan, ngoai[ngoai > 0])
    # nền lọt trong lòng vật (giữa hai ăng-ten, dưới nòng)
    kin, _ = ndimage.label((kc < 9) & ~nen); co = np.bincount(kin.ravel()); co[0] = 0
    nen |= ndimage.binary_dilation(np.isin(kin, np.nonzero(co > 260)[0]), iterations=2) & (kc < 26)
    vat = ~nen
    nhan, n = ndimage.label(vat)
    co = np.bincount(nhan.ravel()); co[0] = 0
    vat &= co[nhan] > 400  # bỏ vụn
    # viền: màu lấy từ điểm trong gần nhất, độ đục theo mặt nạ mờ nhẹ
    trong = ndimage.binary_erosion(vat, iterations=2)
    idx = ndimage.distance_transform_edt(~trong, return_distances=False, return_indices=True)
    mau = np.where(trong[..., None], rgb, rgb[idx[0], idx[1]])
    al = np.clip((ndimage.gaussian_filter(vat.astype(np.float32), .9) - .4) / .5, 0, 1)
    return np.dstack([mau / 255., al]).astype(np.float32), vat


def khoi(vat, n=None):
    """Các khối rời, xếp từ trái sang phải: [(nhãn, (y, x))]; n = chỉ lấy n khối lớn nhất."""
    nhan, so = ndimage.label(vat)
    co = np.bincount(nhan.ravel()); co[0] = 0
    ds = sorted(range(1, so + 1), key=lambda i: -co[i])[:n]
    o = ndimage.find_objects(nhan)
    return nhan, sorted(((i, o[i - 1]) for i in ds), key=lambda t: t[1][1].start)


def cat(rgba, nhan, i, o, le=6):
    """Cắt một khối, giữ lề le px. Trả về (ảnh, gốc x, gốc y)."""
    y0, y1 = max(0, o[0].start - le), min(rgba.shape[0], o[0].stop + le)
    x0, x1 = max(0, o[1].start - le), min(rgba.shape[1], o[1].stop + le)
    m = rgba[y0:y1, x0:x1].copy()
    khac = (nhan[y0:y1, x0:x1] != i) & (nhan[y0:y1, x0:x1] > 0)
    m[..., 3][ndimage.binary_dilation(khac, iterations=3)] = 0
    return m, x0, y0


def thu(rgba, k):
    """Thu/phóng theo alpha nhân sẵn, tránh viền tối."""
    h, w = rgba.shape[:2]; W, H = max(1, round(w * k)), max(1, round(h * k))
    p = rgba.copy(); p[..., :3] *= p[..., 3:]
    q = np.dstack([np.asarray(Image.fromarray(p[..., c]).resize((W, H), Image.LANCZOS, reducing_gap=None)) for c in range(4)])
    q = np.clip(q, 0, 1); a = q[..., 3:]
    q[..., :3] = np.where(a > 1e-3, q[..., :3] / np.maximum(a, 1e-3), 0)
    return np.clip(q, 0, 1)


def hsv(rgb):
    mx, mn = rgb.max(-1), rgb.min(-1); d = mx - mn + 1e-6
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / np.maximum(mx, 1e-6), mx


def lop_den(rgba, h0, h1, smin=.62, vmin=.62):
    """Lớp đèn: chỉ giữ điểm có màu đèn, kèm quầng loang nhẹ. Dùng để cộng sáng."""
    h, s, v = hsv(rgba[..., :3])
    hh = (h - h0) % 360
    m = (hh <= (h1 - h0) % 360) * np.clip((s - smin) / .18, 0, 1) * np.clip((v - vmin) / .2, 0, 1) * rgba[..., 3]
    loi = rgba[..., :3] * m[..., None]
    q = loi + 1.1 * np.stack([ndimage.gaussian_filter(loi[..., c], 5) for c in range(3)], -1)
    a = np.clip(q.max(-1), 0, 1)
    return np.dstack([np.where(a[..., None] > 1e-3, q / np.maximum(a[..., None], 1e-3), 0), a]).clip(0, 1)


def den_nen(im):
    """Hiệu ứng trên nền đen: độ sáng thành độ đục."""
    c = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    c = np.clip((c - .02) / .98, 0, 1); a = c.max(-1)
    return np.dstack([np.where(a[..., None] > 1e-3, c / np.maximum(a[..., None], 1e-3), 0), a]).astype(np.float32)


class Atlas:
    """Xếp kệ đơn giản, xuất WebP + JSON {tên: [x, y, w, h, neo x, neo y]} (neo tính bằng điểm ảnh trong khung)."""
    def __init__(s, rong=2048): s.rong, s.mon = rong, []

    def them(s, ten, rgba, neo=(0, 0)):
        a = rgba[..., 3] > .012
        ys, xs = np.nonzero(a)
        if not len(ys): ys = xs = np.array([0])
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        s.mon.append((ten, rgba[y0:y1, x0:x1], (round(float(neo[0] - x0), 2), round(float(neo[1] - y0), 2))))

    def xuat(s, duong_dan, meta, q=90):
        x = y = 8; ke = 0; dat = {}
        for ten, im, neo in sorted(s.mon, key=lambda m: -m[1].shape[0]):
            h, w = im.shape[:2]
            if x + w + 8 > s.rong: x, y, ke = 8, y + ke + 8, 0
            dat[ten] = (x, y, im, neo); x += w + 8; ke = max(ke, h)
        cao = y + ke + 8
        tam = np.zeros((cao, s.rong, 4), np.float32); kh = {}
        for ten, (x, y, im, neo) in dat.items():
            h, w = im.shape[:2]; tam[y:y + h, x:x + w] = im; kh[ten] = [x, y, w, h, *neo]
        Image.fromarray((tam * 255 + .5).astype('uint8')).save(f'{duong_dan}.webp', quality=q, method=6, exact=False)
        return {'w': s.rong, 'h': cao, 'frames': dict(sorted(kh.items())), **meta}
