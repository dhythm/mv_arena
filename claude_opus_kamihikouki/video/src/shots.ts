import * as THREE from "three";
import { TL, line, section, beatAfter, beatPulse, snapBeat, beatsBetween, SPB, BEAT_GRID } from "./lib/timeline";
import { clamp01, easeInCubic, easeInOutCubic, easeOutCubic, easeOutExpo, lerp, prog } from "./lib/ease";
import { BillboardSpec } from "./three/Billboard";

// ---------------------------------------------------------------
// 世界の寸法
// ---------------------------------------------------------------
export const ROOF_Y = 60;
export const SORA_POS = new THREE.Vector3(0, ROOF_Y, 6.5); // 屋上の縁（+z が谷の奥）

// ---------------------------------------------------------------
// カットの時刻（すべて timeline.json の実測から決める）
// ---------------------------------------------------------------
const v1 = line("v1");
const v2 = line("v2");
const p1 = line("p1");
const c1 = line("c1");
const c2 = line("c2");
const c3 = line("c3");
const c4 = line("c4");
const c5 = line("c5");
const c6 = line("c6");
const o1 = line("o1");
const S_VERSE = section("verse");
const S_CHORUS = section("chorus");
const S_OUTRO = section("outro");

const ph = (l: typeof v1, k: number) => l.phrases[Math.min(k, l.phrases.length - 1)];

// 歌詞の頭の少し前（拍）でカットを切り替える
const cutBefore = (t: number) => {
  // 歌い出しより前で最後の拍（歌の頭より後ろに切り替えが来ないように）
  const bs = BEAT_GRID.filter((b) => b <= t - 0.1);
  return bs.length ? bs[bs.length - 1] : 0;
};

export const CUTS = (() => {
  // 前奏の3カットは前奏の長さに比例して割り振り、拍の頭に置く
  const introLen = cutBefore(v1.start);
  const c: Record<string, number> = {
    i1: 0,
    i2: snapBeat(introLen * 0.32),
    i3: snapBeat(introLen * 0.64),
    v1a: cutBefore(v1.start),
    v1b: cutBefore(ph(v1, 1).start),
    v2a: cutBefore(v2.start),
    v2b: cutBefore(ph(v2, 1).start),
    p1a: cutBefore(p1.start),
    p1b: cutBefore(ph(p1, 1).start),
    c1: cutBefore(c1.start),
    c2: cutBefore(c2.start),
    c3: cutBefore(c3.start),
    c4: cutBefore(c4.start),
    c5: cutBefore(c5.start),
    c6: cutBefore(c6.start),
    // 「光が舞った」を伸ばしている間に、群れの見上げ（c7）と降りてくる1機（o0）を置く
    c7: beatAfter(Math.min(ph(c6, 1).end + 0.2, ph(c6, 1).start + 1.6)),
    o0: 0,
    o1: cutBefore(o1.start),
    // 「君の文字」の途中で、手紙を持って笑う胸像へ
    o2: beatAfter(Math.min(o1.end + 0.6, ph(o1, 1).start + 1.4)),
    end: TL.duration,
  };
  // 群れの見上げ（c7）と、1機が降りてくる（o0）で c7〜o1 を半分ずつ
  c.o0 = beatAfter((c.c7 + c.o1) / 2);
  // i3 が歌の頭を越えないように
  if (c.i3 >= c.v1a - 0.3) c.i3 = (c.i2 + c.v1a) / 2;
  return c;
})();

// 投げる瞬間（「手を離したら」の後の拍）とサビまでの溜め
export const T_THROW = Math.min(beatAfter(ph(p1, 1).end - 0.2, 0), CUTS.c1 - 0.3);

export type ShotName =
  | "i1" | "i2" | "i3" | "v1a" | "v1b" | "v2a" | "v2b" | "p1a" | "p1b"
  | "c1" | "c2" | "c3" | "c4" | "c5" | "c6" | "c7" | "o0" | "o1" | "o2";

const ORDER: ShotName[] = ["i1", "i2", "i3", "v1a", "v1b", "v2a", "v2b", "p1a", "p1b", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "o0", "o1", "o2"];

