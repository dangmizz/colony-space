# Dựng xà lan ở nhiều hướng từ đúng một ảnh gốc (khung "xalan" trong tấm tram): trải mặt boong về mặt phẳng, xoay trên mặt đất rồi chiếu lại,
# mạn thuyền dán theo từng cạnh. Phần chìm dưới nước bị cắt, có viền bọt quanh mép nước.
# python -X utf8 tools/anh/xa_lan.py  ->  public/art/xalan.webp + xalan.json (khung g0, g1... theo góc trên màn hình ghi ở meta.goc)
import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

RA = Path(__file__).resolve().parents[2] / 'public/art'
PX, SS, NGHIENG = 3.6, 2, 0.62            # điểm ảnh mỗi điểm bản đồ, vẽ to rồi thu, độ dẹt của mặt đất
CO = 0.9                                  # cỡ xà lan so với ảnh gốc, cho lọt lòng kênh
LOE, VAT, MON = 1.07, 25, 66              # mép ngoài loe ra, bề cao vành, bề cao tới mép nước (điểm ảnh gốc)
GOC = [-24, -22, -20, -18, -16, -14, -12, -10, -8, -6, -4, -2, 0]
TAM = np.array([285.32, 162.92])
P = np.array([[28, 222], [385, 5], [435, 5], [550, 62], [544, 98], [187, 315], [137, 315], [22, 258]], float) - TAM
W, H = 760, 480; O = np.array([W / 2, 215.])

def nap():
    j = json.load(open(RA / 'tram.json', encoding='utf8')); im = np.asarray(Image.open(RA / 'tram.webp').convert('RGBA')).astype(np.float32) / 255
    x, y, w, h = j['frames']['xalan'][:4]; than = im[y:y + h, x:x + w].copy()
    x, y, w, h, ax, ay = j['frames']['xalan.den']; d = cv2.resize(im[y:y + h, x:x + w], None, fx=2, fy=2)
    den = np.zeros_like(than); ox, oy = round(TAM[0] - ax * 2), round(TAM[1] - ay * 2)
    hh, ww = min(d.shape[0], den.shape[0] - oy), min(d.shape[1], den.shape[1] - ox); den[oy:oy + hh, ox:ox + ww] = d[:hh, :ww]
    for a in (than, den): a[..., :3] *= a[..., 3:]
    return than, den, j['px']

def xoay(p, a):
    q = p / [1, NGHIENG]; c, s = np.cos(a), np.sin(a); return (q @ np.array([[c, s], [-s, c]])) * [1, NGHIENG]
def goc_dat(do): return np.arctan2(np.tan(np.radians(do)) / NGHIENG, 1)
GOC0 = np.arctan2((P[1] - P[0])[1] / NGHIENG, (P[1] - P[0])[0])

def dan(ra, nguon, tu, den):
    """Dán hình thang `tu` của ảnh nguồn vào `den` (đè lên trên)."""
    m = cv2.getPerspectiveTransform(np.float32(tu), np.float32(den) * SS)
    t = cv2.warpPerspective(nguon, m, (W * SS, H * SS), flags=cv2.INTER_AREA if SS < 1 else cv2.INTER_LINEAR)
    k = np.zeros((H * SS, W * SS), np.uint8); cv2.fillConvexPoly(k, np.round(np.float32(den) * SS * 16).astype(np.int32), 255, cv2.LINE_AA, 4)
    k = cv2.dilate(k, np.ones((3, 3), np.uint8)).astype(np.float32)[..., None] / 255; t = t * k
    ra[:] = t + ra * (1 - t[..., 3:])

