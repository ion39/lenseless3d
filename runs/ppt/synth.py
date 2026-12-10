import sys, json, numpy as np, torch
from pathlib import Path
from PIL import Image
sys.path.insert(0, "lgs")
from unrolled import Unrolled
from train import DATA, fm
from tta import recon_all, FLIPS
from metrics import psnr, ssim
O = Path("runs/ppt/img"); dev = "cuda"
H = fm.build_operator(np.load(DATA / "psf.npy"), dev)
def save(x, p): Image.fromarray((x.clamp(0, 1).permute(1, 2, 0).cpu().numpy() * 255 + .5).astype(np.uint8)).save(p)
def q(x): return torch.round(x.clamp(0, 1) * 255) / 255
d = Path("synth_gs/playroom"); res = {}
y = fm.load_measurement(d / "measurements/0049.npy").to(dev).permute(2, 0, 1)
g = torch.from_numpy(np.asarray(Image.open(d / "gt/0049.png"), np.float32) / 255).to(dev).permute(2, 0, 1)
def met(x): x = q(x); return round(psnr(x[None], g[None]).item(), 2), round(ssim(x[None], g[None]).item(), 4)
save(y / y.max(), O / "synth_meas.png"); save(g, O / "synth_gt.png")
with torch.no_grad():
    for tag, ck in (("u900", "runs/u900_score/model.pt"), ("pjdc", "runs/pj_dc_only/model.pt")):
        m = Unrolled.from_checkpoint(ck).eval()
        z = m.main(y, H); res[f"{tag}_main"] = met(z); save(z, O / f"synth_{tag}_main.png")
        if m.post is not None:
            z = m.project(y, H, m.postprocess(z)); res[f"{tag}_full"] = met(z); save(z, O / f"synth_{tag}_full.png")
        t = torch.stack(recon_all([m], y, H, list(FLIPS))).mean(0); res[f"{tag}_tta"] = met(t); save(t, O / f"synth_{tag}_tta.png")
print(res); json.dump(res, open(O / "synth_metrics.json", "w"), indent=1)
