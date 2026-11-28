#!/usr/bin/env python3
"""Generate Batch 1 (5 base character poses on #00FF00 chroma-key + 2 graphic 3-color backgrounds)."""
import concurrent.futures
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from generate_image import generate_image
from process_sprites import chromakey_green

ROOT = Path("/Users/yuta.okada/local/mv_arena/mv_gyakko_metronome/assets")
CHAR_SHEET = ROOT / "raw/01_char_sheet.png"

STYLE_COMMON = """Using the exact same original teenage girl character Minato from the attached character reference sheet (identical short dark navy bob hair #0B1026, oversized white trench coat #F4F5F0, dark navy turtleneck & pleated shorts & dark boots #0B1026, red cuff straps, red wired earphone cord, small red lapel pin).
Art Style: Ultra-crisp modern Japanese graphic-novel cel-shaded anime illustration matching the reference sheet's exact clean bold #0B1026 ink outlines and flat ungraded fills. ZERO gradients, ZERO soft airbrush, ZERO extra colors.
STRICT CHARACTER COLORS: ONLY Midnight Ink (#0B1026), Luminous Paper White (#F4F5F0), and Signal Vermilion Red (#FF3333).
BACKGROUND REQUIREMENT: Place the character completely isolated against a 100% solid, uniform, flat bright chroma-key green background (#00FF00) with ZERO shadows on the background, ZERO floor, ZERO props touching the edges, and ZERO green lighting reflection on the character. Leave clean green margin all around the character so she is not cropped at the sides."""

