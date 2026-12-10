#!/bin/bash
# waits for the ensemble queue and the dc pipeline, then writes runs/OVERNIGHT_SUMMARY.txt and appends it to RESULTS.md
cd /home/divya/Pragati/lenseless3d
while kill -0 2054257 2>/dev/null || kill -0 2054258 2>/dev/null || kill -0 2055559 2>/dev/null; do sleep 120; done
{
  echo; echo "### Overnight summary ($(date '+%Y-%m-%d %H:%M'))"
  for l in pj_dc_only pj_dc_joint; do echo "- $l: $(grep -a 'best val' runs/$l.log) | $(grep -a 'val before' runs/$l.log)"; done
  echo "- pj_dc_joint val curve:"; grep -a "^val step" runs/pj_dc_joint.log | cut -c1-60 | sed 's/^/  - /'
  echo "- CSVs written today:"
  find . -maxdepth 1 -name 'submission_*.csv' -newer runs/post_joint/model.pt -printf '  - %f (%TH:%TM)\n' | sort
  echo "- render counts (expect 64):"
  for d in renders_ens4_pj_rooms_u900_obj_dn5 renders_ens8_pf_rooms_u900_obj_dn5 renders_pj_dc_only_tta4_dn5 renders_pj_dc_joint_tta4_dn5 renders_ens4_pj_dc_only_rooms_u900_obj_dn5 renders_ens4_pj_dc_joint_rooms_u900_obj_dn5; do
    echo "  - $d: $(ls $d/*/*.png 2>/dev/null | wc -l)"; done
} > runs/OVERNIGHT_SUMMARY.txt
cat runs/OVERNIGHT_SUMMARY.txt >> RESULTS.md
