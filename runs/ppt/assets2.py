"""Extra figures for the in-depth deck. Run from the project root."""
import json
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image

sys.path.insert(0, "lgs")
from unrolled import Unrolled, denoise  # noqa: E402
from train import DATA, fm, read_images, read_cameras, read_points, init_params, render  # noqa: E402
from pnp import A, At, cg  # noqa: E402
from metrics import psnr, ssim, score  # noqa: E402

O = Path("runs/ppt/img2"); O.mkdir(exist_ok=True)
dev = "cuda"
H = fm.build_operator(np.load(DATA / "psf.npy"), dev)
OUT = {}


def save(x, p):  # (3,h,w) in [0,1]
    Image.fromarray((x.clamp(0, 1).permute(1, 2, 0).cpu().numpy() * 255 + .5).astype(np.uint8)).save(O / p)


def load(p):
    return torch.from_numpy(np.asarray(Image.open(p), np.float32)[..., :3] / 255).to(dev).permute(2, 0, 1)


def q(x):
    return torch.round(x.clamp(0, 1) * 255) / 255


def met(x, g):
    x = q(x)
    p, s = psnr(x[None], g[None]).item(), ssim(x[None], g[None]).item()
    return [round(p, 2), round(s, 4), round(score(p, s), 4)]


# ---------------------------------------------------------------- 1. forward model, step by step (synthetic playroom view 0049)
d = Path("synth_gs/playroom")
g = load(d / "gt/0049.png")
y = fm.load_measurement(d / "measurements/0049.npy").to(dev).permute(2, 0, 1)
canvas, _ = fm._pad(g.permute(1, 2, 0)[None])
save(canvas[0].permute(2, 0, 1), "fwd_1_pad.png")
clean = fm.forward(g.permute(1, 2, 0)[None], H)[0].permute(2, 0, 1)
save(clean / clean.max(), "fwd_2_blur.png")
gen = torch.Generator(device=dev).manual_seed(0)
sn = torch.sqrt((clean ** 2).mean() / 10 ** 2.5)
noisy = clean + torch.randn(clean.shape, generator=gen, device=dev) * sn
save(noisy.clamp(0, 1) / clean.max(), "fwd_3_noisy.png")
save(g, "fwd_0_x.png")
save(y / y.max(), "fwd_4_y.png")
OUT["noise_std"] = float(sn)

# ---------------------------------------------------------------- 2. PSF spectrum and radial profile; Wiener vs ours
psf = torch.real(torch.fft.ifft2(H))
spec = torch.fft.fftshift(H.abs())
lg = torch.log10(spec / spec.max() + 1e-6)
lg = ((lg + 4) / 4).clamp(0, 1)  # show 4 decades
Image.fromarray((lg.cpu().numpy() * 255).astype(np.uint8)).resize((704, 640)).save(O / "psf_spectrum.png")
ps = torch.fft.fftshift(psf); c0, c1 = ps.shape[0] // 2, ps.shape[1] // 2
crop = ps[c0 - 200:c0 + 200, c1 - 300:c1 + 300]
crop = (crop / crop.max()).clamp(0, 1) ** 0.5
Image.fromarray((crop.cpu().numpy() * 255).astype(np.uint8)).save(O / "psf_zoom.png")
fy = torch.fft.fftfreq(H.shape[0], device=dev); fx = torch.fft.fftfreq(H.shape[1], device=dev)
r = torch.sqrt(fy[:, None] ** 2 + fx[None] ** 2) / np.sqrt(0.5)
nb = 16
b = (r.sqrt() * nb).long().clamp(max=nb - 1)
mag = H.abs() / H.abs().max()
OUT["H_bins"] = [float(mag[b == i].mean()) for i in range(nb)]
# radial profile over fine bins, as fraction of max frequency (for a chart)
rb = (r * 40).long().clamp(max=39)
OUT["H_radial"] = [float(mag[rb == i].mean()) for i in range(40)]
OUT["noise_floor"] = float(sn / (clean.abs().mean() + 1e-9))
w = fm.wiener(y.permute(1, 2, 0)[None], H)[0].permute(2, 0, 1)
save(w, "synth_wiener.png")
OUT["synth_wiener"] = met(w, g)
w_best = None
for K in (1e-4, 1e-3, 1e-2, 3e-2, 1e-1):
    wk = fm.wiener(y.permute(1, 2, 0)[None], H, K)[0].permute(2, 0, 1)
    m_ = met(wk, g)
    if w_best is None or m_[2] > w_best[1][2]:
        w_best = (K, m_, wk)
save(w_best[2], "synth_wiener_best.png")
OUT["synth_wiener_best"] = [w_best[0]] + w_best[1]
y1 = fm.load_measurement(DATA / "scenes/scene_01/measurements/0049.npy").to(dev).permute(2, 0, 1)
save(fm.wiener(y1.permute(1, 2, 0)[None], H, w_best[0])[0].permute(2, 0, 1), "s01_wiener.png")

