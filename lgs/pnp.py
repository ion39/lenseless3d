"""Single-view plug-and-play HQS reconstruction with a DRUNet prior.

    x_k = argmin_x ||H pad(x) - y||^2 + mu_k ||x - z_{k-1}||^2     (conjugate gradient)
    z_k = DRUNet(x_k, sigma_k)                                     (sigma_k decreasing, DPIR style)

    python lgs/pnp.py --scene scene_01 --out pnp/scene_01
"""

import argparse
import sys
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import DATA, fm, H_IMG, W_IMG  # noqa: E402
from drunet import load_drunet, denoise  # noqa: E402

TOP = (fm.CROP_SHAPE_HW[0] - H_IMG) // 2
LEFT = (fm.CROP_SHAPE_HW[1] - W_IMG) // 2


def A(x, H):
    """(3, h, w) image -> (3, 1280, 1408) measurement."""
    return fm.forward(x.permute(1, 2, 0)[None], H)[0].permute(2, 0, 1)


def At(y, H):
    """Adjoint of A: correlate with the PSF, then crop."""
    r = torch.real(torch.fft.ifft2(torch.fft.fft2(y) * torch.conj(H)[None]))
    return r[:, TOP:TOP + H_IMG, LEFT:LEFT + W_IMG]


def cg(apply, b, x0, iters):
    x = x0.clone()
    r = b - apply(x)
    p = r.clone()
    rs = (r * r).sum()
    for _ in range(iters):
        if rs < 1e-20:
            break
        Ap = apply(p)
        a = rs / (p * Ap).sum()
        x = x + a * p
        r = r - a * Ap
        rs_new = (r * r).sum()
        p = r + (rs_new / rs) * p
        rs = rs_new
    return x


@torch.no_grad()
def pnp_hqs(y, H, net, x0=None, iters=24, sigma_hi=49.0, sigma_lo=5.0, lam=0.23, noise=None, cg_iters=10):
    """y: (3, 1280, 1408) measurement. Returns (3, 360, 640) in [0, 1]."""
    if noise is None:
        noise = float(torch.sqrt((y.float() ** 2).mean() / 10 ** 2.5))
    sigmas = np.geomspace(sigma_hi, sigma_lo, iters)
    Aty = At(y, H)
    z = x0 if x0 is not None else torch.full((3, H_IMG, W_IMG), 0.5, device=y.device)
    x = z
    for s in sigmas:
        # DPIR: mu_k = lam * noise^2 / (sigma_k/255)^2  (here noise is measurement-domain std)
        mu = lam * noise ** 2 / (s / 255.0) ** 2
        x = cg(lambda v: At(A(v, H), H) + mu * v, Aty + mu * z, x, cg_iters)
        z = denoise(net, x.clamp(0, 1)[None], float(s))[0]
    return z.clamp(0, 1)


def main():
    from PIL import Image
    ap = argparse.ArgumentParser()
    ap.add_argument("--scene", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--iters", type=int, default=24)
    ap.add_argument("--lam", type=float, default=0.23)
    ap.add_argument("--sigma_lo", type=float, default=5.0)
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    H = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
    net = load_drunet()
    sdir = Path(args.scene) if Path(args.scene).is_dir() else DATA / "scenes" / args.scene
    paths = sorted((sdir / "measurements").glob("*.npy"))
    for p in paths[:args.limit or None]:
        y = fm.load_measurement(p).cuda().permute(2, 0, 1)
        x = pnp_hqs(y, H, net, iters=args.iters, lam=args.lam, sigma_lo=args.sigma_lo)
        Image.fromarray((x.permute(1, 2, 0).cpu().numpy() * 255 + 0.5).astype(np.uint8)).save(out / f"{p.stem}.png")
    print(f"wrote {min(len(paths), args.limit or len(paths))} PnP images to {out}")


if __name__ == "__main__":
    main()
