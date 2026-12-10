const pptxgen = require("pptxgenjs");
const fs = require("fs");
const D = "/home/divya/Pragati/data/runs/ppt/";
const IMG = D + "img/", EQ = D + "eq/";
const M12 = JSON.parse(fs.readFileSync(IMG + "metrics_stage12.json"));
const SYN = JSON.parse(fs.readFileSync(IMG + "synth_metrics.json"));
const PC = JSON.parse(fs.readFileSync(IMG + "pc_info.json"));
const SP = JSON.parse(fs.readFileSync(IMG + "splat_info.json"));
const EQS = JSON.parse(fs.readFileSync(EQ + "sizes.json"));

const pres = new pptxgen();
pres.layout = "LAYOUT_4x3"; // 10 x 7.5 in, same as the course template
pres.theme = { headFontFace: "Calibri", bodyFontFace: "Calibri" };
pres.title = "Self-supervised 3D Gaussian Splatting from lensless measurements";

const NAVY = "0B2530", TEAL = "0F5C6E", AMBER = "F59E0B", ORANGE = "C2410C", INK = "1F2933", MUTED = "667085",
  CARD = "F1F5F7", WARM = "FDF1E7", LINE = "D0D7DD";

// ---------------------------------------------------------------- helpers
const T = (s, text, o) => s.addText(text, Object.assign({ isTextBox: true, margin: 0, color: INK, fontSize: 14, valign: "top" }, o));
function title(s, t, sub) {
  T(s, t, { x: 0.5, y: 0.35, w: 9, h: 0.6, fontSize: t.length > 40 ? 24 : 28, bold: true, color: NAVY, valign: "middle" });
  if (sub) T(s, sub, { x: 0.5, y: 0.98, w: 9, h: 0.35, fontSize: 14, color: MUTED });
}
const card = (s, x, y, w, h, fill = CARD) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill }, rectRadius: 0.1 });
function pic(s, f, x, y, w, h, o = {}) {
  const p = (f.startsWith("/") ? "" : IMG) + f;
  if (fs.existsSync(p)) s.addImage(Object.assign({ path: p, x, y, w, h }, o));
}
const meas = (s, f, x, y, h, boxw) => pic(s, f, x + (boxw - h * 1408 / 1280) / 2, y, h * 1408 / 1280, h); // measurements are 1280x1408
function eq(s, k, x, y, w, white = false) {  // formula image scaled to width w
  const [pw, ph] = EQS[k], h = w * ph / pw;
  s.addImage({ path: EQ + k + (white ? "_w" : "") + ".png", x, y, w, h });
  return h;
}
function badge(s, n, x, y, d = 0.42, fill = AMBER) {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill } });
  T(s, String(n), { x, y, w: d, h: d, fontSize: d * 36, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
}
const arrow = (s, x, y, w = 0.3, h = 0.3, c = TEAL) => s.addShape(pres.shapes.RIGHT_ARROW, { x, y, w, h, fill: { color: c }, line: { color: c } });
function table(s, rows, o, hl = -1) {
  s.addTable(rows.map((r, i) => r.map((c, j) => ({ text: c, options: {
    bold: i === 0 || i === hl, color: i === 0 ? "FFFFFF" : i === hl ? ORANGE : INK,
    fill: { color: i === 0 ? TEAL : i === hl ? WARM : (i % 2 ? "FFFFFF" : "F7F9FA") }, valign: "middle" } }))),
    Object.assign({ fontSize: 13, border: { type: "solid", pt: 0.5, color: LINE }, margin: 0.06 }, o));
}

// ================================================================ 1. title
let s = pres.addSlide();
s.background = { color: NAVY };
["scene_01_meas.png", "scene_02_nv_best.png", "scene_03_nv_best.png", "scene_06_nv_best.png", "scene_07_nv_best.png"].forEach((f, i) => {
  if (i === 0) meas(s, f, 0.45, 0.65, 0.96, 1.7); else pic(s, f, 0.45 + i * 1.85, 0.65, 1.7, 0.96);
});
arrow(s, 2.17, 1.0, 0.16, 0.26, AMBER);
T(s, "a raw lensless recording   →   new viewpoints rendered by our method", { x: 0.45, y: 1.7, w: 9.1, h: 0.3, fontSize: 12, italic: true, color: "9FB7C0" });
T(s, "Self-supervised 3D Gaussian Splatting\nfrom lensless measurements", { x: 0.3, y: 2.35, w: 9.4, h: 1.5, fontSize: 30, bold: true, fontFace: "Cambria", align: "center", color: "FFFFFF", valign: "middle" });
T(s, "Team name\n\nName1 (Rollno1)\nName2 (Rollno2)\nName3 (Rollno3)", { x: 2.5, y: 4.1, w: 5, h: 2.0, fontSize: 18, align: "center", color: "CFE0E6" });
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 1.0, y: 6.4, w: 8, h: 0.55, fill: { color: "123A47" }, line: { color: AMBER, width: 1 }, rectRadius: 0.12 });
T(s, "Kaggle score:  0.887 public  ·  0.808 private     (organisers' baseline: 0.767)", { x: 1.0, y: 6.4, w: 8, h: 0.55, fontSize: 15, bold: true, align: "center", valign: "middle", color: AMBER });
s.addNotes("Fill in team name, names and roll numbers. Opening line: a lensless camera records only a blur. From those blurs we rebuild each scene in 3D and render new viewpoints, scoring 0.887 against the organisers' 0.767.");

