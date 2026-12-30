#!/usr/bin/env python
# tools/slice_sprites.py — Cat 7 nhan vat tu assets/img/character-sheet.png
#
# Cach dung:
#   pip install pillow numpy        (1 lan)
#   python tools/slice_sprites.py
#
# Sheet 1344x756, nen xam-xanh ~(240,244,247), KHONG co alpha.
# Script xac dinh bounding box tung nhan vat (da do san), crop, sau do
# flood-fill tu vien de xoa nen -> xuat PNG trong suot vao assets/img/.
# Nhan ten ben duoi moi nhan vat nam ngoai vung crop nen tu dong bi loai.

import os
import numpy as np
from PIL import Image
from collections import deque

ROOT = os.path.join(os.path.dirname(__file__), '..')
SHEET = os.path.join(ROOT, 'assets', 'img', 'character-sheet.png')
OUT = os.path.join(ROOT, 'assets', 'img')
BG = np.array([240, 244, 247])
BG_TOL = 42  # khoang cach mau toi da coi la 'nen' khi flood-fill

# (ten file, x0, y0, x1, y1) — da do tu connected-component analysis.
# Hang 1: goku-base, goku-ssj, saibaman, rr-robot. Hang 2: frieza, cell, buu.
CELLS = [
    ('goku-base',   100,  82, 362, 383),
    ('goku-ssj',    412,  68, 662, 383),
    ('saibaman',    732, 150, 942, 368),
    ('rr-robot',   1046, 186, 1244, 383),
    ('boss-frieza', 272, 436, 474, 686),
    ('boss-cell',   616, 422, 784, 686),
    ('boss-buu',    894, 430, 1130, 686),
]


def remove_bg(crop):
    """Crop RGB -> RGBA.
    1) Flood-fill tu 4 vien qua pixel 'giong nen' -> alpha=0 (xoa nen lien thong).
    2) Xoa them cac 'pocket' nen kin ben trong (khe giua gay/ tay/ than, o vuong)
       bang nhan dien mau xam-xanh nhat — nhung GIU trang/la/tim nhat hop le.
    3) Feather alpha 3x3 de khử rang cua vien.
    """
    h, w = crop.shape[:2]
    ci = crop.astype(int)
    dist = np.abs(ci - BG).sum(axis=2)
    bgish = dist < BG_TOL
    alpha = np.full((h, w), 255, dtype=np.uint8)
    seen = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bgish[y, x] and not seen[y, x]:
                seen[y, x] = True; alpha[y, x] = 0; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bgish[y, x] and not seen[y, x]:
                seen[y, x] = True; alpha[y, x] = 0; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not seen[ny, nx] and bgish[ny, nx]:
                seen[ny, nx] = True
                alpha[ny, nx] = 0
                q.append((ny, nx))

    # --- buoc 2: pocket nen kin ben trong ---
    # Chi xoa CUM pixel sang-mau 'xanh-bien' giong nen sheet (b > r ro ret).
    # Trang trung tinh / trang am / vang kim (SSJ) la mau nghe thuat hop le -> giu.
    r = ci[:, :, 0]; g = ci[:, :, 1]; b = ci[:, :, 2]
    nearbg = (dist < 55) & (alpha > 0)
    lab = -np.ones((h, w), dtype=np.int32)
    comps = []
    for y in range(h):
        for x in range(w):
            if nearbg[y, x] and lab[y, x] < 0:
                cid = len(comps)
                q = deque([(y, x)]); lab[y, x] = cid
                pts = []
                while q:
                    cy, cx = q.popleft(); pts.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and nearbg[ny, nx] and lab[ny, nx] < 0:
                            lab[ny, nx] = cid; q.append((ny, nx))
                comps.append(pts)
    for pts in comps:
        if len(pts) < 40:
            continue
        arr = np.array([ci[y, x] for y, x in pts[::max(1, len(pts) // 400)]])
        md = np.abs(arr - BG).sum(axis=1).mean()
        mbr = (arr[:, 2] - arr[:, 0]).mean()
        if md < 32 and mbr > 2.0:
            for y, x in pts:
                alpha[y, x] = 0

    # --- buoc 3: feather 3x3 (lam mem rang cua) ---
    af = alpha.astype(np.float32)
    p = np.pad(af, 1, mode='edge')
    acc = np.zeros_like(af)
    for dy in range(3):
        for dx in range(3):
            acc += p[dy:dy + h, dx:dx + w]
    alpha = np.clip(acc / 9.0, 0, 255).astype(np.uint8)

    out = np.dstack([crop, alpha])
    return Image.fromarray(out, 'RGBA')


def despeckle(img, min_size=120):
    """Xoa cac component alpha nho (nhieu) va duong ke o/dai dien hinh."""
    a = np.array(img)
    al = a[:, :, 3]
    h, w = al.shape
    lab = -np.ones((h, w), dtype=np.int32)
    comps = []
    for y in range(h):
        for x in range(w):
            if al[y, x] > 20 and lab[y, x] < 0:
                cid = len(comps)
                q = deque([(y, x)]); lab[y, x] = cid
                xs = []; ys = []; cnt = 0
                while q:
                    cy, cx = q.popleft(); xs.append(cx); ys.append(cy); cnt += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and al[ny, nx] > 20 and lab[ny, nx] < 0:
                            lab[ny, nx] = cid; q.append((ny, nx))
                comps.append((min(xs), min(ys), max(xs) + 1, max(ys) + 1, cnt))
    kill = set()
    for i, (x0, y0, x1, y1, cnt) in enumerate(comps):
        bw, bh = x1 - x0, y1 - y0
        line_like = (bh <= 6 and bw >= w * 0.35) or (bw <= 6 and bh >= h * 0.35)
        if cnt < min_size or line_like:
            kill.add(i)
    if not kill:
        return img
    for i in kill:
        al[lab == i] = 0
    return Image.fromarray(a, 'RGBA')


def main():
    sheet = Image.open(SHEET).convert('RGB')
    arr = np.array(sheet)
    for name, x0, y0, x1, y1 in CELLS:
        crop = arr[y0:y1, x0:x1]
        img = remove_bg(crop)
        img = despeckle(img)
        # trim khoang trong suot quanh vien
        bbox = img.getbbox()
        if bbox:
            img = img.crop(bbox)
        img = despeckle(img, min_size=60)
        bbox = img.getbbox()
        if bbox:
            img = img.crop(bbox)
        path = os.path.join(OUT, name + '.png')
        img.save(path)
        print(f'{name}.png  {img.size[0]}x{img.size[1]}  -> {path}')
    print('Xong!')


if __name__ == '__main__':
    main()
