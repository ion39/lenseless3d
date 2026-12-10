# Presentation script: Lensless 3D Gaussian Splatting

Deck: `Lensless3DGS_final_v3.pptx` (30 slides). Talk: 5 minutes + 1 minute Q&A, ESB 127.

## How to use this script

Each slide has three parts:

- **Time**: how long to stay on the slide. The times add up to about 5 minutes.
- **Say**: the words to speak. They are written to fit the time.
- **Full explanation**: everything behind the slide, in plain words. You do not say this part. Read it beforehand so you understand the slide and can answer questions.

If you are running late, cut slides 17 and 18 to a single sentence each, and click straight through the divider and point-cloud slides.

Speaking pace: about 150 words per minute. A 20-second "Say" block is about 50 words.

### Timing plan

| Slides | Part | Time |
|---|---|---|
| 1–2 | Opening and roadmap | 0:15 |
| 3–6 | The problem | 0:55 |
| 7–18 | Method-1 (final method) | 2:30 |
| 19–22 | Next-best and other approaches | 0:45 |
| 23–29 | Results and takeaways | 0:40 |
| 30 | Glossary (only for questions) | 0:00 |

---

## Slide 1: Title

**Time:** 0:10

**Say:**
Hello, we are [team name]. A lensless camera records only a blur. From those blurs we rebuild each scene in 3D and render brand-new viewpoints. Our final method scores 0.887 public, against the organisers' baseline of 0.767.

**Full explanation:**
- The top strip shows one raw recording (the faint glow on the far left), then four new views our method rendered. The point of the picture: the input looks like nothing, the output looks like a photo.
- 0.887 is the public Kaggle score, rounded from 0.88662. 0.808 is the private score, rounded from 0.80755. Kaggle computes the public score on part of the test images and the private score on a hidden part. The private score decides the final ranking.
- Fill in the team name, names and roll numbers before presenting.

---

## Slide 2: Roadmap

**Time:** 0:05

**Say:**
Four parts: the problem, our final method in depth, the next-best method and what else we tried, and the results.

**Full explanation:**
The template asks for Method-1 (the final method), then Method-2. As the professor asked, the Method-2 slides are replaced by one section that covers the next-best method and every other approach we tried.

---

## Slide 3: Section divider, "The problem"

**Time:** 0:02. Click straight through.

---

## Slide 4: The task in one picture

**Time:** 0:15

**Say:**
A normal camera uses a lens to focus light. A lensless camera has only a thin patterned mask, so every point of the scene spreads over the whole sensor. Each recording is a blur. Per scene we get 52 such blurs with known camera positions, and must render sharp images from 8 new positions.

**Full explanation:**
- **Left image:** what the scene really looks like. We show our own final render here, because the organisers give no true images.
- **Middle image:** the camera's pattern, called the PSF (point-spread function). It is what a single point of light looks like on the sensor. Because it is spread out, every scene point lands all over the sensor.
- **Right image:** what the sensor actually records. This is our only input.
- **What we get per scene:** 52 recordings, the camera position for each one, and a rough 3D point cloud computed by the organisers.
- **What we output:** 8 new viewpoints per scene × 8 scenes = 64 images, uploaded to Kaggle.
- **The score:** score = 0.5 × SSIM + 0.5 × PSNR / 30.
  - PSNR (peak signal-to-noise ratio) measures pixel error in decibels. Higher is better; 30 dB counts as very good.
  - SSIM (structural similarity) runs from 0 to 1 and measures whether local structure, contrast and brightness match.
  - Dividing PSNR by 30 puts both on a similar 0-to-1 scale, so each counts half.

---

## Slide 5: How the camera turns a scene into a blur

**Time:** 0:15

**Say:**
This is the organisers' camera model, applied step by step. Take the sharp image, place it in the middle of the larger sensor, blur it with the PSF, add a little noise, and clip it to the sensor range. The result is this soft glow, and we have to undo it.

