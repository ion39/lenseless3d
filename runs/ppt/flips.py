import sys, numpy as np, torch
sys.path.insert(0, "lgs")
from unrolled import Unrolled
from train import DATA, fm
from tta import recon_all, FLIPS
from PIL import Image
H = fm.build_operator(np.load(DATA / "psf.npy"), "cuda")
m = Unrolled.from_checkpoint("runs/u900_score/model.pt").eval()
y = fm.load_measurement(DATA / "scenes/scene_03/measurements/0049.npy").cuda().permute(2, 0, 1)
with torch.no_grad():
    for f in FLIPS:
        d = FLIPS[f]; x = m(torch.flip(y, d) if d else y, __import__("tta").flip_op(H, d))
        Image.fromarray((x.clamp(0, 1).permute(1, 2, 0).cpu().numpy() * 255 + .5).astype(np.uint8)).save(f"runs/ppt/img/flip_{f}.png")
print("ok")
