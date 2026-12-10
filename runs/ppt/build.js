const pptxgen = require("pptxgenjs");
const fs = require("fs");
const IMG = "/home/divya/Pragati/data/runs/ppt/img/";
const M12 = JSON.parse(fs.readFileSync(IMG + "metrics_stage12.json"));
const SYN = JSON.parse(fs.readFileSync(IMG + "synth_metrics.json"));
const PC = JSON.parse(fs.readFileSync(IMG + "pc_info.json"));
const SP = fs.existsSync(IMG + "splat_info.json") ? JSON.parse(fs.readFileSync(IMG + "splat_info.json")) : {};
const has = (f) => fs.existsSync(IMG + f);

const pres = new pptxgen();
pres.layout = "LAYOUT_4x3"; // 10 x 7.5, same as the course template
pres.theme = { headFontFace: "Arial", bodyFontFace: "Arial" };
pres.title = "Self-supervised 3D Gaussian Splatting from lensless measurements";

const INK = "1F2933", MUTED = "5F6B7A", ACC = "0F5C6E", NEW = "C2410C", TINT = "EEF4F6", NEWTINT = "FDF0E8";
const W = 10;

function title(s, t, sub) {
  s.addText(t, { x: 0.45, y: 0.3, w: 9.1, h: 0.6, fontSize: t.length > 44 ? 21 : 26, bold: true, color: "000000", margin: 0, isTextBox: true });
  if (sub) s.addText(sub, { x: 0.45, y: 0.88, w: 9.1, h: 0.35, fontSize: 13, color: MUTED, margin: 0, isTextBox: true });
}
function txt(s, runs, o) { s.addText(runs, Object.assign({ isTextBox: true, margin: 0, color: INK, fontSize: 12, valign: "top" }, o)); }
function box(s, x, y, w, h, fill, o = {}) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, Object.assign({ x, y, w, h, fill: { color: fill }, line: { color: fill }, rectRadius: 0.08 }, o));
}
function img(s, f, x, y, w, h, o = {}) {
  if (has(f)) s.addImage(Object.assign({ path: IMG + f, x, y, w, h }, o));
  else { s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: "EEEEEE" }, line: { color: "999999" } });
         txt(s, "not available", { x, y: y + h / 2 - 0.12, w, h: 0.25, fontSize: 9, align: "center", color: MUTED }); }
}
const bullets = (arr, size = 12) => arr.map((t, i) => {
  const last = i === arr.length - 1, runs = Array.isArray(t) ? t : [{ text: t }];
  return runs.map((r, j) => ({ text: r.text, options: Object.assign({ fontSize: size }, r.options || {},
    j === 0 ? { bullet: true, paraSpaceAfter: 4 } : {}, j === runs.length - 1 && !last ? { breakLine: true } : {}) }));
}).flat();
const B = (t) => ({ text: t, options: { bold: true } });
const N_ = (t) => ({ text: t });

// ------------------------------------------------------------------ 1. title
let s = pres.addSlide();
s.background = { color: "0B2530" };
// hero strip: raw measurement -> our final novel views
["scene_01_meas.png", "scene_02_nv_best.png", "scene_03_nv_best.png", "scene_06_nv_best.png", "scene_07_nv_best.png"].forEach((f, i) => {
  if (i === 0) img(s, f, 0.45 + (1.7 - 0.96 * 1408 / 1280) / 2, 0.6, 0.96 * 1408 / 1280, 0.96);
  else img(s, f, 0.45 + i * 1.85, 0.6, 1.7, 0.96);
});
s.addShape(pres.shapes.RIGHT_ARROW, { x: 2.18, y: 0.95, w: 0.14, h: 0.25, fill: { color: "F59E0B" }, line: { color: "F59E0B" } });
s.addText("raw lensless measurement  →  our rendered novel views", { x: 0.45, y: 1.62, w: 9.1, h: 0.3, fontSize: 10, color: "9FB7C0", italic: true, isTextBox: true, margin: 0 });
s.addText("Self-supervised 3D Gaussian Splatting\nfrom lensless measurements", { x: 0.2, y: 2.3, w: 9.6, h: 1.6, fontSize: 30, bold: true, fontFace: "Cambria", align: "center", color: "FFFFFF", isTextBox: true });
s.addText("Team name\n\nName1 (Rollno1)\nName2 (Rollno2)\nName3 (Rollno3)", { x: 2.5, y: 4.1, w: 5, h: 2.0, fontSize: 18, align: "center", color: "CFE0E6", isTextBox: true });
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 1.2, y: 6.45, w: 7.6, h: 0.5, fill: { color: "123A47" }, line: { color: "F59E0B", width: 1 }, rectRadius: 0.1 });
s.addText("Kaggle  public 0.88662  ·  private 0.80755   (organisers' baseline 0.767)", { x: 1.2, y: 6.45, w: 7.6, h: 0.5, fontSize: 13, bold: true, align: "center", valign: "middle", color: "F59E0B", isTextBox: true });
s.addNotes("Title. Replace team name, names and roll numbers. One line: we turn raw lensless camera measurements into clean images with a learned physics-based reconstructor, then fit 3D Gaussian Splatting to those images and the raw measurements, and render the 8 test views per scene.");

