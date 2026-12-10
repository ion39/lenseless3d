// In-depth, self-explanatory deck. node build3.js  (NODE_PATH must contain pptxgenjs)
const pptxgen = require("pptxgenjs");
const fs = require("fs");
const D = "/home/divya/Pragati/data/runs/ppt/";
const IMG = D + "img/", IMG2 = D + "img2/", EQ = D + "eq/";
const M12 = JSON.parse(fs.readFileSync(IMG + "metrics_stage12.json"));
const SYN = JSON.parse(fs.readFileSync(IMG + "synth_metrics.json"));
const PC = JSON.parse(fs.readFileSync(IMG + "pc_info.json"));
const SP = JSON.parse(fs.readFileSync(IMG + "splat_info.json"));
const X = JSON.parse(fs.readFileSync(IMG2 + "info.json"));
const EQS = JSON.parse(fs.readFileSync(EQ + "sizes.json"));

const pres = new pptxgen();
pres.layout = "LAYOUT_4x3";
pres.theme = { headFontFace: "Calibri", bodyFontFace: "Calibri" };
pres.title = "Self-supervised 3D Gaussian Splatting from lensless measurements";

const NAVY = "0B2530", TEAL = "0F5C6E", AMBER = "F59E0B", ORANGE = "C2410C", INK = "1F2933", MUTED = "667085",
  CARD = "F1F5F7", WARM = "FDF1E7", ICE = "E3EEF2", LINE = "D0D7DD";

// ---------------------------------------------------------------- helpers
const T = (s, text, o) => s.addText(text, Object.assign({ isTextBox: true, margin: 0, color: INK, fontSize: 14, valign: "top" }, o));
let SEC = "";
function slide(sec) { const s = pres.addSlide(); if (sec) SEC = sec; return s; }
function footer(s) { if (SEC) T(s, SEC, { x: 0.5, y: 7.12, w: 6, h: 0.25, fontSize: 9, color: "98A2B3" }); }
function title(s, t, sub) {
  T(s, t, { x: 0.5, y: 0.32, w: 9, h: 0.6, fontSize: t.length > 42 ? 24 : 28, bold: true, color: NAVY, valign: "middle" });
  if (sub) T(s, sub, { x: 0.5, y: 0.95, w: 9, h: 0.35, fontSize: 14, color: MUTED });
  footer(s);
}
const card = (s, x, y, w, h, fill = CARD) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill }, rectRadius: 0.1 });
function pic(s, f, x, y, w, h, o = {}) {
  const p = f.startsWith("/") ? f : (fs.existsSync(IMG2 + f) ? IMG2 + f : IMG + f);
  if (fs.existsSync(p)) s.addImage(Object.assign({ path: p, x, y, w, h }, o)); else console.log("missing", f);
}
const meas = (s, f, x, y, h, boxw) => pic(s, f, x + (boxw - h * 1408 / 1280) / 2, y, h * 1408 / 1280, h);
function eq(s, k, x, y, w, white = false) {
  const [pw, ph] = EQS[k], h = w * ph / pw;
  s.addImage({ path: EQ + k + (white ? "_w" : "") + ".png", x, y, w, h });
  return h;
}
function badge(s, n, x, y, d = 0.42, fill = AMBER) {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { color: fill } });
  T(s, String(n), { x, y, w: d, h: d, fontSize: Math.round(d * 34), bold: true, color: "FFFFFF", align: "center", valign: "middle" });
}
const arrow = (s, x, y, w = 0.3, h = 0.3, c = TEAL) => s.addShape(pres.shapes.RIGHT_ARROW, { x, y, w, h, fill: { color: c }, line: { color: c } });
const down = (s, x, y, w = 0.3, h = 0.3, c = TEAL) => s.addShape(pres.shapes.DOWN_ARROW, { x, y, w, h, fill: { color: c }, line: { color: c } });
function table(s, rows, o, hl = -1) {
  s.addTable(rows.map((r, i) => r.map((c) => ({ text: c, options: {
    bold: i === 0 || i === hl, color: i === 0 ? "FFFFFF" : i === hl ? ORANGE : INK,
    fill: { color: i === 0 ? TEAL : i === hl ? WARM : (i % 2 ? "FFFFFF" : "F7F9FA") }, valign: "middle" } }))),
    Object.assign({ fontSize: 13, border: { type: "solid", pt: 0.5, color: LINE }, margin: 0.06 }, o));
}
const chartBase = () => ({ catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", titleFontFace: "+mn-lt", legendFontFace: "+mn-lt",
  catAxisLabelFontSize: 11, valAxisLabelFontSize: 10, catAxisLabelColor: "475467", valAxisLabelColor: "475467",
  valGridLine: { color: "E5E7EB", size: 0.5 }, catGridLine: { style: "none" }, titleFontSize: 13, titleColor: "344054" });
function bullets(arr, size = 14, color = INK) {
  return arr.map((t, i) => {
    const runs = Array.isArray(t) ? t : [{ text: t }], last = i === arr.length - 1;
    return runs.map((r, j) => ({ text: r.text, options: Object.assign({ fontSize: size, color }, r.options || {},
      j === 0 ? { bullet: { indent: 14 }, paraSpaceAfter: 5 } : {}, j === runs.length - 1 && !last ? { breakLine: true } : {}) }));
  }).flat();
}
const B = (t, c) => ({ text: t, options: Object.assign({ bold: true }, c ? { color: c } : {}) });
const N = (t) => ({ text: t });
function divider(num, head, sub, f) {
  const s = slide(`${num} · ${head}`);
  s.background = { color: NAVY };
  T(s, String(num).padStart(2, "0"), { x: 0.6, y: 1.9, w: 3, h: 1.2, fontSize: 72, bold: true, color: AMBER });
  T(s, head, { x: 0.6, y: 3.1, w: 8.8, h: 0.9, fontSize: 38, bold: true, color: "FFFFFF" });
  T(s, sub, { x: 0.6, y: 4.0, w: 8.4, h: 1.2, fontSize: 17, color: "B7CBD3" });
  if (f) f(s);
  return s;
}

// ================================================================ 1. title
let s = slide("");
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

// ================================================================ 2. roadmap
s = slide("");
title(s, "Roadmap of this talk");
const rm = [["1", "The problem", "What a lensless camera records, and why simple maths cannot undo it", TEAL],
  ["2", "Method-1 (final)", "4 stages: learned reconstructor → mirror averaging → 3D Gaussian Splatting → averaging 4 models", ORANGE],
  ["3", "Next-best method and other approaches", "What else we tried, what worked, what did not, and why", TEAL],
  ["4", "Results", "Point clouds, 3D models, new views of all 8 scenes, Kaggle scores", ORANGE]];
rm.forEach((r, i) => {
  const y = 1.45 + i * 1.38;
  card(s, 0.5, y, 9, 1.2, i % 2 ? WARM : CARD);
  badge(s, r[0], 0.8, y + 0.3, 0.6, r[3]);
  T(s, r[1], { x: 1.7, y: y + 0.18, w: 7.5, h: 0.45, fontSize: 20, bold: true, color: NAVY });
  T(s, r[2], { x: 1.7, y: y + 0.65, w: 7.6, h: 0.45, fontSize: 14, color: MUTED });
});
s.addNotes("The talk has four parts: the problem, our final method in depth, the next-best method and everything else we tried, and the results.");

