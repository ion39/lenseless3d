"""Unrolled PnP-HQS with a fine-tuned DRUNet, trained on simulated lensless measurements.

Each of the K stages:  x = CG(A^T A + mu_k I, A^T y + mu_k z)   (exact forward model, few CG steps)
                       z = DRUNet(x, sigma_k)                    (shared weights, init from drunet_color)
mu_k = lam_k * noise^2 / (sigma_k/255)^2, with learnable log lam_k, log sigma_k (init = tuned PnP schedule).
Optional post-processor (--post): a second DRUNet with its own weights, run once on the final output
(init = pretrained drunet_color at sigma 2, i.e. close to identity).
Optional range/null-space projection (--dc), run last on the network output f:
    x = argmin_x ||A x - y||^2 + ||W (x - f)||^2,   W^2 = noise^2 * eps(|freq|)   (CG on the exact operator)
A soft DDNM-style split: frequencies the PSF passes well (small eps) come from the measurement, the rest (the
near-null space, large eps) from the network. eps is learned per radial frequency bin.

Train:  python lgs/unrolled.py train --out runs/unrolled
Apply:  python lgs/unrolled.py apply --ckpt runs/unrolled/model.pt --scene scene_01 --out runs/pnp_u/scene_01
"""

import argparse
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from torch.utils.checkpoint import checkpoint

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import DATA, fm, H_IMG, W_IMG  # noqa: E402
from pnp import A, At, cg  # noqa: E402
from drunet import load_drunet, denoise  # noqa: E402
from bench2d import simulate  # noqa: E402
from metrics import psnr, ssim, score  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


class Unrolled(nn.Module):
    def __init__(self, K=8, sigma_hi=49.0, sigma_lo=5.0, lam=0.23, cg_iters=10, post=False, dc=False, dc_bins=16, dc_iters=20):
        super().__init__()
        self.net = load_drunet()
        self.net.requires_grad_(True).train()
        self.log_sigma = nn.Parameter(torch.log(torch.tensor(np.geomspace(sigma_hi, sigma_lo, K), dtype=torch.float32)))
        self.log_lam = nn.Parameter(torch.full((K,), float(np.log(lam))))
        self.cg_iters = cg_iters
        self.post = None
        if post:
            self.post = load_drunet()
            self.post.requires_grad_(True).train()
            self.log_sigma_post = nn.Parameter(torch.tensor(float(np.log(2.0))))
        self.dc = dc
        if dc:
            self.dc_iters = dc_iters
            self.dc_log_eps = nn.Parameter(torch.zeros(dc_bins))
            fy, fx = torch.fft.fftfreq(H_IMG), torch.fft.fftfreq(W_IMG)
            r = torch.sqrt(fy[:, None] ** 2 + fx[None] ** 2) / np.sqrt(0.5)  # 0 (DC) .. 1 (corner)
            self.register_buffer("dc_bin", (r.sqrt() * dc_bins).long().clamp(max=dc_bins - 1), persistent=False)

    @classmethod
    def from_checkpoint(cls, path, K=8):
        sd = torch.load(path, map_location="cuda")
        model = cls(K=K, post=any(k.startswith("post.") for k in sd), dc="dc_log_eps" in sd).cuda()
        model.load_state_dict(sd)
        return model

    def forward(self, y, H, z0=None, start=0):
        return self.project(y, H, self.postprocess(self.main(y, H, z0, start)))

    def project(self, y, H, f):
        """Soft range/null-space split of f against the measurement (identity if --dc is off)."""
        if not self.dc:
            return f

        def proj(f, log_eps):
            noise = torch.sqrt((y.float() ** 2).mean() / 10 ** 2.5).detach()
            eps = noise ** 2 * torch.exp(log_eps)[self.dc_bin]
            reg = lambda v: torch.real(torch.fft.ifft2(eps * torch.fft.fft2(v)))
            return cg(lambda v: At(A(v, H), H) + reg(v), At(y, H) + reg(f), f, self.dc_iters)

        if self.training:
            return checkpoint(proj, f, self.dc_log_eps, use_reentrant=False).clamp(0, 1)
        return proj(f, self.dc_log_eps).clamp(0, 1)

    def postprocess(self, z):
        if self.post is None:
            return z
        s = torch.exp(self.log_sigma_post)
        if self.training:
            return checkpoint(lambda v: denoise(self.post, v[None], s)[0], z, use_reentrant=False).clamp(0, 1)
        return denoise(self.post, z[None], s)[0].clamp(0, 1)

    def main(self, y, H, z0=None, start=0):
        """y: (3, 1280, 1408). Returns (3, 360, 640). z0: optional warm start, skipping stages < start."""
        noise = torch.sqrt((y.float() ** 2).mean() / 10 ** 2.5).detach()
        Aty = At(y, H)
        z = z0 if z0 is not None else torch.full((3, H_IMG, W_IMG), 0.5, device=y.device)
        x = z

        def stage(x, z, log_s, log_l):
            s = torch.exp(log_s)
            mu = torch.exp(log_l) * noise ** 2 / (s / 255.0) ** 2
            x = cg(lambda v: At(A(v, H), H) + mu * v, Aty + mu * z, x, self.cg_iters)
            return x, denoise(self.net, x.clamp(0, 1)[None], s)[0]

        for k in range(start, len(self.log_sigma)):
            if self.training:
                x, z = checkpoint(stage, x, z, self.log_sigma[k], self.log_lam[k], use_reentrant=False)
            else:
                x, z = stage(x, z, self.log_sigma[k], self.log_lam[k])
        return z.clamp(0, 1)