// ------------------------------------------------------------------ 2. problem (extra)
s = pres.addSlide();
title(s, "The task and the camera model", "What we are given, what we must output, how it is scored");
img(s, "psf.png", 0.45, 1.45, 2.2, 1.66);
txt(s, "PSF h (the lensless camera's point-spread function; normalised to sum 1)", { x: 0.45, y: 3.15, w: 2.2, h: 0.5, fontSize: 9, color: MUTED });
img(s, "scene_01_meas.png", 2.85, 1.45, 1.8, 1.64);
txt(s, "Raw measurement y (scene_01, view 0049). Every scene point is smeared over the whole sensor", { x: 2.85, y: 3.15, w: 1.8, h: 0.6, fontSize: 9, color: MUTED });
img(s, "scene_01_s2_tta.png", 4.85, 1.45, 2.92, 1.64);
txt(s, "What it looks like after our reconstruction", { x: 4.85, y: 3.15, w: 2.9, h: 0.4, fontSize: 9, color: MUTED });
box(s, 0.45, 3.85, 9.1, 1.15, TINT);
txt(s, [
  { text: "Forward model (lensless3d_data/forward_model.py)", options: { bold: true, breakLine: true, color: ACC } },
  { text: "y = clamp( h ⊛ pad(x) + n , 0, 1 )", options: { fontSize: 16, bold: true, fontFace: "Cambria", breakLine: true } },
  { text: "x: 360×640 RGB scene image, pad: centred on a 1280×1408 canvas (460 rows / 384 cols each side), ⊛: FFT convolution,  n: Gaussian noise at 25 dB SNR, σn² = mean((h⊛x)²) / 10^2.5", options: { fontSize: 11 } },
], { x: 0.6, y: 3.92, w: 8.8, h: 1.05 });
txt(s, bullets([
  [B("Input per scene: "), N_("52 raw measurements (no RGB at all), COLMAP camera poses, sparse points (sparse/0), 8 test poses")],
  [B("Output: "), N_("RGB renders of the 8 test poses × 8 scenes = 64 images → submission CSV (one row per image row)")],
  [B("Score: "), N_("0.5·SSIM + 0.5·PSNR/30, averaged over the 64 test views")],
  [B("Key finding (oracle tests): "), N_("removing the clamp changes nothing (0.8368 vs 0.8366); 10× less noise gives only +0.014 → most error comes from detail the PSF destroys (its null space). So the learned image prior is the lever.")],
], 12), { x: 0.45, y: 5.15, w: 9.1, h: 2.1 });
s.addNotes("The camera has no lens: a thin mask in front of the sensor. Every point of the scene spreads over the whole sensor, so the raw image is a blur (middle picture). The forward model is given: pad the image into a big canvas, convolve with the PSF, add 25 dB noise, clip to [0,1]. We only get these raw measurements and camera poses, never a clean photo. We must render 8 unseen viewpoints per scene. Our oracle tests showed clipping and noise are not the problem; the PSF loses information, so a strong learned prior matters most.");

// ------------------------------------------------------------------ 3. Method-1 overview (template slide 2)
s = pres.addSlide();
title(s, "Method-1 (final method): pipeline", "Every stage, with what is new compared with the organisers' baseline (Wiener → PnP-DRUNet → 3DGS)");
const stg = [
  ["Raw measurements", "52 views / scene\n1280×1408×3", "EAEAEA", INK],
  ["Stage 1\nUnrolled reconstructor", "8 × (CG data step\n+ trained DRUNet)\nrooms: + post-DRUNet\n+ range/null projection", NEWTINT, INK],
  ["Stage 2\nFlip averaging", "4 exact flipped\nproblems, averaged\n→ pseudo-targets", NEWTINT, INK],
  ["Stage 3\n3DGS fit ×4", "image loss + raw-\nmeasurement loss;\nseeds 0/1/2 + λm=1e5", NEWTINT, INK],
  ["Stage 4\nAverage + denoise", "mean of 4 renders\n→ DRUNet σ = 5\n→ 8-bit → CSV", NEWTINT, INK],
];
const bw = 1.66, gap = 0.2, y0 = 2.45;
const thumbs = ["scene_01_meas.png", "scene_01_s1_main.png", "scene_01_s2_tta.png", "scene_01_s3_3dgs.png", "scene_01_nv_best.png"];
stg.forEach((st, i) => {
  const x = 0.45 + i * (bw + gap);
  if (i === 0) img(s, thumbs[i], x + (bw - 0.93 * 1408 / 1280) / 2, 1.42, 0.93 * 1408 / 1280, 0.93);
  else img(s, thumbs[i], x, 1.42, bw, 0.93);
  box(s, x, y0, bw, 1.5, st[2]);
  txt(s, [{ text: st[0], options: { bold: true, fontSize: 11, breakLine: true, color: i ? NEW : INK } }, { text: st[1], options: { fontSize: 9.5 } }], { x: x + 0.08, y: y0 + 0.06, w: bw - 0.16, h: 1.4, align: "center" });
  if (i < 4) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + bw + 0.02, y: y0 + 0.75, w: 0.16, h: 0.25, fill: { color: ACC }, line: { color: ACC } });
});
txt(s, [{ text: "Scene routing: ", options: { bold: true } }, { text: "rooms (scenes 02, 04, 05, 06, 08) use the indoor reconstructor (trained on indoor photos, with post-DRUNet and projection); object orbits (01, 03, 07) use the general reconstructor ‘u900’ (trained on 900 DIV2K photos)." }],
  { x: 0.45, y: 4.05, w: 9.1, h: 0.5, fontSize: 10.5 });