export function shotAt(t: number): { name: ShotName; start: number; end: number; p: number } {
  let name: ShotName = "i1";
  for (const n of ORDER) if (t >= CUTS[n]) name = n;
  const idx = ORDER.indexOf(name);
  const start = CUTS[name];
  const end = idx + 1 < ORDER.length ? CUTS[ORDER[idx + 1]] : CUTS.end;
  return { name, start, end, p: clamp01((t - start) / Math.max(0.001, end - start)) };
}

// ---------------------------------------------------------------
// 主人公の紙ひこうきの道すじ（サビで谷間を突き抜ける）
// ---------------------------------------------------------------
const HERO_PATH = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0.8, ROOF_Y + 2.2, 7.5),
    new THREE.Vector3(0.0, ROOF_Y - 2, 22),
    new THREE.Vector3(-3, 48, 60),
    new THREE.Vector3(4, 36, 110),
    new THREE.Vector3(-2, 28, 165),
    new THREE.Vector3(3, 34, 225),
    new THREE.Vector3(-1, 46, 290),
    new THREE.Vector3(0, 62, 350),
    new THREE.Vector3(0, 84, 420),
    new THREE.Vector3(0, 110, 500),
  ],
  false,
  "catmullrom",
  0.4,
);

// 時刻→道すじの位置（0..1）。投げてからサビの3行目の終わりまで。
function heroU(t: number): number {
  const a = T_THROW;
  const b = CUTS.c4;
  const x = clamp01((t - a) / (b - a));
  // サビ頭で一気に加速し、3行目で遠ざかる
  return 0.035 * easeOutCubic(prog(t, a, CUTS.c1)) + 0.98 * Math.pow(prog(t, CUTS.c1, b), 0.85) * (x > 0 ? 1 : 0);
}

export function heroPos(t: number, out = new THREE.Vector3()): THREE.Vector3 {
  return HERO_PATH.getPointAt(clamp01(heroU(t)), out);
}

export function heroDir(t: number): THREE.Vector3 {
  const u = clamp01(heroU(t));
  return HERO_PATH.getTangentAt(Math.min(0.999, Math.max(0.001, u))).normalize();
}

// ---------------------------------------------------------------
// カメラ
// ---------------------------------------------------------------
export type Cam = { pos: THREE.Vector3; target: THREE.Vector3; fov: number; roll: number };

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function shake(t: number, amp: number, freq = 9): THREE.Vector3 {
  return V(Math.sin(t * freq * 1.3) * amp, Math.sin(t * freq * 1.7 + 1) * amp, Math.sin(t * freq * 0.9 + 2) * amp * 0.5);
}

// 絵（板）を撮るカメラ：絵の周りを回らない。
// 拍の頭で横から「シュッ」と滑り込み（whip）、その後は絵と平行のまま、まっすぐ寄るだけ。
// 句の頭（steps）ごとに一段ずつグッと寄る（コマ割りのような寄り）。
function plateCam(
  t: number,
  s: { start: number; end: number; p: number },
  center: THREE.Vector3,
  normal: THREE.Vector3, // 絵の正面の向き（カメラはこちら側）
  dist0: number,
  dist1: number,
  fov: number,
  whip: number, // 滑り込む向きと量（+で右から）
  steps: number[] = [],
  lift = 0,
): Cam {
  const n = normal.clone().normalize();
  const u = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n).normalize();
  const e = easeOutExpo(prog(t, s.start, s.start + 0.32));
  const lateral = (1 - e) * whip;
  const dist = lerp(dist0, dist1, easeInOutCubic(s.p));
  let k = 0;
  for (const st of steps) k += easeOutExpo(prog(t, st - 0.04, st + 0.12));
  const f = fov / (1 + 0.16 * k);
  const c = center.clone().addScaledVector(u, lateral);
  const pos = c.clone().addScaledVector(n, dist).add(new THREE.Vector3(0, lift, 0));
  return { pos, target: c, fov: f, roll: 0 };
}

const phraseHeads = (id: string) => line(id).phrases.map((p) => p.start);

