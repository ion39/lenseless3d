"""Build a competition-format synthetic scene (with ground truth) from a COLMAP RGB dataset.

Takes 60 consecutive frames, resizes/centre-crops them to 640x360 (intrinsics adjusted),
simulates lensless measurements with the competition forward model and 25 dB noise, and
holds out every 8th frame as a test view. Ground-truth frames are written to gt/.

    python lgs/make_synth.py ext/tandt/db/playroom synth/playroom [--start 0]
"""

import argparse
import struct
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import DATA, fm, H_IMG, W_IMG, qvec2rotmat  # noqa: E402
from bench2d import simulate  # noqa: E402


def read_cameras_bin(path):
    cams = {}
    with open(path, "rb") as f:
        for _ in range(struct.unpack("<Q", f.read(8))[0]):
            cid, model, w, h = struct.unpack("<iiQQ", f.read(24))
            n = {0: 3, 1: 4, 2: 4, 3: 5, 4: 8}[model]
            cams[cid] = (model, w, h, struct.unpack("<" + "d" * n, f.read(8 * n)))
    return cams


def read_images_bin(path):
    ims = []
    with open(path, "rb") as f:
        for _ in range(struct.unpack("<Q", f.read(8))[0]):
            iid, *qt, cid = struct.unpack("<idddddddi", f.read(64))
            name = b""
            while (c := f.read(1)) != b"\0":
                name += c
            n2d = struct.unpack("<Q", f.read(8))[0]
            f.seek(24 * n2d, 1)
            ims.append((name.decode(), np.array(qt[:4]), np.array(qt[4:]), cid))
    return ims


def read_points_bin(path):
    pts = []
    with open(path, "rb") as f:
        for _ in range(struct.unpack("<Q", f.read(8))[0]):
            _, x, y, z, r, g, b, _ = struct.unpack("<QdddBBBd", f.read(43))
            tl = struct.unpack("<Q", f.read(8))[0]
            f.seek(8 * tl, 1)
            pts.append((x, y, z, r, g, b))
    return np.array(pts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--start", type=int, default=0)
    ap.add_argument("--n", type=int, default=60)
    ap.add_argument("--max_points", type=int, default=100_000)
    args = ap.parse_args()
    src, dst = Path(args.src), Path(args.dst)
    cams = read_cameras_bin(src / "sparse/0/cameras.bin")
    ims = sorted(read_images_bin(src / "sparse/0/images.bin"), key=lambda t: t[0])[args.start:args.start + args.n]
    model, w0, h0, prm = cams[ims[0][3]]
    fx, fy, cx, cy = (prm[0], prm[0], prm[1], prm[2]) if model == 0 else prm[:4]
    s = max(W_IMG / w0, H_IMG / h0)
    w1, h1 = round(w0 * s), round(h0 * s)
    l, t = (w1 - W_IMG) // 2, (h1 - H_IMG) // 2
    K = (fx * s, fy * s, cx * s - l, cy * s - t)

    H = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
    gen = torch.Generator(device="cuda").manual_seed(0)
    for d in ("measurements", "sparse/0", "test_cameras", "gt"):
        (dst / d).mkdir(parents=True, exist_ok=True)
    cam_line = f"1 PINHOLE {W_IMG} {H_IMG} {K[0]:.6f} {K[1]:.6f} {K[2]:.6f} {K[3]:.6f}\n"
    for d in ("sparse/0", "test_cameras"):
        (dst / d / "cameras.txt").write_text(cam_line)
    train_lines, test_lines = [], []
    for i, (name, q, tvec, _) in enumerate(ims):
        stem = f"{i:04d}"
        im = Image.open(src / "images" / name).convert("RGB").resize((w1, h1), Image.BICUBIC)
        x = np.asarray(im, np.float32)[t:t + H_IMG, l:l + W_IMG] / 255
        Image.fromarray((x * 255 + 0.5).astype(np.uint8)).save(dst / "gt" / f"{stem}.png")
        line = f"{i + 1} {' '.join(f'{v:.10f}' for v in q)} {' '.join(f'{v:.10f}' for v in tvec)} 1 {stem}.png\n\n"
        if i % 8 == 0:
            test_lines.append(line)
            continue
        train_lines.append(line)
        y = simulate(torch.from_numpy(x).cuda(), H, gen)
        np.save(dst / "measurements" / f"{stem}.npy", y.half().cpu().numpy())
    (dst / "sparse/0/images.txt").write_text("".join(train_lines))
    (dst / "test_cameras/images.txt").write_text("".join(test_lines))
    (dst / "test_cameras/points3D.txt").write_text("")

    pts = read_points_bin(src / "sparse/0/points3D.bin")
    # keep points seen by the chosen frames' frusta
    Ks = np.array([[K[0], 0, K[2]], [0, K[1], K[3]], [0, 0, 1]])
    keep = np.zeros(len(pts), bool)
    for _, q, tvec, _ in ims:
        Xc = pts[:, :3] @ qvec2rotmat(q).T + tvec
        uvw = Xc @ Ks.T
        z = uvw[:, 2]
        u, v = uvw[:, 0] / np.maximum(z, 1e-9), uvw[:, 1] / np.maximum(z, 1e-9)
        keep |= (z > 0) & (u >= 0) & (u < W_IMG) & (v >= 0) & (v < H_IMG)
    pts = pts[keep]
    if len(pts) > args.max_points:
        pts = pts[np.random.default_rng(0).choice(len(pts), args.max_points, replace=False)]
    with open(dst / "sparse/0/points3D.txt", "w") as f:
        for j, p in enumerate(pts):
            f.write(f"{j + 1} {p[0]} {p[1]} {p[2]} {int(p[3])} {int(p[4])} {int(p[5])} 0\n")
    print(f"{dst}: {len(train_lines)} train, {len(test_lines)} test, {len(pts)} points, K={np.round(K, 2)}")


if __name__ == "__main__":
    main()
