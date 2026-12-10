# Lensless3D — experiment log

Score = 0.5·SSIM + 0.5·PSNR/30. "Synthetic" = competition-format scenes built from tandt playroom/drjohnson
(lgs/synth_gs.py: RGB 3DGS fit → dense room-sweep trajectory → simulated measurements), scored on held-out test views.

## Submissions
| CSV | method | synthetic (playroom / drjohnson / avg) | Kaggle |
|---|---|---|---|
| submission_v1.csv (= submission.csv) | PnP-DRUNet (24 it) → 3DGS | 0.711 / 0.871 / 0.791 | 0.783 |
| submission_unrolled.csv | unrolled net (runs/unrolled/model.pt) → 3DGS, loss_scale 1e3 | 0.819 / 0.904 / 0.862 | **0.870** |
| submission_unrolled_meas.csv | same, loss_scale 1e5, img_w 1→0.05 | 0.836 / 0.905 / 0.871 | < 0.870 |
| submission_unrolled_scenetype.csv | object scenes 01/03/07 from unrolled, rooms 02/04/05/06/08 from unrolled_meas | (rooms as unrolled_meas; truck_orbit 0.795 either way) | ? |

| submission_unrolled_refined.csv | renders_unrolled + refiner (best ckpt = step 0: pretrained DRUNet, σ≈5) | val avg 0.8386 vs 0.8390 unrefined | ? |

Refiner (lgs/refiner.py; DRUNet fine-tuned on 3DGS render → gt, 222 pairs from 4 tandt-train orbits; val = test
views of playroom / drjohnson / truck_orbit): every training step lowered val on all three scenes (lr 2e-5: 0.839 →
0.812 at 2000 steps; lr 5e-5: → 0.795). Overfits the single outdoor training scene; would need many diverse indoor
training scenes. Sideways sweeps through tandt train leave the captured area / enter the locomotive — only orbits used;
off-capture frames filtered by Laplacian variance < 0.35 × scene median.

Object-orbit check (synth_gs/truck_orbit, test views): unrolled config 25.06/0.754/0.7947, unrolled_meas config
25.00/0.758/0.7958 — tie, so object scenes do not explain Kaggle ranking unrolled_meas lower.

## 2D reconstruction (single view)
| method | data | PSNR | SSIM | score |
|---|---|---|---|---|
| Wiener | Kodak | 17.97 | 0.364 | 0.481 |
| PnP-HQS DRUNet, best of 24 settings (λ 0.23, σ 49→5, 24 it, 10 CG) | Kodak | 22.05 | 0.530 | 0.633 |
| PnP, more CG iterations (30) | Kodak | worse / NaN | | |
| unrolled K=8, untrained | synth train views | 23.37 | 0.682 | 0.730 |
| unrolled K=8, 2000 steps DIV2K (kept) | synth train views | 26.92 | 0.772 | **0.835** |
| unrolled K=12, lr 1e-4, 1500 steps | synth train views | 26.86 | 0.769 | 0.832 |
| resume K=8 +2000 steps, lr 3e-5, ssim_w 0.3 / 0.8 | synth train views | ~26.8 | ~0.769 | 0.832 / 0.831 |

## 3DGS stage (synthetic test views)
PnP targets: loss_scale ×0 / ×10, SH 0, 30k iters, full lr, ssim_w 0.5 — all within ±0.003 of 0.791.
Unrolled targets:
| variant | playroom | drjohnson |
|---|---|---|
| loss_scale 1e3 | 0.819 | 0.904 |
| loss_scale 1e4, img_w→0.05 | 0.824 | 0.909 |
| loss_scale 1e5 | 0.825 | 0.909 |
| loss_scale 1e6 | 0.838 | 0.891 |
| loss_scale 1e5, img_w→0.05 | 0.839 | 0.907 |
| loss_scale 1e5, 30k iters | 0.823 | 0.910 |
| 3-seed render ensemble | +0.001 | +0.002 |
| multi-view refinement (re-run unrolled warm-started from 3DGS train renders, start stage 3) | 0.841 | 0.901 |

Notes
- Measurement-only 3DGS (no image targets) drifts into blobs; full lr warps geometry.
- points3D colours agree with reconstructions at only ~15–17 dB: noisy, use for init only.
- 3DGS train renders beat per-view reconstructions (0.836 vs 0.778 playroom) — multi-view fusion is strong.
- Synthetic validation has only room sweeps; competition scenes 01/03/07 are object orbits. Kaggle ranked
  unrolled_meas below unrolled although synthetic ranked it higher.

