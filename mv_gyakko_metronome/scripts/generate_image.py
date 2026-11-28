#!/usr/bin/env python3
"""Generate illustrations with Gemini API Nano Banana 2.1 (with optional reference images)."""
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ENV_PATH = Path("/Users/yuta.okada/local/mv_from_note/.env.local")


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


def mime_for_path(p: Path) -> str:
    ext = p.suffix.lower()
    if ext == ".png":
        return "image/png"
    if ext in (".jpg", ".jpeg"):
        return "image/jpeg"
    if ext == ".webp":
        return "image/webp"
    return "image/png"


def generate_image(
    prompt: str,
    out_path: Path,
    ref_paths: list[Path] | None = None,
    aspect_ratio: str = "1:1",
    model: str = "gemini-nano-banana-2.1",
) -> dict:
    api_key = load_gemini_key()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    parts = []
    for rp in (ref_paths or []):
        parts.append({
            "inlineData": {
                "mimeType": mime_for_path(rp),
                "data": base64.b64encode(rp.read_bytes()).decode("ascii"),
            }
        })
    parts.append({"text": prompt})

    payload = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "responseModalities": ["TEXT", "IMAGE"],
            "imageConfig": {
                "aspectRatio": aspect_ratio,
            },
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
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {e.code} from {model}: {err}") from e

    saved = None
    notes = []
    for part in data.get("candidates", [{}])[0].get("content", {}).get("parts", []):
        if "text" in part:
            notes.append(part["text"])
        inline = part.get("inlineData") or part.get("inline_data")
        if inline and inline.get("data"):
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(base64.b64decode(inline["data"]))
            saved = str(out_path)
            break

    if not saved:
        raise RuntimeError(f"No image returned from {model}. Notes: {notes}")

    return {
        "model": model,
        "saved": saved,
        "aspect_ratio": aspect_ratio,
        "refs": [str(p) for p in (ref_paths or [])],
        "notes": notes,
        "usageMetadata": data.get("usageMetadata"),
    }


def main() -> None:
    if len(sys.argv) < 3:
        raise SystemExit("Usage: generate_image.py <out_path> <prompt_file> [aspect_ratio] [ref1,ref2,...] [model]")
    out_path = Path(sys.argv[1])
    prompt = Path(sys.argv[2]).read_text(encoding="utf-8")
    aspect = sys.argv[3] if len(sys.argv) >= 4 else "1:1"
    refs = [Path(x) for x in sys.argv[4].split(",") if x.strip()] if len(sys.argv) >= 5 and sys.argv[4] else []
    model = sys.argv[5] if len(sys.argv) >= 6 else "gemini-nano-banana-2.1"

    res = generate_image(prompt, out_path, refs, aspect, model)
    print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
