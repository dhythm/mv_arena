import raw from "../../../timeline.json";

// timeline.json（曲の実測）を読むための型と関数。動き・カット・文字の時刻はすべてここから取る。
export type Char = { i: number; ch: string; start: number; end: number; recognized: boolean };
export type Phrase = { text: string; start: number; end: number };
export type Line = {
  id: string;
  section: string;
  text: string;
  start: number;
  end: number;
  phrases: Phrase[];
  chars: Char[];
};
export type Section = { name: string; start: number; end: number };
export type Timeline = {
  duration: number;
  fps: number;
  bpm: number;
  beats: number[];
  bars: number[];
  sections: Section[];
  lines: Line[];
};

export const TL = raw as unknown as Timeline;

export function line(id: string): Line {
  const l = TL.lines.find((x) => x.id === id);
  if (!l) throw new Error(`timeline.json に行 ${id} がありません`);
  return l;
}

export function section(name: string): Section {
  const s = TL.sections.find((x) => x.name === name);
  if (!s) throw new Error(`timeline.json に区間 ${name} がありません`);
  return s;
}

// t 以前で最後の拍の番号（拍より前なら -1）
export function beatIndex(t: number): number {
  const b = TL.beats;
  let lo = 0;
  let hi = b.length - 1;
  if (t < b[0]) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (b[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

// 直前の拍からの経過秒
export function sinceBeat(t: number): number {
  const i = beatIndex(t);
  return i < 0 ? 999 : t - TL.beats[i];
}

// 拍の頭で 1、次の拍に向けて減る脈（0..1）
export function beatPulse(t: number, decay = 0.18): number {
  const s = sinceBeat(t);
  return Math.exp(-s / decay);
}

// カットを置くための拍の格子。実測の拍のあと（後奏の静かな部分で検出が止まった所）は、
// 実測のテンポの間隔で曲の終わりまで延ばす。
export const BEAT_GRID: number[] = (() => {
  const g = [...TL.beats];
  const spb = 60 / TL.bpm;
  while (g[g.length - 1] + spb < TL.duration) g.push(g[g.length - 1] + spb);
  return g;
})();

// t に最も近い拍の時刻
export function snapBeat(t: number): number {
  let best = BEAT_GRID[0];
  for (const b of BEAT_GRID) if (Math.abs(b - t) < Math.abs(best - t)) best = b;
  return best;
}

// t 以降で最初の拍から n 拍目（n=0 は t 以降の最初の拍）
export function beatAfter(t: number, n = 0): number {
  const i = BEAT_GRID.findIndex((b) => b >= t - 0.02);
  const k = Math.min(BEAT_GRID.length - 1, (i < 0 ? BEAT_GRID.length - 1 : i) + n);
  return BEAT_GRID[k];
}

export function beatsBetween(a: number, b: number): number[] {
  return TL.beats.filter((x) => x >= a - 0.02 && x < b - 0.02);
}

export const SPB = 60 / TL.bpm; // 1拍の秒数
