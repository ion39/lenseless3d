#!/bin/bash
# B1 data: Replica clips -> simulated measurements -> unrolled targets -> pass-1 3DGS (train-view renders kept).
# Measurements are deleted afterwards for training clips (disk); kept for validation clips (KEEP_MEAS=1).
#   GPU=1 CKPT=runs/unrolled/model.pt ./prep_mv.sh room0:100 room0:800 ...
cd "$(dirname "$0")"
PY=/home/divya/miniconda3/envs/my_gspl_new/bin/python
export PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES=${GPU:-1}
CKPT=${CKPT:-runs/unrolled/model.pt}
B="--iters 15000 --lr_geo 0.3 --lr_col 0.5 --init_opacity 0.1 --scale_mult 0.5"
for item in "$@"; do
  sc=${item%%:*}; st=${item##*:}; n=${sc}_$st; d=synth_mv/$n; out=runs/mv/$n
  [ -f $out/done ] && continue
  $PY lgs/make_mv.py --scenes $sc --starts $st --out synth_mv
  $PY lgs/unrolled.py apply --ckpt $CKPT --scene $d --out $out/tgt > /dev/null
  $PY lgs/train.py --scene $d --out $out --img_dir $out/tgt $B --save_train_renders | tail -1 \
    | $PY -c "import json,sys; r=json.loads(sys.stdin.read()); print('$n pass-1 test: PSNR %.2f SSIM %.4f score %.4f' % (r['test_psnr'], r['test_ssim'], r['test_score']))"
  rm -rf $out/gaussians.pt $out/snap
  [ "$KEEP_MEAS" = 1 ] || rm -rf $d/measurements
  touch $out/done
done