// ================================================================ section 1
divider(1, "The problem", "A camera without a lens, 52 blurry recordings per scene, and 8 new viewpoints to render");

// ---------------------------------------------------------------- the problem in one picture
s = slide();
title(s, "The task in one picture", "A camera with no lens records a blur; we must render sharp new viewpoints");
const p2 = [["scene_02_nv_best.png", "1. The real scene", "what we want to see"], ["psf.png", "2. Lensless camera", "a thin mask instead of a lens: every point of light spreads over the whole sensor"], ["scene_02_meas.png", "3. What it records", "one blurry recording per viewpoint, our only input"]];
p2.forEach((c, i) => {
  const x = 0.5 + i * 3.1;
  card(s, x, 1.55, 2.8, 2.9);
  if (i === 2) meas(s, c[0], x + 0.15, 1.7, 1.42, 2.5); else pic(s, c[0], x + 0.15, 1.7, 2.5, 1.42, i === 1 ? { sizing: { type: "cover", w: 2.5, h: 1.42 } } : {});
  T(s, c[1], { x: x + 0.15, y: 3.25, w: 2.5, h: 0.4, fontSize: 16, bold: true, color: NAVY });
  T(s, c[2], { x: x + 0.15, y: 3.65, w: 2.5, h: 0.75, fontSize: 13, color: MUTED });
  if (i < 2) arrow(s, x + 2.83, 3.0, 0.24, 0.3);
});
card(s, 0.5, 4.75, 9, 2.25, WARM);
T(s, [B("What we get  ", ORANGE), N("8 scenes. Per scene: 52 blurry recordings, where the camera was for each, and a rough 3D point cloud.")], { x: 0.75, y: 4.9, w: 8.5, h: 0.6, fontSize: 15 });
T(s, [B("What we must output  ", ORANGE), N("sharp images from 8 new camera positions per scene → 64 images, submitted to Kaggle.")], { x: 0.75, y: 5.5, w: 8.5, h: 0.6, fontSize: 15 });
T(s, "Scored by", { x: 0.75, y: 6.2, w: 1.4, h: 0.4, fontSize: 15, bold: true, color: ORANGE });
eq(s, "score", 2.1, 6.1, 3.6);
T(s, "PSNR: pixel accuracy in dB; SSIM: structural similarity, 0 to 1. Higher is better.", { x: 6.0, y: 6.12, w: 3.3, h: 0.7, fontSize: 12, color: MUTED });
s.addNotes("Left: a normal view of the scene. Middle: the camera's mask pattern. Right: what the sensor records. We get 52 such blurs per scene plus the camera positions, and must produce sharp images from 8 new positions. The score mixes PSNR and SSIM.");

// ---------------------------------------------------------------- camera model step by step
s = slide();
title(s, "How the camera turns a scene into a blur", "The organisers' camera model, applied step by step to one of our test images");
const fw = [["fwd_0_x.png", "x", "the sharp image\n360 × 640", 16 / 9], ["fwd_1_pad.png", "pad", "put it in the middle of the 1280 × 1408 sensor", 1408 / 1280], ["fwd_2_blur.png", "h ∗", "blur with the PSF: every pixel spreads everywhere", 1408 / 1280], ["fwd_3_noisy.png", "+ n, clip", "add 25 dB sensor noise, cut to 0…1 → y", 1408 / 1280]];
let fx = 0.5;
fw.forEach((c, i) => {
  const h = 1.45, w = h * c[3];
  pic(s, c[0], fx, 1.55, w, h);
  T(s, c[1], { x: fx, y: 3.08, w, h: 0.38, fontSize: 18, bold: true, color: TEAL, align: "center", fontFace: "Cambria" });
  T(s, c[2], { x: fx - 0.05, y: 3.45, w: w + 0.1, h: 0.75, fontSize: 11.5, color: MUTED, align: "center" });
  if (i < 3) arrow(s, fx + w + 0.06, 2.12, 0.2, 0.28);
  fx += w + 0.32;
});
card(s, 0.5, 4.4, 9, 1.0);
eq(s, "fwd", 2.6, 4.6, 4.8);
card(s, 0.5, 5.6, 9, 1.45, WARM);
T(s, [B("Two things to notice", ORANGE), { text: "", options: { breakLine: true } },
  ...bullets(["The recording is 1280 × 1408 but the scene is only 360 × 640: the blur spreads light far outside the scene area.",
    "Noise is about 0.005 per pixel, small compared with the signal. The real difficulty is the blur itself (next slide)."], 13.5)],
  { x: 0.75, y: 5.7, w: 8.5, h: 1.3, fontSize: 15 });
s.addNotes("This is exactly what the camera model does, shown on an image where we know the answer. Pad, blur with the camera pattern, add a little noise, clip. The output looks like a soft glow with almost no visible structure.");

// ---------------------------------------------------------------- why inversion fails
s = slide();
title(s, "Why simple de-blurring fails", "The camera keeps coarse shapes but almost erases fine detail");
pic(s, "psf_zoom.png", 0.5, 1.5, 2.7, 1.8);
T(s, "The PSF (zoomed): the light pattern from one point", { x: 0.5, y: 3.33, w: 2.7, h: 0.5, fontSize: 11.5, color: MUTED, align: "center" });
pic(s, "psf_spectrum.png", 3.45, 1.5, 1.98, 1.8);
T(s, "Its frequency spectrum: bright centre = coarse detail kept", { x: 3.3, y: 3.33, w: 2.3, h: 0.5, fontSize: 11.5, color: MUTED, align: "center" });
const rad = X.H_radial.slice(0, 32).map((v) => Math.max(v / X.H_radial[0], 1e-3));
s.addChart(pres.charts.LINE, [{ name: "camera strength", labels: rad.map((_, i) => (i % 8 === 0 ? `${Math.round(i / 40 * 100)}%` : "")), values: rad }],
  Object.assign(chartBase(), { x: 5.7, y: 1.4, w: 3.85, h: 2.4, chartColors: [TEAL], lineSize: 2, lineDataSymbol: "none", valAxisLogScaleBase: 10, valAxisMinVal: 0.001, valAxisMaxVal: 1,
    showLegend: false, showTitle: true, title: "How much of each detail level survives", catAxisTitle: "coarse → fine detail", showCatAxisTitle: true, catAxisTitleFontSize: 10, valAxisLabelFormatCode: "0.###" }));