// ================================================================ 2. the problem
s = pres.addSlide();
title(s, "The problem in one picture", "A camera with no lens records a blur; we must render sharp new viewpoints");
const p2 = [["scene_02_nv_best.png", "1. The real scene", "what we want to see"], ["psf.png", "2. Lensless camera", "a thin mask instead of a lens: every point spreads over the whole sensor"], ["scene_02_meas.png", "3. What it records", "one blurry recording per viewpoint (this is our only input)"]];
p2.forEach((c, i) => {
  const x = 0.5 + i * 3.1;
  card(s, x, 1.55, 2.8, 2.9);
  if (i === 2) meas(s, c[0], x + 0.15, 1.7, 1.42, 2.5); else pic(s, c[0], x + 0.15, 1.7, 2.5, i === 1 ? 1.42 : 1.42, i === 1 ? { sizing: { type: "cover", w: 2.5, h: 1.42 } } : {});
  T(s, c[1], { x: x + 0.15, y: 3.25, w: 2.5, h: 0.4, fontSize: 16, bold: true, color: NAVY });
  T(s, c[2], { x: x + 0.15, y: 3.65, w: 2.5, h: 1.1, fontSize: 13, color: MUTED });
  if (i < 2) arrow(s, x + 2.83, 3.0, 0.24, 0.3);
});
card(s, 0.5, 4.75, 9, 2.35, WARM);
T(s, [{ text: "Our task  ", options: { bold: true, color: ORANGE } }, { text: "8 scenes × 52 blurry recordings (with camera positions). Render 8 new viewpoints per scene → 64 images." }], { x: 0.75, y: 4.95, w: 8.5, h: 0.7, fontSize: 16 });
T(s, "How it is scored", { x: 0.75, y: 5.85, w: 2.2, h: 0.4, fontSize: 16, bold: true, color: ORANGE });
eq(s, "score", 2.9, 5.75, 4.0);
T(s, "PSNR: pixel accuracy (dB)\nSSIM: structural similarity (0–1)\nHigher is better for both", { x: 7.1, y: 5.7, w: 2.3, h: 1.0, fontSize: 12, color: MUTED });
s.addNotes("Left: a normal view of the scene. Middle: the lensless camera's pattern, called the point-spread function or PSF. Right: what the sensor actually records, just a blur. We get 52 of these blurs per scene plus where the camera was, and must produce sharp images from 8 new camera positions. The score combines PSNR and SSIM, two standard image-quality measures.");

// ================================================================ 3. why it is hard
s = pres.addSlide();
title(s, "Why it is hard: the camera model", "Given by the organisers (forward_model.py)");
card(s, 0.5, 1.55, 9, 1.25);
eq(s, "fwd", 2.3, 1.82, 5.4);
const terms = [["x", "the sharp image we want (360 × 640 pixels)"], ["pad", "place it in the middle of a larger 1280 × 1408 sensor"], ["h  ∗", "blur it with the camera's pattern (PSF)"], ["n", "add sensor noise (25 dB)"], ["clip", "cut values to the range 0 … 1"], ["y", "the recording we are given"]];
terms.forEach((t, i) => {
  const x = 0.5 + (i % 2) * 4.6, y = 3.0 + Math.floor(i / 2) * 0.62;
  T(s, t[0], { x, y, w: 0.8, h: 0.5, fontSize: 18, bold: true, color: TEAL, fontFace: "Cambria", valign: "middle" });
  T(s, t[1], { x: x + 0.85, y, w: 3.6, h: 0.5, fontSize: 14, valign: "middle" });
});
card(s, 0.5, 5.05, 9, 1.85, WARM);
T(s, [{ text: "Key insight", options: { bold: true, color: ORANGE, fontSize: 17, breakLine: true } },
  { text: "The blur permanently wipes out fine detail. No formula can bring it back. A neural network that has seen many real photos must ", options: {} },
  { text: "guess the missing detail", options: { bold: true } }, { text: ".", options: { breakLine: true } },
  { text: "We checked this: removing the noise and clipping improves the score by only 0.014, so the lost detail is the real problem.", options: { fontSize: 13, color: MUTED } }],
  { x: 0.8, y: 5.2, w: 8.4, h: 1.65, fontSize: 16 });
s.addNotes("This is the camera model the organisers gave us. Read it right to left: take the sharp image, put it in the middle of a bigger sensor, blur it with the camera pattern, add noise, clip. The blur removes fine detail completely, so plain maths cannot undo it. We need a learned prior: a network that knows what real images look like.");

// ================================================================ 4. Method-1 overview
s = pres.addSlide();
title(s, "Method-1 (our final method): 4 stages", "Example: scene_01, from the raw recording to a brand-new viewpoint");
const ov = [["scene_01_meas.png", "Raw recording", "input"], ["scene_01_s1_main.png", "Undo the blur", "learned reconstructor"], ["scene_01_s2_tta.png", "Average 4 mirrored solves", "removes artefacts"], ["scene_01_s3_3dgs.png", "Build a 3D model", "Gaussian Splatting, ×4"], ["scene_01_nv_best.png", "New viewpoint", "average + light clean-up"]];
ov.forEach((c, i) => {
  const x = 0.45 + i * 1.86, w = 1.6, h = w * 9 / 16;
  if (i === 0) meas(s, c[0], x, 1.6, h, w); else pic(s, c[0], x, 1.6, w, h);
  if (i > 0) badge(s, i, x + w / 2 - 0.21, 2.62);
  T(s, c[1], { x, y: 3.12, w, h: 0.55, fontSize: 13, bold: true, align: "center", color: NAVY });
  T(s, c[2], { x, y: 3.65, w, h: 0.35, fontSize: 11, align: "center", color: MUTED });
  if (i < 4) arrow(s, x + w + 0.05, 1.93, 0.16, 0.26);
});
T(s, "What is new compared with the organisers' baseline", { x: 0.5, y: 4.3, w: 9, h: 0.4, fontSize: 17, bold: true, color: ORANGE });
const nw = [["Learned reconstructor", "baseline: fixed Wiener filter + generic denoiser.\nOurs: a network trained for this exact camera"], ["Mirror averaging", "solve 4 mirrored copies of each recording and average them"], ["Smarter 3D fitting", "the 3D model must also reproduce the raw recordings; 4 models averaged"]];
nw.forEach((c, i) => {
  const x = 0.5 + i * 3.05;
  card(s, x, 4.85, 2.85, 1.95, WARM);
  T(s, c[0], { x: x + 0.2, y: 4.95, w: 2.45, h: 0.45, fontSize: 15, bold: true, color: NAVY });
  T(s, c[1], { x: x + 0.2, y: 5.45, w: 2.45, h: 1.3, fontSize: 14, color: INK });
});
s.addNotes("Our method has 4 stages. 1: a learned reconstructor turns each blurry recording into an image. 2: we solve 4 mirrored copies and average them, which cancels artefacts. 3: we build a 3D model with Gaussian Splatting from all 52 images of the scene, 4 times. 4: we average the 4 models' renders of the new viewpoint and lightly clean them. The three orange boxes are what differs from the organisers' baseline.");