const rows = [
  ["Stage", "Organisers' baseline", "Ours (orange = new)"],
  ["Inversion", "Wiener deconvolution", "Learned unrolled half-quadratic splitting: exact physics (CG) + DRUNet trained end-to-end on simulated measurements of external photos, with the competition score as loss"],
  ["Refinement", "Plug-and-play with pretrained DRUNet", "Done inside the unrolled network; + 4-flip test-time averaging (exact identity); rooms: + extra DRUNet + learned range/null-space projection"],
  ["3D model", "3DGS fitted to the refined images", "3DGS fitted to pseudo-targets AND to the raw measurements (clamp-aware loss), MCMC densification; 4 fits averaged"],
  ["Post", "—", "DRUNet σ = 5 on the averaged render"],
  ["Kaggle", "0.767 public", "0.88662 public / 0.80755 private"],
];
s.addTable(rows.map((r, i) => r.map((c, j) => ({ text: c, options: { bold: i === 0 || j === 0, color: i > 0 && j === 2 ? NEW : INK, fill: { color: i === 0 ? "DDE7EA" : "FFFFFF" } } }))),
  { x: 0.45, y: 4.6, w: 9.1, colW: [1.1, 2.3, 5.7], fontSize: 9.5, border: { type: "solid", pt: 0.5, color: "B8C4C9" }, margin: 0.05 });
s.addNotes("Our pipeline has four stages. Stage 1: a learned reconstructor turns each raw measurement into an image. It alternates an exact physics step with a neural denoiser 8 times, and the denoiser is trained for this camera. Stage 2: we solve 4 mirrored versions of the same problem and average them, which reduces artefacts. Stage 3: we fit 3D Gaussian Splatting to those 52 images per scene, and also force its renders, when passed through the camera model, to match the raw measurements. We do this 4 times with different random seeds and settings. Stage 4: average the 4 renders and lightly denoise. Rooms and object scenes use different reconstructors, because training on indoor photos helps rooms but hurts objects. Compared with the baseline, everything in orange is new.");

// ------------------------------------------------------------------ 4. Stage 1 detail
s = pres.addSlide();
title(s, "Stage 1: learned unrolled reconstructor", "lgs/unrolled.py: deep unrolling of half-quadratic splitting (HQS), K = 8 stages");
box(s, 0.45, 1.4, 5.2, 2.25, TINT);
txt(s, [
  { text: "Start z₀ = 0.5 (grey). For k = 1 … 8:", options: { bold: true, breakLine: true } },
  { text: "Data step:  xₖ = argminₓ ‖A x − y‖² + μₖ ‖x − zₖ₋₁‖²", options: { fontFace: "Cambria", fontSize: 13, breakLine: true } },
  { text: "   solved with 10 conjugate-gradient iterations of (AᵀA + μₖI) x = Aᵀy + μₖ zₖ₋₁", options: { fontSize: 10, breakLine: true } },
  { text: "Prior step:  zₖ = DRUNet(xₖ, σₖ)", options: { fontFace: "Cambria", fontSize: 13, breakLine: true } },
  { text: "Weight:  μₖ = λₖ · σn² / (σₖ/255)²,  σn = √(mean(y²)/10^2.5)", options: { fontFace: "Cambria", fontSize: 12, breakLine: true } },
  { text: "A = pad → convolve with PSF (exact competition operator); Aᵀ = correlate → crop", options: { fontSize: 10 } },
], { x: 0.6, y: 1.5, w: 4.95, h: 2.1 });
txt(s, bullets([
  [B("DRUNet: "), N_("U-Net denoiser (32.6 M parameters), shared by all 8 stages, initialised from the pretrained KAIR drunet_color.pth")],
  [B("Learnable: "), N_("all DRUNet weights + one σₖ and one λₖ per stage (start: σ 49 → 5 geometric, λ = 0.23, tuned plug-and-play schedule)")],
  [B("Memory: "), N_("each stage is gradient-checkpointed")],
], 11), { x: 5.85, y: 1.4, w: 3.7, h: 2.3 });
txt(s, [{ text: "Training (self-made data: no competition RGB is ever used)", options: { bold: true, color: ACC } }], { x: 0.45, y: 3.85, w: 9, h: 0.3, fontSize: 13 });
txt(s, bullets([
  "Random crops of external photos, scaled so one 640×360 frame covers a whole scene, random horizontal flips",
  "Each crop is passed through the exact competition simulator on the fly (same padding, PSF, 25 dB noise, clamp) → (y, x) pairs",
  [B("Loss = −(0.5·SSIM + 0.5·PSNR/30)"), N_(", i.e. the competition score itself")],
  "Adam, lr 3e-5 … 5e-5 for DRUNet, 1e-2 for σ/λ, cosine decay, batch 2, gradient clipping 1.0, ~1.5–2 s per step on one GPU",
], 11), { x: 0.45, y: 4.2, w: 9.1, h: 1.4 });
s.addTable([
  ["Training stage", "Data", "Loss", "Steps", "Validation score"],
  ["1", "DIV2K valid HR (100 photos)", "L1 + 0.3·(1−SSIM)", "2000", "0.8346"],
  ["2  → ‘u900’ (object scenes)", "DIV2K train+valid HR (900)", "score", "3000", "0.8381"],
  ["3  → ‘indoor’ (rooms)", "Places365, 35 indoor categories (3,500)", "score", "3000", "0.8375"],
].map((r, i) => r.map((c) => ({ text: c, options: { bold: i === 0, fill: { color: i === 0 ? "DDE7EA" : "FFFFFF" } } }))),
  { x: 0.45, y: 5.75, w: 9.1, colW: [2.2, 3.1, 1.6, 0.8, 1.4], fontSize: 10, border: { type: "solid", pt: 0.5, color: "B8C4C9" }, margin: 0.04 });
