#!/bin/bash
# B1 pipeline for the 8 competition scenes:
#   unrolled targets -> pass-1 3DGS (train-view renders kept) -> mvnet(recon, render) -> pass-2 3DGS -> DRUNet denoise
#   -> submission_$TAG.csv
# Scenes are taken from a shared queue (mkdir locks), so workers on different GPUs can be started at different times.
#
#   TAG=unrolled_b1_dn5 TGT=runs/tgt_unrolled MV=runs/mvnet/model.pt GPU=1 ./run_b1.sh     # worker 1
#   TAG=unrolled_b1_dn5 TGT=runs/tgt_unrolled MV=runs/mvnet/model.pt GPU=0 ./run_b1.sh     # worker 2 (later)
# The worker that finishes the last scene writes the CSV. Never overwrites an existing CSV.
cd "$(dirname "$0")"
PY=/home/divya/miniconda3/envs/my_gspl_new/bin/python
export PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES=${GPU:-1}
: "${TAG:?set TAG}" "${TGT:?set TGT}" "${MV:?set MV}"
POST_SIGMA=${POST_SIGMA:-5}
[ -e submission_$TAG.csv ] && { echo "submission_$TAG.csv exists; pick a new TAG"; exit 1; }
GS_ARGS="--iters 15000 --lr_geo 0.3 --lr_col 0.5 --init_opacity 0.1 --scale_mult 0.5"
R=runs/$TAG
mkdir -p $R/lock
for s in scene_01 scene_02 scene_03 scene_04 scene_05 scene_06 scene_07 scene_08; do
  mkdir $R/lock/$s 2>/dev/null || continue
  $PY lgs/train.py --scene $s --out $R/p1/$s --img_dir $TGT/$s $GS_ARGS --save_train_renders | tail -1
  $PY lgs/mvnet.py apply --ckpt $MV --recon $TGT/$s --render $R/p1/$s/train_renders --out $R/refined/$s
  $PY lgs/train.py --scene $s --out $R/p2/$s --img_dir $R/refined/$s $GS_ARGS | tail -1
  mkdir -p renders_$TAG/$s
  $PY lgs/post.py --src $R/p2/$s/renders --sigma $POST_SIGMA --out renders_$TAG/$s > /dev/null
  rm -rf $R/p1/$s/gaussians.pt $R/p1/$s/snap $R/p2/$s/gaussians.pt $R/p2/$s/snap
  touch $R/lock/$s/done
done
[ $(ls -d $R/lock/*/done 2>/dev/null | wc -l) = 8 ] || exit 0
mkdir $R/lock/csv 2>/dev/null || exit 0
{
  echo "tag: $TAG"
  echo "date: $(date -Iseconds)"
  echo "targets: $TGT"
  echo "mvnet: $MV (md5 $(md5sum < $MV | cut -c1-32))"
  echo "pass-1/pass-2 train.py args: $GS_ARGS"
  echo "post denoise sigma: $POST_SIGMA"
} > renders_$TAG/MANIFEST.txt
$PY lensless3d_data/imgs2csv.py renders_$TAG submission_$TAG.csv