// ================================================================ 5. Stage 1 explained
s = pres.addSlide();
title(s, "Stage 1: the learned reconstructor", "Alternate two simple steps, 8 times (an ‘unrolled’ optimiser)");
// loop diagram
card(s, 0.5, 1.55, 2.6, 1.0, "E3EEF2"); T(s, "Physics step", { x: 0.5, y: 1.62, w: 2.6, h: 0.45, fontSize: 16, bold: true, align: "center", color: TEAL });
T(s, "agree with the recording", { x: 0.5, y: 2.05, w: 2.6, h: 0.4, fontSize: 12, align: "center", color: MUTED });
card(s, 3.6, 1.55, 2.6, 1.0, WARM); T(s, "Clean-up step", { x: 3.6, y: 1.62, w: 2.6, h: 0.45, fontSize: 16, bold: true, align: "center", color: ORANGE });
T(s, "neural network denoiser", { x: 3.6, y: 2.05, w: 2.6, h: 0.4, fontSize: 12, align: "center", color: MUTED });
arrow(s, 3.15, 1.9, 0.4, 0.3);
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 6.55, y: 1.65, w: 0.95, h: 0.8, fill: { color: NAVY }, line: { color: NAVY }, rectRadius: 0.1 });
T(s, "× 8", { x: 6.55, y: 1.65, w: 0.95, h: 0.8, fontSize: 22, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
arrow(s, 7.6, 1.9, 0.35, 0.3);
pic(s, "scene_01_s1_main.png", 8.0, 1.6, 1.5, 0.84);
// equations with plain captions
badge(s, "A", 0.5, 2.95, 0.42, TEAL);
T(s, "Physics step: find the image x that best explains the recording y, while staying close to the current guess z", { x: 1.05, y: 2.92, w: 8.4, h: 0.5, fontSize: 14 });
eq(s, "data", 1.05, 3.45, 5.6);
T(s, "A = the camera model from the previous slide. Solved exactly with 10 conjugate-gradient iterations.", { x: 1.05, y: 4.0, w: 8.4, h: 0.35, fontSize: 12, color: MUTED });
badge(s, "B", 0.5, 4.5, 0.42, ORANGE);
T(s, "Clean-up step: a denoising network (DRUNet, 32.6 M parameters) removes noise and artefacts", { x: 1.05, y: 4.47, w: 8.4, h: 0.5, fontSize: 14 });
eq(s, "prior", 1.05, 5.0, 3.0);
T(s, "σ = how strongly to clean, starting strong (49) and getting gentler (5)", { x: 4.3, y: 5.02, w: 5.2, h: 0.35, fontSize: 12, color: MUTED });
card(s, 0.5, 5.75, 9, 1.35, WARM);
T(s, [{ text: "Why this beats the baseline: ", options: { bold: true, color: ORANGE } },
  { text: "the baseline uses the same two steps with an off-the-shelf denoiser. We train the denoiser, the step sizes μ and the strengths σ for all 8 rounds together, so the whole chain is tuned for this camera. Same idea as ‘deep unrolling’ / Le-ADMM-U in lensless imaging." }],
  { x: 0.75, y: 5.88, w: 8.5, h: 1.15, fontSize: 13.5 });
s.addNotes("Stage 1 alternates two steps. The physics step finds an image that, when put through the camera model, matches the recording, while staying close to the current guess. It is exact maths. The clean-up step is a neural denoiser. We repeat 8 times. The key difference from the baseline is that the denoiser and all the step settings are trained end to end for this specific camera.");

// ================================================================ 6. training
s = pres.addSlide();
title(s, "How we trained it without any ground truth", "We make our own training pairs: take a photo, simulate the camera, learn to undo it");
const tr = [["synth_gt.png", "A normal photo"], ["synth_meas.png", "Simulated recording"], ["synth_pjdc_tta.png", "Network's answer"]];
tr.forEach((c, i) => {
  const x = 0.5 + i * 3.1, w = 2.7, h = w * 9 / 16;
  if (i === 1) meas(s, c[0], x, 1.55, h, w); else pic(s, c[0], x, 1.55, w, h);
  T(s, c[1], { x, y: 1.55 + h + 0.08, w, h: 0.35, fontSize: 14, bold: true, align: "center", color: NAVY });
  if (i < 2) arrow(s, x + w + 0.08, 1.55 + h / 2 - 0.15, 0.25, 0.3);
});
T(s, "Training goal: maximise the competition score itself", { x: 0.5, y: 3.65, w: 5, h: 0.4, fontSize: 15, bold: true, color: ORANGE });
eq(s, "loss", 5.6, 3.6, 3.9);
table(s, [["Training round", "Photos used", "Used for", "Score on our test scenes"],
  ["1", "100 DIV2K photos", "starting point", "0.8346"],
  ["2  “general model”", "900 DIV2K photos", "object scenes 01, 03, 07", "0.8381"],
  ["3  “indoor model”", "+ 3,500 indoor photos (Places365)", "room scenes 02, 04, 05, 06, 08", "0.8375"]],
  { x: 0.5, y: 4.3, w: 9, colW: [2.0, 2.9, 2.5, 1.6], fontSize: 12.5 });
T(s, "Settings: Adam optimiser, learning rate 3e-5 to 5e-5, batch 2, about 4.5 h on one GPU. Our test scenes are 2 synthetic scenes we built with known answers. No competition images were ever used for training.", { x: 0.5, y: 6.35, w: 9, h: 0.8, fontSize: 12, color: MUTED });
s.addNotes("We never see a clean image of the competition scenes. So we take ordinary photos, pass them through the camera simulator to make fake recordings, and train the network to recover the photo. The loss is literally the competition score. We trained in 3 rounds. The general model is used for object scenes and the indoor model for rooms, because indoor training helped rooms but not objects.");

// ================================================================ 7. room extras
s = pres.addSlide();
title(s, "Stage 1, room scenes only: two extra steps", "These two steps are what separate Method-1 from our next-best method");
card(s, 0.5, 1.55, 4.35, 3.3);
badge(s, "+1", 0.7, 1.72, 0.5, TEAL);
T(s, "Extra clean-up network", { x: 1.35, y: 1.75, w: 3.4, h: 0.45, fontSize: 17, bold: true, color: NAVY });
T(s, "A second denoiser with its own weights, applied once after the 8 rounds. It starts as ‘do nothing’ and learns how much extra cleaning helps.\n\nTrained together with the reconstructor.\nTest score 0.8377 → 0.8389", { x: 0.75, y: 2.35, w: 3.9, h: 2.4, fontSize: 14.5 });
card(s, 5.15, 1.55, 4.35, 3.3, WARM);
badge(s, "+2", 5.35, 1.72, 0.5, ORANGE);
T(s, "Trust-the-data step", { x: 6.0, y: 1.75, w: 3.4, h: 0.45, fontSize: 17, bold: true, color: ORANGE });
T(s, "For every level of detail (frequency):\n•  the camera recorded it well → take it from the recording\n•  the camera destroyed it → keep the network's guess\n\nOnly 16 learned numbers.\nTest score 0.8389 → 0.8394", { x: 5.4, y: 2.35, w: 3.9, h: 2.4, fontSize: 14.5 });
T(s, "The trust-the-data step as a formula", { x: 0.5, y: 5.1, w: 9, h: 0.4, fontSize: 15, bold: true, color: NAVY });
eq(s, "proj", 0.5, 5.6, 5.3);
T(s, "z = the network's image.\nW = how much to trust z at each frequency (learned). Small W: follow the recording y. Large W: keep z.", { x: 6.0, y: 5.5, w: 3.5, h: 1.2, fontSize: 12, color: MUTED });
T(s, "Technical name: a soft range/null-space projection (like DDNM), made noise-aware. Solved with 20 conjugate-gradient iterations.", { x: 0.5, y: 6.75, w: 9, h: 0.5, fontSize: 12, color: MUTED });
s.addNotes("For room scenes we add two steps. First, an extra denoiser trained together with the reconstructor. Second, a trust-the-data step: for each level of detail, if the camera captured it well we take it straight from the recording, otherwise we keep the network's guess. It has only 16 learned numbers. This second step is the only difference between our final method and our next-best method.");

// ================================================================ 8. flips
s = pres.addSlide();
title(s, "Stage 2: average 4 mirrored solves", "Free accuracy from a symmetry of the camera setup");
const fl = [["flip_none.png", "as recorded"], ["flip_h.png", "mirrored left–right"], ["flip_v.png", "mirrored up–down"], ["flip_hv.png", "both"]];
fl.forEach((c, i) => {
  const x = 0.5 + i * 1.62, w = 1.5, h = w * 9 / 16;
  pic(s, c[0], x, 1.6, w, h);
  T(s, c[1], { x, y: 1.6 + h + 0.05, w, h: 0.3, fontSize: 11, align: "center", color: MUTED });
});
arrow(s, 7.0, 1.9, 0.4, 0.35, AMBER);
pic(s, "scene_03_s2_tta.png", 7.55, 1.6, 1.95, 1.1);
T(s, "average", { x: 7.55, y: 2.75, w: 1.95, h: 0.3, fontSize: 12, bold: true, align: "center", color: ORANGE });
card(s, 0.5, 3.35, 9, 1.55);
eq(s, "flip", 2.4, 3.5, 5.2);
T(s, "R = the Stage-1 reconstructor. Mirror the recording, reconstruct, mirror the result back, average the 4.", { x: 0.75, y: 4.45, w: 8.5, h: 0.4, fontSize: 12, color: MUTED, align: "center" });
T(s, [{ text: "Why it is exact: ", options: { bold: true, color: NAVY } }, { text: "the scene sits exactly in the centre of the sensor, so a mirrored recording is a perfect recording of the mirrored scene (we just mirror the PSF too). We checked it numerically (error 1e-7).", options: { breakLine: true } },
  { text: "Why it helps: ", options: { bold: true, color: NAVY } }, { text: "each solve makes slightly different mistakes; averaging cancels them.", options: { breakLine: true } },
  { text: "Result: ", options: { bold: true, color: ORANGE } }, { text: "19 of 20 test views improved; Kaggle 0.8821 → 0.8831. The averaged image is the target for the 3D model." }],
  { x: 0.5, y: 5.1, w: 9, h: 2.0, fontSize: 14, paraSpaceAfter: 6 });
s.addNotes("Because the scene sits in the exact centre of the sensor, flipping the recording and the camera pattern gives an exact new problem. We solve the original and 3 mirrored versions, flip the answers back and average. Each version makes different small mistakes, so averaging removes them.");

// ================================================================ 9. 3DGS + ensemble
s = pres.addSlide();
title(s, "Stages 3–4: build the 3D model and render new views", "3D Gaussian Splatting: the scene as 400,000 small coloured, see-through blobs");
pic(s, "scene_02_splat_crop.png", 0.5, 1.5, 3.0, 2.2, { sizing: { type: "contain", w: 3.0, h: 2.2 } });
T(s, "Our 3D model of scene_02", { x: 0.5, y: 3.72, w: 3.0, h: 0.3, fontSize: 11, align: "center", color: MUTED });
T(s, "Fitting the 3D model", { x: 3.8, y: 1.5, w: 5.7, h: 0.4, fontSize: 17, bold: true, color: NAVY });
T(s, "Start from the given 3D points. Each step, render one of the 52 viewpoints (image I) and push it to:", { x: 3.8, y: 1.92, w: 5.7, h: 0.6, fontSize: 13.5 });
T(s, [{ text: "①  look like the Stage-2 image T", options: { breakLine: true } }, { text: "②  ", options: {} }, { text: "new: ", options: { bold: true, color: ORANGE } }, { text: "reproduce the raw recording y when passed through the camera model A" }], { x: 3.8, y: 2.55, w: 5.7, h: 0.75, fontSize: 13.5 });
eq(s, "gs", 3.8, 3.35, 5.7);
T(s, "15,000 steps, up to 400,000 blobs (gsplat library, MCMC growth), ≈ 4 min per scene", { x: 3.8, y: 3.75, w: 5.7, h: 0.35, fontSize: 11.5, color: MUTED });
card(s, 0.5, 4.35, 9, 2.8, WARM);
badge(s, 4, 0.7, 4.5);
T(s, "Stage 4 (new): average 4 models, then lightly clean", { x: 1.25, y: 4.5, w: 8, h: 0.42, fontSize: 17, bold: true, color: ORANGE });
const ens = ["model 1\nseed 0", "model 2\nseed 1", "model 3\nseed 2", "model 4\nstronger ②"];
ens.forEach((t, i) => { card(s, 0.8 + i * 1.25, 5.15, 1.1, 0.8, "FFFFFF"); T(s, t, { x: 0.8 + i * 1.25, y: 5.18, w: 1.1, h: 0.75, fontSize: 11.5, align: "center", valign: "middle" }); });
arrow(s, 5.85, 5.4, 0.35, 0.3, AMBER);
eq(s, "ens", 6.3, 5.05, 3.0);
T(s, "Each fit is random, so each has different small errors. Averaging the 4 renders, then one gentle denoise, gave our biggest late gain: +0.0018 on Kaggle.", { x: 0.8, y: 6.15, w: 8.5, h: 0.85, fontSize: 13 });
s.addNotes("The 3D model is Gaussian Splatting: hundreds of thousands of small coloured blobs. We fit it so its renders look like our cleaned images, and, new compared with the baseline, so that when passed through the camera model they reproduce the actual raw recordings. That keeps the model honest. We fit 4 models with different random seeds and settings, average their renders of the new viewpoint, and apply a light denoise.");

// ================================================================ 10. outputs of each stage (template)
s = pres.addSlide();
title(s, "Method-1: output of each stage", "Train view 0049 for the stages, test view 0048 for the final new view");
const cols = [["Raw recording", "train 0049"], ["Stage 1: reconstructor", "train 0049"], ["Stage 2: mirror avg.", "train 0049"], ["Stage 3: 3D model", "train 0049"], ["Final new view", "test 0048"]];
const cw = 1.68, cx0 = 1.05, ch = cw * 9 / 16;
cols.forEach((c, i) => T(s, [{ text: c[0], options: { bold: true, breakLine: true, color: NAVY } }, { text: c[1], options: { fontSize: 10.5, color: MUTED } }], { x: cx0 + i * (cw + 0.05), y: 1.5, w: cw, h: 0.5, fontSize: 11.5, align: "center" }));
["scene_01", "scene_03"].forEach((sc, r) => {
  const yy = 2.1 + r * 1.75, m = M12[sc], m3 = SP[sc].s3_meas;
  T(s, sc, { x: 0.3, y: yy + ch / 2 - 0.15, w: 0.75, h: 0.3, fontSize: 12, bold: true, color: MUTED });
  [`${sc}_meas.png`, `${sc}_s1_main.png`, `${sc}_s2_tta.png`, `${sc}_s3_3dgs.png`, `${sc}_nv_best.png`].forEach((f, i) => {
    const x = cx0 + i * (cw + 0.05);
    if (i === 0) meas(s, f, x, yy, ch, cw); else pic(s, f, x, yy, cw, ch);
  });
  const caps = ["input (not scored)", `${m.s1_main[0]} dB · ${m.s1_main[1].toFixed(3)}`, `${m.s2_tta[0]} dB · ${m.s2_tta[1].toFixed(3)}`, `${m3[0]} dB · ${m3[1].toFixed(3)}`, "scored on Kaggle"];
  caps.forEach((c, i) => T(s, c, { x: cx0 + i * (cw + 0.05), y: yy + ch + 0.05, w: cw, h: 0.3, fontSize: 11, align: "center", color: i === 0 || i === 4 ? MUTED : INK }));
});
card(s, 0.5, 5.65, 9, 1.5, WARM);
T(s, [{ text: "How to read the numbers (PSNR · SSIM)", options: { bold: true, color: ORANGE, breakLine: true } },
  { text: "The organisers give no true images for these scenes, so we measure how well each output re-creates the raw recording: pass it through the camera model and compare with y. All stages explain the recording almost equally well. True-image numbers for each stage are on the next slide." }],
  { x: 0.75, y: 5.78, w: 8.5, h: 1.3, fontSize: 13 });
s.addNotes("The two required scenes, stage by stage. The jump from the blur to Stage 1 is the big one visually. There are no true images for competition scenes, so these numbers check consistency with the recording, which every stage satisfies. Next slide shows the true quality gain on our own synthetic scene.");

// ================================================================ 11. GT check
s = pres.addSlide();
title(s, "Does each stage really help? Checked against the true image", "Our synthetic test scene ‘playroom’ (same camera simulator, true image known), view 0049");
const g = [["synth_gt.png", "True image", ""], ["synth_pjdc_main.png", "Stage 1: 8 rounds", SYN.pjdc_main], ["synth_pjdc_full.png", "+ room extras", SYN.pjdc_full], ["synth_pjdc_tta.png", "+ Stage 2 mirrors", SYN.pjdc_tta]];
g.forEach((c, i) => {
  const x = 0.5 + i * 2.3, w = 2.1, h = w * 9 / 16;
  pic(s, c[0], x, 1.55, w, h);
  T(s, c[1], { x, y: 1.55 + h + 0.05, w, h: 0.3, fontSize: 13, bold: true, align: "center", color: NAVY });
  if (c[2]) T(s, `${c[2][0]} dB · SSIM ${c[2][1].toFixed(3)}`, { x, y: 1.55 + h + 0.35, w, h: 0.3, fontSize: 12, align: "center" });
});
s.addChart(pres.charts.BAR, [{ name: "Score", labels: ["Training round 1", "General model", "+ extra clean-up", "+ trust-the-data", "+ mirror average"], values: [0.8346, 0.8381, 0.8389, 0.8394, 0.8408] }],
  { x: 0.5, y: 3.4, w: 5.6, h: 3.7, barDir: "bar", chartColors: [TEAL], valAxisMinVal: 0.83, valAxisMaxVal: 0.842, valAxisLabelFormatCode: "0.000",
    showValue: true, dataLabelFormatCode: "0.0000", dataLabelFontSize: 11, catAxisLabelFontSize: 12, valAxisLabelFontSize: 10, catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
    valGridLine: { color: "E5E7EB", size: 0.5 }, catGridLine: { style: "none" }, showLegend: false, showTitle: true, title: "Average score over 20 test views", titleFontSize: 13, titleFontFace: "+mn-lt", catAxisOrientation: "maxMin" });
card(s, 6.4, 3.4, 3.1, 3.7, WARM);
T(s, [{ text: "Biggest step: Stage 3", options: { bold: true, color: ORANGE, breakLine: true } },
  { text: "Fusing all 52 views in 3D raised the score on this scene from 0.778 (single images) to 0.836 in an earlier test: every 3D point is seen many times.", options: { breakLine: true } },
  { text: " ", options: { breakLine: true } },
  { text: "All bars: same 20 views of 2 synthetic scenes with known true images.", options: { fontSize: 11, color: MUTED } }],
  { x: 6.6, y: 3.55, w: 2.75, h: 3.45, fontSize: 13 });
s.addNotes("On our own synthetic scene we know the true image, so we can score every stage. Each Stage-1 addition helps a little, mirror averaging adds more, and the 3D fusion in Stage 3 gives the largest jump.");

// ================================================================ 12. next-best method
s = pres.addSlide();
title(s, "Our next-best method, and how it differs", "Same 4 stages; only the reconstructor for the 5 room scenes is different");
const nb = [
  { head: "Method-1 (final)", fill: WARM, c: ORANGE, img: "scene_04_nv_best.png", lines: ["Room reconstructor: indoor model + extra clean-up network trained together + trust-the-data step", "Object scenes: general model", "4 averaged 3D models + clean-up"], pub: "0.88662", prv: "0.80755" },
  { head: "Next-best method", fill: CARD, c: TEAL, img: "scene_04_nv_ens4pf.png", lines: ["Room reconstructor: indoor model + extra clean-up network trained alone (rest frozen), no trust-the-data step", "Object scenes: general model", "4 averaged 3D models + clean-up"], pub: "0.88683", prv: "0.80657" },
];
nb.forEach((m, i) => {
  const x = 0.5 + i * 4.6;
  card(s, x, 1.5, 4.4, 4.45, m.fill);
  T(s, m.head, { x: x + 0.2, y: 1.6, w: 4, h: 0.45, fontSize: 18, bold: true, color: m.c });
  pic(s, m.img, x + 0.2, 2.1, 4.0, 2.25);
  T(s, m.lines.map((l, j) => ({ text: l, options: { bullet: true, breakLine: j < 2, paraSpaceAfter: 3 } })), { x: x + 0.2, y: 4.45, w: 4.0, h: 1.45, fontSize: 12 });
  T(s, [{ text: "public  ", options: { color: MUTED, fontSize: 12 } }, { text: m.pub, options: { bold: true } }, { text: "     private  ", options: { color: MUTED, fontSize: 12 } }, { text: m.prv, options: { bold: true } }],
    { x: x + 0.2, y: 6.05, w: 4.0, h: 0.4, fontSize: 18, color: m.c });
});
T(s, "Both shown on scene_04, test view 0048. On the public part of the test set they tie (0.0002 apart); on the larger hidden part Method-1 wins by 0.001, so the trust-the-data step generalises better. That is why Method-1 is our final choice.", { x: 0.5, y: 6.55, w: 9, h: 0.7, fontSize: 12.5, color: INK });
s.addNotes("Our next-best method is identical except for the room scenes' reconstructor: its extra clean-up network was trained alone, and it has no trust-the-data step. Publicly they tie. On the hidden private test set, Method-1 is better by 0.001, so we chose it as the final method.");

// ================================================================ 13. all other methods (replaces Method-2)
s = pres.addSlide();
title(s, "Everything else we tried", "Kaggle public score as we added one idea at a time");
s.addChart(pres.charts.BAR, [{ name: "Public score", labels: ["Organisers' baseline", "Generic denoiser (PnP) → 3D", "Learned reconstructor", "+ trained on 900 photos", "+ mirror averaging", "+ indoor photos (all scenes)", "+ separate room / object models", "+ 4 averaged 3D models"],
  values: [0.767, 0.783, 0.879, 0.882, 0.883, 0.8845, 0.885, 0.8868] }],
  { x: 0.4, y: 1.4, w: 5.9, h: 5.0, barDir: "bar", chartColors: [TEAL], valAxisMinVal: 0.75, valAxisMaxVal: 0.9, valAxisLabelFormatCode: "0.00",
    showValue: true, dataLabelFormatCode: "0.000", dataLabelFontSize: 11, catAxisLabelFontSize: 11.5, valAxisLabelFontSize: 10, catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
    valGridLine: { color: "E5E7EB", size: 0.5 }, catGridLine: { style: "none" }, showLegend: false, catAxisOrientation: "maxMin" });
card(s, 6.55, 1.45, 2.95, 1.45, "E3EEF2");
T(s, [{ text: "Biggest win", options: { bold: true, color: TEAL, breakLine: true } }, { text: "replacing the generic denoiser with our trained reconstructor: +0.096" }], { x: 6.7, y: 1.55, w: 2.7, h: 1.3, fontSize: 14 });
card(s, 6.55, 3.05, 2.95, 3.35, WARM);
T(s, [{ text: "Did not help", options: { bold: true, color: ORANGE, breakLine: true } },
  ...["8 instead of 4 averaged 3D models", "extra network to refine views using neighbouring views (overfit)", "12 rounds instead of 8", "training the trust-the-data step together with everything"].map((t, i, a) => ({ text: t, options: { bullet: true, breakLine: i < a.length - 1, fontSize: 13, paraSpaceAfter: 4 } }))],
  { x: 6.7, y: 3.15, w: 2.7, h: 3.2, fontSize: 14 });
T(s, "Each bar adds one change to the bar above it. Scores are on all 64 test views.", { x: 0.5, y: 6.6, w: 9, h: 0.4, fontSize: 12, color: MUTED });
s.addNotes("This slide replaces Method-2 and summarises everything else. The baseline is 0.767. A generic denoiser gives 0.783. Switching to our trained reconstructor is the big jump to 0.879. Then more training photos, mirror averaging, indoor photos for rooms, separate models for rooms and objects, and averaging 4 3D models each add a little. On the right, what did not help.");

// ================================================================ 14-15. point clouds + splats
for (const half of [[1, 2, 3, 4], [5, 6, 7, 8]]) {
  s = pres.addSlide();
  title(s, `Input point cloud and output Gaussian splat`, `scene_0${half[0]} to scene_0${half[3]}`);
  half.forEach((n, k) => {
    const sc = `scene_0${n}`, info = PC[sc], x = 0.4 + (k % 2) * 4.7, y = 1.45 + Math.floor(k / 2) * 2.65;
    card(s, x, y, 4.5, 2.5);
    pic(s, `${sc}_pc_crop.png`, x + 0.1, y + 0.1, 2.1, 1.65, { sizing: { type: "contain", w: 2.1, h: 1.65 } });
    pic(s, `${sc}_splat_crop.png`, x + 2.3, y + 0.1, 2.1, 1.65, { sizing: { type: "contain", w: 2.1, h: 1.65 } });
    T(s, `Scene: ${sc}`, { x: x + 0.15, y: y + 1.82, w: 4.2, h: 0.3, fontSize: 12.5, bold: true, color: NAVY });
    T(s, `Images: ${info.images}   ·   Points: ${info.points.toLocaleString("en-US")} (${info.triangulated} real + 100,000 random)   ·   Splats: ${SP[sc].N.toLocaleString("en-US")}`, { x: x + 0.15, y: y + 2.12, w: 4.2, h: 0.4, fontSize: 10.5 });
  });
  T(s, "Left: given input (black = real triangulated points, grey = random points, red = 52 cameras, blue ▲ = 8 test cameras). Right: our fitted Gaussians, seen from further back. We used the given points to start.", { x: 0.4, y: 6.8, w: 9.2, h: 0.55, fontSize: 11, color: MUTED });
  s.addNotes("For each scene: the starting points and cameras on the left, our final 3D Gaussian model on the right. Every scene grows to the 400,000-blob limit. Scenes 01, 03 and 07 are objects photographed in an orbit; the others are rooms.");
}

// ================================================================ 16-17. qualitative
const QM = [["input", "Input recording\n(train 0049)"], ["v1", "Generic denoiser\n0.783"], ["unrolled", "Learned recon.\n0.879"], ["indoor", "+ indoor + mirrors\n0.885"], ["ens4pf", "Next-best\n0.887"], ["best", "Method-1 (final)\n0.887 / 0.808"]];
for (const half of [[1, 2, 3, 4], [5, 6, 7, 8]]) {
  s = pres.addSlide();
  title(s, `Qualitative results of novel views (scene_0${half[0]} to scene_0${half[3]})`, "Test view 0048 for each method; number = Kaggle public score");
  const qw = 1.4, qx = 0.95, qh = qw * 9 / 16;
  QM.forEach((q, i) => T(s, q[1], { x: qx + i * (qw + 0.05), y: 1.45, w: qw, h: 0.5, fontSize: 11, bold: true, align: "center", color: i === 5 ? ORANGE : NAVY }));
  half.forEach((n, r) => {
    const sc = `scene_0${n}`, y = 2.05 + r * (qh + 0.3);
    T(s, [{ text: sc, options: { bold: true, breakLine: true } }, { text: [1, 3, 7].includes(n) ? "object" : "room", options: { color: MUTED } }], { x: 0.15, y: y + qh / 2 - 0.25, w: 0.8, h: 0.5, fontSize: 11 });
    QM.forEach((q, i) => { const x = qx + i * (qw + 0.05); if (i === 0) meas(s, `${sc}_meas.png`, x, y, qh, qw); else pic(s, `${sc}_nv_${q[0]}.png`, x, y, qw, qh); });
    if (r === 0) s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: qx + 5 * (qw + 0.05) - 0.04, y: 1.42, w: qw + 0.08, h: 4 * (qh + 0.3) + 0.6, fill: { color: "FFFFFF", transparency: 100 }, line: { color: ORANGE, width: 1.5 }, rectRadius: 0.06 });
  });
  s.addNotes("Same new viewpoint for each method, left to right in the order we developed them. The generic denoiser is blurry and blotchy; the learned reconstructor recovers structure; the final method is the cleanest.");
}