txt(s, "Validation = 20 views of 2 synthetic scenes we built (tandt playroom, drjohnson) with ground truth; each stage resumes from the previous one.", { x: 0.45, y: 7.05, w: 9.1, h: 0.3, fontSize: 9, color: MUTED });
s.addNotes("Classic plug-and-play alternates two steps: make the image agree with the measurement, then denoise it. We unroll 8 of these iterations into one network and train it end to end. The data step is exact physics: solve a least-squares problem with conjugate gradients using the competition's own forward model. The prior step is a DRUNet denoiser. Because we train on simulated measurements, we can make unlimited training pairs from ordinary photos: we take a photo, pass it through the competition simulator, and teach the network to recover the photo. The loss is the competition score itself. We trained in 3 stages; the 900-photo model is used for object scenes and the indoor fine-tune for rooms.");

// ------------------------------------------------------------------ 5. rooms extras + flip TTA
s = pres.addSlide();
title(s, "Stage 1 (rooms) and Stage 2: what we added on top", "Post-DRUNet + learned range/null-space projection (new), and exact flip averaging (new)");
box(s, 0.45, 1.4, 4.45, 2.85, NEWTINT);
txt(s, [
  { text: "a) Post-processor", options: { bold: true, color: NEW, breakLine: true } },
  { text: "z′ = DRUNet_post(z₈, σ_post)", options: { fontFace: "Cambria", fontSize: 13, breakLine: true } },
  { text: "A second DRUNet with its own weights, run once after the 8 stages. Initialised at σ_post = 2 (≈ identity), then trained jointly with the reconstructor (lr 3e-5, 3000 steps, DIV2K + Places indoor). σ_post learned 2 → 4.1. Validation 0.8377 → 0.8389. Idea from Le-ADMM-U / Bezzam et al. (TCI 2025).", options: { fontSize: 10 } },
], { x: 0.6, y: 1.5, w: 4.15, h: 2.7 });
box(s, 5.1, 1.4, 4.45, 2.85, NEWTINT);
txt(s, [
  { text: "b) Range/null-space projection", options: { bold: true, color: NEW, breakLine: true } },
  { text: "x̂ = argminₓ ‖A x − y‖² + ‖W (x − z′)‖²", options: { fontFace: "Cambria", fontSize: 13, breakLine: true } },
  { text: "W² = σn² · ε(|ω|), ε learned in 16 radial frequency bins, solved by 20 CG iterations. Small ε: take that frequency from the measurement (range space). Large ε: keep the network's guess (null space). A noise-aware, soft version of DDNM's x = A⁺y + (I − A⁺A) f. Only the 16 ε values are trained (300 steps). Validation 0.8389 → 0.8394.", options: { fontSize: 10 } },
], { x: 5.25, y: 1.5, w: 4.15, h: 2.7 });
box(s, 0.45, 4.45, 9.1, 2.75, TINT);
txt(s, [
  { text: "c) Stage 2: exact flip test-time averaging (lgs/tta.py)", options: { bold: true, color: NEW, breakLine: true } },
  { text: "flip( A( flip(x); h ) ) = A( x; h_flip ),   h_flip = roll( flip(h), 1 )", options: { fontFace: "Cambria", fontSize: 14, breakLine: true } },
  { text: "The scene sits exactly in the centre of the sensor canvas (460/460 rows, 384/384 columns of padding), so a mirrored measurement is an exact measurement of the mirrored scene through the mirrored PSF (checked numerically: error ≈ 1e-7). We therefore reconstruct 4 problems (none, left-right, up-down, both), flip each result back and average:", options: { fontSize: 11, breakLine: true } },
  { text: "T = ¼ Σ_f  flip_f( R( flip_f(y); h_f ) )", options: { fontFace: "Cambria", fontSize: 14, breakLine: true } },
  { text: "Each pass makes different artefacts, so averaging cancels them. Validation +0.0015, 19 of 20 views improved; Kaggle 0.88213 → 0.88313. T is the pseudo-target used by the 3DGS fit.", options: { fontSize: 11 } },
], { x: 0.6, y: 4.55, w: 8.8, h: 2.6 });
s.addNotes("For rooms we added two things after the 8 stages. First, an extra denoiser with its own weights. Second, a projection step: it decides, frequency by frequency, whether to trust the measurement or the network. Where the PSF passes a frequency well, we take it from the data; where the PSF destroys it, we keep the network's guess. It has only 16 learned numbers. Stage 2 uses a symmetry of the setup: because the scene is centred on the sensor, mirroring the measurement and the PSF gives an exact new problem. We solve 4 mirrored versions and average them, which removes artefacts for free.");

