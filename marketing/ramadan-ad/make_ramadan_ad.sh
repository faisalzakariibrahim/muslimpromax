#!/usr/bin/env bash
# MuslimProMax Ramadan ad: generate the six shots with Wan 2.2 (Apache 2.0, open source).
#
# Run on a rented NVIDIA GPU (RunPod / Vast.ai / Modal), not on a Mac:
#   MODEL=5b     RTX 4090 / any 24 GB+ GPU   (default, cheapest, 704x1280 @ 24 fps)
#   MODEL=a14b   A100 / H100 80 GB            (best quality, 720x1280 @ 16 fps)
#
#   bash make_ramadan_ad.sh                    # all shots, 1 take each
#   VARIANTS=2 bash make_ramadan_ad.sh         # 2 takes per shot (different seeds)
#   ONLY=03-dhikr bash make_ramadan_ad.sh      # redo one shot
#
# Output: ./out/<shot>-take<N>.mp4 plus ./out/preview.mp4 (all first takes joined, silent).
# Finished shots are skipped on re-runs, so it is safe to restart after a disconnect.
set -euo pipefail

MODEL="${MODEL:-5b}"
VARIANTS="${VARIANTS:-1}"
ONLY="${ONLY:-}"
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="${WORK:-/workspace}"           # RunPod's persistent volume; change if needed
OUT="$HERE/out"
STYLE="Cinematic Apple-ad aesthetic, warm reverent mood, deep midnight navy with emerald and warm gold accents, soft film grain, shallow depth of field, natural skin tones, smooth slow camera, no text, no logos, no watermark."

case "$MODEL" in
  5b)   TASK=ti2v-5B;  REPO=Wan-AI/Wan2.2-TI2V-5B;  SIZE='704*1280'; FRAMES=121
        LOWMEM=(--offload_model True --convert_model_dtype --t5_cpu) ;;
  a14b) TASK=t2v-A14B; REPO=Wan-AI/Wan2.2-T2V-A14B; SIZE='720*1280'; FRAMES=81
        LOWMEM=(--offload_model True --convert_model_dtype) ;;
  *) echo "MODEL must be 5b or a14b"; exit 1 ;;
esac
CKPT="$WORK/$(basename "$REPO")"

command -v nvidia-smi >/dev/null || { echo "No NVIDIA GPU found. Run this on a rented GPU machine."; exit 1; }
nvidia-smi --query-gpu=name,memory.total --format=csv,noheader

# 1) Code
if [ ! -d "$WORK/Wan2.2" ]; then
  git clone --depth 1 https://github.com/Wan-Video/Wan2.2.git "$WORK/Wan2.2"
fi
cd "$WORK/Wan2.2"

# 2) Dependencies (flash_attn last; it is optional and often slow to build)
if [ ! -f .deps_ok ]; then
  grep -v -i '^flash_attn' requirements.txt > /tmp/req-noflash.txt
  pip install -q -r /tmp/req-noflash.txt
  pip install -q flash_attn --no-build-isolation || echo "flash_attn skipped (fine, just slower)"
  pip install -q "huggingface_hub[cli]"
  touch .deps_ok
fi

# 3) Model weights (tens of GB; downloaded once to the volume)
if [ ! -f "$CKPT/.download_ok" ]; then
  huggingface-cli download "$REPO" --local-dir "$CKPT"
  touch "$CKPT/.download_ok"
fi

# 4) Shots
mkdir -p "$OUT"
while IFS='|' read -r NAME PROMPT; do
  [ -z "$NAME" ] && continue
  [ -n "$ONLY" ] && [ "$NAME" != "$ONLY" ] && continue
  for ((v = 1; v <= VARIANTS; v++)); do
    FILE="$OUT/$NAME-take$v.mp4"
    if [ -s "$FILE" ]; then echo "✓ $NAME take $v (exists)"; continue; fi
    SEED=$(( 1000 * v + $(printf '%s' "$NAME" | cksum | cut -d' ' -f1) % 1000 ))
    echo "▶ $NAME take $v (seed $SEED)"
    python generate.py --task "$TASK" --size "$SIZE" --frame_num "$FRAMES" \
      --ckpt_dir "$CKPT" "${LOWMEM[@]}" --base_seed "$SEED" \
      --save_file "$FILE" --prompt "$PROMPT $STYLE" < /dev/null   # keep shots.txt for the loop
  done
done < "$HERE/shots.txt"

# 5) Silent preview of the first takes, in order
cd "$OUT"
ls ./*-take1.mp4 >/dev/null 2>&1 && {
  : > list.txt
  for f in $(ls ./*-take1.mp4 | sort); do echo "file '$f'" >> list.txt; done
  ffmpeg -loglevel error -y -f concat -safe 0 -i list.txt -c copy preview.mp4 && echo "Preview: $OUT/preview.mp4"
}
echo "Done. Clips are in $OUT"
