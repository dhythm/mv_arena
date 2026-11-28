#!/usr/bin/env python3
"""Comprehensive automated verification for gyakko_metronome_mv.mp4 (specs, lyrics, timeline, audio, motion, contact sheets)."""
import json
import math
import re
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path("/Users/yuta.okada/local/mv_arena/mv_gyakko_metronome")
MP4 = ROOT / "out/gyakko_metronome_mv.mp4"
LYRICS_MD = ROOT / "lyrics.md"
TIMELINE_JSON = ROOT / "timeline.json"
VIDEO_TIMELINE_JSON = ROOT / "video/src/data/timeline.json"
CUTS_TS = ROOT / "video/src/cuts.ts"
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"


def parse_lyrics_md(path: Path) -> list[str]:
    text = path.read_text(encoding="utf-8")
    m = re.search(r"```text\s*(.*?)```", text, re.S)
    if not m:
        raise RuntimeError("Could not find ```text block in lyrics.md")
    lines = []
    for raw in m.group(1).splitlines():
        s = raw.strip()
        if not s or s.startswith("[") or s.startswith("（"):
            continue
        lines.append(s)
    return lines


def verify_specs() -> dict:
    out = subprocess.check_output(
        [
            FFPROBE, "-v", "error", "-print_format", "json",
            "-show_format", "-show_streams", str(MP4),
        ],
        text=True,
    )
    info = json.loads(out)
    v_stream = next(s for s in info["streams"] if s["codec_type"] == "video")
    a_stream = next(s for s in info["streams"] if s["codec_type"] == "audio")
    dur = float(info["format"]["duration"])
    w, h = int(v_stream["width"]), int(v_stream["height"])
    fps_str = v_stream["r_frame_rate"]
    codec = v_stream["codec_name"]

    assert w == 1920 and h == 1080, f"Resolution mismatch: {w}x{h}"
    assert fps_str == "30/1", f"FPS mismatch: {fps_str}"
    assert codec == "h264", f"Video codec mismatch: {codec}"
    assert 60.0 <= dur <= 90.0, f"Duration out of 60-90s range: {dur}"
    assert a_stream["codec_name"] in ("aac", "mp3"), f"Unexpected audio codec: {a_stream['codec_name']}"

    return {
        "width": w,
        "height": h,
        "fps": fps_str,
        "video_codec": codec,
        "audio_codec": a_stream["codec_name"],
        "duration_sec": round(dur, 3),
        "audio_duration_sec": round(float(a_stream["duration"]), 3),
        "file_size_mb": round(MP4.stat().st_size / (1024 * 1024), 2),
    }


def verify_lyrics_and_timeline() -> dict:
    md_lines = parse_lyrics_md(LYRICS_MD)
    tl = json.loads(TIMELINE_JSON.read_text(encoding="utf-8"))
    vtl = json.loads(VIDEO_TIMELINE_JSON.read_text(encoding="utf-8"))

    assert tl == vtl, "timeline.json and video/src/data/timeline.json diverged!"
    tl_lines = [l["text"] for l in tl["lines"]]
    assert md_lines == tl_lines, f"lyrics.md != timeline.json:\nMD={md_lines}\nTL={tl_lines}"

    # Verify every lyric ID 1..16 is assigned to a Cut in cuts.ts whose [start, end] covers [line.start, line.end]
    cuts_src = CUTS_TS.read_text(encoding="utf-8")
    lyric_to_cut = {}
    for row in cuts_src.splitlines():
        m = re.search(r'id:\s*"(C\d+)".*?start:\s*([0-9.]+).*?end:\s*([0-9.]+).*?lyricId:\s*(\d+)', row)
        if m:
            lyric_to_cut[int(m.group(4))] = (m.group(1), float(m.group(2)), float(m.group(3)))

    for l in tl["lines"]:
        lid = l["id"]
        assert lid in lyric_to_cut, f"Lyric id {lid} missing from cuts.ts"
        cid, cst, cen = lyric_to_cut[lid]
        assert l["start"] >= cst - 0.05 and l["end"] <= cen + 0.05, (
            f"Lyric {lid} [{l['start']}-{l['end']}] outside cut {cid} [{cst}-{cen}]"
        )

    return {
        "lyrics_count": len(md_lines),
        "exact_match_lyrics_md_and_timeline": True,
        "all_cuts_cover_lyric_timestamps": True,
    }


