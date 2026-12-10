#!/bin/bash
# waits for submission_post_joint_tta4_dn5.csv, then builds rooms(post_joint)+objects(u900_tta4) mix CSV
cd /home/divya/Pragati/lenseless3d
while [ ! -s submission_post_joint_tta4_dn5.csv ] || kill -0 1933760 2>/dev/null; do sleep 60; done
T=post_joint_rooms_u900_objects_tta4_dn5
[ -e submission_$T.csv ] && exit 1
mkdir -p renders_$T
for s in 02 04 05 06 08; do cp -r renders_post_joint_tta4_dn5/scene_$s renders_$T/; done
for s in 01 03 07; do cp -r renders_u900_tta4_dn5/scene_$s renders_$T/; done
printf "tag: $T\ndate: $(date -Iseconds)\nrooms 02/04/05/06/08: renders_post_joint_tta4_dn5\nobjects/outdoor 01/03/07: renders_u900_tta4_dn5\n" > renders_$T/MANIFEST.txt
/home/divya/miniconda3/envs/my_gspl_new/bin/python lensless3d_data/imgs2csv.py renders_$T submission_$T.csv
