#!/usr/bin/env python3
"""Deterministic chroma-key (#00FF00 -> transparent) + aggressive green-fringe removal + 3-color lock."""
import json
import subprocess
import sys
from pathlib import Path

FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"


def get_dims(path: Path) -> tuple[int, int]:
    out = subprocess.check_output(
        [
            FFPROBE, "-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=width,height", "-of", "csv=s=x:p=0", str(path),
        ],
        text=True,
    ).strip()
    w, h = out.split("x")
    return int(w), int(h)


def chromakey_green(in_path: Path, out_path: Path) -> dict:
    """Remove #00FF00 background cleanly with ZERO green halo on dark ink or white edges."""
    w, h = get_dims(in_path)
    raw = subprocess.check_output([
        FFMPEG, "-v", "error", "-i", str(in_path),
        "-f", "rawvideo", "-pix_fmt", "rgba", "-",
    ])
    buf = bytearray(raw)
    n_pixels = w * h

    transparent_count = 0
    for idx in range(n_pixels):
        off = idx * 4
        r = buf[off]
        g = buf[off + 1]
        b = buf[off + 2]
        m = r if r > b else b
        g_dom = g - m

        if g > 80 and g_dom > 36:
            # Unmistakable green screen background
            buf[off] = 11
            buf[off + 1] = 16
            buf[off + 2] = 38
            buf[off + 3] = 0
            transparent_count += 1
        elif g_dom > 10:
            # Anti-aliased edge pixel: compute crisp alpha ramp & eliminate 100% of green tint
            if g > 48 and g_dom > 16:
                alpha = int(max(0, min(255, round(255 * (36 - g_dom) / (36 - 16)))))
                buf[off + 3] = alpha
                if alpha == 0:
                    transparent_count += 1
            # Strictly neutralize green spill:
            # If dark pixel (ink/hair edge), pull cleanly toward Midnight Ink #0B1026
            if m < 75:
                buf[off] = min(r, 18)
                buf[off + 1] = min(g, 22)
                buf[off + 2] = max(b, 34) if b > 10 else 38
            else:
                # Bright white coat or red accent edge: clamp green to neutral
                buf[off + 1] = m
        elif g_dom > 3:
            # Tiny green bounce on opaque white/dark surfaces
            buf[off + 1] = m

    # Pass 2: 1-pixel fringe cleanup — any opaque/semi-opaque pixel directly adjacent
    # to a fully transparent pixel that still has dark muddy green gets snapped to #0B1026
    alpha_snap = bytes(buf[i * 4 + 3] for i in range(n_pixels))
    for y in range(1, h - 1):
        row = y * w
        for x in range(1, w - 1):
            idx = row + x
            a = alpha_snap[idx]
            if a == 0:
                continue
            # Check 4-neighbors
            if (
                alpha_snap[idx - 1] == 0
                or alpha_snap[idx + 1] == 0
                or alpha_snap[idx - w] == 0
                or alpha_snap[idx + w] == 0
            ):
                off = idx * 4
                r, g, b = buf[off], buf[off + 1], buf[off + 2]
                if g >= r and g >= b and r < 140 and b < 140:
                    # Edge pixel leaning green -> clean Midnight Ink with reduced fringe alpha
                    buf[off] = 11
                    buf[off + 1] = 16
                    buf[off + 2] = 38
                    if a < 180:
                        buf[off + 3] = max(0, a - 80)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(
        [
            FFMPEG, "-y", "-v", "error",
            "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{w}x{h}", "-i", "-",
            "-frames:v", "1", str(out_path),
        ],
        stdin=subprocess.PIPE,
    )
    proc.communicate(bytes(buf))
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed writing {out_path}")

    pct_transparent = round(100.0 * transparent_count / max(1, n_pixels), 1)
    return {"in": str(in_path), "out": str(out_path), "width": w, "height": h, "transparent_pct": pct_transparent}


def main() -> None:
    if len(sys.argv) < 3:
        raise SystemExit("Usage: process_sprites.py <in_png> <out_png>")
    res = chromakey_green(Path(sys.argv[1]), Path(sys.argv[2]))
    print(json.dumps(res))


if __name__ == "__main__":
    main()
