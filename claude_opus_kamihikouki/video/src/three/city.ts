import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NAVY, PAPER, RED } from "../lib/palette";
import { mulberry32 } from "../lib/rand";

export type Building = { x: number; z: number; w: number; d: number; h: number };

// 主人公が立つ屋上のビル（原点）
export const HERO_BUILDING: Building = { x: 0, z: 0, w: 16, d: 16, h: 60 };
// FPV で抜けるビルの谷間（x がこの幅の内側は空ける）
export const CANYON_HALF = 14;

// 固定の種で都市の配置を作る。何度呼んでも同じ。
export function makeCityLayout(seed = 7): Building[] {
  const r = mulberry32(seed);
  const out: Building[] = [HERO_BUILDING];
  const cell = 26;
  for (let gx = -12; gx <= 12; gx++) {
    for (let gz = -6; gz <= 22; gz++) {
      const cx = gx * cell;
      const cz = gz * cell;
      if (Math.abs(cx) < CANYON_HALF + cell * 0.5) continue; // 谷間
      if (Math.abs(cx) < 30 && Math.abs(cz) < 30) continue;
      if (r() < 0.12) continue;
      const w = 10 + r() * 10;
      const d = 10 + r() * 10;
      const distFactor = 1 - Math.min(1, Math.abs(gx) / 14);
      const h = 18 + r() * 55 * (0.5 + distFactor) + (r() < 0.08 ? 50 : 0);
      out.push({ x: cx + (r() - 0.5) * 4, z: cz + (r() - 0.5) * 4, w, d, h });
    }
  }
  // 屋上の向かい側に少し低い前景のビル
  out.push({ x: 0, z: -34, w: 22, d: 12, h: 40 });
  return out;
}

// 窓のテクスチャ（固定の種）。左下の1区画は必ず暗い（屋根に使う）。
export function makeWindowTexture(seed = 11): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = NAVY;
  g.fillRect(0, 0, size, size);
  const r = mulberry32(seed);
  const cols = 8;
  const rows = 16;
  const cw = size / cols;
  const rh = size / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      if (i === 0 && j === rows - 1) continue; // uv(0,0) 付近を暗く残す
      const v = r();
      if (v < 0.34) g.fillStyle = PAPER;
      else if (v < 0.37) g.fillStyle = RED;
      else g.fillStyle = "#1f2750";
      g.fillRect(i * cw + cw * 0.22, j * rh + rh * 0.2, cw * 0.56, rh * 0.56);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 全ビルを1つのジオメトリにまとめる。UV はビルの大きさに合わせて窓が同じ大きさになるよう伸ばす。
export function makeCityGeometry(layout: Building[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const winW = 4; // 窓1列あたりの幅（m）
  const winH = 3.4;
  layout.forEach((b, idx) => {
    const g = new THREE.BoxGeometry(b.w, b.h, b.d);
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    const normal = g.getAttribute("normal") as THREE.BufferAttribute;
    const offU = (idx * 0.37) % 1;
    for (let i = 0; i < uv.count; i++) {
      const nx = normal.getX(i);
      const ny = normal.getY(i);
      const u = uv.getX(i);
      const v = uv.getY(i);
      if (Math.abs(ny) > 0.5) {
        uv.setXY(i, 0.01, 0.01); // 屋根は暗く
      } else {
        const faceW = Math.abs(nx) > 0.5 ? b.d : b.w;
        uv.setXY(i, offU + (u * faceW) / (winW * 8), (v * b.h) / (winH * 16));
      }
    }
    g.translate(b.x, b.h / 2, b.z);
    geos.push(g);
  });
  const merged = mergeGeometries(geos, false);
  if (!merged) throw new Error("ビルのジオメトリを結合できませんでした");
  return merged;
}