**Full explanation:**
- **The formula:** y = clip(h ∗ pad(x) + n).
  - **x:** the sharp image, 360 × 640 pixels.
  - **pad:** places x in the centre of a 1280 × 1408 canvas, the sensor size. The sensor is much larger than the image because the blur spreads light far outside the scene area.
  - **h ∗:** convolution with the PSF. Every pixel is replaced by a copy of the PSF, scaled by that pixel's brightness, and all copies are added up. This is done quickly with the Fourier transform (FFT).
  - **n:** noise at 25 dB signal-to-noise ratio, about 0.005 per pixel, which is small.
  - **clip:** values are cut to [0, 1], like a real sensor that cannot record negative or overly bright light.
- **What to notice:** the noise is not the main problem. The blur is (next slide).
- We use this same model, written as **A** in later formulas (A = clip-free blur of the padded image), in three places: to train our reconstructor, inside its physics step, and in the 3D fitting loss.

---

## Slide 6: Why simple de-blurring fails

**Time:** 0:18

**Say:**
Why not simply undo the blur? The camera keeps coarse shapes but almost erases fine detail, which arrives about 100 times weaker and sinks below the noise. The classic fix, Wiener de-blurring, amplifies that noise and gets 17.5 dB. Our learned reconstructor gets 24.3 dB on the same image.

**Full explanation:**
- **Top left, the PSF zoomed:** a pattern of streaks and caustics.
- **Top middle, its frequency spectrum:** any image can be written as a sum of waves, from slow (coarse shapes) to fast (fine edges and texture). The spectrum shows how strongly the camera passes each wave. The bright centre means coarse detail is kept; the dark outside means fine detail is almost lost.
- **Top right chart:** the same information as a curve. The vertical axis is logarithmic. Camera strength falls steeply from coarse to fine detail.
- **Why this breaks simple inversion:** to undo a blur you divide by the camera strength at each frequency. Where the strength is tiny, you divide by a tiny number and the noise there blows up. Wiener deconvolution limits this, but it can only suppress that detail, not recover it.
- **Bottom row**, on our own synthetic scene where the true image is known:
  - Wiener: 17.52 dB.
  - Our reconstructor: 24.29 dB.
  - The true image.
- **The lesson:** detail the camera almost erased cannot be computed back. It has to be filled in by a model that knows what real images look like. This model is called a *prior*, and ours is a neural network.

---

## Slide 7: Section divider, "Method-1: our final method"

**Time:** 0:02. Click through.

---

## Slide 8: Method-1 at a glance

**Time:** 0:20

**Say:**
Our method has four stages. One: a learned reconstructor turns each recording into an image. Two: we solve four mirrored copies and average them. Three: we fit a 3D Gaussian Splatting model to all 52 images. Four: we fit four such models, average their renders and lightly clean the result.

**Full explanation:**
- The top row is scene_01 going through the pipeline: raw recording → Stage 1 → Stage 2 → Stage 3 → a brand-new viewpoint.
- **Why reconstruct first, then build 3D?** Fitting a 3D model straight to blurry recordings is very hard. Clean 2D images give the 3D fit a good target, and the 3D fit then combines all 52 views, which averages out the mistakes in single images.
- **The three boxes: what we changed from the organisers' baseline.**
  1. The baseline uses a fixed Wiener filter plus a generic, off-the-shelf denoiser. We train a reconstructor for this exact camera.
  2. Mirror averaging is new.
  3. Our 3D fit must also reproduce the raw recordings, not just the 2D images, and we average 4 fits.

---

## Slide 9: Stage 1, the learned reconstructor

**Time:** 0:20

**Say:**
Stage 1 alternates two steps, eight times. The physics step finds the image that best explains the recording while staying close to the current guess. That is exact maths. The clean-up step is a denoising network. We train the network and all the step settings together for this camera. This is called deep unrolling.