# denoise() takes sigma on the 0-255 scale as a float; allow a tensor too
def _denoise_tensor_sigma(net, img, sigma):
    B, C, Hh, Ww = img.shape
    ph, pw = (-Hh) % 8, (-Ww) % 8
    x = F.pad(img, (0, pw, 0, ph), mode="replicate")
    smap = (sigma / 255.0).reshape(1, 1, 1, 1).expand(B, 1, x.shape[2], x.shape[3]).to(img.dtype)
    return net(torch.cat([x, smap], 1))[..., :Hh, :Ww]


denoise = _denoise_tensor_sigma  # noqa: F811


class Crops:
    """Random 360x640 crops from a folder of large images, downscaled to look like a full scene."""

    def __init__(self, folders, rng):
        # paths only; images are decoded per sample so large datasets do not have to fit in RAM
        self.paths = [p for folder in folders for p in sorted(Path(folder).rglob("*"))
                      if p.suffix.lower() in (".png", ".jpg", ".jpeg")]
        self.rng = rng

    def sample(self):
        while True:
            im = np.asarray(Image.open(self.paths[self.rng.integers(len(self.paths))]).convert("RGB"))
            if im.shape[0] >= H_IMG and im.shape[1] >= W_IMG:
                break
        h, w = im.shape[:2]
        s = self.rng.uniform(max(H_IMG / h, W_IMG / w), min(1.0, max(H_IMG / h, W_IMG / w) * 2.2))
        ch, cw = int(np.ceil(H_IMG / s)), int(np.ceil(W_IMG / s))
        t, l = self.rng.integers(h - ch + 1), self.rng.integers(w - cw + 1)
        crop = Image.fromarray(im[t:t + ch, l:l + cw]).resize((W_IMG, H_IMG), Image.BICUBIC)
        x = np.asarray(crop, np.float32) / 255
        if self.rng.random() < 0.5:
            x = x[:, ::-1]
        return torch.from_numpy(x.copy())


