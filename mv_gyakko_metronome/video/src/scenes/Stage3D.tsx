import React, { useEffect, useMemo, useState } from "react";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  COLORS,
  TIMELINE,
  clamp,
  easeInOutCubic,
  easeOutCubic,
  easeOutExpo,
  getActiveLine,
  getBeatInfo,
  getIntroClickState,
  lerp,
  mulberry32,
  smoothstep,
} from "../theme";
import { CutDef, getCutAtTime } from "../cuts";

const SPRITE_FILES = {
  stand_base: "sprites/minato_stand_base.png",
  stand_sing: "sprites/minato_stand_sing.png",
  stand_blink: "sprites/minato_stand_blink.png",
  reach_down: "sprites/minato_reach_down.png",
  reach_grab: "sprites/minato_reach_grab.png",
  closeup_closed: "sprites/minato_closeup_closed.png",
  closeup_open: "sprites/minato_closeup_open.png",
  chorus_run1: "sprites/minato_chorus_run1.png",
  chorus_run2: "sprites/minato_chorus_run2.png",
  chorus_slash: "sprites/minato_chorus_slash.png",
  outro_back: "sprites/minato_outro_back.png",
  outro_smile: "sprites/minato_outro_smile.png",
} as const;

const BG_FILES = {
  midnight: "bg/bg_station_midnight.png",
  dawn: "bg/bg_dawn_horizon.png",
} as const;

type SpriteKey = keyof typeof SPRITE_FILES;
type BgKey = keyof typeof BG_FILES;

interface LoadedTextures {
  sprites: Record<SpriteKey, { tex: THREE.Texture; aspect: number }>;
  bgs: Record<BgKey, THREE.Texture>;
}

interface ShardDatum {
  baseX: number;
  baseY: number;
  baseZ: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  rotSpeedX: number;
  rotSpeedY: number;
  scale: number;
  colorPick: number; // 0 = white, 1 = ink, 2 = red
}