const wr = [["synth_wiener.png", "Classic Wiener de-blur", X.synth_wiener], ["synth_pjdc_main.png", "Our learned reconstructor", SYN.pjdc_main.concat([0])], ["synth_gt.png", "True image", null]];
wr.forEach((c, i) => {
  const x = 0.5 + i * 3.05, w = 2.85, h = w * 9 / 16;
  pic(s, c[0], x, 4.05, w, h);
  T(s, c[1] + (c[2] ? `   ${c[2][0]} dB` : ""), { x, y: 4.05 + h + 0.05, w, h: 0.32, fontSize: 13, bold: true, align: "center", color: i === 1 ? ORANGE : NAVY });
});
T(s, "Fine detail arrives about 100× weaker than coarse detail and sinks below the noise. Dividing it back out (Wiener) amplifies noise; a learned prior has to fill it in instead.", { x: 0.5, y: 6.1, w: 9, h: 0.8, fontSize: 13.5 });
s.addNotes("Top: the camera pattern, its frequency spectrum, and a plot of how much of each level of detail survives. Fine detail is about 100 times weaker and gets buried in noise. The classic fix, Wiener deconvolution, divides it back out and amplifies noise: 17.5 dB. Our learned reconstructor reaches 24.3 dB on the same image.");

// ================================================================ section 2
divider(2, "Method-1: our final method", "Learned reconstructor  →  mirror averaging  →  3D Gaussian Splatting  →  average of 4 models");

// ---------------------------------------------------------------- overview
s = slide();
title(s, "Method-1 at a glance: 4 stages", "Example: scene_01, from the raw recording to a brand-new viewpoint");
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
  T(s, c[0], { x: x + 0.2, y: 4.98, w: 2.45, h: 0.45, fontSize: 15, bold: true, color: NAVY });
  T(s, c[1], { x: x + 0.2, y: 5.45, w: 2.45, h: 1.3, fontSize: 14 });
});
s.addNotes("The whole method on one slide. 1: a learned reconstructor turns each blurry recording into an image. 2: we solve 4 mirrored copies and average, which cancels artefacts. 3: we build a 3D Gaussian Splatting model from the 52 images, 4 times. 4: we average the 4 models' renders and lightly clean them. The orange boxes are what differs from the baseline.");

