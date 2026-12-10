# Lensless3D: novel-view synthesis from raw lensless measurements

Code for the Kaggle competition [Lensless 3D: Novel View Synthesis from Raw Measurements](https://www.kaggle.com/competitions/lensless-3-d-novel-view-synthesis-from-raw-measurements).
Each scene gives 60 camera poses and a raw measurement from a mask-based lensless camera for each pose. The measurement
is the scene convolved with a large PSF, clamped at 0, plus noise. The task is to render sharp RGB images at held-out
test poses. Score = 0.5 · SSIM + 0.5 · PSNR / 30.

**Final result:** 0.80755 private / 0.88662 public (`ens4_pj_dc_only_rooms_u900_obj_dn5`).

## Method

```
raw measurement y ──► unrolled PnP-HQS reconstructor ──► per-view 2D target
                       (8 stages: exact-operator CG + fine-tuned DRUNet,       │
                        null-space projection, flip TTA)                       ▼
                                              3DGS fit (target loss + measurement loss through the PSF)
                                                                               │
                                   4 fits (seeds / loss scale), renders averaged ▼
                                                                DRUNet denoise (σ = 5) ──► test-view renders
```

1. **2D reconstruction** ([lgs/unrolled.py](lgs/unrolled.py)). Each view gets a PnP half-quadratic-splitting
   reconstruction unrolled into K = 8 stages. Every stage solves the data term with conjugate gradient on the exact
   forward model, then applies a DRUNet with shared weights. The DRUNet starts from the released `drunet_color`. The
   per-stage μ and σ are learnable. The reconstructor is trained on simulated measurements of DIV2K and indoor
   Places365 images.
   - `--post`: a second DRUNet that runs once on the output and starts close to the identity.
   - `--dc`: a last range/null-space projection,
     `x = argmin ||Ax − y||² + ||W(x − f)||²`, with a weight learned per radial frequency. It keeps the frequencies
     the PSF passes from the measurement and takes the rest from the network.
2. **Flip TTA** ([lgs/tta.py](lgs/tta.py)). The scene sits in the sensor canvas with symmetric padding, so a
   flipped measurement is an exact measurement of the flipped scene through the flipped PSF. The script reconstructs
   the four flips and averages the results.
3. **3DGS** ([lgs/train.py](lgs/train.py), using [gsplat](https://github.com/nerfstudio-project/gsplat)). Gaussians
   are fit to the 2D targets. A second loss pushes each render through the PSF and compares it with the raw
   measurement. That loss knows about the clamp: where the measurement is 0, it only penalises positive predictions.
   Fusing many views this way beats any single per-view reconstruction.
4. **Ensemble and denoise** ([run_ens.sh](run_ens.sh), [lgs/post.py](lgs/post.py)). Four 3DGS fits per scene are
   averaged, then denoised once with DRUNet at σ = 5. Room scenes (02, 04, 05, 06, 08) use targets from the
   indoor-tuned reconstructor. Object-orbit scenes (01, 03, 07) use the DIV2K-only one.

## Results (Kaggle public)

| Submission | Public |
|---|---|
| PnP-DRUNet targets → 3DGS | 0.783 |
| Unrolled reconstructor → 3DGS | 0.870 |
| + retrained on DIV2K with the score loss, DRUNet σ = 5 | 0.882 |
| + flip TTA | 0.883 |
| + indoor fine-tune for room scenes, post-processor | 0.885 |
| + 4-fit 3DGS render ensemble | 0.887 |
| + null-space projection (final) | 0.887 (0.808 private) |

[RESULTS.md](RESULTS.md) is the full experiment log. It includes the negative results: the render refiner, the
multi-view refinement net, and the loss-scale sweeps.

## Validation without ground truth

The competition gives no ground truth for the test views, so validation scenes are built in the competition format:

- [lgs/synth_gs.py](lgs/synth_gs.py): fits an RGB 3DGS to a sharp COLMAP scene (Tanks and Temples / Deep Blending
  `playroom`, `drjohnson`), renders a room-sweep or orbit trajectory, and simulates measurements.
- [lgs/make_synth.py](lgs/make_synth.py) and [lgs/make_mv.py](lgs/make_mv.py): build the same kind of scenes from
  COLMAP frames or Replica clips. `make_mv.py` reads Replica remotely through [lgs/remote_zip.py](lgs/remote_zip.py).
- [lgs/bench2d.py](lgs/bench2d.py): a single-view benchmark (Kodak, DIV2K) for comparing reconstructors.

## Repository layout

| Path | Contents |
|---|---|
| `lgs/` | All Python: reconstructors (`pnp.py`, `unrolled.py`, `tta.py`), 3DGS (`train.py`), post-processing, metrics, synthetic data, and the experiments that were dropped (`refiner.py`, `mvnet.py`) |
| `run_all.sh` | Full pipeline for the 8 scenes: targets → 3DGS → denoise → submission CSV |
| `run_tta.sh`, `run_ens.sh` | The same with flip TTA, and the multi-fit render ensemble |
| `runs/*.sh` | The chained pipelines that produced the final submissions (`dc_pipeline.sh`, `ens_queue.sh`) |
| `runs/ppt/` | Scripts that build the presentation deck (figures in Python, slides in `build*.js`) |
| `Lensless3DGS_script.md` | Talk script for the presentation |

## Not included

Data, checkpoints, renders and submission CSVs are not in the repo because of their size. To run the code you need:

- `lensless3d_data/`: the competition files (`scenes/`, `psf.npy`, `forward_model.py`, `imgs2csv.py`) from the
  Kaggle page.
- `ext/drunet_color.pth`: from [KAIR](https://github.com/cszn/KAIR). [lgs/drunet.py](lgs/drunet.py) loads it directly.
- `ext/DIV2K_*_HR`, `ext/places_indoor`, `ext/kodak`, `ext/tandt`: training and validation images.

## Environment

Python 3.10, PyTorch 2.0.1 (CUDA 11.8), gsplat 1.1.1, NumPy, SciPy and Pillow. The shell scripts hard-code a conda
interpreter path (`PY=...`) and expect to be run from the repo root. Edit `PY` before you run them.

```bash
TAG=unrolled_dn5 CKPT=runs/unrolled/model.pt ./run_all.sh     # writes renders_unrolled_dn5/ and submission_unrolled_dn5.csv
```