**Full explanation:**
- **Step A, the physics step (data step):**
  x_k = argmin over x of ‖A x − y‖² + μ_k ‖x − z_(k−1)‖²
  - The first term: after the camera model A, the image should match the recording y.
  - The second term: stay close to the previous cleaned guess z.
  - μ_k sets how much weight the guess gets in round k.
  - Setting the gradient to zero gives a linear system: (AᵀA + μ_k I) x = Aᵀ y + μ_k z. Aᵀ is the transpose of the camera model: blur with the flipped PSF, then crop.
  - Because A pads and crops, this system cannot be solved by one FFT division, so we use **conjugate gradient (CG)**. CG is a standard method that solves such systems in a few iterations; we use 10 per round.
- **Step B, the clean-up step (prior step):**
  z_k = DRUNet(x_k, σ_k)
  - DRUNet is a well-known denoising network (a U-Net with residual blocks, 32.6 million parameters). It takes an image and a noise level σ, and returns a cleaner image.
  - σ_k sets how strongly to clean in round k.
- **How μ is tied to σ:** μ_k = λ_k · σn² / (σ_k / 255)², where σn is the recording noise level. This follows the standard half-quadratic-splitting (HQS) rule. λ_k is a learned scale factor.
- **What is learned:** the DRUNet weights plus 16 numbers (σ_k and λ_k for each of the 8 rounds). The baseline uses the same two-step idea with a pretrained denoiser and hand-picked numbers.
- **Why "unrolled":** a classic optimiser would run until it converges. We fix it at 8 rounds and train through all of them like one deep network, so every round learns its job.

---

## Slide 10: Inside Stage 1, the 8 rounds

**Time:** 0:12

**Say:**
Here is the inside of Stage 1 on an image where we know the answer. Round one finds only a blurry blob. Each round adds detail, ending at 24.3 dB. The right chart shows the clean-up strength the network learned.

**Full explanation:**
- **The 8 images:** the cleaned guess z after each round, on our synthetic "playroom" scene.
- **PSNR after each round:** 17.5, 20.6, 23.0, 23.4, 23.0, 23.7, 24.2, 24.3 dB.
- **Left chart:** the competition score after each round, rising from 0.58 to 0.78. It is not perfectly smooth: round 5 dips slightly. The network is trained only on the final output, so the in-between rounds are free to take detours.
- **Right chart:** the clean-up strength σ per round. Grey is the hand-picked starting schedule (49 falling to 5). Teal is what the indoor model learned: about 100, 59, 51, 39, 102, 46, 34, 12. It cleans strongly for longer than the hand-picked schedule, with a second strong pass in round 5, then a gentle final round.

---

## Slide 11: How we trained Stage 1 without ground truth

**Time:** 0:10

**Say:**
We never see clean images of the competition scenes. So we make our own training pairs: take a normal photo, simulate the camera to get a fake recording, and train the network to recover the photo, maximising the competition score directly.

**Full explanation:**
- **Making training pairs:** any photo can become a training example, because we know the camera model exactly. Photo → camera simulator (with noise) → simulated recording. The network learns recording → photo.
- **Loss:** we maximise the competition score itself, which means minimising −(0.5 SSIM + 0.5 PSNR / 30). Training on exactly what Kaggle measures worked better than the usual pixel error.
- **The three training rounds:**

| Round | Photos | Used for | Test score |
|---|---|---|---|
| 1 | 100 DIV2K photos | starting point | 0.8346 |
| 2, "general model" | 900 DIV2K photos | object scenes 01, 03, 07 | 0.8381 |
| 3, "indoor model" | + 3,500 indoor photos (Places365) | room scenes 02, 04, 05, 06, 08 | 0.8375 |

  - DIV2K is a standard set of high-quality photos. Places365 is a large set of scene photos; we used only indoor categories.
  - The indoor model scores slightly lower on our test set but higher on the Kaggle room scenes, because 5 of the 8 Kaggle scenes are rooms.
- **Recipe:** random crops scaled so one frame shows a whole scene; random flips; Adam optimiser; learning rate 3e-5 to 5e-5; batch size 2; about 4.5 hours on one GPU.
- **Test set:** 20 views of 2 synthetic scenes we built ourselves with the same camera simulator, so the true images are known. No competition images were used in training.