// ================================================================ 18. quantitative
s = pres.addSlide();
title(s, "Quantitative results of novel views");
[["0.88662", "Public score"], ["0.80755", "Private score"], ["# __  /  # __", "Public / private rank\n(from course sheet)"]].forEach((st, i) => {
  const x = 0.5 + i * 3.05;
  card(s, x, 1.2, 2.85, 1.5, i < 2 ? "E3EEF2" : CARD);
  T(s, st[0], { x, y: 1.28, w: 2.85, h: 0.75, fontSize: 32, bold: true, align: "center", valign: "middle", color: i < 2 ? TEAL : MUTED });
  T(s, st[1], { x, y: 2.05, w: 2.85, h: 0.6, fontSize: 12, align: "center", color: MUTED });
});
table(s, [["Method", "Public", "Private"],
  ["Method-1 (final): room extras incl. trust-the-data, 4 averaged 3D models", "0.88662", "0.80755"],
  ["Same, but without the trust-the-data step", "0.88648", "0.80699"],
  ["Next-best: extra clean-up trained alone, 4 averaged 3D models", "0.88683", "0.80657"],
  ["Next-best with 8 averaged 3D models", "0.88618", "0.80635"],
  ["Indoor model + extra clean-up, a single 3D model", "0.88479", "0.80477"],
  ["Organisers' baseline", "0.767", "–"]], { x: 0.5, y: 2.95, w: 9, colW: [6.6, 1.2, 1.2], fontSize: 12.5 }, 1);
