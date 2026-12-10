"""Flip test-time augmentation (and checkpoint ensembling) for the unrolled reconstructor.

The scene is padded symmetrically into the sensor canvas (460 rows / 384 cols on each side), so flipping the
measurement is an exact lensless measurement of the flipped scene through the flipped PSF:
    flip(A(flip(x), H)) == A(x, flip_op(H)).
Each (checkpoint, flip) pair reconstructs the flipped problem; outputs are flipped back and averaged.

    python lgs/tta.py eval  --ckpt runs/u900_score/model.pt [runs/u900_l1/model.pt]
    python lgs/tta.py apply --ckpt runs/u900_score/model.pt --flips none h v hv --scene scene_01 --out DIR
"""

import argparse
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import DATA, fm  # noqa: E402
from pnp import A  # noqa: E402
from unrolled import Unrolled, val_set  # noqa: E402
from metrics import psnr, ssim, score  # noqa: E402

FLIPS = {"none": (), "h": (-1,), "v": (-2,), "hv": (-2, -1)}


def flip_op(H, dims):
    """FFT of the PSF reversed along dims (array reversal = circular flip + 1-sample roll)."""
    if not dims:
        return H
    h = torch.real(torch.fft.ifft2(H))
    return torch.fft.fft2(torch.roll(torch.flip(h, dims), (1,) * len(dims), dims))


def load_models(ckpts):
    ms = []
    for c in ckpts:
        ms.append(Unrolled.from_checkpoint(c).eval())
    return ms


@torch.no_grad()
def recon_all(models, y, H, flips):
    """List of reconstructions, one per (model, flip), each in the original orientation."""
    out = []
    for m in models:
        for f in flips:
            d = FLIPS[f]
            x = m(torch.flip(y, d) if d else y, flip_op(H, d))
            out.append(torch.flip(x, d) if d else x)
    return out


def check_identity(H):
    x = torch.rand(3, fm.SCENE_HW[0], fm.SCENE_HW[1], device="cuda")
    for f, d in FLIPS.items():
        if d:
            err = (torch.flip(A(torch.flip(x, d), H), d) - A(x, flip_op(H, d))).abs().max().item()
            print(f"identity check {f}: max err {err:.2e}")


def cmd_eval(args):
    H = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
    check_identity(H)
    models = load_models(args.ckpt)
    vs = val_set()
    names = [f"{Path(c).parent.name}/{f}" for c in args.ckpt for f in FLIPS]
    res = {}  # combination -> list of (psnr, ssim)
    combos = {n: [i] for i, n in enumerate(names)}
    nf = len(FLIPS)
    for j, c in enumerate(args.ckpt):
        combos[f"{Path(c).parent.name}/none+h"] = [j * nf, j * nf + 1]
        combos[f"{Path(c).parent.name}/all4"] = list(range(j * nf, (j + 1) * nf))
    if len(args.ckpt) > 1:
        combos["ens/none"] = [j * nf for j in range(len(args.ckpt))]
        combos["ens/all4"] = list(range(len(names)))
    for y, g in vs:
        xs = recon_all(models, y, H, list(FLIPS))
        for k, idx in combos.items():
            x = torch.round(torch.stack([xs[i] for i in idx]).mean(0) * 255)[None] / 255
            res.setdefault(k, []).append((psnr(x, g[None]).item(), ssim(x, g[None]).item()))
    for k, v in res.items():
        p, s = np.mean(v, 0)
        print(f"{k:28s} PSNR {p:.3f} SSIM {s:.4f} score {score(p, s):.4f}")


def cmd_apply(args):
    H = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
    models = load_models(args.ckpt)
    sdir = Path(args.scene) if Path(args.scene).is_dir() else DATA / "scenes" / args.scene
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    paths = sorted((sdir / "measurements").glob("*.npy"))
    for p in paths:
        y = fm.load_measurement(p).cuda().permute(2, 0, 1)
        x = torch.stack(recon_all(models, y, H, args.flips)).mean(0)
        Image.fromarray((x.permute(1, 2, 0).cpu().numpy() * 255 + 0.5).astype(np.uint8)).save(out / f"{p.stem}.png")
    print(f"wrote {len(paths)} images to {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["eval", "apply"])
    ap.add_argument("--ckpt", nargs="+", required=True)
    ap.add_argument("--flips", nargs="+", choices=list(FLIPS), default=list(FLIPS))
    ap.add_argument("--scene", default="")
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    cmd_eval(args) if args.cmd == "eval" else cmd_apply(args)


if __name__ == "__main__":
    main()