SPECS = [
    {
        "id": "02_minato_stand_base",
        "raw": ROOT / "raw/02_minato_stand_base.png",
        "sprite": ROOT / "sprites/minato_stand_base.png",
        "aspect": "3:4",
        "refs": [CHAR_SHEET],
        "chromakey": True,
        "prompt": STYLE_COMMON + """
Pose & Framing: Full-body standing shot centered cleanly in a 3:4 portrait frame (head to boots fully visible with margin). Minato stands calm and stoic facing slightly 3/4 left, weight slightly shifted, hands relaxed at sides, white trench coat hem gently swept to the right by midnight wind. Eyes open looking calmly forward with cool determination, mouth closed.""",
    },
    {
        "id": "05_minato_reach_down",
        "raw": ROOT / "raw/05_minato_reach_down.png",
        "sprite": ROOT / "sprites/minato_reach_down.png",
        "aspect": "3:4",
        "refs": [CHAR_SHEET],
        "chromakey": True,
        "prompt": STYLE_COMMON + """
Pose & Framing: Dynamic thigh-up 3/4 shot centered in a 3:4 frame. Minato tilts her head upward with intense focus, wind sweeping her short dark bob hair and wide coat collar. Her right arm is poised low near her chest, hand tense and ready to move; left arm angled back for balance. Eyes open looking slightly upward with fierce resolve, mouth closed.""",
    },
    {
        "id": "07_minato_closeup_closed",
        "raw": ROOT / "raw/07_minato_closeup_closed.png",
        "sprite": ROOT / "sprites/minato_closeup_closed.png",
        "aspect": "1:1",
        "refs": [CHAR_SHEET],
        "chromakey": True,
        "prompt": STYLE_COMMON + """
Pose & Framing: Dramatic graphic bust/shoulder close-up portrait centered cleanly in a 1:1 square frame (head, neck, upturned white trench coat collar, and upper shoulders fully inside frame with green margin at top and sides; coat fades/cuts cleanly at bottom edge). Minato faces straight forward, windswept strands of dark bob hair framing her cheeks, red earphone cord visible at ear. Eyes GENTLY CLOSED with sharp dark eyelashes, calm stoic expression, mouth closed.""",
    },
    {
        "id": "09_minato_chorus_run1",
        "raw": ROOT / "raw/09_minato_chorus_run1.png",
        "sprite": ROOT / "sprites/minato_chorus_run1.png",
        "aspect": "4:3",
        "refs": [CHAR_SHEET],
        "chromakey": True,
        "prompt": STYLE_COMMON + """
Pose & Framing: Electrifying full-body dynamic action pose centered in a 4:3 landscape frame (entire body, outstretched limbs, and billowing coat fully inside the green background with margin). Minato is leaping and running diagonally forward toward the right, white trench coat flaring dramatically behind her like wings, hair flying dynamically. Her right arm is pulled back holding/conducting an invisible beat (do NOT draw glowing objects, keep hands clean), left arm driving forward, mouth open singing passionately with fierce joyful eyes.""",
    },
    {
        "id": "11_minato_outro_back",
        "raw": ROOT / "raw/11_minato_outro_back.png",
        "sprite": ROOT / "sprites/minato_outro_back.png",
        "aspect": "3:4",
        "refs": [CHAR_SHEET],
        "chromakey": True,
        "prompt": STYLE_COMMON + """
Pose & Framing: Poetic 3/4 knee-up/full-body view centered in a 3:4 frame. Minato stands turned partially away from the camera, looking calmly back over her right shoulder toward the viewer. Her white trench coat billows gently in a soft morning breeze, short dark bob hair catching the wind, red earphone cord trailing lightly. Eyes open soft and confident, subtle serene closed-mouth expression.""",
    },
    {
        "id": "13_bg_station_midnight",
        "raw": ROOT / "bg/bg_station_midnight.png",
        "sprite": None,
        "aspect": "16:9",
        "refs": [],
        "chromakey": False,
        "prompt": """Create an ultra-crisp, graphic-novel style 16:9 widescreen anime background illustration with ZERO characters or people.
Scene: Dramatic wide horizon view of a stylized midnight elevated train station skyline and geometric city towers stretching into deep perspective, with sleek graphic streaks of clouds and stark overhead railway signal gantries.
Art Style: Flat bold cel-shaded graphic illustration matching modern Japanese indie MV art direction. Crisp geometric edges, strong architectural silhouette contrast, NO photorealism, NO soft painterly gradients, NO text.
STRICT 3-COLOR PALETTE ONLY:
- Dominant Midnight Ink (#0B1026) night sky and architectural silhouettes (75%).
- Luminous Paper White (#F4F5F0) razor-sharp moonlit cloud edges, distant window slits, and high-contrast horizon rim light (20%).
- Signal Vermilion Red (#FF3333) ONLY for tiny distant railway signal lights and one sharp geometric horizon beacon line (5%).""",
    },
    {
        "id": "14_bg_dawn_horizon",
        "raw": ROOT / "bg/bg_dawn_horizon.png",
        "sprite": None,
        "aspect": "16:9",
        "refs": [],
        "chromakey": False,
        "prompt": """Create an ultra-crisp, graphic-novel style 16:9 widescreen anime background illustration with ZERO characters or people.
Scene: Vast, radiant minimalist dawn sky over a distant geometric city skyline silhouette far along the lower horizon, with sweeping angular graphic cloud bands radiating outward from center and a bold minimalist red geometric sun-arc rising at the horizon.
Art Style: Flat bold cel-shaded graphic illustration matching modern Japanese indie MV art direction. Clean sharp edges, exhilarating sense of open air and speed, NO photorealism, NO gradients, NO text.
STRICT 3-COLOR PALETTE ONLY:
- Dominant Luminous Paper White (#F4F5F0) bright expansive sky and clouds (70%).
- Midnight Ink (#0B1026) sharp graphic cloud outlines and crisp far-horizon city silhouettes (20%).
- Signal Vermilion Red (#FF3333) clean bold rising solar arc and subtle horizon accent band (10%).""",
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
    ck = None
    if spec["chromakey"] and spec["sprite"]:
        ck = chromakey_green(spec["raw"], spec["sprite"])
    return {"id": spec["id"], "gen": res, "chromakey": ck}


def main() -> None:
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
    (ROOT / "batch1_log.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
