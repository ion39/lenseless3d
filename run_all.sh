#!/bin/bash
# Full pipeline for the 8 competition scenes:
#   2D pseudo-targets -> 3DGS (pseudo-target + measurement loss) -> optional DRUNet denoise -> submission_$TAG.csv
# Scenes are split across the GPUs in $GPUS. Never touches renders/ or any existing submission CSV.
#
#   TAG=unrolled_dn5 CKPT=runs/unrolled/model.pt ./run_all.sh                    # current best recipe
#   TAG=x CKPT=... POST_SIGMA=0 GPUS="0" ./run_all.sh --loss_scale 1e5           # extra args go to train.py
#   TAG=v1 ./run_all.sh                                                          # plain PnP-DRUNet targets
#
# env: TAG (required)  CKPT (unrolled checkpoint; empty = PnP)  K (unrolled stages)  POST_SIGMA (default 5, 0 = off)
#      GPUS (default "0 1")
set -e
cd "$(dirname "$0")"
PY=/home/divya/miniconda3/envs/my_gspl_new/bin/python
export PYTHONWARNINGS=ignore
: "${TAG:?set TAG}"
GPUS=${GPUS:-"0 1"}
POST_SIGMA=${POST_SIGMA:-5}
[ -e submission_$TAG.csv ] && { echo "submission_$TAG.csv exists; pick a new TAG"; exit 1; }
GS_ARGS="--iters 15000 --lr_geo 0.3 --lr_col 0.5 --init_opacity 0.1 --scale_mult 0.5 $*"
SCENES=(scene_01 scene_02 scene_03 scene_04 scene_05 scene_06 scene_07 scene_08)
mkdir -p runs/$TAG

run_scene() {  # $1 = scene, $2 = gpu
  local s=$1 tgt
  export CUDA_VISIBLE_DEVICES=$2
  if [ -n "$CKPT" ]; then
    tgt=runs/$TAG/tgt/$s
    [ -f $tgt/0059.png ] || $PY lgs/unrolled.py apply --ckpt $CKPT ${K:+--K $K} --scene $s --out $tgt > /dev/null
  else
    tgt=runs/$TAG/tgt/$s
    [ -f $tgt/0059.png ] || $PY lgs/pnp.py --scene $s --out $tgt > /dev/null
  fi
  $PY lgs/train.py --scene $s --out runs/$TAG/$s --img_dir $tgt $GS_ARGS | tail -1
  mkdir -p renders_$TAG/$s
  if [ "$POST_SIGMA" != 0 ]; then
    $PY lgs/post.py --src runs/$TAG/$s/renders --sigma $POST_SIGMA --out renders_$TAG/$s > /dev/null
  else
    cp runs/$TAG/$s/renders/*.png renders_$TAG/$s/
  fi
  rm -rf runs/$TAG/$s/gaussians.pt runs/$TAG/$s/snap
}

# one worker per GPU, each taking every n-th scene
G=($GPUS)
for i in "${!G[@]}"; do
  ( for ((j = i; j < ${#SCENES[@]}; j += ${#G[@]})); do run_scene ${SCENES[$j]} ${G[$i]}; done ) &
done
wait

{
  echo "tag: $TAG"
  echo "date: $(date -Iseconds)"
  echo "targets: ${CKPT:-PnP-DRUNet (lgs/pnp.py defaults)}${K:+ K=$K}"
  [ -n "$CKPT" ] && echo "ckpt md5: $(md5sum < $CKPT | cut -c1-32)"
  echo "train.py args: $GS_ARGS"
  echo "post denoise sigma: $POST_SIGMA"
} > renders_$TAG/MANIFEST.txt
$PY lensless3d_data/imgs2csv.py renders_$TAG submission_$TAG.csv
