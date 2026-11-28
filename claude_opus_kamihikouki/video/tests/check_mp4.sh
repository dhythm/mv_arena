#!/bin/bash
# 書き出した mp4 の仕様と、音が最後まであることを確かめる
set -u
f=${1:-out/kamihikouki_mv.mp4}
fail=0
v=$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name,width,height,r_frame_rate,duration -of default=nw=1 "$f")
a=$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,duration -of default=nw=1 "$f")
echo "$v"; echo "$a"
vd=$(echo "$v" | grep duration= | cut -d= -f2); ad=$(echo "$a" | grep duration= | cut -d= -f2)
echo "$v" | grep -q "codec_name=h264" || { echo "NG: H.264 ではない"; fail=1; }
echo "$v" | grep -q "width=1920" && echo "$v" | grep -q "height=1080" || { echo "NG: 1920x1080 ではない"; fail=1; }
echo "$v" | grep -q "r_frame_rate=30/1" || { echo "NG: 30fps ではない"; fail=1; }
python3 -c "import sys; vd=$vd; ad=$ad; sys.exit(0 if 60<=vd<=90 else 1)" || { echo "NG: 尺が60〜90秒ではない ($vd)"; fail=1; }
python3 -c "import sys; sys.exit(0 if $ad >= $vd - 0.05 else 1)" || { echo "NG: 音声が映像より短い ($ad < $vd)"; fail=1; }
# 区間ごとの音量（最後の区間まで音が入っているか）
for s in 0 20 40 60 70 73; do
  m=$(ffmpeg -v info -ss $s -t 3 -i "$f" -vn -af volumedetect -f null - 2>&1 | grep mean_volume | awk '{print $5}')
  echo "  ${s}s-$((s+3))s mean_volume=${m} dB"
done
m=$(ffmpeg -v info -ss 70 -t 3 -i "$f" -vn -af volumedetect -f null - 2>&1 | grep mean_volume | awk '{print $5}')
python3 -c "import sys; sys.exit(0 if float('$m') > -60 else 1)" || { echo "NG: 終盤(70〜73秒)が無音"; fail=1; }
# 動画の音が、時刻を測った曲（timeline.json の audio）と同じか（時間差と相関）
song=$(python3 -c "import json;print(json.load(open('timeline.json'))['audio'])")
tmp=$(mktemp -d)
ffmpeg -v error -y -i "$f" -vn -ac 1 -ar 16000 "$tmp/a.wav" && ffmpeg -v error -y -i "$song" -ac 1 -ar 16000 "$tmp/b.wav"
r=$(.venv/bin/python -c "
import numpy as np, soundfile as sf
a,_=sf.read('$tmp/a.wav'); b,_=sf.read('$tmp/b.wav'); n=min(len(a),len(b))
c=[float(np.corrcoef(a[s*16000:(s+5)*16000], b[s*16000:(s+5)*16000])[0,1]) for s in (10,40,65)]
print(min(c))")
command rm -rf "$tmp"
echo "  音の一致（$song との相関の最小値）: $r"
python3 -c "import sys; sys.exit(0 if float('$r') > 0.95 else 1)" || { echo "NG: 動画の音が $song と一致しない"; fail=1; }
[ $fail -eq 0 ] && echo "OK: mp4 の検査に合格" || exit 1