// ------------------------------------------------------------------ 6. 3DGS + ensemble
s = pres.addSlide();
title(s, "Stages 3–4: 3D Gaussian Splatting fit, ensemble and denoise", "lgs/train.py (gsplat 1.1.1, MCMC strategy), run_ens.sh, lgs/post.py");
box(s, 0.45, 1.4, 9.1, 1.55, TINT);
txt(s, [
  { text: "Loss for one random train view v per iteration (rendered image I_v, pseudo-target T_v, raw measurement y_v):", options: { fontSize: 11, breakLine: true } },
  { text: "L = 0.8·|I_v − T_v|₁ + 0.2·(1 − SSIM(I_v, T_v)) + λm · MSE_clamp( A(I_v), y_v ) + 0.01·mean(opacity) + 0.01·mean(scale)/scene_scale", options: { fontFace: "Cambria", fontSize: 12.5, breakLine: true } },
  { text: "MSE_clamp: where y = 0 the true value was ≤ 0, so only A(I) > 0 is penalised there; elsewhere (A(I) − y)². λm = 1e3 (1e5 in one ensemble member).", options: { fontSize: 10.5 } },
], { x: 0.6, y: 1.48, w: 8.8, h: 1.45 });
txt(s, [{ text: "Stage 3: 3DGS settings", options: { bold: true, color: ACC } }], { x: 0.45, y: 3.1, w: 4.4, h: 0.3, fontSize: 13 });
txt(s, bullets([
  "Initial points: the given sparse/0 points3D (63–934 triangulated + 100,000 random points); no other points used",
  "Scale init 0.5 × mean distance to 3 nearest neighbours, opacity 0.1, spherical harmonics degree 1, antialiased rasteriser",
  "15,000 iterations, MCMC densification capped at 400,000 Gaussians (stops at 75%)",
  "Learning rates × 0.3 (position, scale, rotation) and × 0.5 (colour, opacity) of the standard 3DGS values",
], 10.5), { x: 0.45, y: 3.45, w: 4.4, h: 3.0 });
txt(s, [{ text: "Stage 4: ensemble and denoise (new)", options: { bold: true, color: NEW } }], { x: 5.1, y: 3.1, w: 4.45, h: 0.3, fontSize: 13 });
txt(s, bullets([
  "4 independent fits per scene on the same targets: seed 0, seed 1, seed 2 (λm = 1e3) and seed 0 with λm = 1e5",
  "Average the 4 raw renders of each test pose: R̄ = ¼ Σᵢ Rᵢ",
  "Pretrained DRUNet at σ = 5 on R̄, then round to 8 bits",
  "imgs2csv.py → submission CSV",
  "Gains: 4-fit average +0.0018 public (0.88499 → 0.88683); final denoise +0.0008",
], 10.5), { x: 5.1, y: 3.45, w: 4.45, h: 3.0 });
txt(s, "Run time (RTX 6000 Ada): reconstructor with 4 flips ≈ 3 min/scene; one 3DGS fit ≈ 4 min; whole submission ≈ 2.5 GPU-hours. Training the reconstructor ≈ 4.5 h on one GPU.", { x: 0.45, y: 6.75, w: 9.1, h: 0.5, fontSize: 10, color: MUTED });
s.addNotes("The 3D model is standard 3D Gaussian Splatting started from the given points. It is pulled by two losses: match the cleaned images from Stage 2, and when its render is passed through the camera model, match the raw measurement. The second loss uses the true data directly, so the 3D model cannot drift away from what the camera actually saw. Each fit is random, so we fit 4 times and average the renders, which reduces random artefacts. Finally a light denoise.");

