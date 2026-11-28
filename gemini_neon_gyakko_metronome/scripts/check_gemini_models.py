#!/usr/bin/env python3
"""Query Gemini API /v1beta/models to confirm live model IDs without printing credentials."""
import json
import os
import urllib.request
from pathlib import Path

ENV_PATH = Path("/Users/yuta.okada/local/mv_from_note/.env.local")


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
    raise RuntimeError("GEMINI_API_KEY not found in env file")


def main() -> None:
    api_key = load_gemini_key()
    models = []
    page_token = None
    while True:
        url = "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200"
        if page_token:
            url += f"&pageToken={page_token}"
        req = urllib.request.Request(url, headers={"x-goog-api-key": api_key})
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        models.extend(data.get("models", []))
        page_token = data.get("nextPageToken")
        if not page_token:
            break

    print(f"Total models returned: {len(models)}")
    keywords = ("lyria", "banana", "image", "transcribe", "audio", "3.5", "3.6", "2.5-flash")
    for m in models:
        name = m.get("name", "")
        disp = m.get("displayName", "")
        methods = m.get("supportedGenerationMethods", [])
        low = (name + " " + disp).lower()
        if any(kw in low for kw in keywords):
            print(f"- {name} | {disp} | methods={methods}")


if __name__ == "__main__":
    main()