def ve(nguon, do, la_den=False):
    a = goc_dat(do) - GOC0; Q = xoay(P, a); ra = np.zeros((H * SS, W * SS, 4), np.float32); n = len(P)
    z = lambda v: np.array([0, v])
    canh = []
    for i in range(n):
        p, q = Q[i], Q[(i + 1) % n]; g = (q - p) / [1, NGHIENG]
        if -g[0] > 1e-3: canh.append((p[1] + q[1], i))       # pháp tuyến hướng về người xem
    for _, i in sorted(canh):
        j = (i + 1) % n; s, e = (P[i], P[j]) if i != 3 else (P[6], P[5])   # góc vát phải khuất trong ảnh gốc: mượn góc vát trước, lật gương
        p, q = Q[i], Q[j]
        for (k0, z0), (k1, z1) in [((LOE, VAT), (LOE, MON)), ((1, 0), (LOE, VAT))]:
            tu = [s * k0 + z(z0), e * k0 + z(z0), e * k1 + z(z1), s * k1 + z(z1)]; toi = [p * k0 + z(z0), q * k0 + z(z0), q * k1 + z(z1), p * k1 + z(z1)]
            dan(ra, nguon, [v + TAM for v in tu], [v + O for v in toi])
    m = cv2.getAffineTransform(np.float32(P[[0, 1, 5]] + TAM), np.float32(Q[[0, 1, 5]] + O) * SS)
    t = cv2.warpAffine(nguon, m, (W * SS, H * SS), flags=cv2.INTER_LINEAR); k = np.zeros((H * SS, W * SS), np.uint8); cv2.fillConvexPoly(k, np.round((Q + O) * SS * 16).astype(np.int32), 255, cv2.LINE_AA, 4)
    t *= k.astype(np.float32)[..., None] / 255; ra[:] = t + ra * (1 - t[..., 3:])
    # bệ tròn nhô lên, xoay hướng nào nhìn cũng như nhau: dán nguyên từ ảnh gốc
    m = np.float32([[SS, 0, (O - TAM)[0] * SS], [0, SS, (O - TAM)[1] * SS]]); t = cv2.warpAffine(nguon, m, (W * SS, H * SS)); k = np.zeros((H * SS, W * SS), np.uint8)
    for dy in range(0, 10): cv2.ellipse(k, (round(O[0] * SS), round((O[1] - 3 + dy) * SS)), (117 * SS, 66 * SS), 0, 0, 360, 255, -1, cv2.LINE_AA)
    t *= k.astype(np.float32)[..., None] / 255; ra[:] = t + ra * (1 - k.astype(np.float32)[..., None] / 255 * (1 if la_den else t[..., 3:]))
    if not la_den:   # nước ôm quanh thân: bóng tối sát mạn, viền bọt mảnh
        day = lambda k: np.round((Q * k + O + [0, MON + 3]) * SS).astype(np.int32)
        lop = lambda k, r: cv2.GaussianBlur(cv2.fillConvexPoly(np.zeros((H * SS, W * SS), np.float32), day(k), 1), (0, 0), r * SS)
        toi, bot = lop(1.12, 9) * .55, np.zeros((H * SS, W * SS), np.float32); cv2.polylines(bot, [day(1.105)], True, 1, round(3.2 * SS), cv2.LINE_AA)
        nhieu = cv2.resize(np.random.default_rng(84).random((24, 60)).astype(np.float32), (W * SS, H * SS), interpolation=cv2.INTER_CUBIC); bot = cv2.GaussianBlur(bot, (0, 0), 1.3 * SS) * np.clip(nhieu * 1.5 - .1, .15, 1) * .8
        nuoc = np.dstack([toi * c for c in (.02, .07, .08)] + [toi]); b = np.dstack([bot * c for c in (.78, .92, .92)] + [bot]); nuoc = b + nuoc * (1 - bot[..., None])
        # mạn sát nước tối dần cho ăn vào mặt nước
        ra[:] = ra + nuoc * (1 - ra[..., 3:])
    return ra

def chay():
    than, den, px0 = nap(); k = PX / px0 * CO / SS; khung = {}; hinh = []
    for i, g in enumerate(GOC):
        for ten, src, h in ((f'g{i}', than, 1), (f'g{i}.den', den, .5)):
            a = cv2.resize(ve(src, g, h < 1), None, fx=k * h, fy=k * h, interpolation=cv2.INTER_AREA); al = a[..., 3] > .012
            ys, xs = np.where(al.any(1))[0], np.where(al.any(0))[0]; y0, y1, x0, x1 = ys[0], ys[-1] + 1, xs[0], xs[-1] + 1
            hinh.append((ten, a[y0:y1, x0:x1], O[0] * SS * k * h - x0, O[1] * SS * k * h - y0))
    # hạt bọt nước: vệt trắng xanh mềm, lốm đốm
    yy, xx = np.mgrid[0:26, 0:96].astype(np.float32); r = np.hypot((xx - 48) / 46, (yy - 13) / 11); n = cv2.resize(np.random.default_rng(7).random((6, 14)).astype(np.float32), (96, 26), interpolation=cv2.INTER_CUBIC)
    al = np.clip(1 - r, 0, 1) ** .8 * np.clip(.35 + n, 0, 1); hinh.append(('bot', np.dstack([al * c for c in (.86, .96, .96)] + [al]), 48, 13))
    RONG = 2048; x = y = 4; cao = 0; dat = []
    for ten, a, ax, ay in sorted(hinh, key=lambda q: -q[1].shape[0]):
        h, w = a.shape[:2]
        if x + w + 4 > RONG: x, y, cao = 4, y + cao + 4, 0
        dat.append((a, x, y)); khung[ten] = [x, y, w, h, round(ax, 2), round(ay, 2)]; x += w + 4; cao = max(cao, h)
    tam = np.zeros((y + cao + 4, RONG, 4), np.float32)
    for a, x, y in dat: tam[y:y + a.shape[0], x:x + a.shape[1]] = a
    al = tam[..., 3:]; tam[..., :3] = np.where(al > 0, tam[..., :3] / np.maximum(al, 1e-4), 0)
    Image.fromarray((np.clip(tam, 0, 1) * 255 + .5).astype('uint8')).save(RA / 'xalan.webp', quality=88, method=6)
    json.dump({'w': RONG, 'h': tam.shape[0], 'px': PX, 'goc': GOC, 'frames': khung}, open(RA / 'xalan.json', 'w', encoding='utf8'), separators=(',', ':'))
    print('xalan', tam.shape[1], 'x', tam.shape[0], (RA / 'xalan.webp').stat().st_size // 1024, 'KB')

if __name__ == '__main__': chay()