// ---------------------------------------------------------------- stage 1: concept
s = slide();
title(s, "Stage 1: the learned reconstructor", "Alternate two simple steps, 8 times (an ‘unrolled’ optimiser)");
card(s, 0.5, 1.55, 2.6, 1.0, ICE); T(s, "Physics step", { x: 0.5, y: 1.62, w: 2.6, h: 0.45, fontSize: 16, bold: true, align: "center", color: TEAL });
T(s, "agree with the recording", { x: 0.5, y: 2.05, w: 2.6, h: 0.4, fontSize: 12, align: "center", color: MUTED });
card(s, 3.6, 1.55, 2.6, 1.0, WARM); T(s, "Clean-up step", { x: 3.6, y: 1.62, w: 2.6, h: 0.45, fontSize: 16, bold: true, align: "center", color: ORANGE });
T(s, "neural network denoiser", { x: 3.6, y: 2.05, w: 2.6, h: 0.4, fontSize: 12, align: "center", color: MUTED });
arrow(s, 3.15, 1.9, 0.4, 0.3);
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 6.55, y: 1.65, w: 0.95, h: 0.8, fill: { color: NAVY }, line: { color: NAVY }, rectRadius: 0.1 });
T(s, "× 8", { x: 6.55, y: 1.65, w: 0.95, h: 0.8, fontSize: 22, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
arrow(s, 7.6, 1.9, 0.35, 0.3);
pic(s, "scene_01_s1_main.png", 8.0, 1.6, 1.5, 0.84);
badge(s, "A", 0.5, 2.95, 0.42, TEAL);
T(s, "Physics step: find the image x that best explains the recording y, while staying close to the current guess z", { x: 1.05, y: 2.92, w: 8.4, h: 0.5, fontSize: 14 });
eq(s, "data", 1.05, 3.45, 5.6);
T(s, "A = the camera model. μ = how much to trust the current guess (learned). Solved exactly with 10 conjugate-gradient iterations.", { x: 1.05, y: 4.0, w: 8.4, h: 0.35, fontSize: 12, color: MUTED });
badge(s, "B", 0.5, 4.5, 0.42, ORANGE);
T(s, "Clean-up step: a denoising network (DRUNet, 32.6 M parameters) removes noise and artefacts", { x: 1.05, y: 4.47, w: 8.4, h: 0.5, fontSize: 14 });
eq(s, "prior", 1.05, 5.0, 3.0);
T(s, "σ = how strongly to clean (learned per round)", { x: 4.3, y: 5.02, w: 5.2, h: 0.35, fontSize: 12, color: MUTED });
card(s, 0.5, 5.75, 9, 1.3, WARM);
T(s, [B("Why this beats the baseline: ", ORANGE), N("the baseline uses the same two steps with an off-the-shelf denoiser and hand-picked settings. We train the denoiser and all 16 settings (μ and σ for each of the 8 rounds) together, so the whole chain is tuned for this camera. This idea is called ‘deep unrolling’.")],
  { x: 0.75, y: 5.88, w: 8.5, h: 1.1, fontSize: 13.5 });
s.addNotes("Stage 1 alternates two steps. The physics step finds an image that, after the camera model, matches the recording while staying close to the current guess; it is exact maths. The clean-up step is a neural denoiser. Repeated 8 times. Everything is trained end to end for this camera.");

// ---------------------------------------------------------------- stage 1: inside the 8 rounds
s = slide();
title(s, "Inside Stage 1: the image after each of the 8 rounds", "Our synthetic test image (true answer known); PSNR after each clean-up step");
X.stages.forEach((st, i) => {
  const x = 0.5 + (i % 4) * 2.27, y = 1.5 + Math.floor(i / 4) * 1.63, w = 2.1, h = w * 9 / 16;
  pic(s, `stage${st.k}_z.png`, x, y, w, h);
  T(s, `round ${st.k}:  ${st.z[0]} dB`, { x, y: y + h + 0.03, w, h: 0.3, fontSize: 12, bold: i === 7, align: "center", color: i === 7 ? ORANGE : INK });
});
s.addChart(pres.charts.LINE, [{ name: "Score after clean-up", labels: X.stages.map((st) => `${st.k}`), values: X.stages.map((st) => st.z[2]) }],
  Object.assign(chartBase(), { x: 0.4, y: 4.75, w: 4.6, h: 2.35, chartColors: [ORANGE], lineSize: 2.5, lineDataSymbolSize: 7, valAxisMinVal: 0.55, valAxisMaxVal: 0.8,
    valAxisLabelFormatCode: "0.00", showLegend: false, showTitle: true, title: "Score after each round", catAxisTitle: "round", showCatAxisTitle: true, catAxisTitleFontSize: 10 }));
s.addChart(pres.charts.LINE, [
  { name: "hand-picked start", labels: ["1", "2", "3", "4", "5", "6", "7", "8"], values: X.sigma.init },
  { name: "learned (indoor model)", labels: ["1", "2", "3", "4", "5", "6", "7", "8"], values: X.sigma.indoor_final }],
  Object.assign(chartBase(), { x: 5.1, y: 4.75, w: 4.5, h: 2.35, chartColors: ["98A2B3", TEAL], lineSize: 2.5, lineDataSymbolSize: 6, showLegend: true, legendPos: "b", legendFontSize: 10,
    showTitle: true, title: "Clean-up strength σ per round", valAxisMinVal: 0, valAxisMaxVal: 110 }));
s.addNotes("This is the inside of Stage 1 on an image where we know the answer. The first round only finds a blurry blob; each round adds detail, ending at 24.3 dB. Right: the clean-up strength the network learned. It keeps cleaning strongly for longer than the hand-picked schedule, with a final gentle round.");

// ---------------------------------------------------------------- stage 1: training
s = slide();
title(s, "How we trained Stage 1 without any ground truth", "We make our own training pairs: take a photo, simulate the camera, learn to undo it");
const tr = [["synth_gt.png", "A normal photo"], ["synth_meas.png", "Simulated recording"], ["synth_pjdc_tta.png", "Network's answer"]];
tr.forEach((c, i) => {
  const x = 0.5 + i * 3.1, w = 2.7, h = w * 9 / 16;
  if (i === 1) meas(s, c[0], x, 1.5, h, w); else pic(s, c[0], x, 1.5, w, h);
  T(s, c[1], { x, y: 1.5 + h + 0.06, w, h: 0.35, fontSize: 14, bold: true, align: "center", color: NAVY });
  if (i < 2) arrow(s, x + w + 0.08, 1.5 + h / 2 - 0.15, 0.25, 0.3);
});
T(s, "Training goal: maximise the competition score itself", { x: 0.5, y: 3.55, w: 5, h: 0.4, fontSize: 15, bold: true, color: ORANGE });
eq(s, "loss", 5.6, 3.5, 3.9);
table(s, [["Training round", "Photos used", "Used for", "Test score"],
  ["1", "100 DIV2K photos", "starting point", "0.8346"],
  ["2  “general model”", "900 DIV2K photos", "object scenes 01, 03, 07", "0.8381"],
  ["3  “indoor model”", "+ 3,500 indoor photos (Places365)", "room scenes 02, 04, 05, 06, 08", "0.8375"]],
  { x: 0.5, y: 4.15, w: 9, colW: [2.1, 2.9, 2.6, 1.4], fontSize: 12.5 });
card(s, 0.5, 5.75, 9, 1.3, CARD);
T(s, bullets([[B("Recipe: "), N("random crops of each photo, scaled so one frame shows a whole scene, random flips; Adam optimiser, learning rate 3e-5 to 5e-5, batch 2, about 4.5 h on one GPU.")],
  [B("Test score: "), N("20 views of 2 synthetic scenes we built with known answers. No competition images were used for training.")]], 12.5),
  { x: 0.7, y: 5.85, w: 8.6, h: 1.15 });
s.addNotes("We never see a clean image of the competition scenes. So we take ordinary photos, pass them through the camera simulator, and train the network to recover the photo, maximising the competition score directly. Three rounds: the general model is used for object scenes and the indoor model for rooms.");

// ---------------------------------------------------------------- stage 1: room extras
s = slide();
title(s, "Stage 1, room scenes only: two extra steps", "These two steps are what separate Method-1 from our next-best method");
card(s, 0.5, 1.5, 4.35, 2.55);
badge(s, "+1", 0.7, 1.65, 0.5, TEAL);
T(s, "Extra clean-up network", { x: 1.35, y: 1.68, w: 3.4, h: 0.45, fontSize: 17, bold: true, color: NAVY });
T(s, `A second denoiser with its own weights, run once after the 8 rounds. It starts as ‘do nothing’ and learned a strength of σ = ${X.post_sigma.toFixed(1)}. Trained together with the reconstructor.\nTest score 0.8377 → 0.8389`, { x: 0.75, y: 2.25, w: 3.9, h: 1.75, fontSize: 13.5 });
card(s, 5.15, 1.5, 4.35, 2.55, WARM);
badge(s, "+2", 5.35, 1.65, 0.5, ORANGE);
T(s, "Trust-the-data step", { x: 6.0, y: 1.68, w: 3.4, h: 0.45, fontSize: 17, bold: true, color: ORANGE });
T(s, "Final correction: for each level of detail, decide whether to take it from the recording or keep the network's guess. Only 16 learned numbers W.\nTest score 0.8389 → 0.8394", { x: 5.4, y: 2.25, w: 3.9, h: 1.75, fontSize: 13.5 });
eq(s, "proj", 0.5, 4.3, 4.6);
T(s, "z = the network's image. Small W: follow the recording y. Large W: keep z. Solved with 20 conjugate-gradient iterations. Technical name: a soft range/null-space projection (like DDNM).", { x: 0.5, y: 4.85, w: 4.5, h: 1.2, fontSize: 12, color: MUTED });
const ep = X.eps.map((v) => v / Math.max(...X.eps)), hb = X.H_bins.map((v) => v / X.H_bins[0]);
s.addChart(pres.charts.LINE, [
  { name: "trust in network W² (learned)", labels: ep.map((_, i) => (i % 3 === 0 ? `${i + 1}` : "")), values: ep },
  { name: "camera strength |H|", labels: ep.map((_, i) => (i % 3 === 0 ? `${i + 1}` : "")), values: hb.map((v) => Math.max(v, 1e-4)) }],
  Object.assign(chartBase(), { x: 5.2, y: 4.2, w: 4.4, h: 2.85, chartColors: [ORANGE, TEAL], lineSize: 2.5, lineDataSymbol: "none", valAxisLogScaleBase: 10, valAxisMinVal: 0.0001, valAxisMaxVal: 1,
    valAxisLabelFormatCode: "0.####", showLegend: true, legendPos: "b", legendFontSize: 10, showTitle: true, title: "What it learned (16 bins, coarse → fine)" }));
T(s, "Reading the chart: in bins 2–6 the camera still records detail above the noise, and the learned trust in the network drops: the step takes that detail from the recording. Where the camera records almost nothing (fine bins), it keeps the network's guess.", { x: 0.5, y: 6.1, w: 4.55, h: 1.0, fontSize: 11.5 });
s.addNotes("For rooms we add two steps. First, an extra denoiser trained with the reconstructor. Second, a trust-the-data step: for each frequency band it decides between the recording and the network's guess. The chart shows what it learned: where the camera still records detail, it trusts the recording; where the camera records almost nothing, it keeps the network's guess.");

// ---------------------------------------------------------------- stage 2: flips
s = slide();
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
T(s, [B("Why it is exact: ", NAVY), N("the scene sits exactly in the centre of the sensor, so a mirrored recording is a perfect recording of the mirrored scene, as long as we mirror the PSF too. Checked numerically: error 1e-7."), { text: "", options: { breakLine: true } },
  B("Why it helps: ", NAVY), N("the network is not perfectly symmetric, so each solve makes slightly different mistakes; averaging cancels them."), { text: "", options: { breakLine: true } },
  B("Result: ", ORANGE), N("test score 0.8390 → 0.8408, 19 of 20 test views improved; Kaggle 0.8821 → 0.8831. The averaged image is the target T for the 3D model.")],
  { x: 0.5, y: 5.1, w: 9, h: 2.0, fontSize: 14, paraSpaceAfter: 6 });
s.addNotes("Because the scene sits in the exact centre of the sensor, flipping the recording and the camera pattern gives an exact new problem. We solve the original and 3 mirrored versions, flip the answers back and average. Each version makes different small mistakes, so averaging removes them.");

// ---------------------------------------------------------------- stage 3a: what is 3DGS
s = slide();
title(s, "Stage 3: what is 3D Gaussian Splatting?", "The scene as hundreds of thousands of small, coloured, see-through blobs");
card(s, 0.5, 1.5, 4.3, 3.25, CARD);
T(s, "Each blob (a 3D Gaussian) has", { x: 0.7, y: 1.62, w: 4, h: 0.4, fontSize: 15, bold: true, color: NAVY });
T(s, bullets([[B("position "), N("in 3D")], [B("shape: "), N("size in 3 directions + rotation")], [B("colour "), N("(changes slightly with viewing angle)")], [B("opacity: "), N("how see-through it is")]], 14),
  { x: 0.7, y: 2.08, w: 3.95, h: 1.55 });
T(s, "To render a view, blobs are projected onto the image and blended front to back. Everything is differentiable, so all blob properties are learned by gradient descent.", { x: 0.7, y: 3.6, w: 3.95, h: 1.1, fontSize: 12.5, color: MUTED });
const gw = 2.15, gh = gw * 9 / 16;
pic(s, "scene_02_gs_init.png", 5.1, 1.5, gw, gh); pic(s, "scene_02_gs_final.png", 7.35, 1.5, gw, gh);
T(s, `start: ${X.scene_02_N_init.toLocaleString("en-US")} blobs at the given points`, { x: 5.1, y: 1.5 + gh + 0.04, w: gw, h: 0.45, fontSize: 11, align: "center", color: MUTED });
T(s, "after 15,000 steps: 400,000 blobs", { x: 7.35, y: 1.5 + gh + 0.04, w: gw, h: 0.45, fontSize: 11, align: "center", color: MUTED });
pic(s, "scene_02_splat_crop.png", 5.95, 3.15, 2.7, 1.6, { sizing: { type: "contain", w: 2.7, h: 1.6 } });
table(s, [["Setting", "Value", "Why"],
  ["Start", "the given 3D points (63–934 real + 100,000 random)", "rough geometry for free"],
  ["Growth", "MCMC strategy, up to 400,000 blobs", "adds blobs where detail is missing"],
  ["Steps", "15,000 (≈ 4 min per scene)", "converged on all scenes"],
  ["Learning rates", "× 0.3 for geometry, × 0.5 for colour", "slower = more stable with blurry targets"],
  ["Start size, opacity", "half the gap to 3 nearest points; 10 %", "starts as a faint fog"]],
  { x: 0.5, y: 5.0, w: 9, colW: [1.8, 4.0, 3.2], fontSize: 11.5 });
s.addNotes("Gaussian Splatting represents the scene as many small 3D blobs, each with position, shape, colour and opacity. Rendering projects and blends them; because this is differentiable we learn all blob properties. Top right: the start, a faint fog at the given points, and the fitted model at the same viewpoint. The library used is gsplat.");

// ---------------------------------------------------------------- stage 3b: the two losses
s = slide();
title(s, "Stage 3: how the 3D model is fitted", "Every step: render one of the 52 viewpoints and compare it two ways");
card(s, 0.5, 1.5, 9, 0.95);
eq(s, "gs", 0.9, 1.72, 8.2);
const ls = [["scene_02_s2_tta.png", "①  look like the Stage-2 image T", "keeps the result sharp and clean", 16 / 9],
  ["scene_02_gs_sim_meas.png", "②  re-simulate the render: A(I)", "pass our render through the camera model…", 1408 / 1280],
  ["scene_02_gs_real_meas.png", "…and compare with the real y", "the actual recording for this view", 1408 / 1280],
  ["scene_02_gs_meas_err.png", "difference (brightened)", "only fine noise is left: the model explains the data", 1408 / 1280]];
let lx = 0.5;
ls.forEach((c, i) => {
  const h = 1.45, w = Math.min(h * c[3], 2.55);
  pic(s, c[0], lx, 2.7, w, h);
  T(s, c[1], { x: lx - 0.1, y: 4.2, w: w + 0.2, h: 0.5, fontSize: 12, bold: true, align: "center", color: i === 0 ? NAVY : ORANGE });
  T(s, c[2], { x: lx - 0.1, y: 4.68, w: w + 0.2, h: 0.55, fontSize: 11, align: "center", color: MUTED });
  lx += w + (i === 0 ? 0.55 : 0.4);
});
card(s, 0.5, 5.35, 9, 1.7, WARM);
T(s, bullets([[B("Why loss ② matters (new): ", ORANGE), N("Stage-2 images contain small guesses. The raw recording does not lie, so ② stops the 3D model from copying those guesses.")],
  [B("Clip-aware: ", ORANGE), N("where the sensor recorded 0, the true value may have been negative, so we only penalise renders that are too bright there.")],
  [B("Plus "), N("small penalties on blob size and opacity: 0.01 · mean(opacity) + 0.01 · mean(scale), to avoid huge foggy blobs.")]], 12.5),
  { x: 0.7, y: 5.45, w: 8.6, h: 1.55 });
s.addNotes("Each step we render one training viewpoint and compare it two ways. One: it should look like our cleaned Stage-2 image. Two, which is new: when we pass the render through the camera model, it should reproduce the real recording. The difference image shows only noise left, so the 3D model explains the measurements.");

// ---------------------------------------------------------------- stage 4: ensemble
s = slide();
title(s, "Stage 4: average 4 models, then a light clean-up", "scene_01, new viewpoint 0048");
const ef = ["seed 0", "seed 1", "seed 2", "seed 0, stronger ②"];
ef.forEach((t, i) => {
  const x = 0.5 + i * 1.62, w = 1.5, h = w * 9 / 16;
  pic(s, `ens_fit${i + 1}.png`, x, 1.5, w, h);
  T(s, `model ${i + 1}: ${t}`, { x: x - 0.05, y: 1.5 + h + 0.04, w: w + 0.1, h: 0.3, fontSize: 10.5, align: "center", color: MUTED });
});
arrow(s, 7.0, 1.8, 0.4, 0.35, AMBER);
pic(s, "ens_final.png", 7.55, 1.5, 1.95, 1.1);
T(s, "final image", { x: 7.55, y: 2.65, w: 1.95, h: 0.3, fontSize: 12, bold: true, align: "center", color: ORANGE });
pic(s, "ens_std.png", 0.5, 3.3, 3.2, 1.8);
T(s, "Where the 4 models disagree (bright = more)", { x: 0.5, y: 5.13, w: 3.2, h: 0.35, fontSize: 11.5, align: "center", color: MUTED });
T(s, "What averaging does", { x: 4.0, y: 3.3, w: 5.5, h: 0.4, fontSize: 16, bold: true, color: NAVY });
T(s, bullets([`Each fit starts from a different random seed, so its small errors land in different places (the 4 renders agree to ${X.ens_pairwise_psnr} dB).`,
  "The disagreement sits on edges and fine texture, exactly where single models make mistakes.",
  "Averaging keeps what all 4 agree on and cancels the random errors."], 13.5), { x: 4.0, y: 3.75, w: 5.5, h: 1.8 });
card(s, 0.5, 5.65, 9, 1.4, WARM);
eq(s, "ens", 0.8, 5.8, 3.4);
T(s, [B("Result: ", ORANGE), N("+0.0018 on Kaggle (0.88499 → 0.88683). The final DRUNet clean-up at strength σ = 5 adds +0.0008.")], { x: 4.5, y: 5.9, w: 4.8, h: 1.0, fontSize: 14 });
s.addNotes("We fit 4 models with different random seeds, one with a stronger measurement loss. Their renders are nearly identical but differ on edges, as the heat map shows. Averaging cancels those random errors; a light denoise follows. This gave our biggest late gain.");

// ---------------------------------------------------------------- outputs of each stage (template)
s = slide();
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
card(s, 0.5, 5.65, 9, 1.4, WARM);
T(s, [B("How to read the numbers (PSNR · SSIM)", ORANGE), { text: "", options: { breakLine: true } },
  N("The organisers give no true images for these scenes, so we measure how well each output re-creates the raw recording: pass it through the camera model and compare with y. All stages explain the recording almost equally well. True-image numbers for each stage are on the next slide.")],
  { x: 0.75, y: 5.78, w: 8.5, h: 1.2, fontSize: 13 });
s.addNotes("The two required scenes, stage by stage. No true images exist for competition scenes, so these numbers check consistency with the recording. The next slide shows the real quality gain on our synthetic scene.");

// ---------------------------------------------------------------- GT check
s = slide();
title(s, "Does each stage really help? Checked against the true image", "Our synthetic test scene ‘playroom’ (same camera simulator, true image known), view 0049");
const g = [["synth_gt.png", "True image", ""], ["synth_pjdc_main.png", "Stage 1: 8 rounds", SYN.pjdc_main], ["synth_pjdc_full.png", "+ room extras", SYN.pjdc_full], ["synth_pjdc_tta.png", "+ Stage 2 mirrors", SYN.pjdc_tta]];
g.forEach((c, i) => {
  const x = 0.5 + i * 2.3, w = 2.1, h = w * 9 / 16;
  pic(s, c[0], x, 1.5, w, h);
  T(s, c[1], { x, y: 1.5 + h + 0.05, w, h: 0.3, fontSize: 13, bold: true, align: "center", color: NAVY });
  if (c[2]) T(s, `${c[2][0]} dB · SSIM ${c[2][1].toFixed(3)}`, { x, y: 1.5 + h + 0.35, w, h: 0.3, fontSize: 12, align: "center" });
});
s.addChart(pres.charts.BAR, [{ name: "Score", labels: ["Training round 1", "General model", "+ extra clean-up", "+ trust-the-data", "+ mirror average"], values: [0.8346, 0.8381, 0.8389, 0.8394, 0.8408] }],
  Object.assign(chartBase(), { x: 0.5, y: 3.35, w: 5.6, h: 3.7, barDir: "bar", chartColors: [TEAL], valAxisMinVal: 0.83, valAxisMaxVal: 0.842, valAxisLabelFormatCode: "0.000",
    showValue: true, dataLabelFormatCode: "0.0000", dataLabelFontSize: 11, catAxisLabelFontSize: 12, showLegend: false, showTitle: true, title: "Average score over 20 test views", catAxisOrientation: "maxMin" }));
card(s, 6.4, 3.35, 3.1, 3.7, WARM);
T(s, [B("Biggest step: Stage 3", ORANGE), { text: "", options: { breakLine: true } },
  N("Fusing all 52 views in 3D raised the score on this scene from 0.778 (single images) to 0.836 in an earlier test: every 3D point is seen many times, so random errors in single images average out."), { text: "", options: { breakLine: true } },
  { text: "All bars: same 20 views of 2 synthetic scenes with known true images.", options: { fontSize: 11, color: MUTED } }],
  { x: 6.6, y: 3.5, w: 2.75, h: 3.45, fontSize: 13, paraSpaceAfter: 8 });
s.addNotes("On our own synthetic scene we know the true image, so we can score every stage. Each Stage-1 addition helps a little, mirror averaging adds more, and fusing views in 3D gives the largest jump.");

// ================================================================ section 3
divider(3, "Next-best & other approaches", "What else we tried, in depth: what worked, what did not, and why");

// ---------------------------------------------------------------- next-best in depth
s = slide();
title(s, "Our next-best method, and how it differs", "Identical stages 2–4 and object scenes; only the room scenes' Stage 1 differs");
const flow = [["Indoor model\n8 rounds", CARD, TEAL], ["Extra clean-up\nnetwork", CARD, TEAL], ["Trust-the-data\nstep", WARM, ORANGE], ["Stages 2–4\n(same)", CARD, TEAL]];
[["Method-1", 1.45], ["Next-best", 2.35]].forEach(([nm, y], r) => {
  T(s, nm, { x: 0.5, y: y + 0.12, w: 1.3, h: 0.5, fontSize: 14, bold: true, color: r ? TEAL : ORANGE });
  flow.forEach((f, i) => {
    const x = 1.85 + i * 1.95, skip = r === 1 && i === 2;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 1.65, h: 0.72, fill: { color: skip ? "FFFFFF" : f[1] }, line: { color: skip ? "C0C7CE" : f[1], dashType: skip ? "dash" : "solid" }, rectRadius: 0.08 });
    let label = f[0];
    if (r === 1 && i === 1) label = "Extra clean-up\n(trained alone)";
    if (r === 0 && i === 1) label = "Extra clean-up\n(trained jointly)";
    if (skip) label = "not used";
    T(s, label, { x, y, w: 1.65, h: 0.72, fontSize: 12, bold: !skip, align: "center", valign: "middle", color: skip ? "98A2B3" : f[2] });
    if (i < 3) arrow(s, x + 1.68, y + 0.23, 0.24, 0.26, "98A2B3");
  });
});
[["Method-1 (final)", "scene_04_nv_best.png", "0.88662", "0.80755", ORANGE, WARM], ["Next-best", "scene_04_nv_ens4pf.png", "0.88683", "0.80657", TEAL, CARD]].forEach((m, i) => {
  const x = 0.5 + i * 2.55;
  card(s, x, 3.35, 2.4, 3.15, m[5]);
  T(s, m[0], { x: x + 0.12, y: 3.43, w: 2.2, h: 0.35, fontSize: 13.5, bold: true, color: m[4] });
  pic(s, m[1], x + 0.12, 3.85, 2.16, 1.215);
  T(s, i ? "trust-the-data: not used" : "trust-the-data: used", { x: x + 0.12, y: 5.15, w: 2.16, h: 0.3, fontSize: 11, color: MUTED, align: "center" });
  T(s, [{ text: "public   ", options: { color: MUTED, fontSize: 11 } }, { text: m[2], options: { bold: true, breakLine: true } }, { text: "private  ", options: { color: MUTED, fontSize: 11 } }, { text: m[3], options: { bold: true } }],
    { x: x + 0.12, y: 5.55, w: 2.2, h: 0.8, fontSize: 15, color: m[4], align: "center" });
});
T(s, "What the difference means", { x: 5.75, y: 3.35, w: 3.8, h: 0.4, fontSize: 15, bold: true, color: NAVY });
T(s, bullets([[B("Trained alone vs jointly: "), N("next-best froze the reconstructor and trained only the extra network (test 0.8377 → 0.8379). Training both together lets them adapt to each other (→ 0.8389).")],
  [B("Trust-the-data: "), N("puts back detail the recording does contain, instead of the network's guess.")],
  [B("Outcome: "), N("a tie on the public test (0.0002 apart), but Method-1 wins the larger hidden test by 0.001, so it generalises better.")]], 13.5),
  { x: 5.75, y: 3.8, w: 3.8, h: 3.25 });
