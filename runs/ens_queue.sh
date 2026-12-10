#!/bin/bash
# per-GPU worker: ens4 with post_joint room targets, then the 8-fit ensemble of the best submission
cd /home/divya/Pragati/lenseless3d
export OBJ_CKPT=runs/u900_score/model.pt GPU=$1
TAG=ens4_pj_rooms_u900_obj_dn5 ROOM=runs/post_joint_tta4_dn5 ./run_ens.sh
TAG=ens8_pf_rooms_u900_obj_dn5 ROOM=runs/post_frozen_tta4_dn5 \
  VARS="s1:--seed 1;s2:--seed 2;ls5:--loss_scale 1e5;s3:--seed 3;s4:--seed 4;ls5s1:--loss_scale 1e5 --seed 1;ls5s2:--loss_scale 1e5 --seed 2" ./run_ens.sh
