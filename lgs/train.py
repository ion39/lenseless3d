"""Fit 3D Gaussians directly to raw lensless measurements.

    render(view) -> pad -> PSF conv (forward_model.forward) -> compare with raw measurement

Loss accounts for the clamp at 0 in the simulator: where the measurement is 0 the true
pre-clamp value was <= 0, so only predictions above 0 are penalised.

    python lgs/train.py --scene scene_01 --out runs/scene_01 [--val 4]
"""

import argparse
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from gsplat import rasterization
from gsplat.strategy import MCMCStrategy
from metrics import psnr, score, ssim

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "lensless3d_data"
sys.path.insert(0, str(DATA))
import forward_model as fm  # noqa: E402

H_IMG, W_IMG = fm.SCENE_HW


# ---------------------------------------------------------------- COLMAP text io
def qvec2rotmat(q):
    w, x, y, z = q
    return np.array([
        [1 - 2 * y * y - 2 * z * z, 2 * x * y - 2 * w * z, 2 * x * z + 2 * w * y],
        [2 * x * y + 2 * w * z, 1 - 2 * x * x - 2 * z * z, 2 * y * z - 2 * w * x],
        [2 * x * z - 2 * w * y, 2 * y * z + 2 * w * x, 1 - 2 * x * x - 2 * y * y]])


def read_cameras(model_dir):
    line = [l for l in open(model_dir / "cameras.txt") if l.strip() and l[0] != "#"][0].split()
    fx, fy, cx, cy = map(float, line[4:8])
    return np.array([[fx, 0, cx], [0, fy, cy], [0, 0, 1]], np.float32)


def read_images(model_dir):
    """name -> 4x4 world-to-camera."""
    out = {}
    for l in open(model_dir / "images.txt"):
        p = l.split()
        if len(p) < 10 or l[0] == "#" or not p[9].endswith(".png"):
            continue
        M = np.eye(4, dtype=np.float32)
        M[:3, :3] = qvec2rotmat(np.array(p[1:5], float))
        M[:3, 3] = np.array(p[5:8], float)
        out[p[9][:-4]] = M
    return dict(sorted(out.items()))


def read_points(model_dir):
    P = np.loadtxt(model_dir / "points3D.txt", usecols=(1, 2, 3, 4, 5, 6), dtype=np.float32)
    return P[:, :3], P[:, 3:] / 255.0


# ---------------------------------------------------------------- model
def knn_scale(xyz, k=4):
    d = []
    for chunk in torch.split(xyz, 8192):
        d.append(torch.cdist(chunk, xyz).topk(k, largest=False).values[:, 1:].mean(1))
    return torch.cat(d).clamp_min(1e-7)


def init_params(xyz, rgb, sh_degree, device, init_opacity=0.5, scale_mult=1.0):
    xyz = torch.as_tensor(xyz, device=device)
    rgb = torch.as_tensor(rgb, device=device)
    N = len(xyz)
    sh0 = ((rgb - 0.5) / 0.28209479177387814)[:, None]
    shN = torch.zeros(N, (sh_degree + 1) ** 2 - 1, 3, device=device)
    return torch.nn.ParameterDict({
        "means": torch.nn.Parameter(xyz),
        "scales": torch.nn.Parameter(torch.log(knn_scale(xyz) * scale_mult)[:, None].repeat(1, 3)),
        "quats": torch.nn.Parameter(torch.tensor([1.0, 0, 0, 0], device=device).repeat(N, 1)),
        "opacities": torch.nn.Parameter(torch.logit(torch.full((N,), init_opacity, device=device))),
        "sh0": torch.nn.Parameter(sh0),
        "shN": torch.nn.Parameter(shN),
    })


def render(params, viewmat, K, sh_degree):
    colors = torch.cat([params["sh0"], params["shN"]], 1)
    img, alpha, info = rasterization(
        params["means"], params["quats"], torch.exp(params["scales"]), torch.sigmoid(params["opacities"]),
        colors, viewmat[None], K[None], W_IMG, H_IMG, sh_degree=sh_degree, packed=False,
        rasterize_mode="antialiased")
    return img[0], alpha[0], info


def meas_loss(pred, meas):
    """pred/meas: (1280, 1408, 3). Clamp-aware squared error, mean over canvas."""
    zero = meas <= 0
    err = torch.where(zero, F.relu(pred), pred - meas)
    return (err ** 2).mean()