def val_set(n_per_scene=10):
    """Synthetic-scene train views (measurement + GT) — never used for training."""
    out = []
    for s in ("playroom", "drjohnson"):
        d = ROOT / "synth_gs" / s
        ms = sorted((d / "measurements").glob("*.npy"))
        for m in ms[::max(1, len(ms) // n_per_scene)][:n_per_scene]:
            y = fm.load_measurement(m).cuda().permute(2, 0, 1)
            g = torch.from_numpy(np.asarray(Image.open(d / "gt" / f"{m.stem}.png"), np.float32) / 255).cuda().permute(2, 0, 1)
            out.append((y, g))
    return out


@torch.no_grad()
def evaluate(model, H, vs):
    model.eval()
    r = []
    for y, g in vs:
        rec = model(y, H)[None]
        r.append((psnr(rec, g[None]).item(), ssim(rec, g[None]).item()))
    model.train()
    p, s = np.mean(r, 0)
    return p, s, score(p, s)


def cmd_train(args):
    torch.manual_seed(0)
    rng = np.random.default_rng(0)
    H = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
    sd = torch.load(args.resume, map_location="cuda") if args.resume else {}
    post = args.post or any(k.startswith("post.") for k in sd)
    model = Unrolled(K=args.K, post=post, dc=args.dc).cuda()
    if args.resume:
        missing, _ = model.load_state_dict(sd, strict=False)
        assert all(k.startswith("post.") or k in ("log_sigma_post", "dc_log_eps") for k in missing), missing
        if "dc_log_eps" in missing:
            # start close to identity: 20x the weight of the last unrolled data step
            with torch.no_grad():
                model.dc_log_eps.fill_(float(model.log_lam[-1] - 2 * (model.log_sigma[-1] - np.log(255.0)) + np.log(20.0)))
    data = Crops(args.data, rng)
    print(f"{len(data.paths)} training images from {args.data}", flush=True)
    gen = torch.Generator(device="cuda").manual_seed(0)
    vs = val_set()
    print("val before: PSNR %.2f SSIM %.4f score %.4f" % evaluate(model, H, vs), flush=True)
    groups = [] if args.freeze_main or args.dc_only else [{"params": model.net.parameters(), "lr": args.lr},
                                          {"params": [model.log_sigma, model.log_lam], "lr": 1e-2}]
    if post and not args.dc_only:
        groups += [{"params": model.post.parameters(), "lr": args.lr}, {"params": [model.log_sigma_post], "lr": 1e-2}]
    if args.dc:
        groups += [{"params": [model.dc_log_eps], "lr": args.dc_lr}]
    opt = torch.optim.Adam(groups)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, args.steps)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    best = -1
    t0 = time.time()
    for step in range(1, args.steps + 1):
        loss = 0
        for _ in range(args.batch):
            x = data.sample().cuda()
            y = simulate(x, H, gen)
            if args.dc_only:
                with torch.no_grad():
                    z = model.postprocess(model.main(y, H))
                rec = model.project(y, H, z)
            elif args.freeze_main:
                with torch.no_grad():
                    z = model.main(y, H)
                rec = model.project(y, H, model.postprocess(z))
            else:
                rec = model(y, H)
            g = x.permute(2, 0, 1)
            if args.loss == "score":
                # the competition metric itself: maximise 0.5*SSIM + 0.5*PSNR/30
                p = -10 * torch.log10(((rec - g) ** 2).mean() + 1e-10)
                loss = loss - (0.5 * ssim(rec[None], g[None]) + 0.5 * p / 30)
            else:
                loss = loss + (rec - g).abs().mean() + args.ssim_w * (1 - ssim(rec[None], g[None]))
        (loss / args.batch).backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        opt.zero_grad(set_to_none=True)
        sched.step()
        if step % 100 == 0:
            print(f"step {step} loss {loss.item() / args.batch:.4f} {time.time() - t0:.0f}s", flush=True)
        if step % args.eval_every == 0 or step == args.steps:
            p, s, sc = evaluate(model, H, vs)
            print(f"val step {step}: PSNR {p:.2f} SSIM {s:.4f} score {sc:.4f} | sigma {torch.exp(model.log_sigma).detach().cpu().numpy().round(1)} lam {torch.exp(model.log_lam).detach().cpu().numpy().round(3)}"
                  + (f" post_sigma {torch.exp(model.log_sigma_post).item():.2f}" if post else "")
                  + (f" dc_eps {torch.exp(model.dc_log_eps).detach().cpu().numpy().round(1)}" if args.dc else ""), flush=True)
            if sc > best:
                best = sc
                torch.save(model.state_dict(), out / "model.pt")
    print(f"best val score {best:.4f}")


@torch.no_grad()
def cmd_apply(args):
    H = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
    model = Unrolled.from_checkpoint(args.ckpt, K=args.K)
    model.eval()
    sdir = Path(args.scene) if Path(args.scene).is_dir() else DATA / "scenes" / args.scene
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    paths = sorted((sdir / "measurements").glob("*.npy"))
    for p in paths:
        y = fm.load_measurement(p).cuda().permute(2, 0, 1)
        z0 = None
        if args.init_dir:
            z0 = torch.from_numpy(np.asarray(Image.open(Path(args.init_dir) / f"{p.stem}.png"), np.float32) / 255).cuda().permute(2, 0, 1)
        x = model(y, H, z0, args.start)
        Image.fromarray((x.permute(1, 2, 0).cpu().numpy() * 255 + 0.5).astype(np.uint8)).save(out / f"{p.stem}.png")
    print(f"wrote {len(paths)} images to {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["train", "apply"])
    ap.add_argument("--out", required=True)
    ap.add_argument("--K", type=int, default=8)
    ap.add_argument("--steps", type=int, default=4000)
    ap.add_argument("--batch", type=int, default=2)
    ap.add_argument("--lr", type=float, default=5e-5)
    ap.add_argument("--ssim_w", type=float, default=0.3)
    ap.add_argument("--loss", choices=["l1ssim", "score"], default="l1ssim",
                    help="l1ssim: L1 + ssim_w*(1-SSIM); score: -(0.5*SSIM + 0.5*PSNR/30)")
    ap.add_argument("--data", nargs="+", default=[str(ROOT / "ext" / "DIV2K_valid_HR")],
                    help="train: image folders (png/jpg, searched recursively)")
    ap.add_argument("--eval_every", type=int, default=500)
    ap.add_argument("--ckpt", default="")
    ap.add_argument("--resume", default="", help="train: start from this checkpoint")
    ap.add_argument("--post", action="store_true", help="train: add a separate DRUNet post-processor")
    ap.add_argument("--freeze_main", action="store_true", help="train: only train the post-processor")
    ap.add_argument("--dc", action="store_true", help="train: add the range/null-space projection as the last step")
    ap.add_argument("--dc_only", action="store_true", help="train: only train the projection weights")
    ap.add_argument("--dc_lr", type=float, default=5e-2)
    ap.add_argument("--scene", default="")
    ap.add_argument("--init_dir", default="", help="apply: warm-start from these images (e.g. 3DGS train renders)")
    ap.add_argument("--start", type=int, default=0, help="apply: first stage to run when warm-starting")
    args = ap.parse_args()
    cmd_train(args) if args.cmd == "train" else cmd_apply(args)


if __name__ == "__main__":
    main()
