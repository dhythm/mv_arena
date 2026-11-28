#!/usr/bin/env python3
"""Generate Batch 2 (6 eye/mouth/arm delta variations referencing both char_sheet and base poses)."""
import concurrent.futures
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from generate_image import generate_image
from process_sprites import chromakey_green

ROOT = Path("/Users/yuta.okada/local/mv_arena/mv_gyakko_metronome/assets")
CHAR_SHEET = ROOT / "raw/01_char_sheet.png"

DELTA_COMMON = """You are creating an animation frame variation for the EXACT SAME character Minato from the attached reference images.
CRITICAL ALIGNMENT RULE: Keep the exact same camera framing, character scale, body position, white trench coat, dark turtleneck, red cuff straps, red earphone cord, linework thickness, and strict 3-color palette (#0B1026 Midnight Ink, #F4F5F0 Paper White, #FF3333 Signal Vermilion Red) as the second attached pose image.
Place her completely isolated against the EXACT same 100% solid uniform flat bright chroma-key green background (#00FF00) with ZERO shadows, ZERO floor, ZERO extra colors, ZERO gradients."""

SPECS = [
    {
        "id": "03_minato_stand_sing",
        "raw": ROOT / "raw/03_minato_stand_sing.png",
        "sprite": ROOT / "sprites/minato_stand_sing.png",
        "aspect": "3:4",
        "refs": [CHAR_SHEET, ROOT / "raw/02_minato_stand_base.png"],
        "prompt": DELTA_COMMON + """
SPECIFIC DELTA CHANGE from the second image (standing base pose):
Keep her exact standing body position, legs, coat silhouette, and camera framing identical so it overlays seamlessly as an animation frame.
ONLY change: (1) Open her mouth expressively as if singing an emotional lyric, (2) narrow her eyes slightly with intense determination, (3) let her hair tips and coat hem sway slightly more to the right in the wind.""",
    },
    {
        "id": "04_minato_stand_blink",
        "raw": ROOT / "raw/04_minato_stand_blink.png",
        "sprite": ROOT / "sprites/minato_stand_blink.png",
        "aspect": "3:4",
        "refs": [CHAR_SHEET, ROOT / "raw/02_minato_stand_base.png"],
        "prompt": DELTA_COMMON + """
SPECIFIC DELTA CHANGE from the second image (standing base pose):
Keep her exact standing body position, head position, coat, legs, and camera framing 100% identical so it overlays seamlessly as an eye-blink frame.
ONLY change: Gently close both of her eyes in a clean anime mid-blink (sharp dark eyelashes curved downward), keeping her mouth calmly closed.""",
    },
    {
        "id": "06_minato_reach_grab",
        "raw": ROOT / "raw/06_minato_reach_grab.png",
        "sprite": ROOT / "sprites/minato_reach_grab.png",
        "aspect": "3:4",
        "refs": [CHAR_SHEET, ROOT / "raw/05_minato_reach_down.png"],
        "prompt": DELTA_COMMON + """
SPECIFIC DELTA CHANGE from the second image (reaching ready pose):
Keep the exact same 3:4 thigh-up framing, torso, head angle, and character identity.
ACTION CHANGE (Arm & Expression delta): Raise her right arm dynamically forward and upward toward the upper-right of the frame with her hand reaching out to decisively grab an invisible pendulum needle (do NOT draw any object in her hand, keep fingers cleanly gripping empty air). Open her mouth singing/shouting with fierce determination, eyes wide with a bright Signal Vermilion (#FF3333) highlight glint, coat collar flaring dynamically.""",
    },
    {
        "id": "08_minato_closeup_open",
        "raw": ROOT / "raw/08_minato_closeup_open.png",
        "sprite": ROOT / "sprites/minato_closeup_open.png",
        "aspect": "1:1",
        "refs": [CHAR_SHEET, ROOT / "raw/07_minato_closeup_closed.png"],
        "prompt": DELTA_COMMON + """
SPECIFIC DELTA CHANGE from the second image (eyes-closed close-up portrait):
Keep the exact same 1:1 close-up head size, face position, upturned white coat collar, red earphone cord, and hair silhouette so it snaps cleanly frame-to-frame!
ONLY change: (1) Snap BOTH eyes WIDE OPEN staring straight into the camera with intense fierce determination and a razor-sharp Signal Vermilion (#FF3333) glint in her irises, (2) open her mouth passionately shouting/singing the chorus drop, (3) let a few strands of bangs whip slightly outward.""",
    },
    {
        "id": "10_minato_chorus_run2",
        "raw": ROOT / "raw/10_minato_chorus_run2.png",
        "sprite": ROOT / "sprites/minato_chorus_run2.png",
        "aspect": "4:3",
        "refs": [CHAR_SHEET, ROOT / "raw/09_minato_chorus_run1.png"],
        "prompt": DELTA_COMMON + """
SPECIFIC DELTA CHANGE from the second image (chorus running action pose 1):
Keep the exact same character scale, 4:3 full-body framing, style, and diagonal forward momentum.
ACTION CHANGE (Stride & Arm Swing Phase 2): Show the exhilarating follow-through phase of her stride — her opposite leg drives forward in mid-air, her right arm sweeps HIGH and WIDE across the front in a powerful conducting/slashing arc (do NOT draw glowing objects, keep hands clean), her white trench coat billows even wider behind her, mouth wide open singing triumphantly.""",
    },
    {
        "id": "12_minato_outro_smile",
        "raw": ROOT / "raw/12_minato_outro_smile.png",
        "sprite": ROOT / "sprites/minato_outro_smile.png",
        "aspect": "3:4",
        "refs": [CHAR_SHEET, ROOT / "raw/11_minato_outro_back.png"],
        "prompt": DELTA_COMMON + """
SPECIFIC DELTA CHANGE from the second image (outro over-the-shoulder pose):
Keep the exact same 3:4 framing, turned torso, white trench coat, and head position so it blends seamlessly.
ONLY change: Give her a radiant, gentle, liberated soft smile looking over her shoulder, eyes softly smiling with warmth and peace, mouth slightly parted singing the final gentle lyric, coat hem floating lightly in the dawn breeze.""",
    },
]