T(s, [{ text: "Contribution(s) of each team member", options: { bold: true, color: NAVY, breakLine: true } },
  { text: "Name1 (Rollno1): ", options: { bullet: true, breakLine: true } }, { text: "Name2 (Rollno2): ", options: { bullet: true, breakLine: true } }, { text: "Name3 (Rollno3): ", options: { bullet: true } }],
  { x: 0.5, y: 5.75, w: 9, h: 1.45, fontSize: 14 });
s.addNotes("Final: 0.88662 public and 0.80755 private, our best private score, against 0.767 for the baseline. Fill in ranks from the course sheet and member contributions.");

// ================================================================ 19. glossary (appendix)
s = pres.addSlide();
title(s, "Appendix: glossary of terms", "Plain-English meaning of every technical word in this deck");
const G = [
  ["Lensless camera", "a thin patterned mask instead of a lens; the image must be computed"],
  ["PSF (h)", "point-spread function: the pattern one point of light makes on the sensor"],
  ["Measurement / recording (y)", "what the sensor records: a large blur, 1280 × 1408 pixels"],
  ["PSNR / SSIM", "image-quality scores: pixel accuracy (dB) / structural similarity (0–1)"],
  ["Null space", "image detail the camera loses completely; only a learned prior can guess it"],
  ["Prior / denoiser", "a network that knows what natural images look like and removes noise"],
  ["DRUNet", "a widely used U-Net denoising network (Zhang et al.)"],
  ["Unrolled HQS", "repeat ‘physics + clean-up’ steps a fixed number of times, trained end to end"],
  ["Conjugate gradient (CG)", "a fast standard method to solve the physics step's equations"],
  ["Mirror averaging (TTA)", "test-time augmentation: solve flipped copies and average"],
  ["3D Gaussian Splatting", "a 3D scene made of many coloured, see-through blobs that renders fast"],
  ["Seed", "the random starting choice of a fit; different seeds give slightly different models"],
  ["Public / private score", "Kaggle scores on the visible part / the hidden part of the test set"],
];
G.forEach((g, i) => {
  const y = 1.45 + i * 0.44;
  if (i % 2 === 0) s.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: y - 0.03, w: 9, h: 0.44, fill: { color: "F7F9FA" }, line: { color: "F7F9FA" } });
  T(s, g[0], { x: 0.65, y, w: 2.75, h: 0.38, fontSize: 13.5, bold: true, color: TEAL, valign: "middle" });
  T(s, g[1], { x: 3.45, y, w: 6.0, h: 0.38, fontSize: 13, valign: "middle" });
});
s.addNotes("Reference slide; not needed in the talk. Use it to answer questions.");

pres.writeFile({ fileName: D + "Lensless3DGS_final_v2.pptx" }).then((f) => console.log("wrote", f));