T(s, "Both images: scene_04, test view 0048.", { x: 0.5, y: 6.6, w: 5, h: 0.3, fontSize: 11, color: MUTED });
s.addNotes("The next-best method is the same pipeline except for the room scenes' reconstructor: its extra clean-up network was trained alone with everything else frozen, and it has no trust-the-data step. Publicly they tie; on the hidden test set Method-1 is better, so we chose it.");

// ---------------------------------------------------------------- what worked: journey
s = slide();
title(s, "The approaches that worked, step by step", "Kaggle public score; each bar adds one idea to the bar above it");
s.addChart(pres.charts.BAR, [{ name: "Public score", labels: ["Organisers' baseline", "Generic denoiser (PnP) → 3D", "Learned reconstructor", "+ trained on 900 photos", "+ mirror averaging", "+ indoor photos (all scenes)", "+ separate room / object models", "+ 4 averaged 3D models"],
  values: [0.767, 0.783, 0.879, 0.882, 0.883, 0.8845, 0.885, 0.8868] }],
  Object.assign(chartBase(), { x: 0.3, y: 1.35, w: 5.0, h: 5.7, barDir: "bar", chartColors: [TEAL], valAxisMinVal: 0.75, valAxisMaxVal: 0.9, valAxisLabelFormatCode: "0.00",
    showValue: true, dataLabelFormatCode: "0.000", dataLabelFontSize: 10.5, catAxisLabelFontSize: 10.5, showLegend: false, catAxisOrientation: "maxMin" }));
