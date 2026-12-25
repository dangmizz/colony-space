"""Ghép nhiều ảnh chụp thành một tấm để soi. python tools/ghep_anh.py <ra.png> <cột> <ảnh...>"""
import sys
from PIL import Image
ra, cot, ds = sys.argv[1], int(sys.argv[2]), [Image.open(f).convert('RGB') for f in sys.argv[3:]]
w, h = ds[0].size; k = min(1, 1900 / (w * cot)); w, h = int(w * k), int(h * k)
o = Image.new('RGB', (w * cot, h * -(-len(ds) // cot)))
for i, a in enumerate(ds): o.paste(a.resize((w, h), Image.LANCZOS), (i % cot * w, i // cot * h))
o.save(ra)
