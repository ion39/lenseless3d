"""Inverse of lensless3d_data/imgs2csv.py: unpack a submission CSV back into renders/scene_XX/NNNN.png (lossless).

    python lgs/csv2imgs.py submission_u_indoor_only_tta4_dn5.csv renders_u_indoor_only_tta4_dn5
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image

H, W = 360, 640


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv")
    ap.add_argument("out")
    args = ap.parse_args()
    out = Path(args.out)
    imgs = {}
    with open(args.csv) as f:
        next(f)  # header: id,image
        for line in f:
            rid, pixels = line.rstrip("\n").split(",", 1)
            scene, view, r = rid.rsplit("_", 2)  # scene_01_0000_r000 -> scene_01, 0000, r000
            img = imgs.setdefault((scene, view), np.zeros((H, W, 3), np.uint8))
            img[int(r[1:])] = np.array(pixels.split(), np.uint8).reshape(W, 3)
    for (scene, view), img in imgs.items():
        (out / scene).mkdir(parents=True, exist_ok=True)
        Image.fromarray(img).save(out / scene / f"{view}.png")
    print(f"wrote {len(imgs)} images to {out}")


if __name__ == "__main__":
    main()