## 2026-10-30 evening: reconstructor retrain + B1

- **u900_score** (unrolled K=8 resumed on DIV2K 900 imgs, score loss, 3000 steps): val **0.8381** (old runs/unrolled 0.8346).
  u900_l1: 0.8365. -> `submission_u900_score_dn5.csv` (run_all.sh, same recipe as unrolled_refined, new CKPT).
  Renders differ from unrolled_refined by ~38 dB PSNR (scene_03 31.5 dB).
- **B1 mvnet** (lgs/mvnet.py, 21 Replica clips / 1092 views, val office4 x2 + playroom/drjohnson/truck_orbit train views):
  best at step 500, avg 0.8985 vs pass-1 render 0.8977 (Replica val +0.013..+0.017; real-photo val -0.008..-0.011).
  Later steps overfit Replica (step 3000 avg 0.8864). -> `submission_unrolled_b1_dn5.csv` (run_b1.sh, old tgt_unrolled
  inputs, pass-1 3DGS -> mvnet -> pass-2 3DGS -> sigma 5). Expected <= unrolled_refined.
- **Kaggle: submission_u900_score_dn5 = 0.88213** (new best; unrolled_refined 0.87873). Reconstructor val gain +0.0035 -> Kaggle +0.0034.
- Continuing: runs/u900_s2 (resume u900_score, score loss, 4000 steps, lr 3e-5, batch 2) and runs/u900_s2b4 (3000 steps, batch 4).
- **Flip TTA** (lgs/tta.py: exact flipped operator, avg of none/h/v/hv): u900_score val 0.8377 -> **0.8392**; ensembling with
  u900_l1 adds nothing (0.8388). -> `submission_u900_tta4_dn5.csv` (run_tta.sh).
- Oracles (u900_score, 20 val views): unclamped measurement 0.8366 vs clamped 0.8368 (clamp costs nothing -> no
  measurement pre-processor gain); 10x lower noise only +0.014 -> error is dominated by PSF null space, i.e. the prior.
- Next: fine-tune on DIV2K + Places365 val_large indoor categories (35 classes, 3500 imgs, ext/places_indoor) -> runs/u900_indoor.
- Note: organiser deck says outside-data policy is TBD; all unrolled-based submissions rely on DIV2K training.
- **Kaggle: submission_u900_tta4_dn5 = 0.883** (u900_score_dn5 0.88213). Val per-view TTA gain +0.0015 mean, 19/20 views improved (min -0.0001).
- u900_s2b4 (resume u900_score, batch 4, 3000 steps): best 0.8380 -> no gain over 0.8381; continued DIV2K training has plateaued.

## 2026-11-03 cleanup
Deleted all renders_* folders, then RESTORED them losslessly from the CSVs with lgs/csv2imgs.py (round trip verified byte-identical), per-scene 3DGS/target dirs in runs/, B1 data (synth_mv, runs/mv*, runs/mvnet),
synth_gs/truck_orbit, and checkpoints refiner_a, u900_l1, u900_s2b4. Kept checkpoints: unrolled, u900_score, u900_indoor, u_indoor_only.
Best-submission package: lensless3d_u_indoor_only.zip.
- **submission_indoor_rooms_u900_objects_tta4_dn5.csv**: rooms 02/04/05/06/08 from u_indoor_only_tta4_dn5, scenes 01/03/07 from u900_tta4_dn5 (render diff vs indoor-only: 40.0 / 31.9 / 40.4 dB).
- **Post-processor** (lgs/unrolled.py --post: separate DRUNet after the 8 shared-weight stages, init sigma 2 ~ identity; idea from Bezzam et al. TCI 2025 / Le-ADMM-U). From u_indoor_only, DIV2K+Places indoor, score loss: runs/post_frozen (main frozen, lr 1e-4) and runs/post_joint (all weights, lr 3e-5). Start val 0.8377.

