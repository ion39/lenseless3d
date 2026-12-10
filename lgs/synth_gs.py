"""Synthetic validation scene with a competition-like dense trajectory.

1. Fit an ordinary RGB 3DGS to a sharp COLMAP dataset (e.g. tandt playroom).
2. Render 60 frames along a smooth lateral sweep (with a slight turn toward the scene centre),
   matching the competition's room-scene trajectory statistics.
3. Simulate lensless measurements of those frames and write a competition-format scene,
   with ground truth in gt/.

    python lgs/synth_gs.py ext/tandt/db/playroom synth_gs/playroom
"""

import argparse
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from gsplat.strategy import DefaultStrategy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import DATA, fm, H_IMG, W_IMG, init_params, render, qvec2rotmat  # noqa: E402
from make_synth import read_cameras_bin, read_images_bin, read_points_bin  # noqa: E402
from bench2d import simulate  # noqa: E402
from metrics import ssim, psnr  # noqa: E402

SH = 3


def fit_rgb(src, iters, dev):
    cams = read_cameras_bin(src / "sparse/0/cameras.bin")
    ims = read_images_bin(src / "sparse/0/images.bin")
    imgs, vms, Ks = [], [], []
    for name, q, t, cid in ims:
        model, w0, h0, prm = cams[cid]
        fx, fy, cx, cy = (prm[0], prm[0], prm[1], prm[2]) if model == 0 else prm[:4]
        s = 640 / w0
        im = Image.open(src / "images" / name).convert("RGB").resize((round(w0 * s), round(h0 * s)), Image.BICUBIC)
        imgs.append(torch.from_numpy(np.asarray(im, np.float32) / 255).to(dev))
        M = np.eye(4, dtype=np.float32)
        M[:3, :3], M[:3, 3] = qvec2rotmat(q), t
        vms.append(torch.as_tensor(M, device=dev))
        Ks.append(torch.tensor([[fx * s, 0, cx * s], [0, fy * s, cy * s], [0, 0, 1]], device=dev, dtype=torch.float32))
    h, w = imgs[0].shape[:2]
    pts = read_points_bin(src / "sparse/0/points3D.bin")
    C = torch.stack([-v[:3, :3].T @ v[:3, 3] for v in vms])
    scale = (C - C.mean(0)).norm(dim=1).max().item() * 1.1
    params = init_params(pts[:, :3].astype(np.float32), pts[:, 3:].astype(np.float32) / 255, SH, dev, 0.1, 1.0)
    lrs = {"means": 1.6e-4 * scale, "scales": 5e-3, "quats": 1e-3, "opacities": 5e-2, "sh0": 2.5e-3, "shN": 2.5e-3 / 20}
    opts = {k: torch.optim.Adam([params[k]], lr=lr, eps=1e-15) for k, lr in lrs.items()}
    sched = torch.optim.lr_scheduler.ExponentialLR(opts["means"], gamma=0.01 ** (1 / iters))
    strat = DefaultStrategy(scene_scale=scale, refine_stop_iter=iters // 2, reset_every=3000)
    state = strat.initialize_state()
    from gsplat import rasterization
    for step in range(iters):
        i = np.random.randint(len(imgs))
        deg = min(step // 1000, SH)
        out, _, info = rasterization(
            params["means"], params["quats"], torch.exp(params["scales"]), torch.sigmoid(params["opacities"]),
            torch.cat([params["sh0"], params["shN"]], 1), vms[i][None], Ks[i][None], w, h, sh_degree=deg, packed=False)
        img = out[0]
        strat.step_pre_backward(params, opts, state, step, info)
        loss = 0.8 * (img - imgs[i]).abs().mean() + 0.2 * (1 - ssim(img.permute(2, 0, 1)[None], imgs[i].permute(2, 0, 1)[None]))
        loss.backward()
        for o in opts.values():
            o.step()
            o.zero_grad(set_to_none=True)
        sched.step()
        strat.step_post_backward(params, opts, state, step, info, packed=False)
        if step % 5000 == 0:
            print(f"rgb fit {step} loss {loss.item():.4f} N {len(params['means'])} psnr {psnr(img, imgs[i]).item():.2f}", flush=True)
    return params, vms, Ks, pts


def look_at(C, target, up):
    z = target - C
    z = z / np.linalg.norm(z)
    x = np.cross(z, up)
    x = x / np.linalg.norm(x)
    y = np.cross(z, x)
    R = np.stack([x, y, z])  # rows: camera axes in world (OpenCV: x right, y down, z forward)
    M = np.eye(4, dtype=np.float32)
    M[:3, :3], M[:3, 3] = R, -R @ C
    return M


def trajectory(vm0, pts, n=60, sweep_x=0.5, sweep_y=0.15, dolly=0.08, turn=1.0):
    """Lateral sweep around a reference camera, aiming at a point at the median depth."""
    R0, t0 = vm0[:3, :3], vm0[:3, 3]
    C0 = -R0.T @ t0
    depth = np.median((pts[:, :3] @ R0.T + t0)[:, 2])
    target = C0 + R0[2] * depth
    up = -R0[1]
    s = np.linspace(-1, 1, n)
    out = []
    for si in s:
        off = (R0[0] * sweep_x * si + R0[1] * sweep_y * np.sin(np.pi * si) + R0[2] * dolly * np.cos(np.pi * si)) * depth
        C = C0 + off
        tgt = target + off * (1 - turn)  # turn=1: always aim at target; turn=0: pure translation
        out.append(look_at(C, tgt, up))
    return out, depth


def orbit(vm0, pts, n=60, yaw_deg=50.0, pitch_deg=6.0):
    """Arc around a target at the median depth (object-scene style, like competition scenes 01/03/07)."""
    R0, t0 = vm0[:3, :3], vm0[:3, 3]
    C0 = -R0.T @ t0
    depth = np.median((pts[:, :3] @ R0.T + t0)[:, 2])
    target = C0 + R0[2] * depth
    up = -R0[1]
    out = []
    for si in np.linspace(-1, 1, n):
        a = np.radians(yaw_deg / 2) * si
        b = np.radians(pitch_deg) * np.sin(np.pi * si)
        v = C0 - target
        # rotate v about the up axis by a (Rodrigues), then tilt by b about the camera x axis
        k = up / np.linalg.norm(up)
        v = v * np.cos(a) + np.cross(k, v) * np.sin(a) + k * (k @ v) * (1 - np.cos(a))
        kx = R0[0]
        v = v * np.cos(b) + np.cross(kx, v) * np.sin(b) + kx * (kx @ v) * (1 - np.cos(b))
        out.append(look_at(target + v, target, up))
    return out, depth


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--iters", type=int, default=30000)
    ap.add_argument("--ref", type=int, default=-1, help="index of reference camera (default: middle)")
    ap.add_argument("--fx", type=float, default=330.0)
    ap.add_argument("--turn", type=float, default=0.5)
    ap.add_argument("--traj", choices=["sweep", "orbit"], default="sweep")
    ap.add_argument("--sweep_x", type=float, default=0.5, help="sweep: lateral range as a fraction of median depth")
    ap.add_argument("--yaw", type=float, default=50.0, help="orbit: total arc in degrees")
    ap.add_argument("--gs_cache", default="", help="save/load the RGB 3DGS fit here to reuse it across trajectories")
    args = ap.parse_args()
    dev = "cuda"
    src, dst = Path(args.src), Path(args.dst)
    torch.manual_seed(0)
    np.random.seed(0)
    if args.gs_cache and Path(args.gs_cache).exists():
        c = torch.load(args.gs_cache, map_location=dev)
        params = torch.nn.ParameterDict({k: torch.nn.Parameter(v) for k, v in c["params"].items()})
        vms, pts = [v.to(dev) for v in c["vms"]], c["pts"]
    else:
        params, vms, _, pts = fit_rgb(src, args.iters, dev)
        if args.gs_cache:
            torch.save({"params": {k: v.detach() for k, v in params.items()}, "vms": [v.cpu() for v in vms], "pts": pts}, args.gs_cache)
    ref = args.ref if args.ref >= 0 else len(vms) // 2
    if args.traj == "orbit":
        traj, depth = orbit(vms[ref].cpu().numpy(), pts, yaw_deg=args.yaw)
    else:
        traj, depth = trajectory(vms[ref].cpu().numpy(), pts, sweep_x=args.sweep_x, sweep_y=args.sweep_x * 0.3, turn=args.turn)
    K = torch.tensor([[args.fx, 0, W_IMG / 2], [0, args.fx, H_IMG / 2], [0, 0, 1]], device=dev)

    Hop = fm.build_operator(np.load(DATA / "psf.npy"), dev)
    gen = torch.Generator(device=dev).manual_seed(0)
    for d in ("measurements", "sparse/0", "test_cameras", "gt"):
        (dst / d).mkdir(parents=True, exist_ok=True)
    cam = f"1 PINHOLE {W_IMG} {H_IMG} {args.fx:.6f} {args.fx:.6f} {W_IMG / 2:.6f} {H_IMG / 2:.6f}\n"
    for d in ("sparse/0", "test_cameras"):
        (dst / d / "cameras.txt").write_text(cam)
    tr, te = [], []
    with torch.no_grad():
        for i, M in enumerate(traj):
            img, _, _ = render(params, torch.as_tensor(M, device=dev), K, SH)
            x = img.clamp(0, 1)
            x8 = (x.cpu().numpy() * 255 + 0.5).astype(np.uint8)
            stem = f"{i:04d}"
            Image.fromarray(x8).save(dst / "gt" / f"{stem}.png")
            q = rotmat2qvec(M[:3, :3])
            line = f"{i + 1} {' '.join(f'{v:.10f}' for v in q)} {' '.join(f'{v:.10f}' for v in M[:3, 3])} 1 {stem}.png\n\n"
            if i % 8 == 0:
                te.append(line)
                continue
            tr.append(line)
            y = simulate(torch.from_numpy(x8.astype(np.float32) / 255).to(dev), Hop, gen)
            np.save(dst / "measurements" / f"{stem}.npy", y.half().cpu().numpy())
    (dst / "sparse/0/images.txt").write_text("".join(tr))
    (dst / "test_cameras/images.txt").write_text("".join(te))
    (dst / "test_cameras/points3D.txt").write_text("")
    # sparse coloured points: Gaussian centres (opaque ones), subsampled
    with torch.no_grad():
        keep = torch.sigmoid(params["opacities"]) > 0.5
        xyz = params["means"][keep].cpu().numpy()
        rgb = (params["sh0"][keep, 0] * 0.28209479177387814 + 0.5).clamp(0, 1).cpu().numpy() * 255
    sel = np.random.default_rng(0).choice(len(xyz), min(100_000, len(xyz)), replace=False)
    with open(dst / "sparse/0/points3D.txt", "w") as f:
        for j, k in enumerate(sel):
            f.write(f"{j + 1} {xyz[k, 0]} {xyz[k, 1]} {xyz[k, 2]} {int(rgb[k, 0])} {int(rgb[k, 1])} {int(rgb[k, 2])} 0\n")
    print(f"{dst}: {len(tr)} train, {len(te)} test, depth {depth:.2f}, {len(sel)} points")


def rotmat2qvec(R):
    Rxx, Ryx, Rzx, Rxy, Ryy, Rzy, Rxz, Ryz, Rzz = R.flat
    Kq = np.array([
        [Rxx - Ryy - Rzz, 0, 0, 0],
        [Ryx + Rxy, Ryy - Rxx - Rzz, 0, 0],
        [Rzx + Rxz, Rzy + Ryz, Rzz - Rxx - Ryy, 0],
        [Ryz - Rzy, Rzx - Rxz, Rxy - Ryx, Rxx + Ryy + Rzz]]) / 3.0
    vals, vecs = np.linalg.eigh(Kq)
    q = vecs[[3, 0, 1, 2], np.argmax(vals)]
    return -q if q[0] < 0 else q


if __name__ == "__main__":
    main()
