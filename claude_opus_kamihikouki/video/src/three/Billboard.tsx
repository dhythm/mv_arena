import React, { useMemo } from "react";
import * as THREE from "three";
import { makePaletteMaterial } from "./paletteMaterial";
import { NAVY } from "../lib/palette";

export type BillboardSpec = {
  key: string;
  img: string;
  pos: [number, number, number];
  height: number; // 世界座標での高さ
  aspect: number; // 幅/高さ
  face?: boolean; // カメラに向ける（y軸回りのみ）
  rotY?: number;
  roll?: number;
  opacity?: number;
  silhouette?: number;
  fogMix?: number;
  anchorBottom?: boolean; // 下端を pos に置く
  sway?: number;
  renderOrder?: number;
  flipX?: boolean;
  // 絵の切れ目をぼかす（uv の割合）：[下, 左右, 上]
  feather?: [number, number, number];
  footShade?: number;
  wind?: number;
  shadow?: boolean; // 足元に影を落とす
  anchor?: [number, number]; // 首元の位置（uv、下が0）
  flutter?: number;
  quat?: [number, number, number, number]; // 向きを直接指定（カメラに固定する絵）
};

// 絵ごとの首元の位置（マフラーと髪の動きの基準）
const ANCHORS: Record<string, [number, number]> = {
  "02_bust_open.png": [0.52, 0.42],
  "03_bust_closed.png": [0.52, 0.42],
  "04_bust_sing.png": [0.52, 0.42],
  "08_smile_letter.png": [0.5, 0.45],
  "05_back_raise.png": [0.52, 0.72],
  "06_throw.png": [0.5, 0.74],
  "10_sit_edge.png": [0.62, 0.72],
  "07_hands_letter.png": [0.75, 0.9],
};

export const Billboard: React.FC<{
  spec: BillboardSpec;
  tex: THREE.Texture;
  camPos: THREE.Vector3;
  t: number;
  rim: THREE.Color;
}> = ({ spec, tex, camPos, t, rim }) => {
  const mat = useMemo(() => makePaletteMaterial(tex), [tex]);
  const shadowMat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(0,0,0,0.75)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(NAVY).multiplyScalar(0.4), transparent: true, depthWrite: false });
  }, []);
  const u = mat.uniforms;
  u.opacity.value = spec.opacity ?? 1;
  u.silhouette.value = spec.silhouette ?? 0;
  u.fogMix.value = spec.fogMix ?? 0;
  // 絵全体をたわませる変形（しなり・横ずれ）は紙が揺れているように見えるので使わない。
  // 動くのはマフラーと髪の毛先だけ（フラグメント側の部分の動き）と、ごく小さな呼吸。
  u.sway.value = 0;
  u.time.value = t;
  u.wind.value = 0;
  u.breathe.value = 0;
  u.rimColor.value.copy(rim);
  const f = spec.feather ?? [0, 0, 0];
  u.feather.value.set(f[0], f[1], f[2], 0);
  u.footShade.value = spec.footShade ?? 0;
  const an = spec.anchor ?? ANCHORS[spec.img] ?? [0.5, 0.4];
  u.anchor.value.set(an[0], an[1]);
  // 絵の中を波打たせる動きも、奥行きのない絵では紙っぽく見えるので止める
  u.flutter.value = 0;
  const w = spec.height * spec.aspect;
  const yOff = spec.anchorBottom ? spec.height / 2 : 0;
  const rotY = spec.face ? Math.atan2(camPos.x - spec.pos[0], camPos.z - spec.pos[2]) : spec.rotY ?? 0;
  return (
    <group position={spec.pos} rotation={spec.quat ? undefined : [0, rotY, spec.roll ?? 0]} quaternion={spec.quat ? new THREE.Quaternion(...spec.quat) : undefined}>
      <mesh material={mat} position={[0, yOff, 0]} scale={[spec.flipX ? -w : w, spec.height, 1]} renderOrder={spec.renderOrder ?? 10}>
        <planeGeometry args={[1, 1, 16, 24]} />
      </mesh>
      {spec.shadow ? (
        <mesh material={shadowMat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]} scale={[w * 0.9, w * 0.45, 1]} renderOrder={5}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      ) : null}
    </group>
  );
};
