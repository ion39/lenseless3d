"""Render refiner: DRUNet fine-tuned to map 3DGS renders -> ground truth.

Training pairs come from synthetic scenes (lgs/synth_gs.py) run through the full pipeline
(unrolled targets -> 3DGS with --save_train_renders): every train-view and test-view render with its gt/.

    python lgs/refiner.py train --train runs/rf/train_* --val runs/rf/val_* --out runs/refiner
    python lgs/refiner.py apply --ckpt runs/refiner/model.pt --src renders_unrolled --out renders_refined
"""

import argparse
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from scipy.ndimage import laplace

sys.path.insert(0, str(Path(__file__).resolve().parent))
from drunet import load_drunet  # noqa: E402
from unrolled import denoise  # noqa: E402  (tensor-sigma version)
from metrics import psnr, ssim, score  # noqa: E402


class Refiner(nn.Module):
    def __init__(self, sigma=10.0):
        super().__init__()
        self.net = load_drunet()
        self.net.requires_grad_(True)
        self.log_sigma = nn.Parameter(torch.tensor(float(np.log(sigma))))

    def forward(self, x):
        """x: (B, 3, H, W) in [0, 1]."""
        return denoise(self.net, x, torch.exp(self.log_sigma)).clamp(0, 1)


def load(p):
    return torch.from_numpy(np.asarray(Image.open(p).convert("RGB"), np.float32) / 255).permute(2, 0, 1)


def pairs(run_dir, which):
    """run_dir = runs/rf/<scene>; file 'scene' inside points at the synthetic scene folder (for gt/)."""
    run_dir = Path(run_dir)
    gt = Path((run_dir / "scene").read_text().strip()) / "gt"
    # drop frames where the synthetic camera left the captured area: their gt is a smeared, detail-free
    # render (Laplacian variance < 0.35 x scene median)
    detail = {p.name: float(laplace(np.asarray(Image.open(p).convert("L"), np.float32) / 255).var()) for p in gt.glob("*.png")}
    ok = {n for n, v in detail.items() if v >= 0.35 * np.median(list(detail.values()))}
    out = []
    for sub in which:
        for p in sorted((run_dir / sub).glob("*.png")):
            if p.name in ok:
                out.append((load(p), load(gt / p.name)))
    return out


@torch.no_grad()
def evaluate(model, val):
    model.eval()
    r = []
    for x, g in val:
        y = torch.round(model(x.cuda()[None]) * 255) / 255
        r.append((psnr(y, g.cuda()[None]).item(), ssim(y, g.cuda()[None]).item()))
    model.train()
    p, s = np.mean(r, 0)
    return p, s, score(p, s)


def cmd_train(args):
    torch.manual_seed(0)
    rng = np.random.default_rng(0)
    train = [t for d in args.train for t in pairs(d, ["train_renders", "renders"])]
    val = {Path(d).name: pairs(d, ["renders"]) for d in args.val}
    model = Refiner(args.sigma).cuda().train()
    ident = {k: evaluate_identity(v) for k, v in val.items()}
    print(f"{len(train)} training pairs; val identity (raw 3DGS render): " +
          ", ".join(f"{k} {v[2]:.4f}" for k, v in ident.items()), flush=True)

    def report(step):
        res = {k: evaluate(model, v) for k, v in val.items()}
        avg = np.mean([r[2] for r in res.values()])
        print(f"val step {step}: " + ", ".join(f"{k} {r[0]:.2f}/{r[1]:.4f}/{r[2]:.4f}" for k, r in res.items()) +
              f" | avg {avg:.4f} (identity {np.mean([v[2] for v in ident.values()]):.4f}) sigma {torch.exp(model.log_sigma).item():.2f}", flush=True)
        return avg

    Path(args.out).mkdir(parents=True, exist_ok=True)
    best = report(0)
    torch.save(model.state_dict(), Path(args.out) / "model.pt")
    opt = torch.optim.Adam([{"params": model.net.parameters(), "lr": args.lr}, {"params": [model.log_sigma], "lr": 1e-2}])
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, args.steps)
    t0 = time.time()
    for step in range(1, args.steps + 1):
        idx = rng.integers(len(train), size=args.batch)
        xs, gs = [], []
        for i in idx:
            x, g = train[i]
            if rng.random() < 0.5:
                x, g = x.flip(-1), g.flip(-1)
            xs.append(x)
            gs.append(g)
        x, g = torch.stack(xs).cuda(), torch.stack(gs).cuda()
        y = model(x)
        loss = (y - g).abs().mean() + args.ssim_w * (1 - ssim(y, g))
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        opt.zero_grad(set_to_none=True)
        sched.step()
        if step % 100 == 0:
            print(f"step {step} loss {loss.item():.4f} {time.time() - t0:.0f}s", flush=True)
        if step % args.eval_every == 0 or step == args.steps:
            avg = report(step)
            if avg > best:
                best = avg
                torch.save(model.state_dict(), Path(args.out) / "model.pt")
    print(f"best val avg {best:.4f}")


@torch.no_grad()
def evaluate_identity(val):
    r = []
    for x, g in val:
        r.append((psnr(x[None], g[None]).item(), ssim(x[None], g[None]).item()))
    p, s = np.mean(r, 0)
    return p, s, score(p, s)


@torch.no_grad()
def cmd_apply(args):
    model = Refiner().cuda()
    model.load_state_dict(torch.load(args.ckpt, map_location="cuda"))
    model.eval()
    src, out = Path(args.src), Path(args.out)
    n = 0
    for p in sorted(src.rglob("*.png")):
        y = model(load(p).cuda()[None])[0]
        dst = out / p.relative_to(src)
        dst.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray((y.permute(1, 2, 0).cpu().numpy() * 255 + 0.5).astype(np.uint8)).save(dst)
        n += 1
    print(f"refined {n} images -> {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["train", "apply"])
    ap.add_argument("--train", nargs="*", default=[])
    ap.add_argument("--val", nargs="*", default=[])
    ap.add_argument("--out", default="runs/refiner")
    ap.add_argument("--steps", type=int, default=2000)
    ap.add_argument("--batch", type=int, default=4)
    ap.add_argument("--lr", type=float, default=2e-5)
    ap.add_argument("--sigma", type=float, default=5.0)
    ap.add_argument("--ssim_w", type=float, default=0.5)
    ap.add_argument("--eval_every", type=int, default=200)
    ap.add_argument("--ckpt", default="")
    ap.add_argument("--src", default="")
    args = ap.parse_args()
    cmd_train(args) if args.cmd == "train" else cmd_apply(args)


if __name__ == "__main__":
    main()