function usePreloadedTextures(): LoadedTextures | null {
  const [handle] = useState(() => delayRender("Loading 3D textures"));
  const [loaded, setLoaded] = useState<LoadedTextures | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();

    const loadTex = (relPath: string): Promise<THREE.Texture> =>
      new Promise((resolve, reject) => {
        loader.load(
          staticFile(relPath),
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = false;
            tex.needsUpdate = true;
            resolve(tex);
          },
          undefined,
          (err) => reject(new Error(`Failed to load texture ${relPath}: ${String(err)}`))
        );
      });

    (async () => {
      try {
        const spriteEntries = await Promise.all(
          (Object.keys(SPRITE_FILES) as SpriteKey[]).map(async (k) => {
            const tex = await loadTex(SPRITE_FILES[k]);
            const img = tex.image as { width?: number; height?: number } | undefined;
            const aspect = img && img.width && img.height ? img.width / img.height : 0.75;
            return [k, { tex, aspect }] as const;
          })
        );
        const bgEntries = await Promise.all(
          (Object.keys(BG_FILES) as BgKey[]).map(async (k) => {
            const tex = await loadTex(BG_FILES[k]);
            return [k, tex] as const;
          })
        );
        if (!cancelled) {
          setLoaded({
            sprites: Object.fromEntries(spriteEntries) as Record<
              SpriteKey,
              { tex: THREE.Texture; aspect: number }
            >,
            bgs: Object.fromEntries(bgEntries) as Record<BgKey, THREE.Texture>,
          });
          continueRender(handle);
        }
      } catch (err) {
        console.error(err);
        continueRender(handle);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [handle]);

  return loaded;
}

/** Deterministic camera rig driven 100% by timeSec & cut */
const CameraRig: React.FC<{ timeSec: number; cut: CutDef }> = ({ timeSec, cut }) => {
  const { camera } = useThree();
  const beat = getBeatInfo(timeSec);
  const intro = getIntroClickState(timeSec);
  const cutDur = Math.max(0.001, cut.end - cut.start);
  const p = clamp((timeSec - cut.start) / cutDur);

  let x = 0;
  let y = 0.2;
  let z = 11.5;
  let lx = 0;
  let ly = 0.2;
  let lz = 0;
  let roll = 0;
  let fov = 46;

  switch (cut.camera) {
    case "click_zoom": {
      // Snap closer on each measured intro click
      const stepZoom = intro.clickCount * 0.65;
      z = 12.2 - stepZoom - p * 0.8;
      x = Math.sin(intro.clickCount * 1.4) * 0.45;
      y = 0.15 + intro.clickPulse * 0.08;
      roll = (intro.clickCount % 2 === 0 ? 1 : -1) * 0.025 * intro.clickPulse;
      fov = 44 - intro.clickPulse * 2.5;
      break;
    }
    case "dutch_push": {
      z = lerp(9.8, 7.6, easeInOutCubic(p));
      x = Math.sin(p * Math.PI * 2) * 0.5;
      roll = lerp(-0.04, 0.09, p) + (beat.beatIndex % 2 === 0 ? 1 : -1) * 0.03 * beat.pulse;
      fov = 45 - beat.pulse * 3;
      break;
    }
    case "whip_drop": {
      const whip = easeOutExpo(p);
      x = lerp(0.5, -2.2, whip);
      z = lerp(7.8, 6.2, whip);
      roll = lerp(0.08, -0.18, whip);
      fov = lerp(44, 58, p);
      break;
    }
    case "fpv_tunnel": {
      z = lerp(13.5, 10.4, easeOutCubic(p));
      y = lerp(0.8, 0.2, p) + beat.pulse * 0.12;
      x = Math.sin(timeSec * 1.2) * 0.45;
      fov = 50 + beat.pulse * 3.5;
      break;
    }
    case "orbit_left": {
      const ang = lerp(-0.28, 0.36, easeInOutCubic(p));
      const r = lerp(11.4, 10.2, p);
      x = Math.sin(ang) * r;
      z = Math.cos(ang) * r;
      y = lerp(0.1, 0.7, p);
      fov = 46 + beat.pulse * 1.8;
      break;
    }
    case "track_right": {
      x = lerp(-1.8, 1.4, easeInOutCubic(p));
      z = lerp(11.2, 10.2, p);
      y = 0.25 + Math.sin(timeSec * 2.1) * 0.08;
      lx = lerp(-0.3, 0.6, p);
      fov = 45 + beat.pulse * 1.5;
      break;
    }
    case "low_dolly": {
      x = lerp(1.5, -0.8, easeInOutCubic(p));
      y = lerp(-1.2, -0.35, p);
      z = lerp(12.2, 9.6, easeOutCubic(p));
      ly = 0.55;
      fov = 48 + beat.pulse * 1.8;
      break;
    }
    case "pan_dutch": {
      x = lerp(-1.5, 1.8, p);
      y = lerp(-0.6, 0.3, p);
      z = lerp(10.6, 9.4, p);
      roll = lerp(-0.07, -0.11, p);
      fov = 47 + beat.pulse * 2.0;
      break;
    }
    case "zoom_heartbeat": {
      z = lerp(10.2, 7.8, easeOutCubic(p)) - beat.pulse * 0.35;
      y = 0.25;
      roll = Math.sin(p * Math.PI) * 0.04;
      fov = 44 - beat.pulse * 3.2;
      break;
    }
    case "orbit_tilt_rise": {
      const ang = lerp(-0.35, 0.42, p);
      const r = lerp(11.2, 9.6, p);
      x = Math.sin(ang) * r;
      z = Math.cos(ang) * r;
      y = lerp(-0.6, 0.85, p);
      roll = lerp(0.05, 0.14, p);
      fov = 48 + beat.pulse * 2.5;
      break;
    }
    case "handheld_crack": {
      // Deterministic camera shake via trig harmonics (no Math.random!)
      const shakeX = Math.sin(timeSec * 23.0) * 0.14 + Math.cos(timeSec * 37.0) * 0.08;
      const shakeY = Math.cos(timeSec * 29.0) * 0.11;
      x = lerp(0.9, -0.9, p) + shakeX;
      y = 0.2 + shakeY;
      z = lerp(10.2, 8.8, p);
      roll = -0.09 + Math.sin(timeSec * 19.0) * 0.025;
      fov = 49 + beat.pulse * 2.8;
      break;
    }
    case "grab_push": {
      z = lerp(10.8, 7.6, easeOutCubic(p));
      x = lerp(-0.8, 0.6, p);
      y = lerp(-0.2, 0.55, p);
      roll = lerp(0.06, -0.08, p);
      fov = 47 + beat.pulse * 3.2;
      break;
    }
    case "ramp_flash": {
      const accel = p * p * p;
      z = lerp(9.4, 5.8, accel);
      y = lerp(0.2, 0.35, p);
      roll = lerp(-0.06, 0.16, accel);
      fov = lerp(46, 62, accel);
      break;
    }
    case "chorus_fpv": {
      z = lerp(12.6, 8.4, easeOutCubic(p)) - beat.pulse * 0.45;
      x = lerp(-1.2, 1.3, p);
      y = lerp(-0.4, 0.5, p) + beat.pulse * 0.18;
      roll = lerp(-0.09, 0.07, p);
      fov = 54 + beat.pulse * 4.5;
      break;
    }
    case "chorus_orbit": {
      const ang = lerp(-0.55, 0.68, easeInOutCubic(p));
      const r = lerp(10.8, 9.2, p);
      x = Math.sin(ang) * r;
      z = Math.cos(ang) * r;
      y = lerp(0.4, -0.5, p) + beat.pulse * 0.16;
      roll = lerp(0.09, -0.10, p);
      fov = 52 + beat.pulse * 4.0;
      break;
    }
    case "chorus_crane": {
      y = lerp(-1.6, 1.6, easeOutCubic(p));
      z = lerp(11.4, 9.0, p);
      x = lerp(1.1, -1.1, p);
      ly = 0.25;
      roll = lerp(-0.06, 0.06, p);
      fov = 53 + beat.pulse * 4.0;
      break;
    }
    case "chorus_360": {
      const ang = lerp(-0.85, 0.85, p);
      const r = lerp(10.4, 8.2, Math.sin(p * Math.PI));
      x = Math.sin(ang) * r;
      z = Math.cos(ang) * r;
      y = Math.sin(p * Math.PI * 2) * 0.9;
      roll = Math.sin(p * Math.PI * 2) * 0.14;
      fov = 56 + beat.pulse * 5.0;
      break;
    }
    case "chorus_white_fpv": {
      z = lerp(12.2, 8.5, easeOutCubic(p));
      x = lerp(1.4, -1.0, p);
      y = lerp(0.5, -0.3, p);
      roll = lerp(0.07, -0.05, p);
      fov = 52 + beat.pulse * 3.8;
      break;
    }
    case "chorus_track_fast": {
      x = lerp(-2.8, 2.8, easeInOutCubic(p));
      z = lerp(10.6, 9.2, p) - beat.pulse * 0.35;
      y = 0.2 + beat.pulse * 0.15;
      roll = -0.12;
      fov = 54 + beat.pulse * 4.2;
      break;
    }
    case "chorus_low_crane": {
      y = lerp(-1.9, 1.2, easeOutExpo(p));
      z = lerp(11.0, 8.4, p);
      x = lerp(-0.9, 0.9, p);
      roll = lerp(-0.08, 0.08, p);
      fov = 54 + beat.pulse * 4.5;
      break;
    }
    case "chorus_climax_whip": {
      const whip = easeOutCubic(p);
      x = lerp(2.2, -0.3, whip);
      z = lerp(11.6, 7.8, whip) - beat.pulse * 0.4;
      y = lerp(-0.6, 0.4, whip);
      roll = lerp(0.14, -0.04, whip);
      fov = 55 + beat.pulse * 4.5;
      break;
    }
    case "chorus_exit_crane": {
      y = lerp(0.0, 2.6, easeInOutCubic(p));
      z = lerp(9.5, 13.5, p);
      roll = lerp(-0.05, 0.0, p);
      fov = lerp(54, 46, p);
      break;
    }
    case "outro_orbit_back": {
      const ang = lerp(0.24, -0.18, easeInOutCubic(p));
      const r = lerp(10.4, 11.8, p);
      x = Math.sin(ang) * r;
      z = Math.cos(ang) * r;
      y = lerp(0.1, 0.45, p);
      fov = 45;
      break;
    }
    case "outro_final_snap": {
      const snap = smoothstep(TIMELINE.measured_final_click - 0.12, TIMELINE.measured_final_click, timeSec);
      z = lerp(11.8, 12.6, easeOutCubic(p)) - snap * 0.45;
      x = lerp(-0.8, 0, smoothstep(0, 0.55, p));
      y = lerp(0.45, 0.0, smoothstep(0, 0.55, p));
      fov = lerp(45, 42, p);
      break;
    }
  }

  const persp = camera as THREE.PerspectiveCamera;
  persp.fov = fov;
  persp.position.set(x, y, z);
  persp.lookAt(lx, ly, lz);
  persp.rotateZ(roll);
  persp.updateProjectionMatrix();
  return null;
};

/** Form 1: Glass Cage + Rigid Clicking Metronome Pendulum (0.00-6.09s) */
const CagePendulumMotif: React.FC<{ timeSec: number }> = ({ timeSec }) => {
  const intro = getIntroClickState(timeSec);
  const ang = intro.pendulumAngle;
  const flash = intro.clickPulse;

  // Frame bars forming a sleek 3D glass prism metronome enclosure
  const cageAlpha = timeSec > 5.7 ? clamp(1 - (timeSec - 5.7) / 0.35) : 1;

  return (
    <group position={[0, -0.1, 0]}>
      {/* Outer 3D rectangular prism cage frame */}
      {[
        [-3.4, 0, 1.4, 0.08, 7.6, 0.08],
        [3.4, 0, 1.4, 0.08, 7.6, 0.08],
        [0, 3.8, 1.4, 6.88, 0.08, 0.08],
        [0, -3.8, 1.4, 6.88, 0.08, 0.08],
        [-3.4, 0, -1.6, 0.06, 7.6, 0.06],
        [3.4, 0, -1.6, 0.06, 7.6, 0.06],
      ].map(([px, py, pz, sx, sy, sz], i) => (
        <mesh key={i} position={[px, py, pz]}>
          <boxGeometry args={[sx, sy, sz]} />
          <meshBasicMaterial color={COLORS.white} transparent opacity={0.55 * cageAlpha} />
        </mesh>
      ))}

      {/* Calibration arc ticks behind pendulum */}
      {Array.from({ length: 13 }).map((_, i) => {
        const a = ((i - 6) / 6) * 0.85;
        const r = 4.6;
        const isMajor = i % 3 === 0;
        return (
          <mesh
            key={i}
            position={[Math.sin(a) * r, -2.6 + Math.cos(a) * r, -0.8]}
            rotation={[0, 0, -a]}
          >
            <boxGeometry args={[isMajor ? 0.09 : 0.04, isMajor ? 0.55 : 0.28, 0.05]} />
            <meshBasicMaterial color={isMajor ? COLORS.red : COLORS.white} />
          </mesh>
        );
      })}

      {/* Center vertical reference hairline */}
      <mesh position={[0, 0.4, -0.9]}>
        <boxGeometry args={[0.025, 7.8, 0.02]} />
        <meshBasicMaterial color={COLORS.white} transparent opacity={0.28} />
      </mesh>

      {/* THE RED METRONOME PENDULUM ROD & WEIGHT pivoting from bottom */}
      <group position={[0, -3.5, 1.9]} rotation={[0, 0, -ang]}>
        {/* Main red rod */}
        <mesh position={[0, 4.1, 0]}>
          <boxGeometry args={[0.11 + flash * 0.05, 8.2, 0.11]} />
          <meshBasicMaterial color={COLORS.red} />
        </mesh>
        {/* Sliding metronome trapezoid weight */}
        <mesh position={[0, 4.9, 0.05]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.52, 0.95, 4]} />
          <meshBasicMaterial color={COLORS.red} />
        </mesh>
        {/* Crisp white core highlight on weight */}
        <mesh position={[0, 4.9, 0.12]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.22, 0.42, 4]} />
          <meshBasicMaterial color={COLORS.white} />
        </mesh>
        {/* Pivot base hub */}
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.38, 0.38, 0.25, 24]} />
          <meshBasicMaterial color={COLORS.white} />
        </mesh>
      </group>
    </group>
  );
};