---

## Slide 12: Stage 1 for room scenes, two extra steps

**Time:** 0:20

**Say:**
For room scenes we add two steps. First, an extra clean-up network run once at the end. Second, a trust-the-data step: for each level of detail, it decides whether to take that detail from the recording or keep the network's guess. These two steps are what separate our final method from the next-best one.

**Full explanation:**
- **Extra clean-up network (+1):**
  - A second DRUNet with its own weights, run once after the 8 rounds.
  - It starts out doing nothing, and learned a cleaning strength σ = 4.1.
  - It was trained together with the reconstructor. Test score 0.8377 → 0.8389.
- **Trust-the-data step (+2):**
  - x̂ = argmin over x of ‖A x − y‖² + ‖W (x − z)‖²
  - z is the network's image. W is a weight that depends on frequency, i.e. on the level of detail.
  - Where W is small, the result follows the recording y. Where W is large, it keeps the network's guess z.
  - W is not one number per pixel. Frequencies are grouped into 16 rings, from coarse to fine, and W has one learned value per ring: **only 16 numbers are trained.** (Precisely, W² = σn² · ε_i for ring i.)
  - Solved with 20 CG iterations.
  - Test score 0.8389 → 0.8394.
  - Technical name: a soft range/null-space projection, similar to DDNM. The *range* is what the camera records; the *null space* is what it loses.
- **How to read the chart** (both curves normalised, log scale, coarse to fine):
  - Teal: how strongly the camera records each ring.
  - Orange: the learned trust in the network.
  - In rings 2–6 the camera still records detail above the noise, and trust in the network drops. So the step takes that detail from the recording.
  - In the fine rings the camera records almost nothing, so trust stays high and it keeps the network's guess.
  - Nobody told it to do this. It learned the sensible behaviour from data.
- **Training detail:** we trained only the 16 trust values, with everything else frozen. Training them together with the networks made the networks drift and scored worse (slide 22).

---

## Slide 13: Stage 2, average 4 mirrored solves

**Time:** 0:15

**Say:**
Stage 2 gets free accuracy from a symmetry. The scene sits exactly in the centre of the sensor, so a mirrored recording is an exact recording of the mirrored scene, if we mirror the PSF too. We solve four mirrored versions, mirror the answers back and average. Each version makes different small mistakes, and averaging cancels them.

**Full explanation:**
- **The formula:** x̂ = ¼ Σ over 4 flips F of F⁻¹ R(F y; F h).
  - R is the Stage-1 reconstructor.
  - F is one of the 4 flips: none, left–right, up–down, both.
  - Mirror the recording and the PSF, reconstruct, mirror the result back, then average the 4.
- **Why it is exact:** a convolution of mirrored inputs equals the mirrored convolution. Padding is centred, so it is symmetric too. We checked numerically that the mirrored problem matches to an error of 1e-7.
- **Why it helps:** the network is not perfectly mirror-symmetric, so its mistakes differ between versions. The correct content is the same in all 4 and survives the average; the mistakes partly cancel.
- **Result:** test score about 0.839 → 0.8408, with 19 of 20 test views improved. Kaggle public 0.8821 → 0.8831.
- The averaged image is called **T**: the target for the 3D model in Stage 3.
- In machine-learning terms this is *test-time augmentation* (TTA).

---

## Slide 14: Stage 3, what is 3D Gaussian Splatting?

**Time:** 0:12

**Say:**
Stage 3 builds a 3D model. Gaussian Splatting represents the scene as hundreds of thousands of small, coloured, see-through blobs. To render a view, the blobs are projected onto the image and blended. Every step is differentiable, so we learn all blob properties by gradient descent.

**Full explanation:**
- **Each blob (a 3D Gaussian) has:**
  - a position in 3D;
  - a shape: size along 3 directions plus a rotation, so it can be a ball, a disc or a needle;
  - a colour, stored as spherical harmonics so it can change slightly with the viewing angle;
  - an opacity.