def run_one(spec: dict) -> dict:
    prompt_path = ROOT / "prompts" / f"{spec['id']}.txt"
    prompt_path.parent.mkdir(parents=True, exist_ok=True)
    prompt_path.write_text(spec["prompt"], encoding="utf-8")
    res = generate_image(
        prompt=spec["prompt"],
        out_path=spec["raw"],
        ref_paths=spec["refs"],
        aspect_ratio=spec["aspect"],
        model="gemini-nano-banana-2.1",
    )
    ck = chromakey_green(spec["raw"], spec["sprite"])
    return {"id": spec["id"], "gen": res, "chromakey": ck}


def main() -> None:
    # First re-process Batch 1 sprites with upgraded green-fringe cleanup!
    for raw_name, sp_name in [
        ("02_minato_stand_base.png", "minato_stand_base.png"),
        ("05_minato_reach_down.png", "minato_reach_down.png"),
        ("07_minato_closeup_closed.png", "minato_closeup_closed.png"),
        ("09_minato_chorus_run1.png", "minato_chorus_run1.png"),
        ("11_minato_outro_back.png", "minato_outro_back.png"),
    ]:
        ck = chromakey_green(ROOT / "raw" / raw_name, ROOT / "sprites" / sp_name)
        print(f"RE-KEYED {sp_name}: {ck}")

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        futs = {ex.submit(run_one, sp): sp["id"] for sp in SPECS}
        for fut in concurrent.futures.as_completed(futs):
            sid = futs[fut]
            try:
                r = fut.result()
                print(f"OK {sid}: {r['gen']['saved']} ck={r['chromakey']}")
                results.append(r)
            except Exception as e:
                print(f"FAIL {sid}: {e}")
                results.append({"id": sid, "error": str(e)})
    (ROOT / "batch2_log.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
