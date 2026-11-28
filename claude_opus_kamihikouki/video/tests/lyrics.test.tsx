// 画面に出る歌詞と lyrics.md・timeline.json の一致を確かめる。
// 実行: npx tsx --test tests/lyrics.test.tsx
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LyricsBack, LyricsFront } from "../src/text/Lyrics";
import { TL } from "../src/lib/timeline";

const ROOT = path.resolve(import.meta.dirname, "../..");
const FPS = 30;
const FRAMES = Math.ceil(TL.duration * FPS);

function lyricsMdLines(): string[] {
  return fs
    .readFileSync(path.join(ROOT, "lyrics.md"), "utf8")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#") && !s.startsWith("["));
}

// 1フレームぶんの文字の層を描き、data-lyric ごとに見えている文字を集める
function shownAt(frame: number): Map<string, string[]> {
  const t = frame / FPS;
  const html = renderToStaticMarkup(
    <>
      <LyricsBack t={t} />
      <LyricsFront t={t} />
    </>,
  );
  const res = new Map<string, string[]>();
  // data-lyric="id" の要素の中の data-ch="X" を順に拾う
  const re = /data-lyric="([^"]+)"|data-ch="([^"]*)"/g;
  let cur = "";
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[1]) cur = m[1].replace(/-big$/, "");
    else if (m[2]) {
      if (!res.has(cur)) res.set(cur, []);
      res.get(cur)!.push(m[2]);
    }
  }
  return res;
}

const frames: Map<string, string[]>[] = [];
for (let f = 0; f < FRAMES; f++) frames.push(shownAt(f));

test("検査が文字を拾えている（歌詞が出ているフレームが全体の4割以上）", () => {
  const n = frames.filter((fr) => [...fr.values()].some((a) => a.length > 0)).length;
  assert.ok(n > FRAMES * 0.4, `歌詞が出ているフレーム ${n}/${FRAMES}`);
});

test("timeline.json の歌詞が lyrics.md と同じ", () => {
  assert.deepEqual(
    TL.lines.map((l) => l.text),
    lyricsMdLines(),
  );
});

test("画面に出た文字を行ごとに集めると lyrics.md の行と一致する（過不足なし）", () => {
  const lines = lyricsMdLines();
  for (const l of TL.lines) {
    const seen = new Set<string>();
    for (const fr of frames) for (const ch of fr.get(l.id) ?? []) seen.add(ch);
    const want = new Set([...l.text.replace(/\s/g, "")]);
    assert.deepEqual([...seen].sort(), [...want].sort(), `${l.id} 「${l.text}」`);
    assert.ok(lines.includes(l.text));
  }
  // 歌詞以外の行IDが出ていない
  const ids = new Set(TL.lines.map((l) => l.id));
  for (const fr of frames) for (const k of fr.keys()) assert.ok(ids.has(k), `不明な歌詞の層 ${k}`);
});

test("各文字が画面に出る時刻は timeline.json の歌い出しの時刻と一致する（±2フレーム）", () => {
  const errs: string[] = [];
  for (const l of TL.lines) {
    // 文字ごとに最初に出たフレーム
    const first = new Map<number, number>();
    l.chars.forEach((c, k) => {
      for (let f = 0; f < FRAMES; f++) {
        const arr = frames[f].get(l.id) ?? [];
        // その行の k 番目以前の文字の出現数で判定（同じ字が行内で重複しても数で区別）
        const cnt = arr.filter((x) => x === c.ch).length;
        const need = l.chars.slice(0, k + 1).filter((x) => x.ch === c.ch).length;
        if (cnt >= need) {
          first.set(k, f);
          break;
        }
      }
    });
    l.chars.forEach((c, k) => {
      const f = first.get(k);
      if (f === undefined) {
        errs.push(`${l.id} ${c.ch} が一度も出ない`);
        return;
      }
      const want = c.start * FPS;
      if (f < want - 3 - 2 || f > want + 2) errs.push(`${l.id} ${c.ch}: 表示 ${(f / FPS).toFixed(2)}s / 歌 ${c.start.toFixed(2)}s`);
    });
  }
  assert.equal(errs.length, 0, errs.join("\n"));
});

test("動画に使う曲（public/song.mp3）が、時刻を測った曲（timeline.json の audio）と同じファイル", async () => {
  const { createHash } = await import("node:crypto");
  const md5 = (p: string) => createHash("md5").update(fs.readFileSync(p)).digest("hex");
  const measured = path.join(ROOT, String((TL as unknown as { audio: string }).audio));
  assert.equal(md5(path.join(ROOT, "video/public/song.mp3")), md5(measured), `song.mp3 と ${measured} が違う`);
});
