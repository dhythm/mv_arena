import timelineRaw from "./data/timeline.json";

export interface TimelineLine {
  id: number;
  section: string;
  text: string;
  phrases: string[];
  start: number;
  end: number;
  phrase2_start: number;
  start_frame: number;
  end_frame: number;
  asr_word_count: number;
}

export interface TimelineData {
  title: string;
  subtitle: string;
  audio_file: string;
  duration_sec: number;
  fps: number;
  total_frames: number;
  bpm: number;
  beat_period_sec: number;
  beat_phase_sec: number;
  measured_intro_clicks: number[];
  measured_final_click: number;
  sections: {
    id: string;
    name: string;
    start: number;
    end: number;
    start_bar: number;
    end_bar: number;
  }[];
  lines: TimelineLine[];
  bars: { bar: number; time: number; frame: number }[];
  beats: { beat: number; bar: number; beat_in_bar: number; time: number; frame: number }[];
  energy_0p5s: { time: number; rms: number }[];
}

export const TIMELINE = timelineRaw as TimelineData;

// Strict 3-color palette across 3D stage, illustrations, and typography
export const COLORS = {
  ink: "#0B1026",
  white: "#F4F5F0",
  red: "#FF3333",
} as const;

export const FONTS = {
  gothic: '"Hiragino Kaku Gothic StdN", "Hiragino Sans", "Noto Sans JP", sans-serif',
  mincho: '"Hiragino Mincho ProN", "YuMincho", serif',
  mono: '"Operator Mono", "Menlo", monospace',
} as const;

// Deterministic PRNG (Mulberry32) so every frame renders identically across runs
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t);
}

export function easeOutCubic(t: number): number {
  const x = clamp(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutExpo(t: number): number {
  const x = clamp(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Beat metrics computed deterministically from timeline.json BPM & phase */
export function getBeatInfo(timeSec: number) {
  const period = TIMELINE.beat_period_sec; // 0.375s (160 BPM)
  const phase = TIMELINE.beat_phase_sec; // 0.089s
  const rawBeat = (timeSec - phase) / period;
  const beatIndex = Math.floor(rawBeat);
  const beatFrac = rawBeat - beatIndex; // 0..1 within beat
  // Crisp exponential decay pulse (1 at beat onset, decays rapidly)
  const pulse = rawBeat < 0 ? 0 : Math.exp(-beatFrac * 6.5);
  const barIndex = Math.floor(beatIndex / 4);
  const beatInBar = ((beatIndex % 4) + 4) % 4; // 0,1,2,3
  const downbeatPulse = beatInBar === 0 ? pulse : 0;

  // Measured acoustic energy interpolation
  const halfIdx = Math.floor(timeSec / 0.5);
  const e0 = TIMELINE.energy_0p5s[clamp(halfIdx, 0, TIMELINE.energy_0p5s.length - 1)]?.rms ?? 0.1;
  const e1 = TIMELINE.energy_0p5s[clamp(halfIdx + 1, 0, TIMELINE.energy_0p5s.length - 1)]?.rms ?? e0;
  const energy = lerp(e0, e1, (timeSec % 0.5) / 0.5);

  return {
    rawBeat,
    beatIndex,
    beatFrac,
    pulse,
    barIndex,
    beatInBar,
    downbeatPulse,
    energy,
  };
}

/** Check whether vocalist is actively singing at timeSec (for lip-sync) */
export function getActiveLine(timeSec: number): TimelineLine | null {
  for (const line of TIMELINE.lines) {
    if (timeSec >= line.start && timeSec <= line.end) {
      return line;
    }
  }
  return null;
}

/** Check nearest measured intro click (0.464s..6.096s) for razor-exact pendulum snap */
export function getIntroClickState(timeSec: number): {
  clickCount: number;
  clickPulse: number;
  pendulumAngle: number;
} {
  const clicks = TIMELINE.measured_intro_clicks;
  let count = 0;
  let lastClickTime = -10;
  for (let i = 0; i < clicks.length; i++) {
    if (timeSec >= clicks[i] - 0.015) {
      count = i + 1;
      lastClickTime = clicks[i];
    }
  }
  const dt = Math.max(0, timeSec - lastClickTime);
  const clickPulse = count > 0 ? Math.exp(-dt * 12) : 0;

  // Pendulum snaps sharply between -0.48 rad and +0.48 rad on each measured click!
  if (count === 0) {
    return { clickCount: 0, clickPulse: 0, pendulumAngle: 0 };
  }
  const dir = count % 2 === 1 ? 1 : -1;
  const prevDir = -dir;
  const snapT = easeOutExpo(dt / 0.14);
  const maxAng = timeSec > 4.9 ? 0.85 : 0.48;
  const pendulumAngle = lerp(prevDir * maxAng, dir * maxAng, snapT);
  return { clickCount: count, clickPulse, pendulumAngle };
}