// ------------------------------------------------------------------ 7. outputs of each stage (template slide 3)
s = pres.addSlide();
title(s, "Method-1: output of each stage", "Train view 0049 for the stages, test view 0048 for the final novel view");
const cols = [["Raw measurement", "train view 0049"], ["Stage 1: Unrolled", "train view 0049"], ["Stage 2: Flip average", "train view 0049"], ["Stage 3: 3D model", "train view 0049"], ["Final novel view", "test view 0048"]];
const cw = 1.7, cg = 0.1, cx0 = 1.0, ch = cw * 9 / 16;
cols.forEach((c, i) => txt(s, [{ text: c[0], options: { bold: true, fontSize: 10.5, breakLine: true } }, { text: c[1], options: { fontSize: 9, color: MUTED } }], { x: cx0 + i * (cw + cg), y: 1.35, w: cw, h: 0.45, align: "center" }));
["scene_01", "scene_03"].forEach((sc, r) => {
  const yy = 1.9 + r * 2.05;
  txt(s, sc, { x: 0.2, y: yy + ch / 2 - 0.15, w: 0.8, h: 0.3, fontSize: 11, bold: true, color: MUTED });
  const files = [`${sc}_meas.png`, `${sc}_s1_main.png`, `${sc}_s2_tta.png`, `${sc}_s3_3dgs.png`, `${sc}_nv_best.png`];
  const m = M12[sc], m3 = (SP[sc] || {}).s3_meas;
  const caps = ["Input (not scored)", `${m.s1_main[0]} dB / ${m.s1_main[1].toFixed(3)}`, `${m.s2_tta[0]} dB / ${m.s2_tta[1].toFixed(3)}`,
    m3 ? `${m3[0]} dB / ${m3[1].toFixed(3)}` : "–", "no measurement, no GT\n(scored on Kaggle)"];
  files.forEach((f, i) => {
    const x = cx0 + i * (cw + cg);
    if (i === 0) img(s, f, x + (cw - ch * 1408 / 1280) / 2, yy, ch * 1408 / 1280, ch); else img(s, f, x, yy, cw, ch);
    txt(s, caps[i], { x, y: yy + ch + 0.04, w: cw, h: 0.4, fontSize: 9, align: "center", color: i === 0 || i === 4 ? MUTED : INK });
  });
});
box(s, 0.45, 6.05, 9.1, 1.2, TINT);
txt(s, [
  { text: "How to read the numbers: ", options: { bold: true } },
  { text: "the competition gives no ground-truth RGB for its scenes, so PSNR / SSIM here are measured in the measurement domain: re-simulate A(x) and compare with the raw measurement y (how well each output explains the data). The measurement is so blurred that all stages explain it almost equally well; ground-truth PSNR/SSIM per stage on our synthetic scene are on the next slide. Scenes 01 and 03 are object scenes, so they use the ‘u900’ reconstructor; the Stage-3 image is one seed-0 fit, while the final view averages 4 fits + DRUNet σ = 5." },
], { x: 0.6, y: 6.1, w: 8.8, h: 1.12, fontSize: 9.5 });
s.addNotes("Left to right for the two required scenes: the raw measurement, the reconstruction after Stage 1, after flip averaging, the 3D model rendered at the same training view, and finally an unseen test viewpoint. Note the clear jump from the raw blur to Stage 1. There is no ground truth for competition scenes, so the numbers say how well each image re-creates the raw measurement; the true-image numbers are on the next slide.");

// ------------------------------------------------------------------ 8. GT stage metrics on synthetic (extra)
s = pres.addSlide();
title(s, "Stage-by-stage PSNR / SSIM against ground truth", "Our synthetic validation scene ‘playroom’ (3DGS-rendered scene passed through the competition simulator), view 0049");
const sc8 = [["synth_gt.png", "Ground truth", ""], ["synth_meas.png", "Raw measurement", "input"],
  ["synth_pjdc_main.png", "Stage 1: 8 stages", `${SYN.pjdc_main[0]} dB / ${SYN.pjdc_main[1].toFixed(3)}`],
  ["synth_pjdc_full.png", "Stage 1: + post + projection", `${SYN.pjdc_full[0]} dB / ${SYN.pjdc_full[1].toFixed(3)}`],
  ["synth_pjdc_tta.png", "Stage 2: + flip average", `${SYN.pjdc_tta[0]} dB / ${SYN.pjdc_tta[1].toFixed(3)}`]];
sc8.forEach((c, i) => {
  const x = 0.45 + i * 1.84, w8 = 1.74, h8 = w8 * 9 / 16;
  txt(s, c[1], { x, y: 1.45, w: w8, h: 0.4, fontSize: 10, bold: true, align: "center" });
  if (i === 1) img(s, c[0], x + (w8 - h8 * 1408 / 1280) / 2, 1.9, h8 * 1408 / 1280, h8); else img(s, c[0], x, 1.9, w8, h8);
  txt(s, c[2], { x, y: 1.9 + h8 + 0.05, w: w8, h: 0.3, fontSize: 10, align: "center" });
});
s.addTable([
  ["Step (indoor reconstructor, playroom view 0049)", "PSNR (dB)", "SSIM"],
  ["8 unrolled stages", String(SYN.pjdc_main[0]), SYN.pjdc_main[1].toFixed(4)],
  ["+ post-DRUNet + range/null projection", String(SYN.pjdc_full[0]), SYN.pjdc_full[1].toFixed(4)],
  ["+ 4-flip averaging (pseudo-target)", String(SYN.pjdc_tta[0]), SYN.pjdc_tta[1].toFixed(4)],
  ["u900 reconstructor, + 4-flip averaging (for comparison)", String(SYN.u900_tta[0]), SYN.u900_tta[1].toFixed(4)],
].map((r, i) => r.map((c) => ({ text: c, options: { bold: i === 0, fill: { color: i === 0 ? "DDE7EA" : "FFFFFF" } } }))),
  { x: 0.45, y: 3.45, w: 9.1, colW: [6.1, 1.5, 1.5], fontSize: 11, border: { type: "solid", pt: 0.5, color: "B8C4C9" }, margin: 0.05 });
box(s, 0.45, 5.35, 9.1, 1.85, TINT);
txt(s, bullets([
  [B("Averaged over 20 validation views: "), N_("score 0.8346 (stage-1 training) → 0.8381 (u900) → 0.8389 (+post) → 0.8394 (+projection); flip averaging +0.0015")],
  [B("Stage 3 (3D fusion) is the biggest single step: "), N_("on playroom the 3DGS render scored 0.836 vs 0.778 for the per-view reconstructions (earlier experiment), because 52 views constrain each 3D point")],
  [B("Note: "), N_("one view can move by tenths of a dB; the 20-view averages above are what we used to make decisions")],
], 10.5), { x: 0.6, y: 5.45, w: 8.8, h: 1.7 });
s.addNotes("Because the real scenes have no ground truth, we built our own test scenes and passed them through the same simulator. Here every step can be scored against the true image. Each step adds a little, and the biggest gain comes from fusing the 52 views in 3D.");

