"""Competition-format multi-view scenes (with ground truth) from Replica video clips, read remotely.

Each clip = 60 frames (every `stride`-th video frame) resized/cropped to 640x360. Every 8th frame is a test
view; the rest get simulated lensless measurements. points3D.txt is back-projected from the clip's depth maps.

    python lgs/make_mv.py --scenes room0 office1 --starts 100 800 1500 --out synth_mv
"""

import argparse
import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import torch
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from remote_zip import open_remote_zip  # noqa: E402
from train import DATA, fm, H_IMG, W_IMG  # noqa: E402
from bench2d import simulate  # noqa: E402
from synth_gs import rotmat2qvec  # noqa: E402

URL = "https://cvg-data.inf.ethz.ch/nice-slam/data/Replica.zip"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scenes", nargs="+", required=True)
    ap.add_argument("--starts", nargs="+", type=int, default=[100, 800, 1500])
    ap.add_argument("--stride", type=int, default=3)
    ap.add_argument("--out", default="synth_mv")
    ap.add_argument("--threads", type=int, default=12)
    args = ap.parse_args()
    z = open_remote_zip(URL)
    cam = json.loads(z.read("Replica/cam_params.json"))["camera"]
    s = W_IMG / cam["w"]                       # 1200 -> 640
    h1 = round(cam["h"] * s)                   # 680 -> 363
    top = (h1 - H_IMG) // 2
    K = np.array([[cam["fx"] * s, 0, cam["cx"] * s], [0, cam["fy"] * s, cam["cy"] * s - top], [0, 0, 1]])
    Hop = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
    gen = torch.Generator(device="cuda").manual_seed(0)
    rng = np.random.default_rng(0)

    def fetch(name):  # separate ZipFile per thread: the remote file object is not thread-safe
        return open_remote_zip_cached().read(name)

    _local = __import__("threading").local()

    def open_remote_zip_cached():
        if not hasattr(_local, "z"):
            _local.z = open_remote_zip(URL)
        return _local.z

    for sc in args.scenes:
        traj = np.loadtxt(z.open(f"Replica/{sc}/traj.txt")).reshape(-1, 4, 4)
        for st in args.starts:
            idx = [st + args.stride * i for i in range(60)]
            if idx[-1] >= len(traj):
                continue
            dst = Path(args.out) / f"{sc}_{st}"
            if (dst / "sparse/0/points3D.txt").exists():
                print(f"{dst} exists, skipping")
                continue
            for d in ("measurements", "sparse/0", "test_cameras", "gt"):
                (dst / d).mkdir(parents=True, exist_ok=True)
            names = [f"Replica/{sc}/results/frame{i:06d}.jpg" for i in idx]
            dnames = [f"Replica/{sc}/results/depth{i:06d}.png" for i in idx[::6]]
            with ThreadPoolExecutor(args.threads) as ex:
                rgb = list(ex.map(fetch, names))
                dep = list(ex.map(fetch, dnames))
            cam_line = f"1 PINHOLE {W_IMG} {H_IMG} {K[0, 0]:.6f} {K[1, 1]:.6f} {K[0, 2]:.6f} {K[1, 2]:.6f}\n"
            for d in ("sparse/0", "test_cameras"):
                (dst / d / "cameras.txt").write_text(cam_line)
            tr, te = [], []
            for k, (i, raw) in enumerate(zip(idx, rgb)):
                im = Image.open(io.BytesIO(raw)).convert("RGB").resize((W_IMG, h1), Image.BICUBIC)
                x8 = np.asarray(im)[top:top + H_IMG]
                stem = f"{k:04d}"
                Image.fromarray(x8).save(dst / "gt" / f"{stem}.png")
                w2c = np.linalg.inv(traj[i])
                q = rotmat2qvec(w2c[:3, :3])
                line = f"{k + 1} {' '.join(f'{v:.10f}' for v in q)} {' '.join(f'{v:.10f}' for v in w2c[:3, 3])} 1 {stem}.png\n\n"
                if k % 8 == 0:
                    te.append(line)
                    continue
                tr.append(line)
                y = simulate(torch.from_numpy(x8.astype(np.float32) / 255).cuda(), Hop, gen)
                np.save(dst / "measurements" / f"{stem}.npy", y.half().cpu().numpy())
            (dst / "sparse/0/images.txt").write_text("".join(tr))
            (dst / "test_cameras/images.txt").write_text("".join(te))
            (dst / "test_cameras/points3D.txt").write_text("")
            # coloured points from depth (original 1200x680 resolution), world frame
            pts = []
            for i, raw in zip(idx[::6], dep):
                D = np.asarray(Image.open(io.BytesIO(raw)), np.float32) / cam["scale"]
                C = np.asarray(Image.open(io.BytesIO(rgb[idx.index(i)])).convert("RGB"), np.float32)
                v, u = np.nonzero(D > 0)
                sel = rng.choice(len(v), min(20000, len(v)), replace=False)
                v, u = v[sel], u[sel]
                zc = D[v, u]
                Xc = np.stack([(u - cam["cx"]) / cam["fx"] * zc, (v - cam["cy"]) / cam["fy"] * zc, zc, np.ones_like(zc)], 1)
                Xw = (traj[i] @ Xc.T).T[:, :3]
                pts.append(np.concatenate([Xw, C[v, u]], 1))
            pts = np.concatenate(pts)
            pts = pts[rng.choice(len(pts), min(100_000, len(pts)), replace=False)]
            with open(dst / "sparse/0/points3D.txt", "w") as f:
                for j, p in enumerate(pts):
                    f.write(f"{j + 1} {p[0]} {p[1]} {p[2]} {int(p[3])} {int(p[4])} {int(p[5])} 0\n")
            print(f"{dst}: {len(tr)} train, {len(te)} test, {len(pts)} points", flush=True)


if __name__ == "__main__":
    main()
