#!/usr/bin/env python3
"""Measure audio duration, beat grid, energy curve, and ASR timestamps via Gemini API."""
import base64
import json
import math
import os
import struct
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ENV_PATH = Path("/Users/yuta.okada/local/mv_from_note/.env.local")
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"


def load_gemini_key() -> str:
    if os.environ.get("GEMINI_API_KEY"):
        return os.environ["GEMINI_API_KEY"].strip()
    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        if k.strip() == "GEMINI_API_KEY":
            return v.strip().strip('"').strip("'")
    raise RuntimeError("GEMINI_API_KEY not found")


def ffprobe_info(audio_path: Path) -> dict:
    cmd = [
        FFPROBE, "-v", "quiet", "-print_format", "json",
        "-show_format", "-show_streams", str(audio_path),
    ]
    out = subprocess.check_output(cmd, text=True)
    return json.loads(out)


def extract_pcm_mono(audio_path: Path, sr: int = 22050) -> list[float]:
    cmd = [
        FFMPEG, "-v", "error", "-i", str(audio_path),
        "-ac", "1", "-ar", str(sr), "-f", "s16le", "-",
    ]
    raw = subprocess.check_output(cmd)
    n = len(raw) // 2
    samples = struct.unpack(f"<{n}h", raw)
    return [s / 32768.0 for s in samples]


def compute_energy_and_tempo(samples: list[float], sr: int = 22050) -> dict:
    # 10ms hop (220 samples), 20ms window (440 samples)
    hop = int(sr * 0.01)
    win = int(sr * 0.02)
    rms = []
    for i in range(0, len(samples) - win, hop):
        acc = 0.0
        for s in samples[i : i + win]:
            acc += s * s
        rms.append(math.sqrt(acc / win))

    # Spectral/energy onset flux (positive half-wave rectified difference)
    onset = [0.0]
    for i in range(1, len(rms)):
        d = rms[i] - rms[i - 1]
        onset.append(d if d > 0 else 0.0)

    # Autocorrelation on onset envelope for BPM in range 110..190
    # lag in 10ms frames: bpm = 60 / (lag * 0.01) = 6000 / lag
    # 110..190 bpm -> lag 31..55
    mean_o = sum(onset) / max(1, len(onset))
    centered = [x - mean_o for x in onset]
    best_lag = 38
    best_score = -1e18
    lag_scores = {}
    for lag in range(30, 62):
        # Sum correlation at lag, 2*lag, 4*lag to favor true beat
        s1 = sum(centered[i] * centered[i + lag] for i in range(len(centered) - lag))
        s2 = sum(centered[i] * centered[i + 2 * lag] for i in range(len(centered) - 2 * lag))
        score = s1 + 0.6 * s2
        lag_scores[lag] = score
        if score > best_score:
            best_score = score
            best_lag = lag

    # Refine beat period with sub-frame quadratic interpolation around best_lag
    bpm_rough = 6000.0 / best_lag
    # Finer grid search over beat period in seconds around best_lag*0.01
    period_center = best_lag * 0.01
    best_period = period_center
    best_phase = 0.0
    best_grid_score = -1e18
    for p_step in range(-15, 16):
        period = period_center + p_step * 0.0005
        # Try phase offsets every 0.01s
        n_phases = int(period / 0.01)
        for ph_i in range(n_phases):
            phase = ph_i * 0.01
            t = phase
            sc = 0.0
            cnt = 0
            while t < len(onset) * 0.01:
                idx = int(round(t * 100))
                if 0 <= idx < len(onset):
                    # peak in +/- 20ms window
                    lo = max(0, idx - 2)
                    hi = min(len(onset), idx + 3)
                    sc += max(onset[lo:hi])
                    cnt += 1
                t += period
            if cnt > 0 and sc / cnt > best_grid_score:
                best_grid_score = sc / cnt
                best_period = period
                best_phase = phase

    bpm = round(60.0 / best_period, 2)
    duration = len(samples) / sr
    beats = []
    t = best_phase
    beat_idx = 0
    while t <= duration:
        beats.append({
            "index": beat_idx,
            "bar": beat_idx // 4 + 1,
            "beat_in_bar": beat_idx % 4 + 1,
            "time": round(t, 3),
        })
        t += best_period
        beat_idx += 1

    # 0.5-second energy profile for section detection
    energy_half_sec = []
    step_frames = 50  # 0.5s
    for i in range(0, len(rms), step_frames):
        chunk = rms[i : i + step_frames]
        if chunk:
            energy_half_sec.append({
                "time": round(i * 0.01, 2),
                "rms": round(sum(chunk) / len(chunk), 4),
            })

    return {
        "duration_sec": round(duration, 3),
        "estimated_bpm": bpm,
        "beat_period_sec": round(best_period, 4),
        "first_beat_sec": round(best_phase, 3),
        "beats_count": len(beats),
        "beats": beats,
        "energy_0p5s": energy_half_sec,
    }