def verify_audio_continuity() -> dict:
    raw = subprocess.check_output([
        FFMPEG, "-v", "error", "-i", str(MP4),
        "-ac", "1", "-ar", "22050", "-f", "s16le", "-",
    ])
    n = len(raw) // 2
    samples = struct.unpack(f"<{n}h", raw)
    sr = 22050
    dur = n / sr

    # Check RMS in 2s buckets across full duration
    silent_buckets = []
    bucket_rms = []
    for t in range(0, int(dur), 2):
        i0 = t * sr
        i1 = min(n, (t + 2) * sr)
        chunk = samples[i0:i1]
        rms = math.sqrt(sum((x / 32768.0) ** 2 for x in chunk) / max(1, len(chunk)))
        bucket_rms.append((t, round(rms, 5)))
        if rms < 0.0005:
            silent_buckets.append(t)

    # Check final 2.0s specifically (72.8s..74.8s has final click at 74.308s!)
    tail_chunk = samples[int((dur - 2.0) * sr) :]
    tail_peak = max(abs(x) / 32768.0 for x in tail_chunk)
    tail_rms = math.sqrt(sum((x / 32768.0) ** 2 for x in tail_chunk) / max(1, len(tail_chunk)))

    assert len(silent_buckets) == 0, f"Found silent 2s audio buckets: {silent_buckets}"
    assert tail_peak > 0.02, f"Audio missing at end of video (tail_peak={tail_peak})"

    return {
        "audio_duration_measured": round(dur, 3),
        "silent_2s_buckets": silent_buckets,
        "first_2s_rms": bucket_rms[0][1],
        "chorus_peak_rms": max(r for t, r in bucket_rms if 36 <= t <= 62),
        "tail_2s_rms": round(tail_rms, 5),
        "tail_2s_peak": round(tail_peak, 4),
    }


def verify_motion_and_extract_sheets() -> dict:
    # 1) Measure frame-to-frame motion every 0.5s across full video (160x90 grayscale fast diff)
    raw = subprocess.check_output([
        FFMPEG, "-v", "error", "-i", str(MP4),
        "-vf", "fps=2,scale=160:90,format=gray", "-f", "rawvideo", "-",
    ])
    frame_size = 160 * 90
    n_frames = len(raw) // frame_size
    diffs = []
    for i in range(1, n_frames):
        f0 = raw[(i - 1) * frame_size : i * frame_size]
        f1 = raw[i * frame_size : (i + 1) * frame_size]
        mad = sum(abs(a - b) for a, b in zip(f0, f1)) / frame_size
        diffs.append((round(i * 0.5, 1), round(mad, 2)))

    # Check if any 6 consecutive 0.5s intervals (= 3.0s) have average MAD < 0.8 (static)
    static_windows = []
    for i in range(len(diffs) - 5):
        window = diffs[i : i + 6]
        if all(m < 0.8 for _, m in window):
            static_windows.append((window[0][0], window[-1][0]))

    # 2) Extract 2-second interval contact sheets (Part 1: 0-36s = 19 frames, Part 2: 38-74s = 19 frames)
    subprocess.check_call([
        FFMPEG, "-y", "-v", "error", "-i", str(MP4),
        "-t", "37.5",
        "-vf", "fps=0.5,scale=480:270,tile=4x5",
        "-frames:v", "1", str(ROOT / "out/contact_sheet_2s_part1.png"),
    ])
    subprocess.check_call([
        FFMPEG, "-y", "-v", "error", "-ss", "38.0", "-i", str(MP4),
        "-vf", "fps=0.5,scale=480:270,tile=4x5",
        "-frames:v", "1", str(ROOT / "out/contact_sheet_2s_part2.png"),
    ])

    return {
        "sampled_0p5s_frames": n_frames,
        "min_frame_diff": min(m for _, m in diffs),
        "avg_frame_diff": round(sum(m for _, m in diffs) / len(diffs), 2),
        "static_3s_windows": static_windows,
        "contact_sheets": [
            str(ROOT / "out/contact_sheet_2s_part1.png"),
            str(ROOT / "out/contact_sheet_2s_part2.png"),
        ],
    }


def main() -> None:
    if not MP4.exists():
        raise SystemExit(f"Missing rendered video: {MP4}")
    report = {
        "specs": verify_specs(),
        "lyrics_timeline": verify_lyrics_and_timeline(),
        "audio": verify_audio_continuity(),
        "motion_and_sheets": verify_motion_and_extract_sheets(),
    }
    out_path = ROOT / "out/verification_report.json"
    out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
