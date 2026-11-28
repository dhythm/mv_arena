import * as THREE from "three";
import { NAVY, PAPER, RED } from "../lib/palette";

// 紙ひこうきの形。機首は +Z。
// folded: 飛ぶ形 / flat: 手紙としてひらいた形。fold(0..1) で補間する。
// 三角形ごとに独立した頂点を持ち、頂点色で 翼=生成り・竜骨=朱 に塗る。
type Tri = { folded: number[][]; flat: number[][]; color: string };

const N = [0, 0, 1];
const T = [0, 0, -1];
const KL = [0, -0.32, -0.95];
const KR = [0, -0.32, -0.95];
const WL = [-0.78, 0.1, -1];
const WR = [0.78, 0.1, -1];

const TRIS: Tri[] = [
  // 左の翼
  { folded: [N, T, WL], flat: [[0, 0, 1], [-0.32, 0, -1], [-1.05, 0, -1]], color: PAPER },
  // 右の翼
  { folded: [N, WR, T], flat: [[0, 0, 1], [1.05, 0, -1], [0.32, 0, -1]], color: PAPER },
  // 竜骨（左）
  { folded: [N, KL, T], flat: [[0, 0, 1], [0, 0, -1], [-0.32, 0, -1]], color: RED },
  // 竜骨（右）
  { folded: [N, T, KR], flat: [[0, 0, 1], [0.32, 0, -1], [0, 0, -1]], color: RED },
  // 翼の内側に折り込まれた端（ひらくと手紙の四隅になる）
  { folded: [N, [-0.74, 0.11, -0.98], [-0.25, 0.03, -0.98]], flat: [[0, 0, 1], [-1.05, 0, -1], [-1.05, 0, 1]], color: PAPER },
  { folded: [N, [0.25, 0.03, -0.98], [0.74, 0.11, -0.98]], flat: [[0, 0, 1], [1.05, 0, 1], [1.05, 0, -1]], color: PAPER },
];

export function paperPlaneGeometry(fold = 1): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  for (const t of TRIS) {
    const c = new THREE.Color(t.color);
    for (let k = 0; k < 3; k++) {
      for (let a = 0; a < 3; a++) pos.push(t.flat[k][a] + (t.folded[k][a] - t.flat[k][a]) * fold);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// 平らな面ほど明るく、傾いた面ほど紺に寄せる簡単な陰影（3色の範囲で）
export function makePlaneMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.emissive = new THREE.Color(NAVY).multiplyScalar(0.6);
  return m;
}
