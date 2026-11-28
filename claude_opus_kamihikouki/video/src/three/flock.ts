import * as THREE from "three";
import { Building, HERO_BUILDING } from "./city";
import { mulberry32 } from "../lib/rand";

// 街じゅうの窓から飛び立つ紙ひこうきの群れ。
// 位置は (時刻, 各機の固定パラメータ) だけで決まる。
export type FlockBird = {
  origin: THREE.Vector3; // 窓の位置
  out: THREE.Vector3; // 窓から出る向き
  launch: number; // 飛び立つ時刻（拍にそろえる）
  speed: number;
  wobA: number;
  wobF: number;
  phase: number;
  size: number;
};

export function makeFlock(layout: Building[], launchBeats: number[], count: number, seed = 23): FlockBird[] {
  const r = mulberry32(seed);
  const cands = layout.filter((b) => b !== HERO_BUILDING && b.z > -40 && b.z < 420 && Math.abs(b.x) < 200);
  const birds: FlockBird[] = [];
  for (let i = 0; i < count; i++) {
    const b = cands[Math.floor(r() * cands.length)];
    // 谷間に向いた面から出す
    const sx = b.x > 0 ? -1 : 1;
    const y = 6 + r() * Math.max(4, b.h - 10);
    const origin = new THREE.Vector3(b.x + (sx * b.w) / 2 + sx * 0.6, y, b.z + (r() - 0.5) * b.d * 0.8);
    const out = new THREE.Vector3(sx, 0.25 + r() * 0.3, 0.2 + r() * 0.4).normalize();
    // 手前（z が小さい）の窓ほど早く飛ぶ → 波のように広がる
    const wave = Math.min(1, Math.max(0, (b.z + 40) / 460));
    // 半分は手前から奥へ波のように、残りは最後まで散らばって飛び立つ（間奏でも空を埋める）
    const u = i % 2 === 0 ? wave * 0.45 + r() * 0.15 : r();
    const k = Math.min(launchBeats.length - 1, Math.floor(u * launchBeats.length));
    birds.push({
      origin,
      out,
      launch: launchBeats[k],
      speed: 0.8 + r() * 0.6,
      wobA: 0.6 + r() * 1.6,
      wobF: 1.2 + r() * 2.2,
      phase: r() * Math.PI * 2,
      size: 2.0 + r() * 2.2,
    });
  }
  return birds;
}

const FLOW = new THREE.Vector3(0, 0.35, 1).normalize();

export function birdPos(b: FlockBird, t: number, target: THREE.Vector3): THREE.Vector3 {
  const s = Math.max(0, t - b.launch);
  const outD = Math.min(s, 1.2) * 9 * b.speed; // 窓から勢いよく出る
  const flowD = Math.max(0, s - 0.3) ** 1.35 * 14 * b.speed; // その後は谷の奥へ流れる
  target.copy(b.origin).addScaledVector(b.out, outD).addScaledVector(FLOW, flowD);
  target.y += Math.sin(s * b.wobF + b.phase) * b.wobA * Math.min(1, s);
  target.x += Math.cos(s * b.wobF * 0.7 + b.phase) * b.wobA * 0.6 * Math.min(1, s);
  return target;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// InstancedMesh の行列を時刻 t の状態に書き換える
export function updateFlock(mesh: THREE.InstancedMesh, birds: FlockBird[], t: number, scaleMul = 1): void {
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i];
    if (t < b.launch) {
      _m.makeScale(0, 0, 0);
      mesh.setMatrixAt(i, _m);
      continue;
    }
    birdPos(b, t, _a);
    birdPos(b, t + 0.05, _b);
    const dir = _b.sub(_a).normalize();
    // +Z が機首になるよう向ける
    const look = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), dir.clone().negate(), UP);
    _q.setFromRotationMatrix(look);
    const bank = Math.sin((t - b.launch) * b.wobF + b.phase) * 0.5;
    _q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), bank));
    const grow = Math.min(1, (t - b.launch) / 0.25);
    _s.setScalar(b.size * grow * scaleMul);
    _m.compose(_a, _q, _s);
    mesh.setMatrixAt(i, _m);
  }
  mesh.instanceMatrix.needsUpdate = true;
}
