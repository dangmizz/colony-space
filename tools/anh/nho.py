# Ảnh nhỏ của từng màn cho bảng chuẩn bị trận: man_N.webp thu còn 760 điểm bề ngang -> nho_N.webp. Chạy lại sau khi đổi nền màn.
# python -X utf8 tools/anh/nho.py [màn ...]
import sys
from pathlib import Path
from PIL import Image
RA = Path(__file__).resolve().parents[2] / 'public/art'; tong = 0
for i in [int(a) for a in sys.argv[1:]] or range(1, 21):
    im = Image.open(RA / f'man_{i}.webp').convert('RGB'); p = RA / f'nho_{i}.webp'
    im.resize((760, round(760 * im.height / im.width)), Image.LANCZOS).save(p, quality=80, method=6); tong += p.stat().st_size
print('nho:', tong // 1024, 'KB')