const wk = [["Generic denoiser (PnP)", "the baseline's idea, run longer (24 rounds) with a pretrained DRUNet, plus the raw-recording loss in 3D"],
  ["Learned reconstructor", "train the whole 8-round chain for this camera: the biggest win, +0.096"],
  ["900 photos, score as loss", "more varied training images; optimise exactly what Kaggle measures"],
  ["Mirror averaging", "4 exact mirrored problems averaged (Stage 2)"],
  ["Indoor photos", "5 of 8 scenes are rooms; Places365 indoor photos teach room textures"],
  ["Room / object models", "indoor model for rooms, general model for object scenes 01, 03, 07"],
  ["4 averaged 3D models", "random errors of single fits cancel (Stage 4)"]];
wk.forEach((w, i) => {
  const y = 1.4 + i * 0.8;
  T(s, w[0], { x: 5.5, y, w: 4.1, h: 0.3, fontSize: 12.5, bold: true, color: NAVY });
  T(s, w[1], { x: 5.5, y: y + 0.28, w: 4.1, h: 0.5, fontSize: 11, color: MUTED });
});
s.addNotes("This replaces the template's Method-2 slides. The score journey from 0.767 to 0.887. The single biggest jump is replacing the generic denoiser with our trained reconstructor. Each later idea adds a little.");

