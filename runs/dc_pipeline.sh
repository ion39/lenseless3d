#!/bin/bash
# range/null-space projection (--dc) on top of post_joint:
#   1. train only the 16 projection weights   -> runs/pj_dc_only
#   2. joint fine-tune (all weights)            -> runs/pj_dc_joint
#   3. per method: flip-TTA targets + 3DGS + dn5 -> submission_pj_dc_{only,joint}_tta4_dn5.csv
#   4. per method: 4-fit render ensemble, rooms from the method, 01/03/07 reused from ens4 (u900)
#      -> submission_ens4_pj_dc_{only,joint}_rooms_u900_obj_dn5.csv
cd /home/divya/Pragati/lenseless3d
PY=/home/divya/miniconda3/envs/my_gspl_new/bin/python
export PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES=1
DATA_ARGS="--data ext/DIV2K_train_HR ext/DIV2K_valid_HR ext/places_indoor --loss score"
[ -f runs/pj_dc_only/model.pt ] || $PY lgs/unrolled.py train --out runs/pj_dc_only --resume runs/post_joint/model.pt --dc --dc_only \
  $DATA_ARGS --steps 300 --eval_every 100 > runs/pj_dc_only.log 2>&1
[ -f runs/pj_dc_joint/model.pt ] || $PY lgs/unrolled.py train --out runs/pj_dc_joint --resume runs/pj_dc_only/model.pt --dc \
  $DATA_ARGS --lr 3e-5 --steps 1500 --eval_every 250 > runs/pj_dc_joint.log 2>&1
E=$PWD/runs/ens4_pf_rooms_u900_obj_dn5
for m in pj_dc_only pj_dc_joint; do
  [ -e submission_${m}_tta4_dn5.csv ] || TAG=${m}_tta4_dn5 CKPT=runs/$m/model.pt GPUS="0 1" ./run_tta.sh > runs/run_${m}_csv.log 2>&1
  T=runs/ens4_${m}_rooms_u900_obj_dn5; mkdir -p $T/tgt
  for s in scene_01 scene_03 scene_07; do
    ln -sfn $E/tgt/$s $T/tgt/$s; mkdir -p $T/lock/tgt.$s
    for v in s0 s1 s2 ls5; do mkdir -p $T/$v $T/lock/$s.$v; ln -sfn $E/$v/$s $T/$v/$s; touch $T/lock/$s.$v/done; done
  done
  for g in 0 1; do TAG=ens4_${m}_rooms_u900_obj_dn5 ROOM=runs/${m}_tta4_dn5 OBJ_CKPT=runs/u900_score/model.pt GPU=$g ./run_ens.sh > runs/run_ens4_${m}_gpu$g.log 2>&1 & done
  wait
done