export function camAt(t: number): Cam {
  const s = shotAt(t);
  const p = s.p;
  const bp = beatPulse(t, 0.12);
  switch (s.name) {
    case "i1": {
      // 冒頭：谷間を高速で突き進む FPV。1機が追い越していく
      const z = lerp(40, 190, easeInOutCubic(p));
      const pos = V(Math.sin(p * 3) * 3, 46 - p * 14, z);
      return { pos, target: V(0, 52 - p * 10, z + 60), fov: 62, roll: Math.sin(p * 2.5) * 0.22 };
    }
    case "i2": {
      // 空から屋上へクレーンダウン
      const e = easeInOutCubic(p);
      const pos = V(lerp(-30, -14, e), lerp(150, 70, e), lerp(70, 26, e));
      return { pos, target: V(0, lerp(170, ROOF_Y + 2, e), lerp(260, 0, e)), fov: 50, roll: lerp(-0.15, 0, e) };
    }
    case "i3": {
      // 屋上の縁に座る主人公：横から滑り込み、平行のまま寄る
      return plateCam(t, s, V(0.4, ROOF_Y + 1.5, 6.5), V(1, 0, 0), 9, 6.5, 40, -5, [snapBeat(s.start + (s.end - s.start) * 0.5)], 0.6);
    }
    case "v1a": {
      // 手元（手紙を折る）へ寄る。ゆっくり回り込む
      const a = lerp(-0.5, 0.25, p);
      const pos = V(Math.sin(a) * 6, ROOF_Y + 3 + p * 0.6, 6.5 + Math.cos(a) * 6);
      return { pos, target: V(0, ROOF_Y + 2.2, 6.5), fov: 40, roll: lerp(0.06, -0.06, p) };
    }
    case "v1b": {
      // 折られる紙のまわりを回るオービット
      const a = lerp(0.8, -0.9, easeInOutCubic(p));
      const r = lerp(4.5, 3.2, p);
      const c = V(0, ROOF_Y + 3.0, 10);
      const pos = V(c.x + Math.sin(a) * r, c.y + 0.8 - p * 0.6, c.z + Math.cos(a) * r);
      return { pos: pos.add(shake(t, bp * 0.06)), target: c, fov: 42, roll: 0 };
    }
    case "v2a": {
      // 背中を低い位置から：右から滑り込み、平行のまま寄る（奥の街の視差で奥行き）
      const c = plateCam(t, s, V(0, ROOF_Y + 3.2, SORA_POS.z), V(0, 0, -1), 9, 7, 48, 6, [], -1.6);
      return { ...c, target: c.target.clone().add(V(0, 1.6, 0)) };
    }
    case "v2b": {
      // 「背中を押した」：背中へ一気にドリーイン → 胸像へ
      const e = easeInCubic(p);
      const pos = V(0, ROOF_Y + 3.4, SORA_POS.z - lerp(10, 2.2, e));
      return { pos: pos.add(shake(t, bp * 0.08)), target: V(0, ROOF_Y + 3.2, SORA_POS.z + 30), fov: lerp(50, 58, e), roll: 0 };
    }
    case "p1a": {
      // 溜め：目を閉じた胸像。左から滑り込み、歌の文字の頭ごとに一段ずつ寄る
      return plateCam(t, s, V(0, ROOF_Y + 3.5, SORA_POS.z), V(0, 0, 1), 5.2, 4.6, 40, -4, line("p1").chars.slice(0, 2).map((c) => c.start));
    }
    case "p1b": {
      // 投げる：横から。投げた瞬間にカメラも前へ振る
      if (t < T_THROW) {
        // 横から：手前へ滑り込み、平行に寄る
        return plateCam(t, s, V(0, ROOF_Y + 3.0, SORA_POS.z + 1.5), V(1, 0, 0), 11, 9.5, 44, 5);
      }
      // 投げた後：横から引きながら、人物と飛んでいく1機の両方を入れて見上げる
      const e = easeOutCubic(prog(t, T_THROW, CUTS.c1));
      const pos = V(lerp(9, 15, e), ROOF_Y + lerp(3.0, 1.8, e), SORA_POS.z + lerp(2.5, 6, e));
      const hp = heroPos(t);
      const tgt = V(0, ROOF_Y + 3, SORA_POS.z + 2).lerp(hp, 0.3 * easeOutCubic(prog(t, T_THROW, T_THROW + 1.2)));
      return { pos: pos.add(shake(t, bp * 0.05)), target: tgt, fov: lerp(44, 54, e), roll: lerp(-0.05, 0.08, e) };
    }
    case "c1":
    case "c2": {
      // サビ：紙ひこうきの背中に乗る FPV
      const hp = heroPos(t);
      const hd = heroDir(t);
      const behind = s.name === "c1" ? lerp(5, 3.2, easeOutCubic(p)) : 3.2;
      const pos = hp.clone().addScaledVector(hd, -behind).add(V(0, 0.9, 0));
      const target = hp.clone().addScaledVector(hd, 12);
      const roll = s.name === "c2" ? lerp(0, 0.55, easeOutCubic(p)) + Math.sin(t * 2) * 0.05 : Math.sin(t * 1.7) * 0.12;
      return { pos: pos.add(shake(t, bp * 0.12)), target, fov: s.name === "c1" ? lerp(85, 70, easeOutExpo(p)) : 72, roll };
    }
    case "c3": {
      // 「届かなくていい」：カメラは止まり、紙ひこうきが遠ざかる。ドリーズーム
      const hp0 = heroPos(s.start);
      const hd0 = heroDir(s.start);
      const pos = hp0.clone().addScaledVector(hd0, -3.2).add(V(0, 0.9, 0));
      const hp = heroPos(t);
      const fov = lerp(72, 22, easeInOutCubic(p));
      const back = lerp(0, 18, easeInOutCubic(p));
      return { pos: pos.addScaledVector(hd0, -back), target: hp, fov, roll: lerp(0.55, 0, easeOutCubic(p)) };
    }
    case "c4": {
      // 群れが窓から飛び立つ：谷間をクレーンアップ
      const e = easeInOutCubic(p);
      const pos = V(Math.sin(p * 2) * 4, lerp(22, 70, e), lerp(120, 170, e));
      return { pos: pos.add(shake(t, bp * 0.2)), target: V(0, lerp(40, 85, e), lerp(220, 260, e)), fov: 66, roll: lerp(-0.2, 0.15, e) };
    }
    case "c5": {
      // 「街じゅうの窓から」：上空から大きく回り込む
      const a = lerp(-0.9, 0.2, easeInOutCubic(p));
      const c = V(0, 40, 200);
      const pos = V(c.x + Math.sin(a) * 160, lerp(150, 120, p), c.z - Math.cos(a) * 160);
      return { pos, target: V(0, 55, 230), fov: 50, roll: 0 };
    }
    case "c6": {
      // 歌う胸像：右から滑り込み、句の頭と「光」でグッと寄る。群れが頭上を流れる
      return plateCam(t, s, V(0, ROOF_Y + 3.6, SORA_POS.z), V(0, 0, 1), 4.8, 4.2, 46, 4, phraseHeads("c6"), -0.6);
    }
    case "c7": {
      // 背中越しに群れを見上げ、そのまま谷の上空へクレーンアップ
      const e = easeInOutCubic(p);
      const pos = V(lerp(1.5, -6, e), lerp(ROOF_Y + 2, ROOF_Y + 45, e), lerp(SORA_POS.z - 6, SORA_POS.z + 30, e));
      return { pos: pos.add(shake(t, bp * 0.06)), target: V(0, lerp(ROOF_Y + 14, ROOF_Y + 30, e), lerp(SORA_POS.z + 40, 220, e)), fov: lerp(58, 64, e), roll: lerp(0, -0.12, e) };
    }
    case "o0": {
      // 静まる：夜空から1機が降りてくるのを追ってティルトダウン
      const e = easeInOutCubic(p);
      const pos = V(0, ROOF_Y + 4, SORA_POS.z - 8);
      return { pos, target: V(0, lerp(ROOF_Y + 30, ROOF_Y + 3, e), SORA_POS.z + lerp(30, 8, e)), fov: 42, roll: 0 };
    }
    case "o1": {
      // ひらいた翼：手紙になる紙へゆっくり寄る
      const e = easeInOutCubic(p);
      const c = letterCenter();
      const pos = V(lerp(0.8, 0, e), c.y + lerp(1.2, 0.1, e), c.z - lerp(6, 3.6, e));
      return { pos, target: c, fov: 40, roll: 0 };
    }
    case "o2": {
      // 結び：笑顔の胸像 → 引きの夜景へ
      const e = easeInOutCubic(prog(p, 0.45, 1));
      const near = easeInOutCubic(prog(p, 0, 0.45));
      const pos = V(lerp(0, -20, e), ROOF_Y + lerp(3.35, 30, e), SORA_POS.z - lerp(lerp(4.6, 3.3, near), 40, e) * 1);
      return { pos, target: V(0, ROOF_Y + lerp(3.3, 30, e), SORA_POS.z + lerp(0, 200, e)), fov: lerp(40, 55, e), roll: 0 };
    }
  }
}

