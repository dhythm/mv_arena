import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(PROJECT_ROOT, "out");
fs.mkdirSync(OUT_DIR, { recursive: true });

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browserExecutable = fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined;

const mode = process.argv[2] || "chorus";

function stagePublicAssets() {
  const pubDir = path.join(__dirname, "public");
  const copyDir = (src, dst) => {
    fs.mkdirSync(dst, { recursive: true });
    for (const f of fs.readdirSync(src)) {
      if (f.startsWith(".")) continue;
      fs.copyFileSync(path.join(src, f), path.join(dst, f));
    }
  };
  fs.mkdirSync(path.join(pubDir, "audio"), { recursive: true });
  fs.copyFileSync(
    path.join(PROJECT_ROOT, "audio", "song_master.mp3"),
    path.join(pubDir, "audio", "song_master.mp3")
  );
  copyDir(path.join(PROJECT_ROOT, "assets", "sprites"), path.join(pubDir, "sprites"));
  copyDir(path.join(PROJECT_ROOT, "assets", "bg"), path.join(pubDir, "bg"));
  fs.mkdirSync(path.join(__dirname, "src", "data"), { recursive: true });
  fs.copyFileSync(
    path.join(PROJECT_ROOT, "timeline.json"),
    path.join(__dirname, "src", "data", "timeline.json")
  );
}

async function main() {
  stagePublicAssets();
  const entry = path.join(__dirname, "src", "index.ts");
  console.log(`[render] Bundling Remotion entry: ${entry}`);
  const bundleLocation = await bundle({
    entryPoint: entry,
    onProgress: (p) => {
      if (p % 25 === 0) console.log(`[bundle] ${p}%`);
    },
  });

  const compId = mode === "full" ? "MainMV" : "ChorusPreview";
  const outFile =
    mode === "full"
      ? path.join(OUT_DIR, "gyakko_metronome_mv.mp4")
      : path.join(OUT_DIR, "chorus_preview_10s.mp4");

  console.log(`[render] Selecting composition: ${compId} (chrome=${browserExecutable ?? "bundled"})`);
  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: compId,
    browserExecutable,
    chromiumOptions: {
      gl: "angle",
    },
  });

  console.log(
    `[render] Rendering ${compId} (${composition.width}x${composition.height} @ ${composition.fps}fps, ${composition.durationInFrames} frames) -> ${outFile}`
  );
  let lastLogged = -1;
  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: "h264",
    audioCodec: "aac",
    audioBitrate: "192k",
    crf: 18,
    pixelFormat: "yuv420p",
    outputLocation: outFile,
    browserExecutable,
    chromiumOptions: {
      gl: "angle",
    },
    concurrency: 4,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      if (pct >= lastLogged + 10) {
        lastLogged = pct;
        console.log(`[render] ${pct}%`);
      }
    },
  });

  if (!fs.existsSync(outFile) || fs.statSync(outFile).size < 10000) {
    throw new Error(`Render output missing or unexpectedly small: ${outFile}`);
  }
  console.log(`[render] SUCCESS: ${outFile} (${(fs.statSync(outFile).size / 1024 / 1024).toFixed(2)} MB)`);
}

main().catch((err) => {
  console.error("[render] FATAL ERROR:", err);
  process.exit(1);
});
