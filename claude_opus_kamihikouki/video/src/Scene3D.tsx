import React, { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { NAVY, PAPER, RED } from "./lib/palette";
import { makeCityGeometry, makeCityLayout, makeWindowTexture } from "./three/city";
import { makePlaneMaterial, paperPlaneGeometry } from "./three/paperPlane";
import { makeFlock, updateFlock } from "./three/flock";
import { Billboard } from "./three/Billboard";
import {
  applyCam,
  billboardsAt,
  camAt,
  chorusMix,
  flockLaunchBeats,
  flockVisible,
  heroAt,
  introPlane,
  outroPlane,
  ROOF_Y,
} from "./shots";

const LAYOUT = makeCityLayout();
const FLOCK_N = 1400;

function CameraRig({ t }: { t: number }) {
  const { camera, size } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  cam.aspect = size.width / size.height;
  cam.near = 0.05;
  cam.far = 3000;
  applyCam(cam, camAt(t));
  return null;
}

function PlaneMesh({ pos, dir, fold, scale, spin, face = 0 }: { pos: THREE.Vector3; dir: THREE.Vector3; fold: number; scale: number; spin: number; face?: number }) {
  const geo = useMemo(() => paperPlaneGeometry(1), []);
  const flat = useMemo(() => paperPlaneGeometry(0), []);
  const folded = useMemo(() => paperPlaneGeometry(1), []);
  const mat = useMemo(() => makePlaneMaterial(), []);
  // 折る量で頂点を補間
  const a = geo.getAttribute("position") as THREE.BufferAttribute;
  const f0 = flat.getAttribute("position") as THREE.BufferAttribute;
  const f1 = folded.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < a.count * 3; i++) {
    (a.array as Float32Array)[i] = (f0.array as Float32Array)[i] + ((f1.array as Float32Array)[i] - (f0.array as Float32Array)[i]) * fold;
  }
  a.needsUpdate = true;
  geo.computeVertexNormals();
  const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.clone().negate(), new THREE.Vector3(0, 1, 0));
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spin));
  // face=1 で紙の面をカメラ（-z 側）へ向けて立てる
  if (face > 0) q.slerp(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), face);
  return <mesh geometry={geo} material={mat} position={pos} quaternion={q} scale={scale} renderOrder={20} />;
}

export const Scene3D: React.FC<{ t: number; tex: Record<string, THREE.Texture> }> = ({ t, tex }) => {
  const winTex = useMemo(() => makeWindowTexture(), []);
  const cityGeo = useMemo(() => makeCityGeometry(LAYOUT), []);
  const cityMat = useMemo(() => new THREE.MeshBasicMaterial({ map: winTex, fog: true }), [winTex]);
  const planeGeo = useMemo(() => paperPlaneGeometry(1), []);
  const planeMat = useMemo(() => makePlaneMaterial(), []);
  const birds = useMemo(() => makeFlock(LAYOUT, flockLaunchBeats(), FLOCK_N), []);
  const flockMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(planeGeo, planeMat, FLOCK_N);
    m.frustumCulled = false;
    return m;
  }, [planeGeo, planeMat]);

  const cm = chorusMix(t);
  // 人物の輪郭の光：夜は月の生成り、サビは朱
  const rimColor = new THREE.Color(PAPER).lerp(new THREE.Color(RED), cm);
  const fogColor = new THREE.Color(NAVY).lerp(new THREE.Color(RED), cm);
  const cam = camAt(t);
  const bbs = billboardsAt(t);
  const hero = heroAt(t);
  const intro = introPlane(t);
  const outro = outroPlane(t);
  if (flockVisible(t)) updateFlock(flockMesh, birds, t);

  // 屋上の柵（細い箱を並べる）
  const rail = useMemo(() => {
    const g: React.ReactElement[] = [];
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAPER).lerp(new THREE.Color(NAVY), 0.8) });
    for (let i = -7; i <= 7; i++) {
      g.push(<mesh key={`p${i}`} material={mat} position={[i, ROOF_Y + 0.6, 7.8]} scale={[0.08, 1.2, 0.08]}><boxGeometry /></mesh>);
    }
    g.push(<mesh key="top" material={mat} position={[0, ROOF_Y + 1.2, 7.8]} scale={[14.2, 0.1, 0.1]}><boxGeometry /></mesh>);
    return g;
  }, []);
  const roofMat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = NAVY;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#232b55";
    g.lineWidth = 3;
    for (let i = 0; i <= 256; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: tex });
  }, []);

  return (
    <>
      <CameraRig t={t} />
      <fog attach="fog" args={[fogColor, cm > 0.5 ? 60 : 80, cm > 0.5 ? 520 : 600]} />
      <ambientLight intensity={1.6} />
      <directionalLight position={[-40, 120, -60]} intensity={1.8} />
      <mesh geometry={cityGeo} material={cityMat} />
      {/* 屋上の床（縁の段差を見せる） */}
      <mesh material={roofMat} position={[0, ROOF_Y + 0.05, 0]} scale={[16.2, 0.1, 16.2]}>
        <boxGeometry />
      </mesh>
      {rail}
      {flockVisible(t) ? <primitive object={flockMesh} /> : null}
      {hero.visible ? <PlaneMesh pos={hero.pos} dir={hero.dir} fold={hero.fold} scale={hero.scale} spin={hero.spin} face={hero.face} /> : null}
      {intro.visible ? <PlaneMesh pos={intro.pos} dir={intro.dir} fold={1} scale={0.6} spin={0.3} /> : null}
      {outro.visible ? <PlaneMesh pos={outro.pos} dir={outro.dir} fold={1} scale={0.6} spin={-0.3} /> : null}
      {bbs.map((b) => (tex[b.img] ? <Billboard key={b.key} spec={b} tex={tex[b.img]} camPos={cam.pos} t={t} rim={rimColor} /> : null))}
    </>
  );
};
