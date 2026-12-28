"""Tira de poses (figura de alambre) para elegir intervalos de captura."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from humano import BVH, R
import numpy as np
from PIL import Image, ImageDraw
def tira(n, k=16, h=150, a=None, b=None):
    B = BVH(n); T = len(B.G); i = np.linspace(max(1, (a or 0) / B.dt), min(T - 1, (b or 1e9) / B.dt), k).astype(int); im = Image.new('RGB', (k * 105, h), (24, 24, 28)); d = ImageDraw.Draw(im)
    lo = B.P[1:, :, 1].min(); s = (h - 20) / 32.
    for c, f in enumerate(i):
        p = B.P[f] - B.P[f, 0] * [1, 0, 1]; y = R.from_quat(B.G[f, 0]).apply([0, 0, 1]); q = R.from_euler('y', .6); p = q.apply(p)
        for j, r in enumerate(B.par):
            if r >= 0: 
                x = lambda v: (c * 105 + 52 + v[0] * s, h - 4 - (v[1] - lo) * s); col = (255, 120, 90) if 'Left' in B.nom[j] else (110, 190, 255) if 'Right' in B.nom[j] else (230, 230, 230); d.line([x(p[j]), x(p[r])], col, 2)
        d.text((c * 105 + 2, 12), f'{f * B.dt:.1f}', fill=(150, 150, 150))
    d.text((2, 0), f'{n}  {T * B.dt:.1f}s', fill=(255, 255, 0)); return im
if __name__ == '__main__':
    ims = [tira(*(x.split(':')[:1]), **({'a': float(x.split(':')[1]), 'b': float(x.split(':')[2])} if ':' in x else {})) for x in sys.argv[2:]]
    o = Image.new('RGB', (ims[0].width, sum(i.height for i in ims))); y = 0
    for i in ims: o.paste(i, (0, y)); y += i.height
    o.save(sys.argv[1])