/** Form 2: Elevated Midnight Platform, Infinite Overhead Catenary Gates & Red Laser Rulers (6.09-24.09s) */
const RailRulersMotif: React.FC<{ timeSec: number; cut: CutDef }> = ({ timeSec, cut }) => {
  const beat = getBeatInfo(timeSec);
  const speed = cut.section === "intro_band" ? 18 : 11;
  const zOffset = (timeSec * speed) % 8;

  // Background pendulum angle ticking lazily or on beat
  const secondAngle =
    cut.id === "C09"
      ? // Delayed lagging second hand for "遅れた秒針 胸に刺さる"
        -(Math.floor(beat.rawBeat) * 0.22 + easeOutExpo(beat.beatFrac) * 0.22)
      : Math.sin(beat.rawBeat * Math.PI * 0.5) * 0.42;

  return (
    <group>
      {/* Elevated platform floor slab */}
      <mesh position={[0, -3.15, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[18, 60]} />
        <meshBasicMaterial color={COLORS.ink} />
      </mesh>
      {/* Crisp white platform edge safety rails */}
      <mesh position={[-4.8, -3.12, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.18, 60]} />
        <meshBasicMaterial color={COLORS.white} />
      </mesh>
      <mesh position={[4.8, -3.12, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.18, 60]} />
        <meshBasicMaterial color={COLORS.white} />
      </mesh>
      {/* Center red tracking guideline */}
      <mesh position={[0, -3.11, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.1 + beat.pulse * 0.08, 60]} />
        <meshBasicMaterial color={COLORS.red} />
      </mesh>

      {/* Infinite repeating overhead catenary gates + floor red ruler ticks */}
      {Array.from({ length: 12 }).map((_, i) => {
        const z = 8 - i * 4.5 + (zOffset % 4.5);
        const highlight = i % 2 === 0;
        return (
          <group key={i} position={[0, 0, z]}>
            {/* Left & right vertical pillars */}
            <mesh position={[-5.4, 0.8, 0]}>
              <boxGeometry args={[0.18, 8.0, 0.18]} />
              <meshBasicMaterial color={COLORS.white} transparent opacity={0.45} />
            </mesh>
            <mesh position={[5.4, 0.8, 0]}>
              <boxGeometry args={[0.18, 8.0, 0.18]} />
              <meshBasicMaterial color={COLORS.white} transparent opacity={0.45} />
            </mesh>
            {/* Overhead beam */}
            <mesh position={[0, 4.7, 0]}>
              <boxGeometry args={[11.0, 0.14, 0.18]} />
              <meshBasicMaterial color={highlight ? COLORS.red : COLORS.white} transparent opacity={0.7} />
            </mesh>
            {/* Floor red laser calibration ruler slicing across platform */}
            <mesh position={[0, -3.09, 0]}>
              <boxGeometry args={[12.0, 0.05, highlight ? 0.14 : 0.06]} />
              <meshBasicMaterial color={COLORS.red} transparent opacity={highlight ? 0.9 : 0.45} />
            </mesh>
          </group>
        );
      })}

      {/* Giant floating red calibration ring + second hand behind character */}
      <group position={[0, 0.6, -9.5]}>
        <mesh rotation={[0, 0, timeSec * 0.25]}>
          <torusGeometry args={[5.2, 0.055, 8, 64]} />
          <meshBasicMaterial color={COLORS.white} transparent opacity={0.45} />
        </mesh>
        <group rotation={[0, 0, secondAngle]}>
          <mesh position={[0, 2.8, 0.1]}>
            <boxGeometry args={[0.14 + beat.pulse * 0.06, 6.2, 0.1]} />
            <meshBasicMaterial color={COLORS.red} />
          </mesh>
        </group>
      </group>

      {/* Extra razor-sharp horizontal red ruler blades in C08 ("赤い目盛りが 足元を切る") */}
      {cut.id === "C08" &&
        [-2.2, -1.1, 0.0, 1.2, 2.3].map((yy, idx) => (
          <mesh
            key={idx}
            position={[Math.sin(timeSec * 4 + idx) * 1.4, yy, 2.5 - idx * 0.4]}
            rotation={[0, 0, -0.09]}
          >
            <boxGeometry args={[18, idx === 0 ? 0.12 : 0.045, 0.04]} />
            <meshBasicMaterial color={COLORS.red} />
          </mesh>
        ))}
    </group>
  );
};

/** Form 3: 3 Spinning Tilted Clock Rings + Cracking Glass + Grabbing Red Needle (24.09-36.09s) */
const CrackingRingsMotif: React.FC<{ timeSec: number; cut: CutDef }> = ({ timeSec, cut }) => {
  const beat = getBeatInfo(timeSec);
  const preProgress = clamp((timeSec - 24.09) / 12.0);
  const speedBoost = 1 + preProgress * 3.8;

  // Approaching giant needle for C12 ("今ここで 針を掴んで")
  const grabP = cut.id === "C12" ? clamp((timeSec - 29.85) / 2.95) : cut.id === "C13" ? 1 : 0;

  return (
    <group>
      {/* 3 giant concentric 3D clock rings spinning in opposing planes */}
      {[
        { r: 5.0, rx: 0.35 + preProgress * 0.5, ry: timeSec * 0.7 * speedBoost, rz: 0.2, col: COLORS.white, ticks: 24 },
        { r: 6.8, rx: -0.45, ry: -timeSec * 0.55 * speedBoost, rz: -0.35, col: COLORS.red, ticks: 36 },
        { r: 8.6, rx: 0.2, ry: timeSec * 0.35 * speedBoost, rz: 0.5, col: COLORS.white, ticks: 16 },
      ].map((ring, ri) => (
        <group key={ri} position={[0, 0.2, -6.5 - ri * 1.8]} rotation={[ring.rx, ring.ry, ring.rz]}>
          <mesh>
            <torusGeometry args={[ring.r, 0.09 + beat.pulse * 0.04, 10, 72]} />
            <meshBasicMaterial color={ring.col} />
          </mesh>
          {Array.from({ length: ring.ticks }).map((_, ti) => {
            const a = (ti / ring.ticks) * Math.PI * 2;
            return (
              <mesh
                key={ti}
                position={[Math.cos(a) * ring.r, Math.sin(a) * ring.r, 0]}
                rotation={[0, 0, a]}
              >
                <boxGeometry args={[ti % 4 === 0 ? 0.65 : 0.28, 0.07, 0.08]} />
                <meshBasicMaterial color={ti % 4 === 0 ? COLORS.red : COLORS.white} />
              </mesh>
            );
          })}
        </group>
      ))}

      {/* Foreground cracking red/white glass fracture lines (C11-C13) */}
      {(cut.id === "C11" || cut.id === "C12" || cut.id === "C13") && (
        <group position={[0, 0, 3.2]}>
          {[
            [-2.4, 1.6, 0.42, 6.2],
            [1.9, -1.2, -0.55, 5.8],
            [-0.4, -2.0, 0.18, 7.0],
            [2.6, 1.9, -0.28, 5.2],
            [0.2, 0.4, 0.85, 8.4],
          ].map(([cx, cy, rz, len], i) => {
            const reveal = smoothstep(27.2 + i * 0.45, 27.6 + i * 0.45, timeSec);
            return (
              <mesh key={i} position={[cx, cy, 0]} rotation={[0, 0, rz]} scale={[reveal, 1, 1]}>
                <boxGeometry args={[len, i === 4 ? 0.075 : 0.04, 0.02]} />
                <meshBasicMaterial color={i % 2 === 0 ? COLORS.red : COLORS.white} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Giant crimson metronome needle framing cleanly to the right for Minato to GRAB in C12 & C13 */}
      <group
        position={[lerp(3.5, 2.35, grabP), -3.2, cut.id === "C12" || cut.id === "C13" ? -0.4 : -2.2]}
        rotation={[
          0,
          0,
          cut.id === "C12" && timeSec >= 31.25
            ? // Caught & held tight with vibration!
              0.18 + Math.sin(timeSec * 55) * 0.025
            : cut.id === "C13"
              ? // Swung dramatically wide!
                lerp(0.18, -1.25, easeInOutCubic(clamp((timeSec - 32.8) / 2.8)))
              : -0.22 + Math.sin(beat.rawBeat * Math.PI) * 0.36,
        ]}
      >
        <mesh position={[0, 4.4, 0]}>
          <boxGeometry args={[0.16 + beat.pulse * 0.07, 9.2, 0.16]} />
          <meshBasicMaterial color={COLORS.red} />
        </mesh>
        <mesh position={[0, 5.8, 0.08]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.48, 0.9, 4]} />
          <meshBasicMaterial color={COLORS.white} />
        </mesh>
      </group>
    </group>
  );
};

/** Form 4: Exploding Shattered Triangular Shards + Sweeping Baton Light Arcs + Speed Tunnel (36.09-62.90s) */
const ShatteredArcMotif: React.FC<{ timeSec: number; cut: CutDef; shards: ShardDatum[] }> = ({
  timeSec,
  cut,
  shards,
}) => {
  const beat = getBeatInfo(timeSec);
  const chorusT = Math.max(0, timeSec - 36.09);
  const isWhiteBg = cut.palette === "chorus_white";
  const zSpeed = (chorusT * 26) % 7;

  return (
    <group>
      {/* 1. High-speed 3D octagonal/rectangular speed gates rushing past camera */}
      {Array.from({ length: 10 }).map((_, i) => {
        const z = 10 - i * 5.2 + (zSpeed % 5.2);
        const rotZ = i * 0.14 + chorusT * 0.35;
        const gateCol = isWhiteBg
          ? i % 2 === 0
            ? COLORS.red
            : COLORS.ink
          : i % 2 === 0
            ? COLORS.white
            : COLORS.ink;
        return (
          <group key={i} position={[0, 0, z]} rotation={[0, 0, rotZ]}>
            <mesh>
              <torusGeometry args={[6.8 + (i % 3) * 0.9, 0.075, 4, 4]} />
              <meshBasicMaterial color={gateCol} transparent opacity={0.65} />
            </mesh>
          </group>
        );
      })}

      {/* 2. GIANT SWEEPING CONDUCTOR BATON ARCS / WINGS OF LIGHT (Transformed Metronome Needle!) */}
      {[0, 1, 2].map((ri) => {
        const radius = 4.2 + ri * 1.65 + beat.pulse * 0.35;
        const spin = chorusT * (1.8 + ri * 0.65) * (ri % 2 === 0 ? 1 : -1);
        const arcColor = isWhiteBg
          ? ri === 1
            ? COLORS.ink
            : COLORS.red
          : ri === 1
            ? COLORS.ink
            : COLORS.white;
        return (
          <group
            key={ri}
            position={[0, 0.1, -5.6 - ri * 1.8]}
            rotation={[0.32 + ri * 0.22, chorusT * 0.45 * (ri % 2 === 0 ? 1 : -1), spin]}
          >
            {/* Sweeping 140-degree graphic ribbon arc framing behind character */}
            <mesh>
              <torusGeometry args={[radius, 0.2 - ri * 0.03 + beat.pulse * 0.06, 6, 48, Math.PI * 0.85]} />
              <meshBasicMaterial color={arcColor} />
            </mesh>
            {/* Accent tip needle riding the arc */}
            <mesh position={[radius, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <coneGeometry args={[0.28, 0.95, 3]} />
              <meshBasicMaterial color={isWhiteBg ? COLORS.ink : COLORS.white} />
            </mesh>
          </group>
        );
      })}

      {/* 3. 72 Deterministic Shattered Glass Triangular Shards exploding & swirling in 3D */}
      {shards.map((sh, i) => {
        // Burst outward sharply on chorus start, then keep streaming past in Z loop
        const burst = easeOutExpo(clamp(chorusT / 1.4));
        const loopZ = ((sh.baseZ + chorusT * 14 + i * 0.7) % 28) - 26;
        const px = sh.baseX * (0.55 + burst * 1.15) + sh.dirX * Math.sin(chorusT * 1.2 + i) * 1.6;
        const py = sh.baseY * (0.55 + burst * 1.15) + sh.dirY * Math.cos(chorusT * 1.1 + i) * 1.3;
        const col = isWhiteBg
          ? sh.colorPick === 0
            ? COLORS.red
            : COLORS.ink
          : sh.colorPick === 0
            ? COLORS.white
            : COLORS.ink;
        return (
          <mesh
            key={i}
            position={[px, py, loopZ]}
            rotation={[
              sh.rotX + chorusT * sh.rotSpeedX,
              sh.rotY + chorusT * sh.rotSpeedY,
              sh.rotZ + chorusT * 1.3,
            ]}
            scale={sh.scale * (1 + beat.pulse * 0.25)}
          >
            <tetrahedronGeometry args={[0.45, 0]} />
            <meshBasicMaterial color={col} />
          </mesh>
        );
      })}
    </group>
  );
};

/** Form 5: Luminous Dawn Horizon Arc rising into ONE solitary vertical Red Metronome Needle (62.90-74.80s) */
const DawnHorizonNeedleMotif: React.FC<{ timeSec: number }> = ({ timeSec }) => {
  const outroT = clamp((timeSec - 62.9) / 11.9);
  const finalClick = TIMELINE.measured_final_click; // 74.308s
  const snapProgress = smoothstep(finalClick - 0.14, finalClick, timeSec);
  const clickRipple = timeSec >= finalClick ? Math.exp(-(timeSec - finalClick) * 5.0) : 0;

  // Sweeping red horizon arc fades cleanly into the single rising vertical needle
  const arcFade = 1 - smoothstep(0.45, 0.75, outroT);
  const needleRise = easeInOutCubic(smoothstep(0.32, 0.88, outroT));
  // Needle gently tilts slightly until finalClick, then snaps dead vertical (0 rad)
  const needleAngle = lerp(0.14 * (1 - needleRise) + 0.04 * (1 - snapProgress), 0, snapProgress);

  return (
    <group>
      {/* Calm expansive sweeping red horizon arc */}
      {arcFade > 0.01 && (
        <group position={[0, -2.0, -4.5]} rotation={[0.25, 0, lerp(-0.25, 0.12, outroT)]}>
          <mesh>
            <torusGeometry args={[7.2, 0.11, 8, 96, Math.PI * 0.9]} />
            <meshBasicMaterial color={COLORS.red} transparent opacity={arcFade} />
          </mesh>
        </group>
      )}

      {/* Minimalist calibration ticks reappearing delicately in the white sky */}
      {Array.from({ length: 9 }).map((_, i) => {
        const a = ((i - 4) / 4) * 0.6;
        const r = 4.6;
        const op = smoothstep(0.48, 0.72, outroT) * 0.55;
        return (
          <mesh
            key={i}
            position={[Math.sin(a) * r, -2.6 + Math.cos(a) * r, -2.0]}
            rotation={[0, 0, -a]}
          >
            <boxGeometry args={[i === 4 ? 0.08 : 0.04, i === 4 ? 0.55 : 0.25, 0.04]} />
            <meshBasicMaterial color={i === 4 ? COLORS.red : COLORS.ink} transparent opacity={op} />
          </mesh>
        );
      })}

      {/* THE SOLITARY VERTICAL RED NEEDLE — echoes Cut 1, ready to replay! */}
      <group
        position={[0, lerp(-5.5, -3.3, needleRise), 1.0]}
        rotation={[0, 0, needleAngle]}
      >
        <mesh position={[0, 3.8, 0]}>
          <boxGeometry args={[0.10 + clickRipple * 0.06, 7.6, 0.1]} />
          <meshBasicMaterial color={COLORS.red} />
        </mesh>
        <mesh position={[0, 4.7, 0.06]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.42, 0.78, 4]} />
          <meshBasicMaterial color={COLORS.red} />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.2, 24]} />
          <meshBasicMaterial color={COLORS.ink} />
        </mesh>
      </group>

      {/* Concentric ripple ring expanding on the exact final click 74.308s! */}
      {timeSec >= finalClick - 0.02 && (
        <mesh position={[0, 1.4, 0.6]} scale={1 + (timeSec - finalClick) * 14}>
          <ringGeometry args={[0.45, 0.52, 48]} />
          <meshBasicMaterial color={COLORS.red} transparent opacity={clickRipple} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};

/** 3D-placed character plane with real code-driven eye/mouth/arm sprite swaps & beat physics */
const CharacterLayer3D: React.FC<{
  timeSec: number;
  cut: CutDef;
  textures: LoadedTextures;
}> = ({ timeSec, cut, textures }) => {
  const beat = getBeatInfo(timeSec);
  const intro = getIntroClickState(timeSec);
  const activeLine = getActiveLine(timeSec);
  const cutDur = Math.max(0.001, cut.end - cut.start);
  const p = clamp((timeSec - cut.start) / cutDur);

  // Determine exact sprite key (eye, mouth, and arm deltas driven by timeline!)
  const isSingingMouthOpen =
    activeLine !== null && Math.floor((timeSec - activeLine.start) / 0.19) % 2 === 0;
  // Natural periodic eye blink (~0.14s every 3.4s when not singing intensely)
  const isBlinking = !activeLine && (timeSec % 3.4) > 3.24;

  let spriteKey: SpriteKey = "stand_base";
  let posX = 0;
  let posY = -0.35;
  let posZ = 0;
  let height = 7.4;
  let rotZ = 0;
  let opacity = 1;
  let tint = "#FFFFFF";
  let showGhost = false;

  switch (cut.char) {
    case "intro_silhouette": {
      spriteKey = "closeup_closed";
      height = 6.2;
      posY = -0.15;
      posZ = -1.2;
      // Appears dimly on click flashes in dark silhouette vibe
      opacity = 0.22 + intro.clickPulse * 0.55;
      tint = intro.clickCount >= 3 ? "#F4F5F0" : "#8FA0D8";
      break;
    }
    case "intro_eye_flash": {
      const eyesSnapped = timeSec >= 4.58;
      spriteKey = eyesSnapped ? "closeup_open" : "closeup_closed";
      height = eyesSnapped ? 6.8 + beat.pulse * 0.25 : 6.3;
      posY = -0.1;
      posZ = -0.6;
      opacity = 0.85 + beat.pulse * 0.15;
      rotZ = eyesSnapped ? (beat.beatIndex % 2 === 0 ? 0.02 : -0.02) * beat.pulse : 0;
      break;
    }
    case "stand_center": {
      spriteKey = isBlinking ? "stand_blink" : "stand_base";
      height = 7.4;
      posX = 0;
      posY = -0.3 + Math.sin(timeSec * 2.2) * 0.06 + beat.pulse * 0.08;
      rotZ = Math.sin(timeSec * 1.5) * 0.015;
      break;
    }
    case "stand_right": {
      spriteKey = isSingingMouthOpen ? "stand_sing" : isBlinking ? "stand_blink" : "stand_base";
      height = 7.6;
      posX = lerp(2.1, 2.5, p);
      posY = -0.35 + beat.pulse * 0.09;
      rotZ = Math.sin(timeSec * 1.8) * 0.018;
      break;
    }
    case "stand_left": {
      spriteKey = isSingingMouthOpen ? "stand_sing" : isBlinking ? "stand_blink" : "stand_base";
      height = 7.8;
      posX = lerp(-2.2, -1.8, p);
      posY = -0.3 + beat.pulse * 0.09;
      rotZ = -Math.sin(timeSec * 1.8) * 0.018;
      break;
    }
    case "stand_low_focus": {
      spriteKey = isSingingMouthOpen ? "stand_sing" : "stand_base";
      height = 8.4;
      posX = lerp(-0.5, 0.7, p);
      posY = -0.7 + beat.pulse * 0.1;
      rotZ = -0.03;
      break;
    }
    case "closeup_snap": {
      const snapped = timeSec >= 22.65;
      spriteKey = snapped ? "closeup_open" : "closeup_closed";
      height = snapped ? 6.9 + beat.pulse * 0.25 : 6.4;
      posX = -1.2;
      posY = 0.1;
      rotZ = snapped ? -0.025 : 0.01;
      break;
    }
    case "reach_ready": {
      spriteKey = isSingingMouthOpen ? "reach_grab" : "reach_down";
      // Keep calm reach_down in C10-C11, only subtle tension mouth/arm twitch on C11 peak
      spriteKey = cut.id === "C11" && timeSec > 28.8 && isSingingMouthOpen ? "reach_grab" : "reach_down";
      height = 7.9;
      posX = cut.id === "C10" ? 0.5 : -0.6;
      posY = -0.45 + beat.pulse * 0.12;
      rotZ = Math.sin(timeSec * 2.5) * 0.025;
      break;
    }
    case "reach_to_grab": {
      // Arm shoots upward to GRAB the red needle right at 31.30s ("針を掴んで")!
      const grabbed = timeSec >= 31.25;
      spriteKey = grabbed ? "reach_grab" : "reach_down";
      height = grabbed ? 8.3 + beat.pulse * 0.22 : 7.8;
      posX = grabbed ? -0.4 : -0.8;
      posY = grabbed ? -0.3 : -0.55;
      rotZ = grabbed ? -0.03 : 0.02;
      showGhost = grabbed;
      break;
    }
    case "grab_to_closeup": {
      // Transition from reach_grab to blazing closeup_open right on "振り抜くよ" (34.4s)
      const isClose = timeSec >= 34.35;
      spriteKey = isClose ? "closeup_open" : "reach_grab";
      height = isClose ? lerp(6.8, 8.6, clamp((timeSec - 34.35) / 1.4)) : 8.2;
      posX = isClose ? 0 : -0.3;
      posY = isClose ? 0.1 : -0.35;
      showGhost = true;
      break;
    }
    case "chorus_slash_hero": {
      spriteKey = beat.beatInBar === 3 ? "chorus_run2" : "chorus_slash";
      height = 7.8 + beat.pulse * 0.35;
      posX = cut.id === "C14" ? lerp(1.9, 1.3, p) : lerp(-1.4, -0.7, p);
      posY = -0.2 + beat.pulse * 0.22;
      rotZ = (beat.beatIndex % 2 === 0 ? 1 : -1) * 0.03 * beat.pulse;
      showGhost = true;
      break;
    }
    case "chorus_run_right": {
      spriteKey = beat.beatIndex % 2 === 0 ? "chorus_run1" : "chorus_run2";
      height = 6.9 + beat.pulse * 0.32;
      posX = lerp(-1.6, 1.4, easeOutCubic(p));
      posY = -0.1 + Math.abs(Math.sin(beat.rawBeat * Math.PI)) * 0.45;
      rotZ = -0.05 + beat.pulse * 0.04;
      showGhost = true;
      break;
    }
    case "chorus_run_jump": {
      spriteKey = beat.beatIndex % 2 === 0 ? "chorus_run2" : "chorus_run1";
      height = 7.2 + beat.pulse * 0.3;
      posX = lerp(-0.6, 0.8, p);
      posY = lerp(-0.8, 0.85, Math.sin(p * Math.PI)) + beat.pulse * 0.2;
      rotZ = lerp(-0.08, 0.08, p);
      showGhost = true;
      break;
    }
    case "chorus_flash_tri": {
      // 3-stage graphic match-cut during the 3s instrumental peak!
      if (p < 0.33) {
        spriteKey = "closeup_open";
        height = 7.5 + beat.pulse * 0.4;
        posX = 0;
        posY = 0.05;
      } else if (p < 0.66) {
        spriteKey = "chorus_slash";
        height = 8.1 + beat.pulse * 0.35;
        posX = 0.4;
        posY = -0.15;
      } else {
        spriteKey = "chorus_run2";
        height = 7.4 + beat.pulse * 0.35;
        posX = lerp(-0.8, 0.9, (p - 0.66) / 0.34);
        posY = 0.1;
      }
      showGhost = true;
      break;
    }
    case "chorus_run_left_sweep": {
      spriteKey = beat.beatIndex % 2 === 0 ? "chorus_run2" : "chorus_run1";
      height = 7.3 + beat.pulse * 0.3;
      posX = lerp(-2.4, 2.2, p);
      posY = 0.15 + Math.sin(p * Math.PI * 2) * 0.35;
      rotZ = -0.07;
      showGhost = true;
      break;
    }
    case "chorus_grab_to_slash": {
      // Switches arm action right on "鳴らし直せ" (55.20s)!
      const slashed = timeSec >= 55.15;
      spriteKey = slashed ? "chorus_slash" : "reach_grab";
      height = slashed ? 8.3 + beat.pulse * 0.35 : 7.8;
      posX = slashed ? 0.6 : -0.6;
      posY = slashed ? -0.15 : -0.45;
      showGhost = true;
      break;
    }
    case "chorus_climax_hero": {
      spriteKey = beat.beatInBar === 2 ? "closeup_open" : "chorus_slash";
      height = 8.4 + beat.pulse * 0.38;
      posX = 0.3;
      posY = -0.2 + beat.pulse * 0.2;
      showGhost = true;
      break;
    }
    case "chorus_exit_run": {
      spriteKey = beat.beatIndex % 2 === 0 ? "chorus_run1" : "chorus_run2";
      height = lerp(7.4, 4.8, easeInOutCubic(p));
      posX = lerp(-0.5, 2.2, p);
      posY = lerp(0.0, 1.4, p);
      opacity = 1 - smoothstep(0.65, 1.0, p);
      showGhost = true;
      break;
    }
    case "outro_turn": {
      spriteKey = timeSec >= 64.1 ? "outro_smile" : "outro_back";
      height = 7.6;
      posX = lerp(1.6, 1.2, easeOutCubic(p));
      posY = -0.4 + Math.sin(timeSec * 1.4) * 0.06;
      rotZ = Math.sin(timeSec * 1.1) * 0.012;
      break;
    }
    case "outro_fade_out": {
      spriteKey = "outro_smile";
      height = lerp(7.6, 6.4, p);
      posX = lerp(1.2, 2.8, easeInOutCubic(p));
      posY = -0.4;
      opacity = 1 - smoothstep(0.18, 0.52, p);
      break;
    }
  }

  if (opacity <= 0.01) return null;

  const entry = textures.sprites[spriteKey];
  const width = height * entry.aspect;
  const ghostColor = cut.palette === "chorus_red" ? COLORS.ink : COLORS.red;

  return (
    <group position={[posX, posY, posZ]} rotation={[0, 0, rotZ]}>
      {/* Beat-reactive graphic echo silhouette behind character during peak energy cuts */}
      {showGhost && (
        <mesh position={[-0.22 - beat.pulse * 0.25, -0.06, -0.45]}>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial
            map={entry.tex}
            color={ghostColor}
            transparent
            opacity={0.42 * opacity}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Primary character plane fused into the 3D stage */}
      <mesh renderOrder={5}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          map={entry.tex}
          color={tint}
          transparent
          opacity={opacity}
          alphaTest={0.04}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

/** Far-horizon illustrated 3D backdrop plate for genuine parallax depth */
const HorizonBackdrop3D: React.FC<{
  timeSec: number;
  cut: CutDef;
  textures: LoadedTextures;
}> = ({ timeSec, cut, textures }) => {
  const isMidnight = cut.palette === "dark" || cut.palette === "pre";
  const isDawn = cut.palette === "outro_white" || cut.palette === "chorus_white";
  if (!isMidnight && !isDawn) return null;

  const tex = isMidnight ? textures.bgs.midnight : textures.bgs.dawn;
  const opacity =
    cut.id === "C01" || cut.id === "C02"
      ? 0.22
      : cut.palette === "outro_white"
        ? lerp(0.85, 0.28, smoothstep(68.5, 73.5, timeSec))
        : cut.palette === "chorus_white"
          ? 0.65
          : 0.58;

  return (
    <mesh position={[0, 0.4, -36]}>
      <planeGeometry args={[116, 65.25]} />
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={opacity}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};

export const Stage3D: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeSec = frame / fps;
  const cut = getCutAtTime(timeSec);
  const textures = usePreloadedTextures();

  // Deterministic seeded shards (identical every render! Keep center corridor clear for face)
  const shards = useMemo<ShardDatum[]>(() => {
    const rng = mulberry32(20261128);
    return Array.from({ length: 72 }).map(() => {
      const angle = rng() * Math.PI * 2;
      const rad = 3.8 + rng() * 7.8;
      return {
        baseX: Math.cos(angle) * rad,
        baseY: Math.sin(angle) * (rad * 0.65),
        baseZ: -22 + rng() * 24,
        dirX: (rng() - 0.5) * 2.2,
        dirY: (rng() - 0.5) * 1.8,
        dirZ: 1 + rng() * 2,
        rotX: rng() * Math.PI * 2,
        rotY: rng() * Math.PI * 2,
        rotZ: rng() * Math.PI * 2,
        rotSpeedX: (rng() - 0.5) * 3.8,
        rotSpeedY: (rng() - 0.5) * 3.8,
        scale: 0.45 + rng() * 1.15,
        colorPick: rng() > 0.45 ? 0 : 1,
      };
    });
  }, []);

  const bgColor =
    cut.palette === "chorus_red"
      ? COLORS.red
      : cut.palette === "chorus_white" || cut.palette === "outro_white"
        ? COLORS.white
        : COLORS.ink;

  return (
    <div style={{ position: "absolute", inset: 0, backgroundColor: bgColor }}>
      <ThreeCanvas
        width={width}
        height={height}
        camera={{ fov: 46, near: 0.1, far: 120, position: [0, 0.2, 11.5] }}
        gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
      >
        <color attach="background" args={[bgColor]} />
        <CameraRig timeSec={timeSec} cut={cut} />

        {textures && <HorizonBackdrop3D timeSec={timeSec} cut={cut} textures={textures} />}

        {cut.motif === "cage_pendulum" && <CagePendulumMotif timeSec={timeSec} />}
        {cut.motif === "rail_rulers" && <RailRulersMotif timeSec={timeSec} cut={cut} />}
        {cut.motif === "cracking_rings" && <CrackingRingsMotif timeSec={timeSec} cut={cut} />}
        {cut.motif === "shattered_arc" && (
          <ShatteredArcMotif timeSec={timeSec} cut={cut} shards={shards} />
        )}
        {cut.motif === "dawn_horizon_needle" && <DawnHorizonNeedleMotif timeSec={timeSec} />}

        {textures && <CharacterLayer3D timeSec={timeSec} cut={cut} textures={textures} />}
      </ThreeCanvas>
    </div>
  );
};
