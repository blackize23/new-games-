"""Derive transparent versions of the OFFICIAL logo without redrawing it.

Only the black background connected to the image border is keyed out. Colour
pixels keep their original RGB; black areas enclosed by the football stay opaque
so the ball reads correctly on any background. Proportions are never changed.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

src, out_dir = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert("RGB")).astype(np.float32) / 255.0
h, w, _ = im.shape
lum = im.max(axis=2)
dark = lum < 0.5
labels, _ = ndi.label(dark)
border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
bg = np.isin(labels, border[border > 0])
# letter counters / gaps between glyphs are background too, except inside the ball
yy, xx = np.mgrid[0:h, 0:w]
dist = np.hypot(xx - 1079, yy - 424)
ball = dist < 101
bg |= dark
near = ndi.binary_dilation(bg, iterations=2)
alpha = np.where(bg | near, np.clip(lum / 0.985, 0, 1), 1.0)
alpha[bg & (lum < 0.04)] = 0
# The football is a solid object: its black panels stay black on any background.
alpha = np.maximum(alpha, np.clip(102 - dist, 0, 1))
rgb = np.where(alpha[..., None] > 0.01, im / np.maximum(alpha[..., None], 0.01), im)
rgba = np.dstack([np.clip(rgb, 0, 1), alpha])
img = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA")
box = img.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
img = img.crop(box)
img.save(f"{out_dir}/11meters.webp", lossless=True)
small = img.resize((img.width // 2, img.height // 2), Image.LANCZOS)
small.save(f"{out_dir}/11meters-small.webp", quality=92)
sq = Image.open(src).convert("RGB")
for s in (32, 180, 512):
    sq.resize((s, s), Image.LANCZOS).save(f"{out_dir}/icon-{s}.png")
print(img.size, box)
