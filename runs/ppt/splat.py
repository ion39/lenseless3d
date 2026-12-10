import sys, json, numpy as np, torch
from pathlib import Path
from PIL import Image
sys.path.insert(0, "lgs")
from train import DATA, fm, read_images, read_cameras, W_IMG, H_IMG
from pnp import A
from metrics import psnr, ssim
from gsplat import rasterization
O = Path("runs/ppt/img"); dev = "cuda"; out = {}
H = fm.build_operator(np.load(DATA / "psf.npy"), dev)
def write_ply(p, path):  # standard 3DGS ply (opens in SuperSplat)
    n = len(p["means"]); f = lambda k: p[k].float().cpu().numpy()
    shN = f("shN").transpose(0, 2, 1).reshape(n, -1)
    cols = [f("means"), np.zeros((n, 3)), f("sh0").reshape(n, 3), shN, f("opacities")[:, None], f("scales"), f("quats")]
    names = ["x", "y", "z", "nx", "ny", "nz", "f_dc_0", "f_dc_1", "f_dc_2"] + [f"f_rest_{i}" for i in range(shN.shape[1])] + \
            ["opacity", "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3"]
    data = np.concatenate(cols, 1).astype(np.float32)
    with open(path, "wb") as fh:
        fh.write(("ply\nformat binary_little_endian 1.0\nelement vertex %d\n" % n + "".join(f"property float {k}\n" for k in names) + "end_header\n").encode())
        fh.write(data.tobytes())
for i in range(1, 9):
    s = f"scene_{i:02d}"; d = Path("runs/ppt") / s
    if not (d / "gaussians.pt").exists(): print("missing", s); continue
    p = {k: v.to(dev).float() for k, v in torch.load(d / "gaussians.pt").items()}
    write_ply(p, d / f"{s}.ply")
    K = torch.as_tensor(read_cameras(DATA / "scenes" / s / "sparse/0"), device=dev)
    poses = read_images(DATA / "scenes" / s / "sparse/0")
    Ms = list(poses.values()); M = torch.as_tensor(Ms[len(Ms) // 2], device=dev).clone()
    # pull the middle train camera back along its viewing axis and widen the view -> overview of the whole splat
    M[2, 3] += 0.6 * float(np.linalg.norm(np.array([m[:3, 3] for m in Ms]).std(0)) + 0.3)
    K2 = K.clone(); K2[0, 0] *= 0.6; K2[1, 1] *= 0.6
    colors = torch.cat([p["sh0"], p["shN"]], 1)
    img, alpha, _ = rasterization(p["means"], p["quats"], torch.exp(p["scales"]), torch.sigmoid(p["opacities"]), colors,
                                  M[None], K2[None], W_IMG, H_IMG, sh_degree=1, rasterize_mode="antialiased")
    rgba = torch.cat([img[0].clamp(0, 1), alpha[0]], -1).cpu().numpy()
    Image.fromarray((rgba * 255 + .5).astype(np.uint8), "RGBA").save(O / f"{s}_splat.png")
    tr = d / "train_renders/0049.png"
    if tr.exists():
        x = torch.from_numpy(np.asarray(Image.open(tr), np.float32) / 255).to(dev).permute(2, 0, 1)
        y = fm.load_measurement(DATA / "scenes" / s / "measurements/0049.npy").to(dev).permute(2, 0, 1)
        pr = A(x, H).clamp(0, 1)
        out[s] = dict(N=len(p["means"]), s3_meas=(round(psnr(pr[None], y[None]).item(), 2), round(ssim(pr[None], y[None]).item(), 4)))
        Image.open(tr).save(O / f"{s}_s3_3dgs.png")
    print(s, out.get(s), flush=True)
json.dump(out, open(O / "splat_info.json", "w"), indent=1)
