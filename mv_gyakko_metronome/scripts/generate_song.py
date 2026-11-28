#!/usr/bin/env python3
"""Generate an original Japanese vocal track via Gemini API Lyria 3.5."""
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ENV_PATH = Path("/Users/yuta.okada/local/mv_from_note/.env.local")
OUT_DIR = Path("/Users/yuta.okada/local/mv_arena/mv_gyakko_metronome/audio")


def load_gemini_key() -> str:
    if os.environ.get("GEMINI_API_KEY"):
        return os.environ["GEMINI_API_KEY"].strip()
    if not ENV_PATH.exists():
        raise RuntimeError(f"Env file not found: {ENV_PATH}")
    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        if k.strip() == "GEMINI_API_KEY":
            return v.strip().strip('"').strip("'")
    raise RuntimeError("GEMINI_API_KEY not found")


def main() -> None:
    take_name = sys.argv[1] if len(sys.argv) > 1 else "take1"
    prompt_file = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    if prompt_file and prompt_file.exists():
        prompt = prompt_file.read_text(encoding="utf-8")
    else:
        prompt = """Create a high-energy, original Japanese electro-rock / J-pop song with crisp, articulate, powerful female vocals.
Target total duration: approximately 75 to 80 seconds (strictly between 65 and 88 seconds, compact single-chorus structure with a sharp, decisive ending).
Tempo: 160 BPM, 4/4 time, tight and punchy rhythm.
Production & Arrangement:
- [Intro] (about 4-5 seconds): Crisp wooden/electronic metronome click ticking cleanly on the quarter-note beat, immediately joined by a sharp pulsing bass synth and crisp snare pickup.
- [Verse] (tense, kinetic, driving): Tight palm-muted electric guitar, staccato synth arpeggio, punchy kick-snare groove, clear intimate female Japanese vocal.
- [Pre-Chorus] (rising tension): Filtered synth risers, accelerating snare fills, dramatic 1-beat pause/breath right before the chorus drop.
- [Chorus] (explosive, wide, soaring): Massive uplifting wall of bright guitars, wide shimmering synths, driving double-time hi-hats, soaring emotional Japanese female vocal melody with strong rhythmic hooks.
- [Outro] (about 6-8 seconds): Energetic instrumental release that strips back cleanly to a single final vocal line and one resonant final metronome tick + chord stop.

Language: Japanese. Sing the following exact Japanese lyrics clearly and faithfully, with no extra verses or repeated chorus:

[Intro]
(Instrumental: crisp metronome clicks into driving synth bass)

[Verse]
同じ速さで 並べと言われて
白いホームで 息を止めてた
赤い目盛りが 足元を切る
遅れた秒針 胸に刺さる

[Pre-Chorus]
誰の拍子に 合わせてるんだ
ガラスの向こう 軋む音
今ここで 針を掴んで
逆光の中 振り抜くよ

[Chorus]
壊せ 正しいテンポなんて
私の拍で 夜を裂いていく
赤い光の 弧を描いたら
止まった世界が 動き出す
誰にも追いつけない 速度で
この一歩から 鳴らし直せ
逆光のまま 駆け抜けろ

[Outro]
新しい拍が 今、始まる
"""

    api_key = load_gemini_key()
    model = "lyria-3.5"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO", "TEXT"],
        },
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        },
        method="POST",
    )

    print(f"Calling {model} for {take_name}...")
    try:
        with urllib.request.urlopen(req, timeout=300) as resp:
            raw = resp.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {e.code} from {model}: {err_body}") from e

    data = json.loads(raw)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    texts = []
    saved_audio = None
    candidates = data.get("candidates", [])
    if not candidates:
        raise RuntimeError(f"No candidates in response: {json.dumps(data, ensure_ascii=False)[:1000]}")

    for part in candidates[0].get("content", {}).get("parts", []):
        if "text" in part:
            texts.append(part["text"])
        inline = part.get("inlineData") or part.get("inline_data")
        if inline and inline.get("data"):
            mime = inline.get("mimeType") or inline.get("mime_type") or "audio/mpeg"
            ext = "mp3" if "mp" in mime else ("wav" if "wav" in mime else "bin")
            out_path = OUT_DIR / f"{take_name}.{ext}"
            out_path.write_bytes(base64.b64decode(inline["data"]))
            saved_audio = str(out_path)
            print(f"Saved audio: {out_path} ({out_path.stat().st_size} bytes, mime={mime})")

    meta = {
        "take": take_name,
        "model": model,
        "saved_audio": saved_audio,
        "texts": texts,
        "usageMetadata": data.get("usageMetadata"),
    }
    meta_path = OUT_DIR / f"{take_name}_meta.json"
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved meta: {meta_path}")
    if texts:
        print("=== Returned Text ===")
        print("\n".join(texts))
    if not saved_audio:
        raise RuntimeError("No audio data was returned by Lyria 3.5!")


if __name__ == "__main__":
    main()
