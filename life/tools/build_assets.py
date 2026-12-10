#!/usr/bin/env python3
"""Turn layer-split scenes into web assets.

For each scene in <layers>/: L0 is the clean background plate; of the other
two layers, the figure is the one with the most opaque pixels in the central
column of the frame. The figure is normalised onto a 1600x1600 canvas (head top
at y=300, body cut at the bottom edge) so every costume lines up on stage.

usage: build_assets.py <layers dir> <out dir> [front scene ids...]
"""
import glob, json, os, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
FRONT = set(sys.argv[3:])  # scenes whose prop layer sits in front of Jack
os.makedirs(out, exist_ok=True)


def save(im, path, w, q):
    h = round(im.height * w / im.width)
    im.resize((w, h), Image.LANCZOS).save(path, "WEBP", quality=q, method=4)


def central_mass(im):
    a = np.array(im)[:, :, 3]
    W = a.shape[1]
    return (a[:, int(W * 0.4):int(W * 0.6)] > 40).sum()


meta = {}
for p0 in sorted(glob.glob(f"{src}/*-L0.*")):
    name = os.path.basename(p0).rsplit("-L0", 1)[0]
    sid = name.split("-")[0]
    others = [Image.open(glob.glob(f"{src}/{name}-L{i}.*")[0]).convert("RGBA") for i in (1, 2)]
    fi = max((0, 1), key=lambda i: central_mass(others[i]))
    fig, mid = others[fi], others[1 - fi]

    plate = Image.open(p0).convert("RGB")
    save(plate, f"{out}/{sid}-plate.webp", 2400, 78)
    save(plate, f"{out}/{sid}-plate-m.webp", 1400, 74)
    save(mid, f"{out}/{sid}-mid.webp", 2400, 80)
    save(mid, f"{out}/{sid}-mid-m.webp", 1400, 76)

    a = np.array(fig)[:, :, 3]
    H, W = a.shape
    ys, xs = np.nonzero(a > 40)
    bottom = ys.max()
    band = ys > bottom - 0.12 * H
    cx = float(np.median(xs[band]))
    col = (xs > cx - 0.025 * W) & (xs < cx + 0.025 * W)
    headtop = ys[col].min()
    s = (1600 - 300) / (bottom - headtop)
    big = fig.resize((round(W * s), round(H * s)), Image.LANCZOS)
    canvas = Image.new("RGBA", (1600, 1600), (0, 0, 0, 0))
    canvas.paste(big, (round(800 - cx * s), round(300 - headtop * s)), big)
    save(canvas, f"{out}/{sid}-fig.webp", 1600, 84)
    save(canvas, f"{out}/{sid}-fig-m.webp", 900, 80)
    meta[sid] = {"scene": name, "figure_layer": fi + 1, "front": sid in FRONT,
                 "cx": round(cx / W, 3), "headtop": round(headtop / H, 3), "scale": round(s, 3)}
    print(sid, meta[sid])

json.dump(meta, open(f"{out}/meta.json", "w"), indent=1)