export function letterCenter(): THREE.Vector3 {
  return V(0, ROOF_Y + 3.0, SORA_POS.z + 3.5);
}

// カメラの状態から three.js のカメラを作る（DOM の文字の投影にも使う）
export function makeCamera(t: number, aspect = 16 / 9): THREE.PerspectiveCamera {
  const c = camAt(t);
  const cam = new THREE.PerspectiveCamera(c.fov, aspect, 0.05, 3000);
  applyCam(cam, c);
  return cam;
}

export function applyCam(cam: THREE.PerspectiveCamera, c: Cam): void {
  cam.fov = c.fov;
  cam.position.copy(c.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(c.target);
  cam.rotateZ(c.roll);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}

// 3D の点を画面座標（1920×1080）へ
export function project(t: number, p: THREE.Vector3, W = 1920, H = 1080): { x: number; y: number; z: number; visible: boolean } {
  const cam = makeCamera(t, W / H);
  const v = p.clone().project(cam);
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, z: v.z, visible: v.z < 1 && v.z > -1 };
}

// ---------------------------------------------------------------
// 色：サビで紺の夜 → 朱の空へ反転
// ---------------------------------------------------------------
export function chorusMix(t: number): number {
  const on = easeOutExpo(prog(t, CUTS.c1 - 0.05, CUTS.c1 + 0.25));
  const off = easeInOutCubic(prog(t, S_OUTRO.start - 0.4, S_OUTRO.start + 1.6));
  return on * (1 - off);
}