# ---------------------------------------------------------------- 3. inside the unrolled reconstructor: z_k after every stage (playroom)
m = Unrolled.from_checkpoint("runs/pj_dc_only/model.pt").eval()
stages = []
with torch.no_grad():
    noise = torch.sqrt((y.float() ** 2).mean() / 10 ** 2.5)
    Aty = At(y, H)
    z = torch.full_like(g, 0.5); x = z
    for k in range(len(m.log_sigma)):
        s_ = torch.exp(m.log_sigma[k]); mu = torch.exp(m.log_lam[k]) * noise ** 2 / (s_ / 255.0) ** 2
        x = cg(lambda v: At(A(v, H), H) + mu * v, Aty + mu * z, x, m.cg_iters)
        save(x, f"stage{k + 1}_x.png")
        z = denoise(m.net, x.clamp(0, 1)[None], s_)[0]
        save(z, f"stage{k + 1}_z.png")
        stages.append({"k": k + 1, "x": met(x, g), "z": met(z, g)})
    zp = m.postprocess(z.clamp(0, 1)); save(zp, "stage_post.png")
    zd = m.project(y, H, zp); save(zd, "stage_proj.png")
    diff = (zd - zp).abs().mean(0, keepdim=True).repeat(3, 1, 1)
    save(diff / diff.max(), "proj_diff.png")
OUT["stages"] = stages
OUT["post"] = met(zp, g); OUT["proj"] = met(zd, g)
OUT["sigma"] = {}; OUT["lam"] = {}
for name, ck in (("u900", "runs/u900_score/model.pt"), ("indoor_final", "runs/pj_dc_only/model.pt")):
    sd = torch.load(ck, map_location="cpu")
    OUT["sigma"][name] = [round(float(v), 1) for v in torch.exp(sd["log_sigma"])]
    OUT["lam"][name] = [round(float(v), 3) for v in torch.exp(sd["log_lam"])]
OUT["sigma"]["init"] = [round(float(v), 1) for v in np.geomspace(49, 5, 8)]
sd = torch.load("runs/pj_dc_only/model.pt", map_location="cpu")
OUT["eps"] = [float(v) for v in torch.exp(sd["dc_log_eps"])]
OUT["post_sigma"] = float(torch.exp(sd["log_sigma_post"]))

# ---------------------------------------------------------------- 4. 3DGS: start vs fitted at the same view, and measurement check
for sc in ("scene_02", "scene_01"):
    sdir = DATA / "scenes" / sc
    K = torch.as_tensor(read_cameras(sdir / "sparse/0"), device=dev)
    V = torch.as_tensor(read_images(sdir / "sparse/0")["0049"], device=dev)
    xyz, rgb = read_points(sdir / "sparse/0")
    with torch.no_grad():
        p0 = init_params(xyz, rgb, 1, dev, 0.1, 0.5)
        img0, _, _ = render(p0, V, K, 1)
        save(img0.permute(2, 0, 1), f"{sc}_gs_init.png")
        p1 = {k: v.to(dev).float() for k, v in torch.load(f"runs/ppt/{sc}/gaussians.pt").items()}
        img1, _, _ = render(p1, V, K, 1)
        save(img1.permute(2, 0, 1), f"{sc}_gs_final.png")
        ym = fm.load_measurement(sdir / "measurements/0049.npy").to(dev).permute(2, 0, 1)
        sim = A(img1.permute(2, 0, 1).clamp(0, 1), H).clamp(0, 1)
        sc_ = ym.max()
        save(sim / sc_, f"{sc}_gs_sim_meas.png"); save(ym / sc_, f"{sc}_gs_real_meas.png")
        e = (sim - ym).abs().mean(0, keepdim=True)
        save((e / e.max()).repeat(3, 1, 1), f"{sc}_gs_meas_err.png")
    OUT[f"{sc}_N_init"] = int(len(xyz))

# ---------------------------------------------------------------- 5. ensemble: 4 fits, disagreement, average, final (scene_01 test 0048)
E = Path("runs/ens4_pf_rooms_u900_obj_dn5")
fits = [load(E / v / "scene_01/renders/0048.png") for v in ("s0", "s1", "s2", "ls5")]
for i, f in enumerate(fits):
    save(f, f"ens_fit{i + 1}.png")
st = torch.stack(fits)
avg = st.mean(0); save(avg, "ens_avg.png")
sd_ = st.std(0).mean(0, keepdim=True)
heat = (sd_ / sd_.quantile(0.995)).clamp(0, 1)[0].cpu().numpy()
import matplotlib.cm as cm
Image.fromarray((cm.magma(heat)[..., :3] * 255).astype(np.uint8)).save(O / "ens_std.png")
save(load("renders_ens4_pj_dc_only_rooms_u900_obj_dn5/scene_01/0048.png"), "ens_final.png")
OUT["ens_pairwise_psnr"] = round(float(np.mean([psnr(q(fits[i])[None], q(fits[j])[None]).item() for i in range(4) for j in range(i + 1, 4)])), 2)

json.dump(OUT, open(O / "info.json", "w"), indent=1)
print(json.dumps({k: v for k, v in OUT.items() if k not in ("H_radial",)}, indent=0)[:3000])
