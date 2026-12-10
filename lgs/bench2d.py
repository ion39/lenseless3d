"""Single-view reconstruction benchmark on sharp images through the competition simulator.

    y = clamp(H * pad(x) + n, 0, 1),  n ~ N(0, s^2),  s^2 = mean((H * pad(x))^2) / 10^2.5

    python lgs/bench2d.py ext/kodak
"""

import itertools
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import DATA, fm, H_IMG, W_IMG  # noqa: E402
from pnp import pnp_hqs  # noqa: E402
from drunet import load_drunet  # noqa: E402
from metrics import psnr, ssim, score  # noqa: E402


def load_crops(folder):
    out = []
    for p in sorted(Path(folder).glob("*.png")):
        im = np.asarray(Image.open(p).convert("RGB"), np.float32) / 255
        if im.shape[0] > im.shape[1]:
            im = im.transpose(1, 0, 2)
        h, w = im.shape[:2]
        if h < H_IMG or w < W_IMG:
            continue
        t, l = (h - H_IMG) // 2, (w - W_IMG) // 2
        out.append(torch.from_numpy(im[t:t + H_IMG, l:l + W_IMG].copy()))
    return out


def simulate(x, H, gen):
    """x: (h, w, 3) -> (3, 1280, 1408) noisy clamped measurement."""
    c = fm.forward(x[None], H)[0]
    s = torch.sqrt((c ** 2).mean() / 10 ** 2.5)
    n = torch.randn(c.shape, generator=gen, device=c.device) * s
    return (c + n).clamp(0, 1).permute(2, 0, 1)


def evaluate(recs, gts):
    P = np.mean([psnr(r, g).item() for r, g in zip(recs, gts)])
    S = np.mean([ssim(r[None], g[None]).item() for r, g in zip(recs, gts)])
    return P, S, score(P, S)


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else "ext/kodak"
    H = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
    net = load_drunet()
    gen = torch.Generator(device="cuda").manual_seed(0)
    xs = [x.cuda() for x in load_crops(folder)]
    ys = [simulate(x, H, gen) for x in xs]
    gts = [x.permute(2, 0, 1) for x in xs]
    print(f"{len(xs)} images")

    rec = [fm.wiener(y.permute(1, 2, 0)[None], H)[0].permute(2, 0, 1) for y in ys]
    print("wiener          PSNR %.2f SSIM %.4f score %.4f" % evaluate(rec, gts))

    grid = dict(lam=[0.02, 0.08, 0.23], sigma_lo=[2.0, 5.0], iters=[12, 24], cg_iters=[10, 30])
    for vals in itertools.product(*grid.values()):
        kw = dict(zip(grid, vals))
        rec = [pnp_hqs(y, H, net, **kw) for y in ys]
        print(f"pnp {kw}  PSNR %.2f SSIM %.4f score %.4f" % evaluate(rec, gts), flush=True)


if __name__ == "__main__":
    main()