// ---------------------------------------------------------------
// 人物の板（どのカットにどの絵を置くか）
// ---------------------------------------------------------------
// 歌っている文字の最中なら口を開ける
export function singing(t: number): boolean {
  for (const l of TL.lines) {
    if (t < l.start - 0.05 || t > l.end + 0.05) continue;
    for (const ch of l.chars) {
      const d = ch.end - ch.start;
      if (t >= ch.start && t < ch.start + Math.max(0.08, d * 0.7)) return true;
    }
  }
  return false;
}

// まばたき：固定の間隔（拍の倍数）で数フレーム閉じる
export function blinking(t: number): boolean {
  const period = SPB * 7;
  const ph = (t + 0.4) % period;
  return ph < 0.11;
}

export function bustImage(t: number, mode: "auto" | "closed" | "sing"): string {
  if (mode === "closed") return "03_bust_closed.png";
  if (mode === "sing") return "04_bust_sing.png";
  return "02_bust_open.png";
}

// 画面に固定した全画面の絵：画面の高さの overscan 倍で覆い、余白の範囲内でだけ動かす
function screenPlate(img: string, aspect: number, t: number, p: number, extra: Partial<BillboardSpec> = {}): BillboardSpec {
  const cam = makeCamera(t);
  const dist = 3;
  const frameH = 2 * dist * Math.tan(((cam.fov * Math.PI) / 180) / 2);
  const frameW = frameH * (16 / 9);
  const zoom = lerp(1.0, 1.1, easeInOutCubic(p));
  // 絵の幅・高さのどちらも画面を 15% 以上はみ出すように
  const h = Math.max(frameH, frameW / aspect) * 1.15 * zoom;
  const w = h * aspect;
  const marginX = (w - frameW) / 2;
  const marginY = (h - frameH) / 2;
  const dx = lerp(-0.6, 0.6, easeInOutCubic(p)) * marginX * 0.8;
  const dy = Math.sin(p * Math.PI) * marginY * 0.4;
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  const c = cam.position.clone().addScaledVector(fwd, dist).addScaledVector(right, dx).addScaledVector(up, dy);
  const q = cam.quaternion;
  return { key: "plate", img, pos: [c.x, c.y, c.z], height: h, aspect, quat: [q.x, q.y, q.z, q.w], renderOrder: 30, ...extra };
}