// ---------------------------------------------------------------- what did not work
s = slide();
title(s, "Approaches that did not help, and why", "Tried, measured, and dropped");
const nh = [["Multi-view refinement network", "A second network that refines each view using neighbouring views. Trained on synthetic Replica scenes, it overfit them: +0.015 on those, −0.01 on real photos."],
  ["Refining 3D renders with a trained denoiser", "Every training step lowered our test score (0.839 → 0.812): it learned the one training scene, not general images."],
  ["More rounds (12 instead of 8)", "Slower and slightly worse (0.832 vs 0.835) with our training budget."],
  ["Raw-recording loss only, heavily weighted", "Following the recording too closely brings back its noise; Kaggle score dropped."],
  ["8 averaged 3D models instead of 4", "No further gain (0.88618 vs 0.88683): the 4 models already cancel most random error."],
  ["Training the trust-the-data step with everything", "The networks drifted: test 0.8394 → 0.8383. Training only its 16 numbers was better."]];
nh.forEach((n, i) => {
  const x = 0.5 + (i % 2) * 4.6, y = 1.45 + Math.floor(i / 2) * 1.88;
  card(s, x, y, 4.4, 1.72, i % 2 ? CARD : WARM);
  s.addShape(pres.shapes.OVAL, { x: x + 0.18, y: y + 0.18, w: 0.36, h: 0.36, fill: { color: "FEE4E2" }, line: { color: "FEE4E2" } });
  T(s, "✕", { x: x + 0.18, y: y + 0.18, w: 0.36, h: 0.36, fontSize: 13, bold: true, color: "B42318", align: "center", valign: "middle" });
  T(s, n[0], { x: x + 0.65, y: y + 0.17, w: 3.6, h: 0.4, fontSize: 14, bold: true, color: NAVY, valign: "middle" });
  T(s, n[1], { x: x + 0.25, y: y + 0.65, w: 3.95, h: 1.0, fontSize: 12 });
});
s.addNotes("Six ideas that did not help. The common thread: anything trained on a few specific scenes overfit, and anything that followed the noisy recording too closely brought back noise.");

// ================================================================ section 4
divider(4, "Results", "Point clouds and 3D models of all 8 scenes, new views from every method, and Kaggle scores");