- **Rendering:** each blob is projected onto the image as a 2D ellipse ("splat"), sorted by depth, and blended front to back. This is very fast, with no neural network involved.
- **Training:** render a training viewpoint, compare it with the target, and adjust every blob's properties by gradient descent.
- **Top-right images (scene_02, same viewpoint):**
  - Start: about 100,934 blobs at the given points, a faint fog.
  - After 15,000 steps: 400,000 blobs forming the room.
- **Settings table:**
  - **Start:** the given points. Only 63–934 are real points triangulated by the organisers; we add 100,000 random points to fill space.
  - **Growth:** the MCMC strategy, which moves and adds blobs where detail is missing, capped at 400,000.
  - **Steps:** 15,000, about 4 minutes per scene; all scenes converged.
  - **Learning rates:** × 0.3 for geometry, × 0.5 for colour, relative to the defaults. Slower is more stable with slightly blurry targets.
  - **Start size and opacity:** each blob gets half the distance to its 3 nearest points, and opacity 10%.
- **Library:** gsplat 1.1.1.

---

## Slide 15: Stage 3, how the 3D model is fitted

**Time:** 0:12

**Say:**
Each step we render one of the 52 viewpoints and compare it two ways. One: it should look like the Stage-2 image. Two, which is new: when we pass the render through the camera model, it should reproduce the real raw recording. The difference image shows only noise left, so the 3D model really explains the data.

**Full explanation:**
- **The loss:** 0.8 · L1(I, T) + 0.2 · DSSIM(I, T) + λ · ‖A(I) − y‖²_clip + small regularisers.
  - **I** is the render and **T** the Stage-2 image.
  - **L1** is the average absolute pixel difference.
  - **DSSIM** = (1 − SSIM) / 2, a structural difference.
  - The 0.8/0.2 mix is the standard 3DGS recipe.
- **Loss ① (look like T):** keeps the result sharp and clean, because T is already de-blurred and denoised.
- **Loss ② (re-simulate):** pass the render I through the camera model A and compare with the real recording y. λ = 1,000 (100,000 for one of the 4 models in Stage 4).
  - **Why it matters:** T contains small guesses made by the network. The raw recording does not lie, so ② stops the 3D model copying those guesses.
  - **Clip-aware:** where the sensor recorded 0, the true value before clipping could have been below 0. There we only penalise a render that is too bright, never one that is too dark.
- **Regularisers:** 0.01 · mean(opacity) + 0.01 · mean(scale). These stop huge foggy blobs.
- **The 4 images:** T; our render passed through the camera; the real recording; their difference, brightened. Only fine noise is left.

---

## Slide 16: Stage 4, average 4 models

**Time:** 0:12

**Say:**
We fit four 3D models with different random seeds, one of them with a stronger measurement loss. Their renders are nearly identical but disagree on edges, as the heat map shows. Averaging cancels those random errors, and a light final clean-up follows. This was our biggest late gain.

**Full explanation:**
- **The 4 models:** seed 0, seed 1, seed 2, and seed 0 with λ = 100,000 for loss ②. The seed is the random starting choice, e.g. where the 100,000 random points go.
- **How similar they are:** the renders match each other to 36.95 dB on average, so they are nearly identical.
- **Heat map:** where the 4 models disagree; brighter means more. The disagreement sits on edges and fine texture, exactly where single models make mistakes.
- **Formula:** Î = DRUNet_(σ=5)( ¼ Σ over m I_m ). Average the 4 raw renders, then one gentle DRUNet clean-up at strength 5.
- **Result:** Kaggle public 0.88499 → 0.88683 from averaging (+0.0018). The σ = 5 clean-up adds about +0.0008.
- Averaging 8 models instead of 4 did not help further (slide 22).

---

## Slide 17: Output of each stage (template slide)

**Time:** 0:10

**Say:**
This is the template's stage-by-stage view for scene_01 and scene_03. The numbers measure how well each output recreates the raw recording, since no true images exist for these scenes. All stages explain the recording almost equally well. The real quality gain shows on the next slide.