def tv(img):
    return (img[1:] - img[:-1]).abs().mean() + (img[:, 1:] - img[:, :-1]).abs().mean()


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scene", required=True, help="scene_XX or a path to a scene folder")
    ap.add_argument("--out", required=True)
    ap.add_argument("--iters", type=int, default=20000)
    ap.add_argument("--val", type=int, default=0, help="hold out this many train views for measurement-domain validation")
    ap.add_argument("--sh_degree", type=int, default=1)
    ap.add_argument("--cap_max", type=int, default=400_000)
    ap.add_argument("--tv", type=float, default=0.0)
    ap.add_argument("--loss_scale", type=float, default=1e3)
    ap.add_argument("--opacity_reg", type=float, default=0.01)
    ap.add_argument("--scale_reg", type=float, default=0.01)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--lr_geo", type=float, default=1.0, help="multiplier on means/scales/quats lr")
    ap.add_argument("--lr_col", type=float, default=1.0, help="multiplier on colour/opacity lr")
    ap.add_argument("--init_opacity", type=float, default=0.5)
    ap.add_argument("--scale_mult", type=float, default=1.0)
    ap.add_argument("--no_densify", action="store_true")
    ap.add_argument("--img_dir", default="", help="per-view pseudo-target PNGs (e.g. PnP reconstructions)")
    ap.add_argument("--img_w", type=float, default=1.0)
    ap.add_argument("--save_train_renders", action="store_true")
    ap.add_argument("--img_w_end", type=float, default=None, help="linearly anneal img_w to this by the last iteration")
    ap.add_argument("--ssim_w", type=float, default=0.2)
    args = ap.parse_args()
    torch.manual_seed(args.seed)
    dev = "cuda"
    out = Path(args.out)
    (out / "renders").mkdir(parents=True, exist_ok=True)
    (out / "snap").mkdir(exist_ok=True)
    json.dump(vars(args), open(out / "args.json", "w"), indent=1)

    sdir = Path(args.scene) if Path(args.scene).is_dir() else DATA / "scenes" / args.scene
    K = torch.as_tensor(read_cameras(sdir / "sparse/0"), device=dev)
    K_test = torch.as_tensor(read_cameras(sdir / "test_cameras"), device=dev)
    train_poses = read_images(sdir / "sparse/0")
    test_poses = read_images(sdir / "test_cameras")
    names = list(train_poses)
    val_names = [names[i] for i in np.linspace(3, len(names) - 4, args.val).round().astype(int)] if args.val else []
    fit_names = [n for n in names if n not in val_names]
    print(f"{args.scene}: fit {len(fit_names)} views, val {val_names}")

    Hop = fm.build_operator(np.load(DATA / "psf.npy"), dev)
    meas = {n: fm.load_measurement(sdir / "measurements" / f"{n}.npy").to(dev).half() for n in names}
    targets = {}
    if args.img_dir:
        targets = {n: torch.from_numpy(np.asarray(Image.open(Path(args.img_dir) / f"{n}.png"), np.float32) / 255).to(dev)
                   for n in fit_names}
    vm = {n: torch.as_tensor(M, device=dev) for n, M in train_poses.items()}

    cam_centres = torch.stack([-M[:3, :3].T @ M[:3, 3] for M in vm.values()])
    scene_scale = (cam_centres - cam_centres.mean(0)).norm(dim=1).max().item() * 1.1
    xyz, rgb = read_points(sdir / "sparse/0")
    pts_extent = float(np.percentile(np.linalg.norm(xyz - xyz.mean(0), axis=1), 90))
    lr_scale = max(scene_scale, pts_extent * 0.1)
    print(f"cam extent {scene_scale:.3f}, points extent {pts_extent:.3f}, lr scale {lr_scale:.3f}")

    params = init_params(xyz, rgb, args.sh_degree, dev, args.init_opacity, args.scale_mult)
    g, c = args.lr_geo, args.lr_col
    lrs = {"means": 1.6e-4 * lr_scale * g, "scales": 5e-3 * g, "quats": 1e-3 * g,
           "opacities": 5e-2 * c, "sh0": 2.5e-3 * c, "shN": 2.5e-3 / 20 * c}
    optimizers = {k: torch.optim.Adam([params[k]], lr=lr, eps=1e-15) for k, lr in lrs.items()}
    sched = torch.optim.lr_scheduler.ExponentialLR(optimizers["means"], gamma=0.01 ** (1.0 / args.iters))
    strategy = MCMCStrategy(cap_max=args.cap_max, refine_stop_iter=int(args.iters * 0.75), verbose=False)
    state = strategy.initialize_state()

    def predict(name, Kmat, poses):
        img, alpha, info = render(params, poses[name], Kmat, args.sh_degree)
        return img, info

    t0 = time.time()
    for step in range(args.iters):
        name = fit_names[np.random.randint(len(fit_names))]
        img, info = predict(name, K, vm)
        pred = fm.forward(img[None], Hop)[0]
        loss_m = meas_loss(pred, meas[name].float())
        loss = args.loss_scale * loss_m
        if targets:
            tgt = targets[name]
            l1 = (img - tgt).abs().mean()
            dssim = 1 - ssim(img.permute(2, 0, 1)[None], tgt.permute(2, 0, 1)[None])
            w_img = args.img_w if args.img_w_end is None else args.img_w + (args.img_w_end - args.img_w) * step / args.iters
            loss = loss + w_img * ((1 - args.ssim_w) * l1 + args.ssim_w * dssim)
        if args.tv:
            loss = loss + args.tv * tv(img)
        loss = loss + args.opacity_reg * torch.sigmoid(params["opacities"]).mean()
        loss = loss + args.scale_reg * torch.exp(params["scales"]).mean() / lr_scale
        loss.backward()
        for opt in optimizers.values():
            opt.step()
            opt.zero_grad(set_to_none=True)
        sched.step()
        if not args.no_densify:
            strategy.step_post_backward(params, optimizers, state, step, info, lr=sched.get_last_lr()[0])
        if step % 1000 == 0 or step == args.iters - 1:
            print(f"step {step:6d} meas_mse {loss_m.item():.3e} N {len(params['means'])} {time.time() - t0:.0f}s", flush=True)
        if step % 5000 == 0 or step == args.iters - 1:
            with torch.no_grad():
                Image.fromarray((img.clamp(0, 1).cpu().numpy() * 255 + 0.5).astype(np.uint8)).save(out / "snap" / f"{step:06d}_{name}.png")

    # ---- evaluation
    res = {"scene": args.scene, "N": len(params["means"])}
    with torch.no_grad():
        for split, ns in (("fit", fit_names), ("val", val_names)):
            mses, sig = [], []
            for n in ns:
                img, _ = predict(n, K, vm)
                pred = fm.forward(img.clamp(0, 1)[None], Hop)[0]
                y = meas[n].float()
                mses.append(meas_loss(pred, y).item())
                # noise variance implied by 25 dB SNR w.r.t. the clean measurement (estimate from pred)
                sig.append((pred ** 2).mean().item() / 10 ** 2.5)
            if ns:
                res[f"{split}_mse"] = float(np.mean(mses))
                res[f"{split}_mse_over_noise"] = float(np.mean(np.array(mses) / np.array(sig)))
        gt_scores = []
        for n in test_poses:
            img, _ = predict(n, K_test, {k: torch.as_tensor(v, device=dev) for k, v in test_poses.items()})
            img8 = (img.clamp(0, 1).cpu().numpy() * 255 + 0.5).astype(np.uint8)
            Image.fromarray(img8).save(out / "renders" / f"{n}.png")
            if (sdir / "gt").is_dir():
                a = torch.from_numpy(img8).float().permute(2, 0, 1)[None] / 255
                b = torch.from_numpy(np.asarray(Image.open(sdir / "gt" / f"{n}.png"))).float().permute(2, 0, 1)[None] / 255
                gt_scores.append((psnr(a, b).item(), ssim(a, b).item()))
        if args.save_train_renders:
            (out / "train_renders").mkdir(exist_ok=True)
            for n in names:
                img, _ = predict(n, K, vm)
                Image.fromarray((img.clamp(0, 1).cpu().numpy() * 255 + 0.5).astype(np.uint8)).save(out / "train_renders" / f"{n}.png")
        if gt_scores:
            p, s = np.mean(gt_scores, 0)
            res.update(test_psnr=float(p), test_ssim=float(s), test_score=float(score(p, s)))
    print(json.dumps(res))
    json.dump(res, open(out / "result.json", "w"), indent=1)
    torch.save({k: v.detach().half() for k, v in params.items()}, out / "gaussians.pt")


if __name__ == "__main__":
    main()
