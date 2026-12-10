#!/bin/bash
# seed-0 3DGS fits (same recipe as the final submission) keeping gaussians + train-view renders, for the slides
cd /home/divya/Pragati/data
PY=/home/divya/miniconda3/envs/my_gspl_new/bin/python
export PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES=$1; shift
for s in "$@"; do
  case $s in scene_01|scene_03|scene_07) t=runs/ens4_pf_rooms_u900_obj_dn5/tgt/$s;; *) t=runs/pj_dc_only_tta4_dn5/tgt/$s;; esac
  $PY lgs/train.py --scene $s --out runs/ppt/$s --img_dir $t --iters 15000 --lr_geo 0.3 --lr_col 0.5 --init_opacity 0.1 --scale_mult 0.5 --save_train_renders > runs/ppt/$s.log 2>&1 &
done
wait