def upload_file_gemini(api_key: str, audio_path: Path, mime_type: str) -> str:
    data = audio_path.read_bytes()
    url = "https://generativelanguage.googleapis.com/upload/v1beta/files"
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "x-goog-api-key": api_key,
            "X-Goog-Upload-Protocol": "raw",
            "X-Goog-Upload-Header-Content-Length": str(len(data)),
            "X-Goog-Upload-Header-Content-Type": mime_type,
            "Content-Type": mime_type,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        res = json.loads(resp.read().decode("utf-8"))
    return res["file"]["uri"]


def run_transcribe(api_key: str, file_uri: str, mime_type: str) -> dict:
    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-transcribe:generateContent"
    payload = {
        "contents": [
            {
                "parts": [
                    {"fileData": {"fileUri": file_uri, "mimeType": mime_type}},
                ]
            }
        ],
        "generationConfig": {
            "audioTranscriptionConfig": {
                "wordTimestamp": True,
            }
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return {"error": f"HTTP {e.code}: {e.read().decode('utf-8', errors='replace')}"}


def run_flash_alignment(api_key: str, file_uri: str, mime_type: str, lyrics_text: str) -> dict:
    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
    prompt = f"""Listen very carefully to this Japanese vocal song from 0.00s to the end.
Task:
1. Transcribe the EXACT Japanese lyrics actually sung in the audio (if any word differs from the intended lyrics below, write what is ACTUALLY sung!).
2. Give precise start and end timestamps in seconds (to 0.1s precision, e.g. 5.2, 8.6) for EVERY sung line.
3. Also identify the exact section boundaries (intro, verse, pre_chorus, chorus, outro) with start and end seconds, plus notes on musical energy/instruments/vocals clarity.

Intended reference lyrics (use ONLY as hint; report what is ACTUALLY sung):
{lyrics_text}

Return STRICT JSON only (no markdown fences) with schema:
{{
  "has_japanese_vocals": true/false,
  "vocal_clarity_notes": "string",
  "bpm_feel": number,
  "sections": [
    {{"name": "intro|verse|pre_chorus|chorus|outro", "start": 0.0, "end": 4.5, "notes": "string"}}
  ],
  "lines": [
    {{"index": 1, "section": "verse", "sung_text": "string", "start": 4.5, "end": 7.2}}
  ]
}}
"""
    payload = {
        "contents": [
            {
                "parts": [
                    {"fileData": {"fileUri": file_uri, "mimeType": mime_type}},
                    {"text": prompt},
                ]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.0,
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return {"error": f"HTTP {e.code}: {e.read().decode('utf-8', errors='replace')}"}


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("Usage: analyze_audio.py <audio_path> [out_json] [--asr]")
    audio_path = Path(sys.argv[1])
    out_json = Path(sys.argv[2]) if len(sys.argv) >= 3 and not sys.argv[2].startswith("--") else audio_path.with_suffix(".analysis.json")
    do_asr = "--asr" in sys.argv

    info = ffprobe_info(audio_path)
    samples = extract_pcm_mono(audio_path)
    acoustic = compute_energy_and_tempo(samples)

    result = {
        "audio_file": str(audio_path),
        "ffprobe_duration": float(info["format"]["duration"]),
        "sample_rate": info["streams"][0].get("sample_rate"),
        "channels": info["streams"][0].get("channels"),
        "acoustic": acoustic,
    }

    if do_asr:
        api_key = load_gemini_key()
        mime = "audio/mpeg" if audio_path.suffix.lower() == ".mp3" else "audio/wav"
        print("Uploading audio to Gemini Files API...")
        uri = upload_file_gemini(api_key, audio_path, mime)
        print("Running gemini-3.5-transcribe (word timestamps)...")
        tr = run_transcribe(api_key, uri, mime)
        result["gemini_3_5_transcribe"] = tr

        lyrics_path = Path("/Users/yuta.okada/local/mv_arena/mv_gyakko_metronome/lyrics.md")
        lyrics_text = lyrics_path.read_text(encoding="utf-8") if lyrics_path.exists() else ""
        print("Running gemini-2.5-flash line & section alignment...")
        fl = run_flash_alignment(api_key, uri, mime, lyrics_text)
        result["gemini_flash_alignment"] = fl

    out_json.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote analysis to {out_json}")
    print(f"Duration: {result['ffprobe_duration']:.2f}s | Est BPM: {acoustic['estimated_bpm']} | First beat: {acoustic['first_beat_sec']}s")


if __name__ == "__main__":
    main()
