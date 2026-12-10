"""Post-process final renders: average several render folders, then denoise with pretrained DRUNet.

    python lgs/post.py --src renders_unrolled renders_unrolled_meas --sigma 5 --out renders_ens_dn5
    python lgs/post.py --src runs/rf/playroom/renders --gt synth_gs/playroom/gt --sigma 2 3 5 8   # offline score sweep
"""

import argparse
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from drunet import load_drunet, denoise  # noqa: E402
from metrics import psnr, ssim, score  # noqa: E402


def load(p):
    return torch.from_numpy(np.asarray(Image.open(p).convert("RGB"), np.float32) / 255).permute(2, 0, 1).cuda()


@torch.no_grad()
def process(net, srcs, rel, sigma):
    x = torch.stack([load(Path(s) / rel) for s in srcs]).mean(0)
    if sigma > 0:
        x = denoise(net, x[None], float(sigma))[0]
    return torch.round(x.clamp(0, 1) * 255) / 255


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", nargs="+", required=True, help="render folders with identical layout (averaged)")
    ap.add_argument("--sigma", nargs="+", type=float, default=[5.0], help="DRUNet noise level (0-255 scale); 0 = none")
    ap.add_argument("--out", default="", help="write images here (single sigma)")
    ap.add_argument("--gt", default="", help="score against this gt folder instead of writing")
    args = ap.parse_args()
    net = load_drunet()
    rels = sorted(p.relative_to(args.src[0]) for p in Path(args.src[0]).rglob("*.png"))
    for s in args.sigma:
        if args.gt:
            r = []
            for rel in rels:
                y, g = process(net, args.src, rel, s)[None], load(Path(args.gt) / rel.name)[None]
                r.append((psnr(y, g).item(), ssim(y, g).item()))
            p, q = np.mean(r, 0)
            print(f"{'+'.join(Path(x).parts[-2] for x in args.src)} sigma {s:g}: PSNR {p:.2f} SSIM {q:.4f} score {score(p, q):.4f}")
        else:
            for rel in rels:
                y = process(net, args.src, rel, s)
                dst = Path(args.out) / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                Image.fromarray((y.permute(1, 2, 0).cpu().numpy() * 255 + 0.5).astype(np.uint8)).save(dst)
            print(f"wrote {len(rels)} images -> {args.out}")


if __name__ == "__main__":
    main()