// ------------------------------------------------------------------ 9. other methods (replaces Method-2)
s = pres.addSlide();
title(s, "All other methods we tried", "Kaggle public score (private where known); each row changes one thing from the row above it");
const om = [
  ["Method", "What changed", "Public", "Private"],
  ["Organisers' baseline", "Wiener → PnP-DRUNet → 3DGS", "0.767", ""],
  ["PnP-DRUNet → 3DGS (v1)", "24-iteration HQS with pretrained DRUNet as targets; raw-measurement loss in 3DGS", "0.783", ""],
  ["Unrolled (100 photos)", "learned unrolled reconstructor replaces PnP; + DRUNet σ=5 on renders", "0.879", ""],
  ["u900", "reconstructor trained on 900 DIV2K photos with the score as loss", "0.882", ""],
  ["u900 + flip averaging", "4 exact flips averaged", "0.883", ""],
  ["Indoor fine-tune", "reconstructor fine-tuned on 3,500 Places365 indoor photos", "0.88454", ""],
  ["Indoor + post-DRUNet (frozen)", "extra DRUNet after the 8 stages", "0.88479", "0.80477"],
  ["Scene-type mix", "indoor model for rooms, u900 for object scenes", "0.88499", ""],
  ["4-fit 3DGS ensemble (best public)", "average 4 fits per scene", "0.88683", "0.80657"],
  ["Ensemble, joint post-DRUNet", "post-DRUNet trained together with the reconstructor", "0.88648", "0.80699"],
  ["8-fit ensemble", "8 fits instead of 4: no further gain", "0.88618", "0.80635"],
].map((r, i) => r.map((c, j) => ({ text: c, options: { bold: i === 0, fill: { color: i === 0 ? "DDE7EA" : "FFFFFF" } } })));
s.addTable(om, { x: 0.45, y: 1.4, w: 9.1, colW: [2.55, 4.75, 0.9, 0.9], fontSize: 9.5, border: { type: "solid", pt: 0.5, color: "B8C4C9" }, margin: 0.035 });
box(s, 0.45, 5.2, 9.1, 1.5, NEWTINT);
txt(s, [
  { text: "Tried and dropped (worse on our validation, not submitted or lower): ", options: { bold: true, color: NEW } },
  { text: "multi-view refinement network B1 (overfit its synthetic training scenes); K = 12 stages; DRUNet refiner on 3DGS renders; heavier measurement weight (λm = 1e5 alone); joint fine-tune with the projection (0.8394 → 0.8383 val); reconstructor trained on 900 photos then indoor photos (0.88238). Lesson: our 2-scene validation set sometimes disagreed with Kaggle, so Kaggle decided between close variants." },
], { x: 0.6, y: 5.28, w: 8.8, h: 1.38, fontSize: 10 });
s.addNotes("This one slide replaces Method-2, as requested. We started from the organisers' baseline at 0.767. Replacing plug-and-play with a learned unrolled reconstructor was by far the biggest jump, to about 0.88. After that, better training data, flip averaging, scene routing and the 3DGS ensemble each added a few thousandths. The bottom box lists ideas that did not help.");

// ------------------------------------------------------------------ 10-11. point clouds + splats (template slide 6)
for (const half of [[1, 2, 3, 4], [5, 6, 7, 8]]) {
  s = pres.addSlide();
  title(s, `Input point cloud and output Gaussian splat (scenes ${String(half[0]).padStart(2, "0")}–${String(half[3]).padStart(2, "0")})`);
  half.forEach((n, k) => {
    const sc = `scene_${String(n).padStart(2, "0")}`, info = PC[sc], sp = SP[sc] || {};
    const col = k % 2, row = Math.floor(k / 2), x = 0.45 + col * 4.6, y = 1.1 + row * 2.75;
    img(s, `${sc}_pc_crop.png`, x, y, 2.15, 1.75, { sizing: { type: "contain", w: 2.15, h: 1.75 } });
    img(s, `${sc}_splat_crop.png`, x + 2.25, y, 2.15, 1.75, { sizing: { type: "contain", w: 2.15, h: 1.75 } });
    txt(s, [{ text: `Scene: ${sc}`, options: { bold: true, breakLine: true } },
      { text: `Images: ${info.images}  |  Points: ${info.points.toLocaleString("en-US")} (${info.triangulated} triangulated + 100,000 random)`, options: { breakLine: true } },
      { text: `Splats: ${sp.N ? sp.N.toLocaleString("en-US") : "400,000"}` }], { x, y: y + 1.8, w: 4.4, h: 0.7, fontSize: 9.5, align: "center" });
  });
  txt(s, "Left: sparse/0 input (black = triangulated points, grey = random points (1/6 shown), red = 52 train cameras, blue ▲ = 8 test cameras), plotted with matplotlib. Right: our fitted Gaussians (seed-0 fit, same settings as the submission) rendered from a camera pulled back from the scene, transparent background. The .ply files open in SuperSplat. We used the given points as initialisation.",
    { x: 0.45, y: 6.65, w: 9.1, h: 0.7, fontSize: 9, color: MUTED });
  s.addNotes("For each scene: the input COLMAP points and cameras on the left, our fitted Gaussian splat on the right. We started from exactly the given points. MCMC densification grows the model to its 400,000-Gaussian cap in every scene. If time allows, replace these with COLMAP GUI and SuperSplat screenshots using the .ply files in runs/ppt/scene_XX/.");
}

