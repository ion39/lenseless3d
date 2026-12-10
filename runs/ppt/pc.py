import sys, json, numpy as np
from pathlib import Path
sys.path.insert(0, "lgs")
from train import DATA, read_images
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
O = Path("runs/ppt/img"); info = {}
for i in range(1, 9):
    s = f"scene_{i:02d}"; sd = DATA / "scenes" / s
    P = np.loadtxt(sd / "sparse/0/points3D.txt", usecols=(1, 2, 3, 4, 5, 6))
    xyz, rgb = P[:, :3], P[:, 3:] / 255; ntri = len(P) - 100000
    tri, rnd = slice(0, ntri), slice(ntri, None)
    cams = read_images(sd / "sparse/0"); tcams = read_images(sd / "test_cameras")
    info[s] = dict(images=len(cams), test=len(tcams), points=len(P), triangulated=ntri)
    C = np.array([-M[:3, :3].T @ M[:3, 3] for M in cams.values()])
    c = np.median(xyz[tri], 0); r = max(np.percentile(np.linalg.norm(xyz[tri] - c, axis=1), 90), np.linalg.norm(C - c, axis=1).max())
    fig = plt.figure(figsize=(4, 3.2), dpi=170); ax = fig.add_subplot(projection="3d")
    R_ = xyz[rnd][np.linalg.norm(xyz[rnd] - c, axis=1) < 1.3 * r][::6]
    ax.scatter(*R_.T, s=0.25, c="0.55", alpha=.35, linewidths=0)
    ax.scatter(*xyz[tri].T, s=5, c="k", linewidths=0)
    for M in cams.values():
        Rm, t = M[:3, :3], M[:3, 3]; o = -Rm.T @ t; f = r * 0.08
        cs = [o + Rm.T @ (np.array([a, b, 1.0]) * f) for a, b in ((-.8, -.45), (.8, -.45), (.8, .45), (-.8, .45))]
        for qq in cs: ax.plot(*np.c_[o, qq], c="tab:red", lw=.4)
        ax.plot(*np.array(cs + [cs[0]]).T, c="tab:red", lw=.4)
    for M in tcams.values():
        o = -M[:3, :3].T @ M[:3, 3]; ax.scatter(*o, s=10, c="tab:blue", marker="^")
    lim = np.c_[c - 1.2 * r, c + 1.2 * r]
    ax.set_xlim(*lim[0]); ax.set_ylim(*lim[1]); ax.set_zlim(*lim[2])
    ax.view_init(elev=-70, azim=-90); ax.set_axis_off()
    plt.tight_layout(pad=0); fig.savefig(O / f"{s}_pc.png", transparent=True); plt.close(fig)
json.dump(info, open(O / "pc_info.json", "w"), indent=1); print(info)