// 胸像：大きめにして下端を画面の下へ逃がし、切れ目はぼかして夜に沈める
function bust(img: string, z: number, rotY: number, extra: Partial<BillboardSpec> = {}): BillboardSpec {
  return { key: "bust", img, pos: [0, ROOF_Y + 2.75, z], height: 3.6, aspect: 1, rotY, feather: [0.24, 0.04, 0], footShade: 0.75, wind: 0.016, ...extra };
}
// 全身：足元に影、風
function body(key: string, img: string, extra: Partial<BillboardSpec> = {}): BillboardSpec {
  return { key, img, pos: [SORA_POS.x, SORA_POS.y, SORA_POS.z], height: 5.2, aspect: 2 / 3, rotY: Math.PI, anchorBottom: true, shadow: true, ...extra };
}

export function billboardsAt(t: number): BillboardSpec[] {
  const s = shotAt(t);
  const p = s.p;
  const out: BillboardSpec[] = [];
  const wind = Math.sin(t * 3.3) * 0.02 + Math.sin(t * 8.1) * 0.008;
  switch (s.name) {
    case "i2":
    case "i3":
      out.push({ key: "sit", img: "10_sit_edge.png", pos: [0.4, ROOF_Y - 0.9, 6.5], height: 4.2, aspect: 1.5, rotY: Math.PI / 2, anchorBottom: true, sway: wind, wind: 0.01, feather: [0.07, 0.04, 0], footShade: 0.4 });
      break;
    case "v1a": {
      // 手元の絵をカメラの前に（板として3D空間に置く）
      // カメラに固定し、画面より大きく覆う（四辺は絶対に映さない）。余白の中でゆっくり寄りと流し
      out.push(screenPlate("07_hands_letter.png", 1.5, t, p, { wind: 0.006, flutter: 0.6 }));
      break;
    }
    case "v2a":
      out.push(body("back", "05_back_raise.png", { sway: wind * 1.5  }));
      break;
    case "v2b": {
      if (p < 0.55) {
        out.push(body("back", "05_back_raise.png", { sway: wind * 1.5  }));
      } else {
        out.push(bust(bustImage(t, "auto"), SORA_POS.z + 1.4, Math.PI, { sway: wind }));
      }
      break;
    }
    case "p1a":
      out.push(bust("03_bust_closed.png", SORA_POS.z, 0));
      break;
    case "p1b": {
      const img = t < T_THROW ? "05_back_raise.png" : "06_throw.png";
      if (img === "05_back_raise.png") {
        out.push(body("throw", img, { rotY: Math.PI / 2, flipX: true }));
      } else {
        out.push(body("throw", img, { rotY: Math.PI / 2, flipX: true }));
      }
      break;
    }
    case "c6":
      // 「返事みたいに」は前を見つめる顔、「光が舞った」の頭で歌う顔へ（寄りと同時に切り替え）
      out.push(bust(t < line("c6").phrases[1].start - 0.04 ? "02_bust_open.png" : "04_bust_sing.png", SORA_POS.z, 0));
      break;
    case "c7":
      out.push(body("back", "05_back_raise.png", { sway: wind * 1.5  }));
      break;
    case "o0":
      out.push(body("back", "05_back_raise.png", { sway: wind, silhouette: 0  }));
      break;
    case "o2": {
      const fade = 1 - easeInOutCubic(prog(p, 0.45, 0.7));
      if (fade > 0.01)
        out.push(bust("08_smile_letter.png", SORA_POS.z, Math.PI, { key: "smile", opacity: fade, sway: wind }));
      out.push(body("back", "05_back_raise.png", { sway: wind, opacity: 1 - fade  }));
      break;
    }
  }
  return out;
}

// ---------------------------------------------------------------
// 手紙→紙ひこうき（折る量）と主人公の機
// ---------------------------------------------------------------
export type HeroState = { visible: boolean; pos: THREE.Vector3; dir: THREE.Vector3; fold: number; scale: number; spin: number; flat?: boolean; face?: number };