**Full explanation:**
- **Columns:** raw recording (train view 0049) → Stage 1 → Stage 2 → Stage 3 render of the same training view → the final image for the unseen test view 0048.
- **How the numbers are measured:** pass each output through the camera model and compare it with the real recording y (PSNR · SSIM). For scene_01: 43.97 dB · 0.954 at each stage; scene_03: about 47 dB · 0.976.
- **Why they barely change:** many different images produce almost the same blurry recording; that was the whole problem on slide 6. So the recording cannot tell us which stage is better. That is why the next slide uses a scene with a known true image.
- **Why Stage 3 here is a training view:** the template asks for each stage's output. Stages 1–2 only exist for training views; the final column is the actual test-view prediction.

---

## Slide 18: Ground-truth check

**Time:** 0:10

**Say:**
On our own synthetic scene we know the true image, so we can score every stage. Each Stage-1 addition helps a little, mirror averaging adds more, and fusing the views in 3D gives the largest jump.

**Full explanation:**
- **Top images (playroom, view 0049):**
  - Stage 1: 24.29 dB, SSIM 0.758.
  - With the room extras: 24.30 dB, SSIM 0.763.
  - With mirrors: 24.42 dB, SSIM 0.766.
- **Bar chart:** the average score over 20 test views. Training round 1: 0.8346 → general model: 0.8381 → extra clean-up: 0.8389 → trust-the-data: 0.8394 → mirror average: 0.8408.
- **Right box:** in an earlier test on this scene, fitting 3D to all views raised the score from 0.778 (single 2D images) to 0.836. Every 3D point is seen in many views, so random errors in single images average out.
- The increments look small, but on Kaggle small gains matter: the top entries are separated by thousandths.

---

## Slide 19: Section divider, "Next-best and other approaches"

**Time:** 0:02. Click through.

---

## Slide 20: Our next-best method

**Time:** 0:20

**Say:**
Our next-best method is the same pipeline, except for room scenes in Stage 1. Its extra clean-up network was trained alone with the reconstructor frozen, and it has no trust-the-data step. On the public test they tie. On the hidden private test our final method wins by 0.001, so we chose it.

**Full explanation:**
- **The flow diagram:** the top row is Method-1, the bottom row the next-best. The only differences are the extra clean-up (trained jointly vs trained alone) and the trust-the-data step (used vs not used). Object scenes and Stages 2–4 are identical.
- **Trained alone vs jointly:**
  - The next-best froze the reconstructor and trained only the extra network: test 0.8377 → 0.8379.
  - Training both together lets them adapt to each other: → 0.8389.
- **Trust-the-data:** puts back detail the recording does contain, instead of the network's guess.
- **Scores:**
  - Method-1: 0.88662 public / 0.80755 private.
  - Next-best: 0.88683 public / 0.80657 private.
- **Why choose Method-1 although its public score is 0.0002 lower:** the public split is small, so 0.0002 is noise. The private split is larger and is what decides the ranking. Method-1 is 0.001 better there, which suggests it generalises better.
- Both images are scene_04, test view 0048. They look almost the same; the differences are in fine room textures.

---

## Slide 21: The approaches that worked

**Time:** 0:12

**Say:**
This is our score journey on Kaggle, from the baseline's 0.767 to 0.887. By far the biggest jump came from replacing the generic denoiser with our trained reconstructor. Every later idea added a little.

**Full explanation:**
Each bar adds one idea to the bar above it (Kaggle public score):

| Step | Score | What it is |
|---|---|---|
| Organisers' baseline | 0.767 | Wiener filter + generic denoiser + standard 3DGS |
| Generic denoiser (PnP) → 3D | 0.783 | the baseline's idea, run longer (24 rounds) with a pretrained DRUNet, plus the raw-recording loss in 3D |
| Learned reconstructor | 0.879 | train the whole 8-round chain for this camera: **+0.096**, the biggest win |
| + 900 photos, score as loss | 0.882 | more varied training images; optimise what Kaggle measures |
| + mirror averaging | 0.883 | Stage 2 |
| + indoor photos | 0.8845 | 5 of 8 scenes are rooms; Places365 indoor photos teach room textures |
| + separate room / object models | 0.885 | indoor model for rooms, general model for objects 01, 03, 07 |
| + 4 averaged 3D models | 0.8868 | Stage 4 |

