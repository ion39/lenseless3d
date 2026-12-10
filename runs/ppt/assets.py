import sys, json, shutil, numpy as np, torch
from pathlib import Path
from PIL import Image
sys.path.insert(0, "lgs")
from unrolled import Unrolled
from train import DATA, fm, read_images, read_cameras
from pnp import A
from tta import FLIPS, flip_op
from metrics import psnr, ssim
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
O = Path("runs/ppt/img"); dev = "cuda"
H = fm.build_operator(np.load(DATA / "psf.npy"), dev)
def load_png(p): return torch.from_numpy(np.asarray(Image.open(p), np.float32) / 255).to(dev).permute(2, 0, 1)
def save(x, p): Image.fromarray((x.clamp(0, 1).permute(1, 2, 0).cpu().numpy() * 255 + .5).astype(np.uint8)).save(p)
def meas(s, v): return fm.load_measurement(DATA / "scenes" / s / "measurements" / f"{v}.npy").to(dev).permute(2, 0, 1)
def mmetric(x, y):
    """measurement-domain PSNR/SSIM: re-simulate A(x) (noise-free, clamped) and compare with the raw measurement y"""
    p = A(x, H).clamp(0, 1)
    return round(psnr(p[None], y[None]).item(), 2), round(ssim(p[None], y[None]).item(), 4)
M = {}
# raw measurements (train view 0049) of all scenes, shown auto-scaled
for i in range(1, 9):
    s = f"scene_{i:02d}"; y = meas(s, "0049")
    save(y / y.max(), O / f"{s}_meas.png")
# stages for the two object scenes (u900 reconstructor) and one room scene (pj_dc_only reconstructor)
u900 = Unrolled.from_checkpoint("runs/u900_score/model.pt").eval()
pjdc = Unrolled.from_checkpoint("runs/pj_dc_only/model.pt").eval()
with torch.no_grad():
    for s, m, tdir in (("scene_01", u900, "runs/ens4_pf_rooms_u900_obj_dn5/tgt"), ("scene_03", u900, "runs/ens4_pf_rooms_u900_obj_dn5/tgt"),
                       ("scene_02", pjdc, "runs/pj_dc_only_tta4_dn5/tgt")):
        y = meas(s, "0049"); r = {}
        z = m.main(y, H); save(z, O / f"{s}_s1_main.png"); r["s1_main"] = mmetric(z, y)
        if m.post is not None:
            z2 = m.postprocess(z); save(z2, O / f"{s}_s1_post.png"); r["s1_post"] = mmetric(z2, y)
            z3 = m.project(y, H, z2); save(z3, O / f"{s}_s1_dc.png"); r["s1_dc"] = mmetric(z3, y)
        t = load_png(Path(tdir) / s / "0049.png"); save(t, O / f"{s}_s2_tta.png"); r["s2_tta"] = mmetric(t, y)
        M[s] = r
        print(s, r, flush=True)
json.dump(M, open(O / "metrics_stage12.json", "w"), indent=1)
# final novel views (test 0048) for each method
meth = {"v1": "renders_v1", "unrolled": "renders_unrolled_refined", "u900tta": "renders_u900_tta4_dn5",
        "indoor": "renders_u_indoor_only_tta4_dn5", "ens4pf": "renders_ens4_pf_rooms_u900_obj_dn5",
        "best": "renders_ens4_pj_dc_only_rooms_u900_obj_dn5"}
for i in range(1, 9):
    for k, d in meth.items():
        shutil.copy(f"{d}/scene_{i:02d}/0048.png", O / f"scene_{i:02d}_nv_{k}.png")
# input point clouds + cameras
info = {}
for i in range(1, 9):
    s = f"scene_{i:02d}"; sd = DATA / "scenes" / s
    rows = [l.split() for l in open(sd / "sparse/0/points3D.txt") if l.strip() and l[0] != "#"]
    xyz = np.array([r[1:4] for r in rows], float); rgb = np.array([r[4:7] for r in rows], float) / 255
    tri = np.array([len(r) > 8 for r in rows])
    cams = read_images(sd / "sparse/0"); tcams = read_images(sd / "test_cameras")
    C = np.array([-M_[:3, :3].T @ M_[:3, 3] for M_ in cams.values()]); Ct = np.array([-M_[:3, :3].T @ M_[:3, 3] for M_ in tcams.values()])
    info[s] = dict(images=len(cams), test=len(tcams), points=len(xyz), triangulated=int(tri.sum()))
    c = np.median(xyz, 0); r = np.percentile(np.linalg.norm(xyz - c, axis=1), 85)
    keep = np.linalg.norm(xyz - c, axis=1) < r * 1.5
    fig = plt.figure(figsize=(4, 3.2), dpi=150); ax = fig.add_subplot(projection="3d")
    sub = np.where(keep & ~tri)[0][::8]
    ax.scatter(*xyz[sub].T, s=0.3, c="0.6", alpha=.4, linewidths=0)
    ax.scatter(*xyz[tri].T, s=3, c=rgb[tri], linewidths=0)
    for M_ in cams.values():  # small camera frusta
        R, t = M_[:3, :3], M_[:3, 3]; o = -R.T @ t; f = r * 0.12
        corners = [o + R.T @ (np.array([a, b, 1.0]) * f) for a, b in ((-.8, -.45), (.8, -.45), (.8, .45), (-.8, .45))]
        for q in corners: ax.plot(*np.c_[o, q], c="tab:red", lw=.4)
        cc = np.array(corners + [corners[0]]); ax.plot(*cc.T, c="tab:red", lw=.4)
    ax.scatter(*Ct.T, s=8, c="tab:blue", marker="^")
    ax.view_init(elev=-60, azim=-90); ax.set_axis_off(); ax.set_box_aspect(None)
    plt.tight_layout(pad=0); fig.savefig(O / f"{s}_pc.png", transparent=True); plt.close(fig)
json.dump(info, open(O / "pc_info.json", "w"), indent=1); print(info)