export function heroAt(t: number): HeroState {
  const s = shotAt(t);
  const p = s.p;
  const fold2 = line("v1").phrases[1] ?? line("v1").phrases[0];
  switch (s.name) {
    case "v1b": {
      // 手紙（ひらいた形）が「折った」に合わせて折りあがる
      const k = easeInOutCubic(prog(t, fold2.start, fold2.end + 0.2));
      return { visible: true, pos: V(0, ROOF_Y + 3.0, 10), dir: V(0, 0, 1), fold: k, scale: lerp(1.6, 1.1, k), spin: lerp(0, Math.PI * 2, easeOutCubic(prog(t, fold2.start, fold2.end + 0.6))) };
    }
    case "p1b": {
      if (t < T_THROW) return { visible: false, pos: V(0, 0, 0), dir: V(0, 0, 1), fold: 1, scale: 0.4, spin: 0 };
      return { visible: true, pos: heroPos(t), dir: heroDir(t), fold: 1, scale: 0.9, spin: 0 };
    }
    case "c1":
    case "c2":
      return { visible: true, pos: heroPos(t), dir: heroDir(t), fold: 1, scale: 0.5, spin: 0 };
    case "c3":
      // 遠ざかっても見えるよう、離れるほど大きく
      return { visible: true, pos: heroPos(t), dir: heroDir(t), fold: 1, scale: lerp(0.5, 3.5, easeInOutCubic(p)), spin: Math.sin(t * 3) * 0.3 };
    case "o0": {
      // 空から降りてくる1機
      const e = easeOutCubic(p);
      const pos = V(Math.sin(p * 6) * lerp(3, 0, e), lerp(ROOF_Y + 34, ROOF_Y + 3.0, e), SORA_POS.z + lerp(40, 3.5, e));
      const dir = V(Math.cos(p * 6) * 0.3 * (1 - e), -0.4 * (1 - e), -1).normalize();
      return { visible: true, pos, dir, fold: 1, scale: 0.35, spin: 0 };
    }
    case "o1": {
      // ひらいた翼に：紙がひらいて手紙に戻る（こちらを向く）
      const k = easeInOutCubic(prog(t, o1.start - 0.1, ph(o1, 0).end + 0.3));
      return { visible: true, pos: letterCenter(), dir: V(0, 0, -1), fold: 1 - k, scale: lerp(0.6, 0.95, k), spin: 0, flat: k > 0.5, face: k };
    }
    default:
      return { visible: false, pos: V(0, 0, 0), dir: V(0, 0, 1), fold: 1, scale: 1, spin: 0 };
  }
}

// 群れが飛び立つ拍
export function flockLaunchBeats(): number[] {
  return beatsBetween(CUTS.c4, CUTS.o0 - 0.5);
}

export function flockVisible(t: number): boolean {
  return t >= CUTS.c4 - 0.1 && t < CUTS.o1;
}

// 冒頭で追い越していく1機
export function introPlane(t: number): { visible: boolean; pos: THREE.Vector3; dir: THREE.Vector3 } {
  if (t > CUTS.i2) return { visible: false, pos: V(0, 0, 0), dir: V(0, 0, 1) };
  const c = camAt(t);
  const p = prog(t, 0.2, CUTS.i2);
  const pos = c.pos.clone().add(V(lerp(2.5, -1, p), lerp(-1.2, 1.5, p), lerp(-2, 40, easeInCubic(p) * 0.6 + p * 0.4)));
  return { visible: t > 0.15, pos, dir: V(-0.08, 0.04, 1).normalize() };
}

// 最後の1機（再生し直したくなるよう、冒頭へつながる）
export function outroPlane(t: number): { visible: boolean; pos: THREE.Vector3; dir: THREE.Vector3 } {
  const a = TL.duration - 2.2;
  if (t < a) return { visible: false, pos: V(0, 0, 0), dir: V(0, 0, 1) };
  const c = camAt(t);
  const p = prog(t, a, TL.duration - 0.2);
  const fwd = c.target.clone().sub(c.pos).normalize();
  const pos = c.pos.clone().addScaledVector(fwd, lerp(80, 1.2, easeInCubic(p))).add(V(lerp(6, 0.6, p), lerp(4, -0.3, p), 0));
  return { visible: true, pos, dir: fwd.clone().negate() };
}

export const FIRST_BAR = TL.bars[0];
