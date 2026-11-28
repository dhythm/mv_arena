#!/usr/bin/env python3
"""Verify exact sung words in song_master.mp3 using gemini-3.6-flash audio inspection."""
import json
import os
import urllib.request
from pathlib import Path

ENV_PATH = Path("/Users/yuta.okada/local/mv_from_note/.env.local")
AUDIO = Path("/Users/yuta.okada/local/mv_arena/mv_gyakko_metronome/audio/song_master.mp3")


def load_key() -> str:
    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        if line.strip().startswith("GEMINI_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise RuntimeError("No GEMINI_API_KEY")


def main() -> None:
    key = load_key()
    data = AUDIO.read_bytes()
    req = urllib.request.Request(
        "https://generativelanguage.googleapis.com/upload/v1beta/files",
        data=data,
        headers={
            "x-goog-api-key": key,
            "X-Goog-Upload-Protocol": "raw",
            "X-Goog-Upload-Header-Content-Length": str(len(data)),
            "X-Goog-Upload-Header-Content-Type": "audio/mpeg",
            "Content-Type": "audio/mpeg",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        uri = json.loads(r.read().decode("utf-8"))["file"]["uri"]

    prompt = """Listen carefully to this Japanese song and check each of the 16 sung lines against the intended lyrics below.
For each line, report whether the singer ACTUALLY sang the intended Japanese words (even with singing stylization) OR clearly sang a different word. If clearly different, provide the exact Japanese words actually heard.

Intended lines:
1. 同じ速さで 並べと言われて
2. 白いホームで 息を止めてた
3. 赤いめもりが 足元を切る
4. 遅れた秒針 胸に刺さる
5. 誰の拍子に 合わせてるんだ
6. ガラスの向こう 軋む音
7. 今ここで 針を掴んで
8. 逆光の中 振り抜くよ
9. 壊せ 正しいテンポなんて
10. 私のリズムで 夜を裂いていく
11. 赤い光の 輪を描いたら
12. 止まった世界が 動き出す
13. 誰にも追いつけない 速度で
14. この一歩から 鳴らし直せ
15. 逆光のまま 駆け抜けろ
16. 新しい鼓動が 今、始まる

Return STRICT JSON array of 16 objects: [{"index":1, "matches_intended": true, "actual_sung": "...", "note": "..."}]"""

    payload = {
        "contents": [{"parts": [{"fileData": {"fileUri": uri, "mimeType": "audio/mpeg"}}, {"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.0},
    }
    req2 = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent",
        data=json.dumps(payload).encode("utf-8"),
        headers={"x-goog-api-key": key, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req2, timeout=120) as r:
        res = json.loads(r.read().decode("utf-8"))
    print(res["candidates"][0]["content"]["parts"][0]["text"])


if __name__ == "__main__":
    main()
