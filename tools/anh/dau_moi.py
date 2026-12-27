"""Thay mũ kín bằng đầu lộ mặt: xoá mũ trong tấm mảnh và tấm hình lớn, dán đầu mới, cổ khớp cổ.
Chạy: python -X utf8 tools/anh/dau_moi.py, rồi npm run anh -- nguoi chan_dung heroto"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from tach import tach_nen
import mon_1b

SRC = Path(__file__).resolve().parents[2] / 'art-src'
TOI = (0x2B, 0x25, 0x21)


def doi(ds, tu, den, k):
    """Chuyển toạ độ từ tấm mảnh sang tấm hình lớn: điểm `tu` trùng điểm `den`, phóng k."""
    return [(den[0] + (x - tu[0]) * k, den[1] + (y - tu[1]) * k) for x, y in ds]


AN_NEN = [(425, 85), (545, 85), (545, 150), (536, 163), (534, 172), (446, 172), (438, 166), (434, 149), (425, 140)]
AN_TOI = [(446, 172), (455, 176), (466, 186), (474, 200), (500, 205), (526, 198), (531, 185), (534, 172)]
BAO_NEN = [(487, 137), (500, 130), (546, 130), (546, 186), (540, 193), (528, 198), (500, 200)]
BAO_TOI = [(485, 134), (467, 145), (455, 162), (455, 196), (470, 203), (482, 214), (488, 222), (530, 222), (538, 212), (540, 197), (526, 197), (490, 197), (490, 137)]
# dau: tâm đáy cổ trong tấm đầu (trước, sau). xoa: hình chữ nhật chứa mũ, hoặc ('nen' | 'toi', đa giác) để xoá về nền hay tô tối lòng cổ giáp.
# Mục thứ năm (nếu có): các đa giác giữ hình cũ nằm trước đầu mới, như ba lô che cổ. co: tâm đáy cổ trên thân. k: cỡ.
HERO = {'an': {'dau': 'heroes/an_dau.png', 'goc': {'F': (393, 922), 'B': (1114, 914)}, 'viec': [
    ('heroes/cu/an.png', 'heroes/an.png', [
        ('F', [('nen', AN_NEN), ('toi', AN_TOI)], (500, 207), .143),
        ('B', [('nen', [(425, 565), (545, 565), (545, 646), (525, 649), (505, 655), (440, 655), (437, 640), (430, 636)]), ('toi', [(440, 655), (505, 655), (495, 668), (480, 672), (446, 668)])], (473, 673), .143)]),
    ('concept/nhanvat_01.png', 'concept/nhanvat_01_an.png', [('F', [('nen', doi(AN_NEN, (513, 211), (323, 309), 1.585)), ('toi', doi(AN_TOI, (513, 211), (323, 309), 1.585)), ('toi', [(197, 209), (240, 226), (264, 247), (216, 248), (202, 235)])], (302, 303), .227)]),
]}, 'bao': {'dau': 'heroes/bao_dau.png', 'goc': {'F': (379, 887), 'B': (1114, 884)}, 'viec': [
    ('heroes/cu/bao.png', 'heroes/bao.png', [
        ('F', [('nen', BAO_NEN), ('toi', BAO_TOI)], (510, 223), .132),
        ('B', [('nen', [(428, 555), (520, 555), (520, 638), (508, 639), (480, 634), (463, 630), (459, 621), (449, 614), (440, 611), (428, 608)]), ('toi', [(459, 621), (463, 630), (472, 640), (480, 650), (488, 648), (500, 640), (510, 639), (500, 632), (480, 628)])], (485, 648), .132,
         [[(400, 607), (440, 611), (449, 615), (458, 621), (462, 629), (470, 638), (480, 650), (490, 670), (490, 700), (400, 700)], [(484, 652), (495, 642), (510, 640), (525, 642), (540, 655), (560, 700), (484, 700)]])]),
    ('concept/nhanvat_02.png', 'concept/nhanvat_02_bao.png', [('F', [('nen', doi(BAO_NEN, (520, 233), (327, 342), 1.81)), ('toi', doi(BAO_TOI, (520, 233), (327, 342), 1.81))], (309, 324), .239)]),
]}, 'vy': {'dau': 'heroes/vy_dau.png', 'goc': {'F': (389, 780), 'B': (1182, 773)}, 'viec': [
    ('heroes/cu/vy.png', 'heroes/vy.png', [
        ('F', [(405, 80, 540, 176), (453, 170, 506, 189)], (479, 203), .18),
        ('B', [(400, 560, 540, 657), (473, 655, 486, 662)], (461, 668), .18)]),
    ('concept/nhanvat_01.png', 'concept/nhanvat_01_vy.png', [('F', [(715, 150, 900, 296), (780, 290, 868, 316)], (815, 336), .275)]),
]}}



def dang(h, xoa, co, k, giu=(), tu=(0, 0), den=(0, 0), s=1):
    """Một chỗ ghép: toạ độ viết theo dáng gốc, `tu` -> `den` phóng s để dùng lại cho dáng khác."""
    d = lambda o: doi(o, tu, den, s)
    m = lambda v: ('keo', d([(v[1], 0)])[0][0]) if v[0] == 'keo' else ('chep', v[1] * s, v[2] * s) if v[0] == 'chep' else v
    return h, [(m(v), d(o)) for v, o in xoa], d([co])[0], k * s, [d(o) for o in giu]


# Chị Dung: bình lạnh nằm sau đầu ở mặt trước, trước đầu ở mặt sau; cổ áo che đáy cổ
BINH = ('keo', 512)  # kéo ngang màu cột x = 512 của thân bình
HAN_F = dict(h='F', xoa=[(BINH, [(514, 88), (556, 88), (556, 152), (520, 152), (514, 146)]), ('nen', [(556, 84), (606, 84), (606, 150), (597, 163), (556, 163)]), ('toi', [(530, 145), (556, 145), (556, 165), (588, 165), (592, 186), (572, 188), (545, 176), (518, 152)])], co=(562, 198), k=.15,
             giu=[[(512, 150), (519, 152), (531, 165), (546, 177), (560, 185), (573, 188), (586, 184), (593, 174), (594, 163), (612, 163), (625, 205), (500, 205), (500, 170)]])
HAN_B = dict(h='B', xoa=[('nen', [(488, 535), (587, 535), (587, 612), (577, 622), (560, 617), (531, 615), (500, 600), (488, 578)])], co=(548, 643), k=.15,
             giu=[[(470, 545), (480, 555), (487, 567), (487, 580), (492, 579), (500, 577), (512, 577), (522, 580), (530, 587), (536, 594), (536, 604), (532, 612), (531, 670), (470, 670)]])
# Phong PUN: sáu dáng bay, ba lô cánh sau gáy
LOI_NEN = [(246, 60), (246, 28), (336, 28), (336, 88), (329, 90), (326, 110), (320, 121), (290, 110), (262, 60)]


def loi_f(giu, y=60, dy=0, **kw):
    return dang('F', [('toi', [(246, y), (264, y), (272, 122), (258, 116), (243, 112), (240, 66)]), ('nen', LOI_NEN), (('chep', -22, dy), [(241, 40), (272, 40), (272, 107), (241, 107)])], (287, 133), .145, (), **kw)[:4] + (giu,)


def loi_b(giu, them=(), **kw):
    return dang('B', [('nen', [(242, 505), (334, 505), (334, 572), (324, 591), (316, 592), (300, 589), (285, 580), (272, 568), (262, 564), (242, 564)]), ('toi', [(272, 568), (298, 578), (306, 590), (290, 590)]), *them], (282, 604), .14, (), **kw)[:4] + (giu,)


LOI_VAI = [[(237, 115), (245, 112), (258, 115), (270, 121), (281, 130), (279, 140), (236, 140)]]
# Tuấn: tám dáng cùng cỡ, khăn che đáy cổ
QUANG_F = dict(h='F', xoa=[('nen', [(168, 108), (257, 108), (257, 160), (243, 192), (220, 190), (200, 170), (178, 168), (168, 160)]), ('toi', [(180, 166), (242, 180), (241, 194), (220, 202), (204, 198), (190, 185)])], co=(212, 205), k=.12,
               giu=[[(150, 165), (182, 167), (190, 183), (205, 196), (220, 200), (236, 197), (242, 190), (255, 200), (260, 215), (150, 215)]])
QUANG_B = dict(h='B', xoa=[('nen', [(166, 574), (256, 574), (256, 625), (240, 658), (222, 648), (200, 639), (178, 632), (166, 628)])], co=(213, 670), k=.12,
               giu=[[(150, 640), (163, 632), (178, 633), (200, 640), (222, 649), (238, 659), (244, 668), (244, 685), (150, 685)]])
HERO['han'] = {'dau': 'heroes/han_dau.png', 'goc': {'F': (435, 858), 'B': (1191, 827)}, 'viec': [
    ('heroes/cu/han.png', 'heroes/han.png', [dang(**HAN_F), dang(**HAN_B)]),
    ('concept/nhanvat_02.png', 'concept/nhanvat_02_han.png', [dang(**HAN_F, tu=(578, 197), den=(848, 367), s=1.5)])]}
HERO['loi'] = {'dau': 'heroes/loi_dau.png', 'goc': {'F': (368, 885), 'B': (1089, 881)}, 'viec': [
    ('heroes/cu/loi.png', 'heroes/loi.png', [
        loi_f(LOI_VAI, dy=6),
        loi_f([[(795, 145), (815, 140), (830, 146), (843, 158), (849, 172), (848, 185), (795, 185)]], y=50, tu=(242, 34), den=(813, 70), s=1.11),
        loi_f([[(1248, 143), (1262, 135), (1278, 138), (1291, 148), (1303, 162), (1303, 172), (1248, 172)]], y=57, tu=(242, 34), den=(1267, 56), s=1.11),
        loi_b([[(218, 565), (225, 563), (260, 564), (272, 568), (283, 578), (290, 590), (290, 615), (218, 615)], [(273, 600), (275, 592), (290, 589), (305, 589), (320, 595), (335, 608), (335, 620), (273, 620)]]),
        loi_b([[(775, 577), (800, 577), (815, 580), (832, 586), (843, 597), (848, 608), (845, 640), (775, 640)], [(832, 622), (835, 612), (850, 608), (868, 610), (885, 622), (895, 640), (832, 640)]], tu=(244, 511), den=(800, 539)),
        loi_b([[(1230, 585), (1250, 585), (1275, 590), (1295, 597), (1307, 606), (1315, 620), (1315, 640), (1230, 640)], [(1281, 625), (1290, 618), (1308, 615), (1325, 622), (1335, 640), (1281, 640)]], them=[('toi', [(337, 536), (346, 575), (344, 586), (332, 594), (316, 596), (322, 582), (331, 560)])], tu=(244, 511), den=(1245, 532))]),
    ('concept/nhanvat_02.png', 'concept/nhanvat_02_loi.png', [loi_f([doi(o, (242, 34), (1245, 174), 1.41) for o in LOI_VAI], tu=(242, 34), den=(1245, 174), s=1.41)])]}
HERO['quang'] = {'dau': 'heroes/quang_dau.png', 'goc': {'F': (396, 905), 'B': (1128, 889)}, 'viec': [
    ('heroes/cu/quang.png', 'heroes/quang.png', [dang(**QUANG_F, den=v) for v in ((0, 0), (395, 8), (782, 8), (1103, 14))] + [dang(**QUANG_B, den=v) for v in ((0, 0), (398, 6), (783, 6), (1102, 13))]),
    ('concept/nhanvat_03.png', 'concept/nhanvat_03_quang.png', [dang(**QUANG_F, tu=(173, 115), den=(705, 223), s=1.8)])]}


def dau(tep):
    r, _ = tach_nen(Image.open(SRC / tep)); r = mon_1b.bo_hong(r); g = r.shape[1] // 2
    a, b = r.copy(), r.copy(); a[:, g:, 3] = 0; b[:, :g, 3] = 0
    return {h: Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)) for h, m in (('F', a), ('B', b))}


if __name__ == '__main__':
    for ten, d in HERO.items():
        D = dau(d['dau'])
        for vao, ra, ds in d['viec']:
            im = Image.open(SRC / vao).convert('RGB'); nen = im.getpixel((4, 4)); goc = im.copy()
            for h, xoa, (cx, cy), k, *giu in ds:
                for o in xoa:
                    if len(o) == 4: im.paste(nen, o)
                    elif o[0][0] in ('keo', 'chep'):
                        g = np.asarray(goc); Y, X = np.mgrid[:im.height, :im.width]; v = o[0]
                        x, y = (np.full_like(X, round(v[1])), Y) if v[0] == 'keo' else (X + round(v[1]), Y + round(v[2]))
                        mn = Image.new('L', im.size); ImageDraw.Draw(mn).polygon(o[1], fill=255); im.paste(Image.fromarray(g[y.clip(0, im.height - 1), x.clip(0, im.width - 1)]), (0, 0), mn)
                    else: ImageDraw.Draw(im).polygon(o[1], fill={'nen': nen, 'toi': TOI}.get(o[0], o[0]))
                m = D[h]; p = np.asarray(m).astype(np.float32); p[..., :3] *= p[..., 3:] / 255  # thu cỡ với màu nhân sẵn để không lem viền
                co = (round(m.width * k), round(m.height * k)); p = np.dstack([np.asarray(Image.fromarray(p[..., i]).resize(co, Image.LANCZOS)) for i in range(4)])
                a = np.clip(p[..., 3:], 0, 255); p = np.dstack([np.clip(p[..., :3] / np.maximum(a, 1) * 255, 0, 255), a]).astype(np.uint8)
                gx, gy = d['goc'][h]; q = Image.fromarray(p); im.paste(q, (round(cx - gx * k), round(cy - gy * k)), q)
                for o in giu and giu[0]: mn = Image.new('L', im.size); ImageDraw.Draw(mn).polygon(o, fill=255); im.paste(goc, (0, 0), mn)
            im.save(SRC / ra); print(ten, ra)
