#!/bin/bash
# Flip-TTA targets (lgs/tta.py, 4 flips) for all 8 scenes, then the usual run_all.sh pipeline on them.
#   TAG=u900_tta4_dn5 CKPT=runs/u900_score/model.pt GPUS="0 1" ./run_tta.sh
cd "$(dirname "$0")"
: "${TAG:?set TAG}" "${CKPT:?set CKPT}"
[ -e submission_$TAG.csv ] && { echo "submission_$TAG.csv exists; pick a new TAG"; exit 1; }
export PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES=${GPUS%% *}
for s in scene_01 scene_02 scene_03 scene_04 scene_05 scene_06 scene_07 scene_08; do
  [ -f runs/$TAG/tgt/$s/0059.png ] || /home/divya/miniconda3/envs/my_gspl_new/bin/python lgs/tta.py apply --ckpt $CKPT --scene $s --out runs/$TAG/tgt/$s
done
./run_all.sh   # skips target generation: runs/$TAG/tgt/<scene>/0059.png already exist