// ------------------------------------------------------------------ 12-13. qualitative (template slides 7-8)
const QM = [["input", "Input\n(raw meas. 0049)"], ["v1", "PnP-DRUNet\n0.783"], ["unrolled", "Unrolled\n0.879"], ["indoor", "Indoor + flips\n0.885"], ["ens4pf", "4-fit ensemble\n0.887 public"], ["best", "Final (Method-1)\n0.887 / 0.808"]];
for (const half of [[1, 2, 3, 4], [5, 6, 7, 8]]) {
  s = pres.addSlide();
  title(s, `Qualitative results of novel views (scene_${String(half[0]).padStart(2, "0")} to scene_${String(half[3]).padStart(2, "0")})`, "Test view 0048 for every method (test views have no measurement, so the input column shows train view 0049)");
  const qw = 1.38, qg = 0.06, qx = 0.9, qh = qw * 9 / 16;
  QM.forEach((q, i) => txt(s, q[1], { x: qx + i * (qw + qg), y: 1.3, w: qw, h: 0.45, fontSize: 9, bold: i === QM.length - 1, align: "center", color: i === QM.length - 1 ? NEW : INK }));
  half.forEach((n, r) => {
    const sc = `scene_${String(n).padStart(2, "0")}`, y = 1.85 + r * (qh + 0.42);
    txt(s, sc + ([1, 3, 7].includes(n) ? "\n(object)" : "\n(room)"), { x: 0.1, y: y + qh / 2 - 0.25, w: 0.85, h: 0.5, fontSize: 9.5, color: MUTED });
    QM.forEach((q, i) => {
      const x = qx + i * (qw + qg);
      if (i === 0) img(s, `${sc}_meas.png`, x + (qw - qh * 1408 / 1280) / 2, y, qh * 1408 / 1280, qh);
      else img(s, `${sc}_nv_${q[0]}.png`, x, y, qw, qh);
    });
  });
  txt(s, "Numbers under the method names are Kaggle public scores (all 64 views). Our final method and the 4-fit ensemble differ only in the room scenes' reconstructor.", { x: 0.45, y: 7.0, w: 9.1, h: 0.35, fontSize: 9, color: MUTED });
  s.addNotes("Same test viewpoint for every method. From left to right the images get sharper and cleaner: the baseline-style PnP is blurry and blotchy, the learned reconstructor recovers structure, and our final ensemble removes most remaining artefacts.");
}

// ------------------------------------------------------------------ 14. quantitative (template slide 9)
s = pres.addSlide();
title(s, "Quantitative results of novel views");
[["0.88662", "Public score"], ["0.80755", "Private score"], ["#__ / #__", "Public / private rank (from sheet)"]].forEach((st, i) => {
  const x = 0.45 + i * 3.08;
  box(s, x, 1.15, 2.9, 1.35, i < 2 ? TINT : "F3F4F6");
  txt(s, st[0], { x, y: 1.25, w: 2.9, h: 0.7, fontSize: 30, bold: true, align: "center", color: i < 2 ? ACC : MUTED });
  txt(s, st[1], { x, y: 1.95, w: 2.9, h: 0.4, fontSize: 11, align: "center", color: MUTED });
});
s.addTable([
  ["Submission", "Public", "Private"],
  ["submission_ens4_pj_dc_only_rooms_u900_obj_dn5 (final, Method-1)", "0.88662", "0.80755"],
  ["submission_ens4_pj_rooms_u900_obj_dn5 (no projection)", "0.88648", "0.80699"],
  ["submission_ens4_pf_rooms_u900_obj_dn5 (best public)", "0.88683", "0.80657"],
  ["submission_ens8_pf_rooms_u900_obj_dn5 (8 fits)", "0.88618", "0.80635"],
  ["submission_post_frozen_tta4_dn5 (single fit)", "0.88479", "0.80477"],
  ["Organisers' baseline", "0.767", ""],
].map((r, i) => r.map((c) => ({ text: c, options: { bold: i === 0 || i === 1, color: i === 1 ? NEW : INK, fill: { color: i === 0 ? "DDE7EA" : "FFFFFF" } } }))),
  { x: 0.45, y: 2.75, w: 9.1, colW: [6.5, 1.3, 1.3], fontSize: 10.5, border: { type: "solid", pt: 0.5, color: "B8C4C9" }, margin: 0.05 });
txt(s, [{ text: "Contribution(s) of each team member", options: { bold: true, breakLine: true } },
  { text: "Name1 (Rollno1): ", options: { bullet: true, breakLine: true } },
  { text: "Name2 (Rollno2): ", options: { bullet: true, breakLine: true } },
  { text: "Name3 (Rollno3): ", options: { bullet: true } }], { x: 0.45, y: 5.3, w: 9.1, h: 1.6, fontSize: 13 });
s.addNotes("Our final submission scores 0.88662 public and 0.80755 private, the best private score among our submissions, compared with 0.767 for the baseline. Fill in the ranks from the course sheet and each member's contribution.");

pres.writeFile({ fileName: "/home/divya/Pragati/data/runs/ppt/Lensless3DGS_final.pptx" }).then((f) => console.log("wrote", f));
