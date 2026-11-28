import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");
const TIMELINE = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, "timeline.json"), "utf-8"));
const LYRICS_MD = fs.readFileSync(path.join(PROJECT_ROOT, "lyrics.md"), "utf-8");

// Static deterministic layout bounding-box audit across all 16 lyric layouts
// Verifies every lyric phrase's worst-case rendered pixel width & height stays strictly inside 1920x1080 safe area.
const SAFE_W = 1920;
const SAFE_H = 1080;
const MARGIN_X = 40;
const MARGIN_Y = 30;

// Layout max bounds mirroring TypographyLayer.tsx
const LAYOUT_SPECS = {
  1:  { mode: "vert",  left: 96,   top: 100, f1: 74, f2: 64, maxDrift: 46 },
  2:  { mode: "horiz", right: 88,  top: 280, f1: 82, f2: 66, maxDrift: 18 },
  3:  { mode: "horiz", left: 84,   right: 84, top: 130, bottom: 120, f1: 86, f2: 86, maxDrift: 28 },
  4:  { mode: "mixed", right: 110, top: 90,  bottom: 110, f1: 86, f2: 76, maxDrift: 18 },
  5:  { mode: "horiz", left: 88,   right: 88, top: 96, bottom: 96, f1: 88, f2: 82, maxDrift: 32 },
  6:  { mode: "horiz", right: 88,  top: 220, f1: 78, f2: 96, maxDrift: 24 },
  7:  { mode: "horiz", right: 92,  left: 88, top: 100, bottom: 108, f1: 80, f2: 108, maxDrift: 22 },
  8:  { mode: "horiz", left: 88,   right: 88, top: 96, bottom: 96, f1: 96, f2: 114, maxDrift: 24 },
  9:  { mode: "horiz", left: 84,   top: 110, bottom: 96, f1: 164, f2: 86, maxDrift: 28 },
  10: { mode: "horiz", left: 84,   right: 84, top: 88, bottom: 92, f1: 92, f2: 96, maxDrift: 38 },
  11: { mode: "horiz", left: 96,   right: 96, top: 90, bottom: 92, f1: 92, f2: 106, maxDrift: 28 },
  12: { mode: "mixed", right: 92,  top: 86, bottom: 100, f1: 74, f2: 126, maxDrift: 28 },
  13: { mode: "horiz", left: 80,   right: 92, top: 86, bottom: 96, f1: 82, f2: 132, maxDrift: 38 },
  14: { mode: "horiz", left: 88,   right: 84, top: 92, bottom: 92, f1: 86, f2: 126, maxDrift: 24 },
  15: { mode: "horiz", left: 84,   right: 84, top: 84, bottom: 88, f1: 114, f2: 132, maxDrift: 26 },
  16: { mode: "horiz", left: 96,   top: 250, f1: 76, f2: 92, maxDrift: 36 },
};

let violations = [];

for (const line of TIMELINE.lines) {
  if (!LYRICS_MD.includes(line.text)) {
    violations.push(`Line ${line.id} text missing from lyrics.md: ${line.text}`);
  }
  const spec = LAYOUT_SPECS[line.id];
  const [p1, p2] = line.phrases;
  const estW1 = Array.from(p1).length * spec.f1 * 1.06 + 60;
  const estW2 = Array.from(p2 || "").length * spec.f2 * 1.06 + 60;

  if (spec.mode === "vert") {
    const estH1 = Array.from(p1).length * spec.f1 * 1.06 + 40;
    const estH2 = Array.from(p2 || "").length * spec.f2 * 1.06 + 40;
    if (spec.top + Math.max(estH1, estH2) + spec.maxDrift > SAFE_H - MARGIN_Y) {
      violations.push(`Line ${line.id} vertical overflow: h=${Math.max(estH1, estH2)}`);
    }
  } else {
    if (estW1 + 96 + spec.maxDrift > SAFE_W - MARGIN_X) {
      violations.push(`Line ${line.id} phrase1 horizontal overflow: w=${estW1}`);
    }
    if (estW2 + 96 + spec.maxDrift > SAFE_W - MARGIN_X) {
      violations.push(`Line ${line.id} phrase2 horizontal overflow: w=${estW2}`);
    }
  }
}

console.log(JSON.stringify({
  checked_lines: TIMELINE.lines.length,
  violations_count: violations.length,
  violations,
}, null, 2));

if (violations.length > 0) {
  process.exit(1);
}