### Post-processor results (2026-11-03)
- post_frozen (main frozen, post DRUNet only, lr 1e-4): best val 0.8379 (start 0.8377) — flat, post_sigma stayed ~2.2. CSV: submission_post_frozen_tta4_dn5.csv (14:52).
- post_joint (joint, lr 3e-5): best val 0.8389 at step 2500 (start 0.8377; u900_indoor best was 0.8390). post_sigma grew 2 -> 4.1, first-stage sigma 69 -> 99. CSV: submission_post_joint_tta4_dn5.csv (building, GPU1 shared with another user's job).

### Kaggle scores (2026-11-03)
| submission | Kaggle |
|---|---|
| u900_tta4_dn5 | 0.88313 |
| u900_indoor_tta4_dn5 | 0.88238 |
| u_indoor_only_tta4_dn5 | 0.88454 |
| post_frozen_tta4_dn5 | 0.88479 |
| indoor_rooms_u900_objects_tta4_dn5 (mix) | **0.88499** |
- New mix: submission_post_frozen_rooms_u900_objects_tta4_dn5.csv = rooms 02/04/05/06/08 from post_frozen, 01/03/07 from u900_tta4.
- submission_post_joint_tta4_dn5.csv (17:40), submission_post_joint_rooms_u900_objects_tta4_dn5.csv (17:41, rooms post_joint + 01/03/07 u900_tta4).
- submission_ens4_pf_rooms_u900_obj_dn5.csv (19:02): per scene 4 3DGS fits (seed 0/1/2 + loss_scale 1e5) averaged before DRUNet σ=5; rooms on post_frozen targets, 01/03/07 on u900 flip-TTA targets (run_ens.sh).
- **Kaggle: ens4_pf_rooms_u900_obj_dn5 = 0.88683** (best; +0.0018 over the mix 0.88499).

### Range/null-space projection (--dc), 2026-11-03
- Final step x = argmin ||Ax-y||^2 + ||W(x-f)||^2, W^2 = noise^2 * eps(radial freq, 16 bins), CG 20 iters on the exact operator (soft DDNM split).
- Zero-shot on post_joint (scalar eps, x last-stage mu): 0.1x 0.481, 1x 0.779, 3x 0.830, 10x 0.8389, **30x 0.8394**, 100x 0.8393 (no projection 0.8389).
- dc_only training (300 steps): learned eps high at lowest + highest freqs, low (trust measurement) at mid freqs; val 0.8394 at step 100.
- runs/dc_pipeline.sh: then joint fine-tune (1500 steps) -> CSVs pj_dc_{only,joint}_tta4_dn5 and ens4_pj_dc_{only,joint}_rooms_u900_obj_dn5.

### Overnight summary (2026-11-04 01:44)
- pj_dc_only: best val score 0.8394 | val before: PSNR 27.11 SSIM 0.7753 score 0.8394
- pj_dc_joint: best val score 0.8383 | val before: PSNR 27.10 SSIM 0.7755 score 0.8394
- pj_dc_joint val curve:
  - val step 250: PSNR 27.00 SSIM 0.7721 score 0.8360 | sigma [1
  - val step 500: PSNR 26.99 SSIM 0.7714 score 0.8354 | sigma [7
  - val step 750: PSNR 27.06 SSIM 0.7747 score 0.8383 | sigma [8
  - val step 1000: PSNR 27.04 SSIM 0.7736 score 0.8375 | sigma [
  - val step 1250: PSNR 27.07 SSIM 0.7737 score 0.8380 | sigma [
  - val step 1500: PSNR 27.07 SSIM 0.7739 score 0.8382 | sigma [
- CSVs written today:
  - submission_ens4_pf_rooms_u900_obj_dn5.csv (19:02)
  - submission_ens4_pj_dc_joint_rooms_u900_obj_dn5.csv (01:43)
  - submission_ens4_pj_dc_only_rooms_u900_obj_dn5.csv (00:09)
  - submission_ens4_pj_rooms_u900_obj_dn5.csv (20:18)
  - submission_ens8_pf_rooms_u900_obj_dn5.csv (22:14)
  - submission_pj_dc_joint_tta4_dn5.csv (00:55)
  - submission_pj_dc_only_tta4_dn5.csv (23:21)
  - submission_post_frozen_rooms_u900_objects_tta4_dn5.csv (17:17)
  - submission_post_joint_rooms_u900_objects_tta4_dn5.csv (17:41)
  - submission_post_joint_tta4_dn5.csv (17:40)
- render counts (expect 64):
  - renders_ens4_pj_rooms_u900_obj_dn5: 64
  - renders_ens8_pf_rooms_u900_obj_dn5: 64
  - renders_pj_dc_only_tta4_dn5: 64
  - renders_pj_dc_joint_tta4_dn5: 64
  - renders_ens4_pj_dc_only_rooms_u900_obj_dn5: 64
  - renders_ens4_pj_dc_joint_rooms_u900_obj_dn5: 64
