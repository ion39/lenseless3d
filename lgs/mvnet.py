"""B1: multi-view refinement network.

For each train view v of a scene:  input  = [unrolled reconstruction of v (single view), pass-1 3DGS render at v]
                                   output = refined image of v  -> targets for a pass-2 3DGS fit.
DRUNet with a 7-channel head (6 image channels + noise-level map), initialised from the reconstructor's
fine-tuned DRUNet so that at step 0 it denoises the average of the two inputs.

A sample dir has tgt/ (reconstructions), train_renders/ (pass-1 renders) and a 'gt' file naming the gt folder.
    python lgs/mvnet.py train --train runs/mv/room0_* ... --val runs/mv/office4_* ... --out runs/mvnet
    python lgs/mvnet.py apply --ckpt runs/mvnet/model.pt --recon R --render G --out O
"""

import argparse
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from drunet import UNetRes  # noqa: E402
from unrolled import denoise  # noqa: E402  (tensor-sigma version)
from metrics import psnr, ssim, score  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


class MVNet(nn.Module):
    def __init__(self, init_ckpt=None, sigma=8.0):
        super().__init__()
        self.net = UNetRes(in_nc=7)
        self.log_sigma = nn.Parameter(torch.tensor(float(np.log(sigma))))
        if init_ckpt:
            sd = {k[4:]: v for k, v in torch.load(init_ckpt, map_location="cpu").items() if k.startswith("net.")}
            w = sd["m_head.weight"]  # (64, 4, 3, 3): rgb + sigma
            sd["m_head.weight"] = torch.cat([0.5 * w[:, :3], 0.5 * w[:, :3], w[:, 3:]], 1)
            self.net.load_state_dict(sd)

    def forward(self, recon, render):
        return denoise(self.net, torch.cat([recon, render], 1), torch.exp(self.log_sigma)).clamp(0, 1)


def load(p):
    return torch.from_numpy(np.asarray(Image.open(p).convert("RGB"), np.float32) / 255).permute(2, 0, 1)


def samples(d):
    d = Path(d)
    gt = Path((d / "gt").read_text().strip()) if (d / "gt").is_file() else None
    return [(load(p), load(d / "train_renders" / p.name), load(gt / p.name)) for p in sorted((d / "tgt").glob("*.png"))]


@torch.no_grad()
def evaluate(model, data):
    model.eval()
    r = {"recon": [], "render": [], "mvnet": []}
    for a, b, g in data:
        a, b, g = a.cuda()[None], b.cuda()[None], g.cuda()[None]
        y = torch.round(model(a, b) * 255) / 255
        for k, x in (("recon", a), ("render", b), ("mvnet", y)):
            r[k].append((psnr(x, g).item(), ssim(x, g).item()))
    model.train()
    return {k: score(*np.mean(v, 0)) for k, v in r.items()}


def cmd_train(args):
    torch.manual_seed(0)
    rng = np.random.default_rng(0)
    train = [s for d in args.train for s in samples(d)]
    val = {Path(d).name: samples(d) for d in args.val}
    model = MVNet(args.init).cuda().train()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    print(f"{len(train)} training views from {len(args.train)} clips; val {list(val)}", flush=True)

    def report(step):
        res = {k: evaluate(model, v) for k, v in val.items()}
        avg = np.mean([r["mvnet"] for r in res.values()])
        print(f"val step {step}: " + ", ".join(f"{k} recon {r['recon']:.4f} render {r['render']:.4f} mvnet {r['mvnet']:.4f}"
                                              for k, r in res.items()) +
              f" | avg mvnet {avg:.4f} render {np.mean([r['render'] for r in res.values()]):.4f}"
              f" sigma {torch.exp(model.log_sigma).item():.2f}", flush=True)
        return avg

    best = report(0)
    torch.save(model.state_dict(), out / "model.pt")
    opt = torch.optim.Adam([{"params": model.net.parameters(), "lr": args.lr}, {"params": [model.log_sigma], "lr": 1e-2}])
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, args.steps)
    t0 = time.time()
    for step in range(1, args.steps + 1):
        batch = [train[i] for i in rng.integers(len(train), size=args.batch)]
        flip = rng.random() < 0.5
        a, b, g = (torch.stack([t[j] for t in batch]).cuda() for j in range(3))
        if flip:
            a, b, g = a.flip(-1), b.flip(-1), g.flip(-1)
        y = model(a, b)
        p = -10 * torch.log10(((y - g) ** 2).mean() + 1e-10)
        loss = -(0.5 * ssim(y, g) + 0.5 * p / 30) if args.loss == "score" else (y - g).abs().mean() + 0.3 * (1 - ssim(y, g))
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
                torch.save(model.state_dict(), out / "model.pt")
    print(f"best val avg {best:.4f}")


@torch.no_grad()
def cmd_apply(args):
    model = MVNet().cuda()
    model.load_state_dict(torch.load(args.ckpt, map_location="cuda"))
    model.eval()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    ps = sorted(Path(args.recon).glob("*.png"))
    for p in ps:
        y = model(load(p).cuda()[None], load(Path(args.render) / p.name).cuda()[None])[0]
        Image.fromarray((y.permute(1, 2, 0).cpu().numpy() * 255 + 0.5).astype(np.uint8)).save(out / p.name)
    print(f"refined {len(ps)} views -> {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["train", "apply"])
    ap.add_argument("--train", nargs="*", default=[])
    ap.add_argument("--val", nargs="*", default=[])
    ap.add_argument("--out", default="runs/mvnet")
    ap.add_argument("--init", default=str(ROOT / "runs" / "unrolled" / "model.pt"))
    ap.add_argument("--steps", type=int, default=3000)
    ap.add_argument("--batch", type=int, default=4)
    ap.add_argument("--lr", type=float, default=5e-5)
    ap.add_argument("--loss", choices=["l1ssim", "score"], default="score")
    ap.add_argument("--eval_every", type=int, default=250)
    ap.add_argument("--ckpt", default="")
    ap.add_argument("--recon", default="")
    ap.add_argument("--render", default="")
    args = ap.parse_args()
    cmd_train(args) if args.cmd == "train" else cmd_apply(args)


if __name__ == "__main__":
    main()