for (const half of [[1, 2, 3, 4], [5, 6, 7, 8]]) {
  s = slide();
  title(s, "Input point cloud and output Gaussian splat", `scene_0${half[0]} to scene_0${half[3]}`);
  half.forEach((n, k) => {
    const sc = `scene_0${n}`, info = PC[sc], x = 0.4 + (k % 2) * 4.7, y = 1.45 + Math.floor(k / 2) * 2.65;
    card(s, x, y, 4.5, 2.5);
    pic(s, `${sc}_pc_crop.png`, x + 0.1, y + 0.1, 2.1, 1.65, { sizing: { type: "contain", w: 2.1, h: 1.65 } });
    pic(s, `${sc}_splat_crop.png`, x + 2.3, y + 0.1, 2.1, 1.65, { sizing: { type: "contain", w: 2.1, h: 1.65 } });
    T(s, `Scene: ${sc}`, { x: x + 0.15, y: y + 1.82, w: 4.2, h: 0.3, fontSize: 12.5, bold: true, color: NAVY });
    T(s, `Images: ${info.images}   ·   Points: ${info.points.toLocaleString("en-US")} (${info.triangulated} real + 100,000 random)   ·   Splats: ${SP[sc].N.toLocaleString("en-US")}`, { x: x + 0.15, y: y + 2.12, w: 4.2, h: 0.4, fontSize: 10.5 });
  });
  T(s, "Left: given input (black = real triangulated points, grey = random points, red = 52 cameras, blue ▲ = 8 test cameras). Right: our fitted Gaussians, seen from further back. We used the given points to start.", { x: 0.4, y: 6.68, w: 9.2, h: 0.42, fontSize: 10, color: MUTED });
  s.addNotes("For each scene: the starting points and cameras on the left, our final 3D model on the right. Every scene grows to the 400,000-blob limit.");
}

const QM = [["input", "Input recording\n(train 0049)"], ["v1", "Generic denoiser\n0.783"], ["unrolled", "Learned recon.\n0.879"], ["indoor", "+ indoor + mirrors\n0.885"], ["ens4pf", "Next-best\n0.887"], ["best", "Method-1 (final)\n0.887 / 0.808"]];
for (const half of [[1, 2, 3, 4], [5, 6, 7, 8]]) {
  s = slide();
  title(s, `Qualitative results of novel views (scene_0${half[0]} to scene_0${half[3]})`, "Test view 0048 for each method; number = Kaggle public score");
  const qw = 1.4, qx = 0.95, qh = qw * 9 / 16;
  QM.forEach((q, i) => T(s, q[1], { x: qx + i * (qw + 0.05), y: 1.45, w: qw, h: 0.5, fontSize: 11, bold: true, align: "center", color: i === 5 ? ORANGE : NAVY }));
  half.forEach((n, r) => {
    const sc = `scene_0${n}`, y = 2.05 + r * (qh + 0.3);
    T(s, [{ text: sc, options: { bold: true, breakLine: true } }, { text: [1, 3, 7].includes(n) ? "object" : "room", options: { color: MUTED } }], { x: 0.15, y: y + qh / 2 - 0.25, w: 0.8, h: 0.5, fontSize: 11 });
    QM.forEach((q, i) => { const x = qx + i * (qw + 0.05); if (i === 0) meas(s, `${sc}_meas.png`, x, y, qh, qw); else pic(s, `${sc}_nv_${q[0]}.png`, x, y, qw, qh); });
  });
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: qx + 5 * (qw + 0.05) - 0.04, y: 1.42, w: qw + 0.08, h: 4 * (qh + 0.3) + 0.6, fill: { color: "FFFFFF", transparency: 100 }, line: { color: ORANGE, width: 1.5 }, rectRadius: 0.06 });
  s.addNotes("Same new viewpoint for each method, in the order we developed them. The generic denoiser is blurry and blotchy; the learned reconstructor recovers structure; the final method is the cleanest.");
}

s = slide();
title(s, "Quantitative results of novel views");
[["0.88662", "Public score"], ["0.80755", "Private score"], ["# __  /  # __", "Public / private rank\n(from course sheet)"]].forEach((st, i) => {
  const x = 0.5 + i * 3.05;
  card(s, x, 1.2, 2.85, 1.5, i < 2 ? ICE : CARD);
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
  { x: 0.5, y: 5.75, w: 9, h: 1.3, fontSize: 14 });
s.addNotes("Final: 0.88662 public and 0.80755 private, our best private score, against 0.767 for the baseline. Fill in ranks from the course sheet and member contributions.");

// ---------------------------------------------------------------- takeaways
s = slide("");
s.background = { color: NAVY };
T(s, "Key takeaways", { x: 0.6, y: 0.5, w: 8.8, h: 0.8, fontSize: 32, bold: true, color: "FFFFFF" });
const tk = [["Learn the prior for the camera", "Training the whole reconstructor end to end for this camera gave +0.096, far more than anything else."],
  ["Use the physics exactly", "Exact physics steps, exact mirror symmetry and a raw-recording loss in 3D all add accuracy at no risk."],
  ["Average out randomness", "Mirrored solves and 4 independent 3D models cancel random errors."],
  ["Distrust small test sets", "Our 2-scene test set sometimes disagreed with Kaggle; close variants were decided on Kaggle."]];
tk.forEach((t, i) => {
  const y = 1.55 + i * 1.35;
  badge(s, i + 1, 0.6, y + 0.1, 0.55);
  T(s, t[0], { x: 1.4, y, w: 8, h: 0.45, fontSize: 19, bold: true, color: AMBER });
  T(s, t[1], { x: 1.4, y: y + 0.48, w: 8, h: 0.7, fontSize: 14.5, color: "CFE0E6" });
});
s.addNotes("Four lessons: learn the prior for the camera; use the physics exactly; average out randomness; and be careful with small validation sets.");

// ---------------------------------------------------------------- glossary
s = slide("Appendix");
title(s, "Appendix: glossary of terms", "Plain-English meaning of every technical word in this deck");
const G = [["Lensless camera", "a thin patterned mask instead of a lens; the image must be computed"],
  ["PSF (h)", "point-spread function: the pattern one point of light makes on the sensor"],
  ["Recording / measurement (y)", "what the sensor records: a large blur, 1280 × 1408 pixels"],
  ["PSNR / SSIM", "image-quality scores: pixel accuracy (dB) / structural similarity (0–1)"],
  ["Frequency / detail level", "coarse shapes = low frequency, fine texture and edges = high frequency"],
  ["Null space", "detail the camera loses completely; only a learned prior can guess it"],
  ["Prior / denoiser, DRUNet", "a network that knows what natural images look like; DRUNet is a popular one"],
  ["Unrolled optimiser", "repeat ‘physics + clean-up’ steps a fixed number of times, trained end to end"],
  ["Conjugate gradient (CG)", "a fast standard method to solve the physics step's equations"],
  ["3D Gaussian Splatting", "a 3D scene made of many coloured, see-through blobs that renders fast"],
  ["Seed", "the random starting choice of a fit; different seeds give slightly different models"],
  ["Public / private score", "Kaggle scores on the visible part / the hidden part of the test set"]];
G.forEach((gg, i) => {
  const y = 1.45 + i * 0.46;
  if (i % 2 === 0) s.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: y - 0.03, w: 9, h: 0.46, fill: { color: "F7F9FA" }, line: { color: "F7F9FA" } });
  T(s, gg[0], { x: 0.65, y, w: 2.85, h: 0.4, fontSize: 13.5, bold: true, color: TEAL, valign: "middle" });
  T(s, gg[1], { x: 3.55, y, w: 5.9, h: 0.4, fontSize: 13, valign: "middle" });
});
s.addNotes("Reference slide for questions.");

pres.writeFile({ fileName: D + "Lensless3DGS_final_v3.pptx" }).then((f) => console.log("wrote", f));
