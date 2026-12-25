"""Đo khối trên một tấm: python do.py <tệp trong art-src> [số khối]"""
import sys
from tach import *
for t in sys.argv[1:]:
    im = Image.open('../../art-src/' + t); r, v = tach_nen(im); n, k = khoi(v)
    print(t, im.size)
    for i, o in k:
        d = (n == i).sum()
        if d > 1500: print('  x', o[1].start, o[1].stop, 'y', o[0].start, o[0].stop, d)
