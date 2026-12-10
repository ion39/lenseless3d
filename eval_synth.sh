#!/bin/bash
# Score a train.py configuration on the synthetic scenes (true test-view PSNR/SSIM).
#   GPU=1 [TGT=runs/tgt_gs_unrolled] ./eval_synth.sh NAME [train.py args]
cd "$(dirname "$0")"
PY=/home/divya/miniconda3/envs/my_gspl_new/bin/python
export PYTHONWARNINGS=ignore
NAME=$1; shift
for s in playroom drjohnson; do
  TGT=${TGT:-runs/pnp_gs}
  [ -f $TGT/$s/0059.png ] || CUDA_VISIBLE_DEVICES=${GPU:-1} $PY lgs/pnp.py --scene synth_gs/$s --out $TGT/$s > /dev/null 2>&1
  CUDA_VISIBLE_DEVICES=${GPU:-1} $PY lgs/train.py --scene synth_gs/$s --out runs/syn/$NAME/$s --img_dir $TGT/$s "$@" | tail -1 \
    | $PY -c "import json,sys; r=json.loads(sys.stdin.read()); print('$NAME', '$s', 'PSNR %.2f SSIM %.4f score %.4f' % (r['test_psnr'], r['test_ssim'], r['test_score']))"
  rm -f runs/syn/$NAME/$s/gaussians.pt
done
