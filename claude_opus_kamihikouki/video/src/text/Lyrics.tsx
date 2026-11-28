import React from "react";
import * as THREE from "three";
import { line, Line, beatPulse } from "../lib/timeline";
import { NAVY, PAPER, RED } from "../lib/palette";
import { clamp01, easeInCubic, easeOutBack, easeOutCubic, easeOutExpo, lerp, prog } from "../lib/ease";
import { CUTS, heroPos, letterCenter, project, ROOF_Y, SORA_POS } from "../shots";

export const MINCHO = '"Hiragino Mincho ProN", "Hiragino Mincho Pro", serif';
export const GOTHIC = '"Hiragino Sans", "Hiragino Kaku Gothic StdN", sans-serif';
export const HAND = '"Klee", "Hiragino Maru Gothic ProN", sans-serif';

// 文字の層は、カメラの寄り・回転を掛けない DOM。行・塊・画面全体で動かし、文字の形は崩さない。

type CharOpts = {
  color?: string | ((i: number) => string);
  lead?: number; // 歌の頭より何秒前から出始めるか
  dir?: "up" | "down" | "left"; // 行のマスクのどちらからせり出すか
  pop?: (i: number) => number; // 文字ごとの大きさの倍率
};

// 1行を、歌われた時刻（timeline.json の文字の時刻）に合わせて1文字ずつ出す
export const SungText: React.FC<{
  l: Line;
  t: number;
  from?: number; // 行の中の何文字目から（空白を含む位置）
  to?: number;
  style: React.CSSProperties;
  vertical?: boolean;
  opts?: CharOpts;
  testId?: string;
}> = ({ l, t, from = 0, to = l.text.length, style, vertical, opts = {}, testId }) => {
  const lead = opts.lead ?? 0.06;
  const chars = l.chars.filter((c) => c.i >= from && c.i < to);
  return (
    <div
      data-lyric={testId ?? l.id}
      style={{
        position: "absolute",
        whiteSpace: "nowrap",
        writingMode: vertical ? "vertical-rl" : "horizontal-tb",
        fontFeatureSettings: '"palt"',
        lineHeight: 1,
        ...style,
      }}
    >
      {chars.map((c, k) => {
        const p = easeOutExpo(prog(t, c.start - lead, c.start - lead + 0.16));
        const shown = p > 0.001;
        const d = opts.dir ?? (vertical ? "down" : "up");
        const off = (1 - p) * 105;
        const tr = d === "up" ? `translateY(${off}%)` : d === "down" ? `translateY(${-off}%)` : `translateX(${off}%)`;
        const col = (typeof opts.color === "function" ? opts.color(k) : opts.color) ?? (style.color as string | undefined) ?? PAPER;
        const sc = opts.pop ? opts.pop(k) : 1;
        // 読みやすさ：文字の外側に地と反対の色の縁取り（紺の文字には生成り、それ以外は紺）
        const fs = typeof style.fontSize === "number" ? style.fontSize : 120;
        const strokeCol = col === NAVY ? PAPER : NAVY;
        return (
          <span key={c.i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", padding: "0.06em", margin: "-0.06em" }}>
            <span
              data-ch={shown ? c.ch : ""}
              style={{
                display: "inline-block",
                transform: `${tr} scale(${sc})`,
                color: col,
                opacity: shown ? 1 : 0,
                WebkitTextStroke: `${Math.max(4, Math.round(fs * 0.075))}px ${strokeCol}`,
                paintOrder: "stroke fill",
              }}
            >
              {c.ch}
            </span>
          </span>
        );
      })}
    </div>
  );
};

const exitOut = (t: number, end: number, dur = 0.22) => easeInCubic(prog(t, end - dur, end));
// 行の文字は、次のカットに入っても最後の文字が出てから 0.45 秒は残す
const keepUntil = (id: string, cut: number) => {
  const cs = line(id).chars;
  return Math.max(cut, cs[cs.length - 1].start + 0.45);
};

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// 画面の安全域に収める
const clampX = (x: number, w: number) => Math.min(1920 - 60 - w, Math.max(60, x));
const clampY = (y: number, h: number) => Math.min(1080 - 40 - h, Math.max(40, y));

// 背面（3D の後ろ、空の前）に置く大きな文字
export const LyricsBack: React.FC<{ t: number }> = ({ t }) => {
  const out: React.ReactNode[] = [];
  // 「屋上の風が」：空いっぱいの大きな文字が風で右から左へ流れる
  if (t >= CUTS.v2a && t < CUTS.v2b + 0.5) {
    const l = line("v2");
    const k = prog(t, CUTS.v2a, CUTS.v2b + 0.5);
    const x = lerp(240, 60, k);
    const o = 1 - exitOut(t, CUTS.v2b + 0.5, 0.5);
    out.push(
      <div key="v2back" style={{ position: "absolute", left: x, top: 46, opacity: o, transform: `skewX(-8deg)` }}>
        <SungText l={l} t={t} to={l.phrases[0].text.length} style={{ fontFamily: GOTHIC, fontWeight: 900, fontSize: 280, color: PAPER, letterSpacing: "-0.02em", position: "relative", textShadow: `10px 10px 0 ${RED}` }} opts={{ dir: "left" }} />
      </div>,
    );
  }
  return <>{out}</>;
};

// 前面の文字
export const LyricsFront: React.FC<{ t: number }> = ({ t }) => {
  const out: React.ReactNode[] = [];
  const bp = beatPulse(t, 0.14);

  // v1 「送れないままの 言葉を折った」：縦書きの手紙の文字。2列。
  const v1End = Math.max(CUTS.v2a, line("v1").chars[line("v1").chars.length - 1].start + 0.45);
  if (t >= CUTS.v1a && t < v1End) {
    const l = line("v1");
    const n0 = l.phrases[0].text.length;
    const drift = lerp(30, -30, prog(t, CUTS.v1a, v1End));
    const o = 1 - exitOut(t, v1End, 0.25);
    const foldK = easeOutCubic(prog(t, l.phrases[1].start, l.phrases[1].end));
    out.push(
      <div key="v1" style={{ position: "absolute", left: 0, top: 0, width: 1920, height: 1080, opacity: o }}>
        <SungText l={l} t={t} to={n0} vertical style={{ right: 170, top: 110 + drift, fontFamily: MINCHO, fontWeight: 600, fontSize: 118, color: PAPER, letterSpacing: "0.06em" }} />
        <SungText
          l={l}
          t={t}
          from={n0 + 1}
          vertical
          style={{ right: 330, top: 260 - drift, fontFamily: MINCHO, fontWeight: 600, fontSize: 118, color: PAPER, letterSpacing: "0.06em", transform: `rotate(${foldK * -4}deg)` }}
          opts={{ color: (i) => (i >= 3 ? RED : PAPER) }}
        />
      </div>,
    );
  }

  // v2 後半「背中を押した」：左から押し出されるように入る
  const v2End = Math.max(CUTS.p1a, line("v2").chars[line("v2").chars.length - 1].start + 0.45);
  if (t >= CUTS.v2b && t < v2End) {
    const l = line("v2");
    const n0 = l.phrases[0].text.length;
    const k = easeOutExpo(prog(t, CUTS.v2b, CUTS.v2b + 0.4));
    const push = easeInCubic(prog(t, v2End - 0.35, v2End));
    out.push(
      <div key="v2b" style={{ position: "absolute", left: lerp(-300, 120, k) + push * 300, top: 760, opacity: 1 - push, transform: `skewX(${-12 * (1 - k) - push * 20}deg)` }}>
        <SungText l={l} t={t} from={n0 + 1} style={{ position: "relative", fontFamily: GOTHIC, fontWeight: 900, fontSize: 190, color: PAPER, textShadow: `8px 8px 0 ${NAVY}` }} opts={{ color: (i) => (i >= 3 ? RED : PAPER) }} />
      </div>,
    );
  }

  // p1 「三つ数えて」：「三」だけ左に巨大な朱の明朝（拍で脈打つ）、続きは右下
  if (t >= CUTS.p1a && t < CUTS.p1b) {
    const l = line("p1");
    const n0 = l.phrases[0].text.length;
    const c0 = l.chars[0];
    const k0 = easeOutBack(prog(t, c0.start - 0.05, c0.start + 0.25));
    const pulse = beatPulse(t, 0.15);
    out.push(
      <div key="san" data-lyric="p1-big" style={{ position: "absolute", left: 150, top: 170, width: 520, height: 620, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: MINCHO, fontWeight: 600, fontSize: 440, lineHeight: 1, color: RED, WebkitTextStroke: `14px ${NAVY}`, paintOrder: "stroke fill", transform: `scale(${(0.6 + 0.4 * k0) * (1 + pulse * 0.04)})`, opacity: k0 > 0.001 ? 1 : 0 }}>
        <span data-ch={k0 > 0.001 ? c0.ch : ""}>{c0.ch}</span>
      </div>,
    );
    out.push(
      <SungText key="p1a" l={l} t={t} from={1} to={n0} testId="p1" style={{ left: 1180, top: 760, fontFamily: MINCHO, fontWeight: 600, fontSize: 130, color: PAPER, transform: `scale(${1 + bp * 0.05})`, transformOrigin: "left center", textShadow: `6px 6px 0 ${NAVY}` }} />,
    );
  }
  // p1 「手を離したら」：手を離すと字間がひらく
  if (t >= CUTS.p1b && t < CUTS.c1) {
    const l = line("p1");
    const n0 = l.phrases[0].text.length;
    const open = easeOutExpo(prog(t, l.end, CUTS.c1));
    out.push(
      <SungText key="p1b" l={l} t={t} from={n0 + 1} testId="p1" style={{ left: 120, top: 120, fontFamily: GOTHIC, fontWeight: 900, fontSize: 150, color: PAPER, letterSpacing: `${0.02 + open * 0.5}em`, textShadow: `7px 7px 0 ${NAVY}` }} />,
    );
  }

  // c1 「飛んでけ 紙ひこうき」：叩きつける大文字＋紙ひこうきに付いていく文字
  if (t >= CUTS.c1 && t < CUTS.c2 + 1.1) {
    const l = line("c1");
    const n0 = l.phrases[0].text.length;
    const o = 1 - exitOut(t, CUTS.c2, 0.18);
    if (t < CUTS.c2) out.push(
      <div key="c1a" style={{ position: "absolute", left: 90, top: 175, opacity: o, transform: `rotate(-6deg) scale(${1 + bp * 0.06})`, transformOrigin: "left top" }}>
        <SungText l={l} t={t} to={n0} style={{ position: "relative", fontFamily: GOTHIC, fontWeight: 900, fontSize: 280, color: PAPER, textShadow: `12px 12px 0 ${NAVY}` }} opts={{ pop: () => 1 }} />
      </div>,
    );
    const o2 = 1 - exitOut(t, CUTS.c2 + 1.1, 0.25);
    const hp = project(t, heroPos(t));
    const w = 5 * 150;
    const band = easeOutExpo(prog(t, l.chars[n0].start - 0.1, l.chars[n0].start + 0.1));
    out.push(
      <div key="c1b" style={{ position: "absolute", left: clampX(hp.x - w / 2, w), top: clampY(hp.y + 120, 160), opacity: o2 }}>
        <div style={{ position: "absolute", inset: 0, background: PAPER, transform: `scaleX(${band})`, transformOrigin: "left" }} />
        <SungText l={l} t={t} from={n0 + 1} style={{ position: "relative", fontFamily: GOTHIC, fontWeight: 900, fontSize: 150, color: NAVY, padding: "6px 18px" }} />
      </div>,
    );
  }

  // c2 「夜を切り裂いて」：斜めの切れ目に沿って
  const c2End = keepUntil("c2", CUTS.c3);
  if (t >= CUTS.c2 && t < c2End) {
    const l = line("c2");
    const k = prog(t, CUTS.c2, CUTS.c3);
    out.push(
      <div key="c2" style={{ position: "absolute", left: 960, top: 540, width: 0, height: 0, transform: `rotate(-24deg)` }}>
        <SungText l={l} t={t} style={{ left: lerp(-760, -820, k), top: -110, fontFamily: GOTHIC, fontWeight: 900, fontSize: 200, color: PAPER, textShadow: `10px 10px 0 ${NAVY}` }} opts={{ dir: "left", color: (i) => (i >= 3 && i <= 4 ? RED : PAPER) }} />
      </div>,
    );
  }

  // c3 「届かなくていい ただ遠くへ」：後半は遠ざかる紙ひこうきへ吸い込まれる
  const c3End = keepUntil("c3", CUTS.c4);
  if (t >= CUTS.c3 && t < c3End) {
    const l = line("c3");
    const n0 = l.phrases[0].text.length;
    const o = 1 - exitOut(t, c3End, 0.2);
    out.push(
      <SungText key="c3a" l={l} t={t} to={n0} style={{ left: 120, top: 90, fontFamily: MINCHO, fontWeight: 600, fontSize: 132, color: PAPER, opacity: o, textShadow: `6px 6px 0 ${NAVY}` }} />,
    );
    const hp = project(t, heroPos(t));
    const k = easeInCubic(prog(t, l.phrases[1].start, CUTS.c4));
    const size = lerp(170, 70, k);
    const w = size * 5;
    out.push(
      <SungText key="c3b" l={l} t={t} from={n0 + 1} style={{ left: clampX(lerp(1100, hp.x - w / 2, k), w), top: clampY(lerp(720, hp.y + 40, k), size), fontFamily: MINCHO, fontWeight: 600, fontSize: size, color: PAPER, opacity: o, textShadow: `5px 5px 0 ${NAVY}` }} />,
    );
  }

  // c4 「飛んでけ 紙ひこうき」（2回目）：2段で逆向きに流れる
  const c4End = Math.max(CUTS.c5, line("c4").end + 0.8);
  if (t >= CUTS.c4 && t < c4End) {
    const l = line("c4");
    const n0 = l.phrases[0].text.length;
    const k = prog(t, CUTS.c4, c4End);
    const o = 1 - exitOut(t, CUTS.c5, 0.18);
    const o2 = 1 - exitOut(t, c4End, 0.2);
    out.push(
      <div key="c4" style={{ position: "absolute", inset: 0 }}>
        <SungText l={l} t={t} to={n0} style={{ opacity: o, left: lerp(80, 220, k), top: 70, fontFamily: GOTHIC, fontWeight: 900, fontSize: 330, color: PAPER, textShadow: `12px 12px 0 ${NAVY}`, transform: `scale(${1 + bp * 0.05})`, transformOrigin: "left top" }} />
        <div style={{ position: "absolute", opacity: o2, left: lerp(760, 600, k), top: 650, transform: `scale(${1 + bp * 0.05})`, transformOrigin: "right bottom" }}>
          <div style={{ position: "absolute", inset: 0, background: PAPER, transform: `scaleX(${easeOutExpo(prog(t, l.chars[n0].start - 0.1, l.chars[n0].start + 0.1))})`, transformOrigin: "left" }} />
          <SungText l={l} t={t} from={n0 + 1} style={{ position: "relative", fontFamily: GOTHIC, fontWeight: 900, fontSize: 200, color: RED, padding: "4px 20px" }} />
        </div>
      </div>,
    );
  }

  // c5 「街じゅうの窓から」：1文字ずつ、ビルの窓の位置に灯る
  const c5End = keepUntil("c5", CUTS.c6);
  if (t >= CUTS.c5 && t < c5End) {
    const l = line("c5");
    const o = 1 - exitOut(t, c5End, 0.2);
    const anchor = project(t, v(0, 55, 230));
    const n = l.chars.length;
    const size = 132;
    const gap = 26;
    const rowW = n * size + (n - 1) * gap;
    const x0 = clampX(anchor.x - rowW / 2, rowW);
    const y0 = clampY(anchor.y - size / 2, size + 90);
    l.chars.forEach((c, k) => {
      // 窓の段のように、1文字ずつ高さを変える
      const a = { x: x0 + k * (size + gap) + size / 2, y: y0 + size / 2 + ((k * 37) % 3) * 30 };
      const on = easeOutBack(prog(t, c.start - 0.05, c.start + 0.15));
      out.push(
        <div
          key={`c5${k}`}
          data-lyric="c5"
          style={{ position: "absolute", left: clampX(a.x - size / 2, size), top: clampY(a.y - size / 2, size), width: size, height: size, background: PAPER, color: NAVY, fontFamily: GOTHIC, fontWeight: 900, fontSize: size * 0.78, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${on})`, opacity: o * (on > 0.01 ? 1 : 0), boxShadow: `8px 8px 0 ${RED}` }}
        >
          <span data-ch={on > 0.01 ? c.ch : ""}>{c.ch}</span>
        </div>,
      );
    });
  }

  // c6 「返事みたいに 光が舞った」
  const c6End = Math.max(CUTS.c7 + 0.8, line("c6").end + 0.5);
  if (t >= CUTS.c6 && t < c6End) {
    const l = line("c6");
    const n0 = l.phrases[0].text.length;
    const o = 1 - exitOut(t, c6End, 0.5);
    const rise = easeOutCubic(prog(t, l.phrases[1].start, c6End));
    out.push(
      <SungText key="c6a" l={l} t={t} to={n0} vertical style={{ left: 150, top: 120, fontFamily: MINCHO, fontWeight: 600, fontSize: 110, color: PAPER, opacity: o, textShadow: `5px 5px 0 ${NAVY}` }} />,
    );
    out.push(
      <SungText key="c6b" l={l} t={t} from={n0 + 1} style={{ left: 880, top: lerp(780, 600, rise), fontFamily: GOTHIC, fontWeight: 900, fontSize: 190, color: PAPER, opacity: o, textShadow: `10px 10px 0 ${RED}` }} />,
    );
  }

  // o1 「ひらいた翼に 君の文字」：ひらいた紙の上に、手書きの文字として
  if (t >= CUTS.o1 && t < CUTS.end) {
    const l = line("o1");
    const n0 = l.phrases[0].text.length;
    const fadeAt = Math.max(CUTS.o2 + 1.2, l.end + 1.2);
    const o = 1 - easeInCubic(prog(t, fadeAt, fadeAt + 0.8));
    out.push(
      <SungText key="o1a" l={l} t={t} to={n0} vertical style={{ right: 200, top: 130, fontFamily: MINCHO, fontWeight: 600, fontSize: 112, color: PAPER, opacity: o }} />,
    );
    // 手紙の上に書く。笑顔の胸像に切り替わったら、胸像が持つ手紙（絵の下寄り）の上へ
    const onBust = t >= CUTS.o2;
    const lc = onBust ? { x: 960, y: 760 } : project(t, letterCenter());
    const ob = 1;
    const size = 120;
    const w = size * 4;
    out.push(
      <SungText key="o1b" l={l} t={t} from={n0 + 1} style={{ left: clampX(lc.x - w / 2, w), top: clampY(lc.y - size / 2, size), fontFamily: HAND, fontWeight: 600, fontSize: size, color: NAVY, opacity: Math.min(o, ob), transform: "rotate(-4deg)" }} opts={{ lead: 0.02 }} />,
    );
  }
  return <>{out}</>;
};

export const TITLE = "紙ひこうき";

// 題名（冒頭と最後）。歌詞ではないので data-lyric を付けない
export const Title: React.FC<{ t: number }> = ({ t }) => {
  const a = CUTS.i2;
  const showA = t >= a && t < CUTS.v1a;
  const showB = t >= CUTS.end - 3.2;
  if (!showA && !showB) return null;
  const base = showA ? a : CUTS.end - 3.2;
  const end = showA ? CUTS.v1a : CUTS.end + 1;
  const k = easeOutExpo(prog(t, base, base + 0.5));
  const o = 1 - exitOut(t, end, 0.25);
  return (
    <div data-title style={{ position: "absolute", left: showA ? 140 : 1460, top: showA ? 150 : 200, writingMode: "vertical-rl", fontFamily: MINCHO, fontWeight: 600, fontSize: showA ? 128 : 104, letterSpacing: "0.16em", color: PAPER, opacity: o * clamp01(k * 2), transform: `translateY(${(1 - k) * 40}px)`, textShadow: `6px 6px 0 ${RED}` }}>
      {TITLE}
    </div>
  );
};

export { ROOF_Y, SORA_POS };
