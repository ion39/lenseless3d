#!/bin/bash
# 3DGS render ensemble per scene: seed-0 fit plus extra fits (seeds 1/2, loss_scale 1e5) on the same targets,
# raw renders averaged before the final DRUNet denoise -> submission_$TAG.csv.
# Rooms (02/04/05/06/08) reuse targets + seed-0 renders of an existing run ($ROOM); object scenes (01/03/07) get
# flip-TTA targets from $OBJ_CKPT. Jobs are taken from a shared queue (mkdir locks), one worker per GPU:
#
#   TAG=ens_pf_rooms_u900_obj ROOM=runs/post_frozen_tta4_dn5 OBJ_CKPT=runs/u900_score/model.pt GPU=0 ./run_ens.sh
#   (same with GPU=1 for a second worker). Fits already in runs/$TAG/<variant>/<scene> with a lock/<scene>.<variant>/done
#   marker are reused (symlink them in from an earlier run to extend an ensemble). The worker finishing the last job writes the CSV. Never overwrites a CSV.
cd "$(dirname "$0")"
PY=/home/divya/miniconda3/envs/my_gspl_new/bin/python
export PYTHONWARNINGS=ignore CUDA_VISIBLE_DEVICES=${GPU:-0}
: "${TAG:?set TAG}" "${ROOM:?set ROOM}" "${OBJ_CKPT:?set OBJ_CKPT}"
POST_SIGMA=${POST_SIGMA:-5}
[ -e submission_$TAG.csv ] && { echo "submission_$TAG.csv exists; pick a new TAG"; exit 1; }
GS_ARGS="--iters 15000 --lr_geo 0.3 --lr_col 0.5 --init_opacity 0.1 --scale_mult 0.5"
VARIANTS=("s1:--seed 1" "s2:--seed 2" "ls5:--loss_scale 1e5")
[ -n "$VARS" ] && IFS=';' read -ra VARIANTS <<< "$VARS"  # override, e.g. VARS="s1:--seed 1;s3:--seed 3"
ROOMS="scene_02 scene_04 scene_05 scene_06 scene_08"
OBJS="scene_01 scene_03 scene_07"
R=runs/$TAG
mkdir -p $R/lock

tgt_of() { [[ " $ROOMS " == *" $1 "* ]] && echo $ROOM/tgt/$1 || echo $R/tgt/$1; }
jobs=()
for s in $OBJS; do jobs+=("$s:s0:--seed 0"); done
for s in $OBJS $ROOMS; do for v in "${VARIANTS[@]}"; do jobs+=("$s:$v"); done; done

for j in "${jobs[@]}"; do
  s=${j%%:*}; rest=${j#*:}; v=${rest%%:*}; args=${rest#*:}
  mkdir $R/lock/$s.$v 2>/dev/null || continue
  t=$(tgt_of $s)
  if [ ! -f $t/0059.png ]; then  # object-scene targets: first worker to get here builds them
    if mkdir $R/lock/tgt.$s 2>/dev/null; then
      $PY lgs/tta.py apply --ckpt $OBJ_CKPT --scene $s --out $t.tmp > /dev/null && mv $t.tmp $t
    fi
    while [ ! -f $t/0059.png ]; do sleep 30; done
  fi
  $PY lgs/train.py --scene $s --out $R/$v/$s --img_dir $t $GS_ARGS $args | tail -1
  rm -rf $R/$v/$s/gaussians.pt $R/$v/$s/snap
  touch $R/lock/$s.$v/done
done

[ $(ls -d $R/lock/*/done 2>/dev/null | wc -l) = ${#jobs[@]} ] || exit 0
mkdir $R/lock/csv 2>/dev/null || exit 0
for s in $OBJS $ROOMS; do
  base=$ROOM/$s/renders; [[ " $ROOMS " == *" $s "* ]] || base=$R/s0/$s/renders
  src="$base"; for v in "${VARIANTS[@]}"; do src="$src $R/${v%%:*}/$s/renders"; done
  mkdir -p renders_$TAG/$s
  $PY lgs/post.py --src $src --sigma $POST_SIGMA --out renders_$TAG/$s > /dev/null
done
{
  echo "tag: $TAG"
  echo "date: $(date -Iseconds)"
  echo "rooms ($ROOMS): targets + seed-0 renders from $ROOM"
  echo "objects ($OBJS): flip-TTA targets from $OBJ_CKPT (md5 $(md5sum < $OBJ_CKPT | cut -c1-32))"
  echo "train.py args: $GS_ARGS; extra fits averaged: ${VARIANTS[*]}"
  echo "post denoise sigma: $POST_SIGMA (after averaging raw renders)"
} > renders_$TAG/MANIFEST.txt
$PY lensless3d_data/imgs2csv.py renders_$TAG submission_$TAG.csv