"PnP" means plug-and-play: using a pretrained denoiser inside an optimiser without training it for this camera.

---

## Slide 22: Approaches that did not help

**Time:** 0:10

**Say:**
Six ideas did not help. The common thread: anything trained on a few specific scenes overfit to them, and anything that followed the noisy recording too closely brought the noise back.

**Full explanation:**
1. **Multi-view refinement network:** a second network that refines each view using neighbouring views. It was trained on synthetic Replica scenes and overfit them: +0.015 on those, −0.01 on real photos.
2. **Refining 3D renders with a trained denoiser:** every training step lowered our test score (0.839 → 0.812). It learned the one training scene, not general images.
3. **More rounds (12 instead of 8):** slower and slightly worse (0.832 vs 0.835) with our training budget.
4. **Raw-recording loss only, heavily weighted:** following the recording too closely brings back its noise, and the Kaggle score dropped.
5. **8 averaged 3D models instead of 4:** no further gain (0.88618 vs 0.88683). Four models already cancel most random error.
6. **Training the trust-the-data step together with everything:** the networks drifted, and the test score fell from 0.8394 to 0.8383. Training only its 16 numbers was better.

---

## Slide 23: Section divider, "Results"

**Time:** 0:02. Click through.

---

## Slides 24–25: Input point cloud and output Gaussian splat

**Time:** 0:08 for both

**Say:**
For each of the 8 scenes: on the left the given starting points and cameras, on the right our fitted 3D model. Every scene grows to the 400,000-blob limit.

**Full explanation:**
- **Left plots:** black dots are the real triangulated points from the organisers (only 63–934 per scene); grey dots are our 100,000 random points; red marks are the 52 training cameras; blue triangles are the 8 test cameras.
- **Right images:** our fitted Gaussians, rendered from further back than the cameras so the whole model is visible.
- The template asks for COLMAP and SuperSplat screenshots. These are our own plots and renders of the same data. The .ply files for SuperSplat are in `runs/ppt/scene_XX/` if a grader wants to inspect them.
- The few real points show why we need the random points: the given geometry is very sparse.

---

## Slides 26–27: Qualitative results of novel views

**Time:** 0:10 for both

**Say:**
The same new viewpoint for each method, in the order we developed them. The generic denoiser is blurry and blotchy. The learned reconstructor recovers structure. The final method, outlined in orange, is the cleanest.

**Full explanation:**
- **Columns:** input recording; generic denoiser (0.783); learned reconstructor (0.879); + indoor model + mirrors (0.885); next-best (0.887); Method-1 (0.887 / 0.808).
- **Rows:** one scene each; slide 26 has scenes 01–04, slide 27 has 05–08. Objects are 01, 03, 07; the others are rooms.
- **What to point at:** edges and textures (furniture outlines, object boundaries). The jump from column 2 to column 3 is the most visible.

---

## Slide 28: Quantitative results

**Time:** 0:12

**Say:**
Our final method scores 0.88662 public and 0.80755 private, our best private score, against the baseline's 0.767. The table shows the close variants we compared on Kaggle.

**Full explanation:**

| Method | Public | Private |
|---|---|---|
| **Method-1 (final):** room extras incl. trust-the-data, 4 averaged 3D models | 0.88662 | **0.80755** |
| Same, but without the trust-the-data step | 0.88648 | 0.80699 |
| Next-best: extra clean-up trained alone, 4 averaged 3D models | 0.88683 | 0.80657 |
| Next-best with 8 averaged 3D models | 0.88618 | 0.80635 |
| Indoor model + extra clean-up, single 3D model | 0.88479 | 0.80477 |
| Organisers' baseline | 0.767 | – |

- **Removing trust-the-data** costs 0.0006 private. That isolates its contribution.
- **Going from a single 3D model to 4 averaged ones** adds about 0.002 in both scores.
- **Private scores are lower than public for every method.** The hidden images are harder, but the ranking of our methods is consistent.
- **Fill in before presenting:** the public and private ranks from the course sheet, and each member's contribution.

---

## Slide 29: Key takeaways

**Time:** 0:10

**Say:**
Four lessons. Learn the prior for your camera: it gave by far the biggest gain. Use the physics exactly. Average out randomness. And be careful with small validation sets. Thank you; happy to take questions.

**Full explanation:**
1. **Learn the prior for the camera:** end-to-end training of the reconstructor gave +0.096, more than all other ideas combined.
2. **Use the physics exactly:** the exact physics step, the exact mirror symmetry and the raw-recording loss in 3D all add accuracy at no risk.
3. **Average out randomness:** mirrored solves and 4 independent 3D models each cancel random errors.
4. **Distrust small test sets:** our 2-scene test set sometimes disagreed with Kaggle. For example, the indoor model scored lower on it but higher on Kaggle. Close variants were therefore decided on Kaggle.

---

## Slide 30: Glossary (show only if asked)

**Time:** 0:00. Keep it for questions.

**Full explanation:** plain-English meaning of every technical word in the deck.

| Term | Meaning |
|---|---|
| Lensless camera | a thin patterned mask instead of a lens; the image must be computed |
| PSF (h) | the pattern one point of light makes on the sensor |
| Recording / measurement (y) | what the sensor records: a large blur, 1280 × 1408 pixels |
| PSNR / SSIM | image-quality scores: pixel accuracy (dB) / structural similarity (0–1) |
| Frequency / detail level | coarse shapes = low frequency; fine texture and edges = high frequency |
| Null space | detail the camera loses completely; only a learned prior can guess it |
| Prior / denoiser, DRUNet | a network that knows what natural images look like; DRUNet is a popular one |
| Unrolled optimiser | "physics + clean-up" steps repeated a fixed number of times, trained end to end |
| Conjugate gradient (CG) | a fast standard method to solve the physics step's equations |
| 3D Gaussian Splatting | a 3D scene made of many coloured, see-through blobs that renders fast |
| Seed | the random starting choice of a fit; different seeds give slightly different models |
| Public / private score | Kaggle scores on the visible / hidden part of the test set |

---

## Likely questions and answers

**Why not fit the 3D model directly to the raw recordings?**
We do use the raw recordings (loss ②), but alone they are too weak a signal. Fine detail is almost erased, so the 3D model would fit noise (slide 22, item 4). The Stage-2 images give a clean target; the recordings keep it honest.

**Did you train on the competition data?**
No. Stage 1 was trained only on public photo sets (DIV2K, Places365) passed through the camera simulator. The 3D models are fitted per scene to that scene's own 52 recordings, which is how any 3D reconstruction works.

**Why is the private score so much lower than the public one?**
Every method drops by about 0.08, so it is a property of the hidden images: they are probably harder viewpoints. Our methods keep the same order on both.

**Why 8 rounds in Stage 1?**
It fits our GPU memory and training time. 12 rounds were slower and slightly worse with our budget (slide 22).

**What does "the trust-the-data step is like DDNM" mean?**
DDNM is a published method that keeps the part of an image the camera records from the measurement, and the part it loses from a network's guess. Ours is a soft version: it learns how much to trust each frequency band instead of a hard switch.

**How long does the pipeline take?**
Training Stage 1: about 4.5 hours on one GPU. Per scene: Stage 1–2 takes a few seconds per recording; each 3D fit takes about 4 minutes, so 4 fits × 8 scenes is about 2 hours.

**What would you try next?**
A reconstructor that uses several neighbouring recordings at once, trained on many more varied scenes so it does not overfit, which was the problem with our multi-view attempt.
