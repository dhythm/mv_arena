import React, { useEffect, useMemo, useRef, useState } from "react";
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
  colorPick: number;
}

/**
 * Custom GLSL Vertex Shader for organic 2D-in-3D anime animation:
 * - Real 3D wind ripples across trench coat hem & outer hair strands
 * - Face-shield mask keeps eyes/nose/mouth 100% undistorted
 * - Foot-anchored breathing & beat/snap squash-and-stretch
 * - Subtle 3D cylindrical relief so camera orbits show depth
 */
const ANIME_CHAR_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uWindAmp;
  uniform float uWindFreq;
  uniform float uBreath;
  uniform float uSquash;
  uniform float uCurveDepth;
  uniform float uIsCloseup;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // 1. Foot-anchored elastic squash-and-stretch + organic chest breathing
    float yFromBottom = uv.y;
    float breathWave = sin(uTime * 3.1) * uBreath * smoothstep(0.35, 0.78, uv.y) * (1.0 - smoothstep(0.82, 0.96, uv.y));
    float stretchY = 1.0 + uSquash * 0.085 + breathWave;
    float squashX = 1.0 - uSquash * 0.055 + breathWave * 0.35;

    // Anchor Y scaling around bottom edge so feet stay grounded + gentle upper-body sway
    float bottomY = -0.5;
    pos.y = bottomY + (pos.y - bottomY) * stretchY;
    pos.x *= squashX;
    float upperSway = sin(uTime * 2.6) * 0.016 * smoothstep(0.10, 0.85, uv.y) * (1.0 - uIsCloseup * 0.65);
    pos.x += upperSway;

    // 2. Protect face region so facial expression stays razor-sharp
    vec2 faceCenter = uIsCloseup > 0.5 ? vec2(0.5, 0.56) : vec2(0.5, 0.78);
    vec2 faceRad = uIsCloseup > 0.5 ? vec2(0.22, 0.24) : vec2(0.16, 0.14);
    float faceDist = length((uv - faceCenter) / faceRad);
    float faceFree = smoothstep(0.75, 1.35, faceDist);

    // 3. Organic 3D cloth billow on coat hem & outer hair tips
    float lowerCoat = (1.0 - smoothstep(0.18, 0.62, uv.y)) * (1.0 - uIsCloseup * 0.7);
    float outerEdge = smoothstep(0.12, 0.44, abs(uv.x - 0.5));
    float flutterWeight = clamp(lowerCoat * 0.95 + outerEdge * 0.55, 0.0, 1.0) * faceFree;

    float phase = uTime * uWindFreq - uv.x * 5.2 + uv.y * 4.4;
    float wave1 = sin(phase);
    float wave2 = cos(phase * 1.63 + 1.1) * 0.45;
    float combined = wave1 + wave2;

    pos.x += combined * uWindAmp * 0.032 * flutterWeight;
    pos.y += cos(phase * 0.85) * uWindAmp * 0.012 * lowerCoat * faceFree;
    pos.z += combined * uWindAmp * 0.055 * flutterWeight;

    // 4. Subtle 3D cylindrical volume so orbiting camera feels real spatial presence
    float cx = clamp((uv.x - 0.5) * 2.0, -1.0, 1.0);
    pos.z += cos(cx * 1.5708) * uCurveDepth;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

/**
 * Custom GLSL Fragment Shader for cohesive 3D Backlight ("逆光") integration:
 * - Samples alpha neighbors to detect outer contour & paint dynamic backlight rim light
 * - Strictly honors our 3-color palette (#0B1026 / #F4F5F0 / #FF3333)
 * - Supports silhouette / afterimage tint mode for anime smear trails
 */
const ANIME_CHAR_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform vec3 uRimColor;
  uniform float uRimStrength;
  uniform float uOpacity;
  uniform float uGhostMode;
  uniform vec2 uRimDir;
  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.06) discard;

    // Ghost / anime afterimage smear pass
    if (uGhostMode > 0.5) {
      gl_FragColor = vec4(uTint, tex.a * uOpacity);
      #include <colorspace_fragment>
      return;
    }

    vec3 col = tex.rgb * uTint;

    // Directional backlight rim light via alpha edge detection (true "逆光" rim!)
    if (uRimStrength > 0.01) {
      vec2 stepUv = uRimDir * 0.0085;
      float aDir1 = texture2D(uMap, clamp(vUv + stepUv, 0.0, 1.0)).a;
      float aDir2 = texture2D(uMap, clamp(vUv + stepUv * 2.0, 0.0, 1.0)).a;
      float aUp   = texture2D(uMap, clamp(vUv + vec2(0.0, 0.010), 0.0, 1.0)).a;
      float edge = clamp((1.0 - min(aDir1, aDir2)) * 0.85 + (1.0 - aUp) * 0.35, 0.0, 1.0);
      // Sharpen rim to crisp cel-anime graphic edge
      float rimMask = smoothstep(0.28, 0.72, edge) * smoothstep(0.25, 0.95, tex.a);
      col = mix(col, uRimColor, rimMask * uRimStrength);
    }

    gl_FragColor = vec4(col, tex.a * uOpacity);
    #include <colorspace_fragment>
  }
`;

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

/** Subdivided shader-animated character plane (kills flat "cardboard cutout" feel) */
const AnimeCharacterMesh: React.FC<{
  tex: THREE.Texture;
  width: number;
  height: number;
  timeSec: number;
  windAmp: number;
  windFreq: number;
  breath: number;
  squash: number;
  curveDepth: number;
  isCloseup: boolean;
  tint: string;
  rimColor: string;
  rimStrength: number;
  rimDir: [number, number];
  opacity: number;
  ghostMode?: boolean;
  renderOrder?: number;
}> = ({
  tex,
  width,
  height,
  timeSec,
  windAmp,
  windFreq,
  breath,
  squash,
  curveDepth,
  isCloseup,
  tint,
  rimColor,
  rimStrength,
  rimDir,
  opacity,
  ghostMode = false,
  renderOrder = 5,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uMap: { value: tex },
      uTime: { value: timeSec },
      uWindAmp: { value: windAmp },
      uWindFreq: { value: windFreq },
      uBreath: { value: breath },
      uSquash: { value: squash },
      uCurveDepth: { value: curveDepth },
      uIsCloseup: { value: isCloseup ? 1 : 0 },
      uTint: { value: new THREE.Color(tint) },
      uRimColor: { value: new THREE.Color(rimColor) },
      uRimStrength: { value: rimStrength },
      uOpacity: { value: opacity },
      uGhostMode: { value: ghostMode ? 1 : 0 },
      uRimDir: { value: new THREE.Vector2(rimDir[0], rimDir[1]) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Deterministically update uniforms synchronously every frame
  if (matRef.current) {
    const u = matRef.current.uniforms;
    u.uMap.value = tex;
    u.uTime.value = timeSec;
    u.uWindAmp.value = windAmp;
    u.uWindFreq.value = windFreq;
    u.uBreath.value = breath;
    u.uSquash.value = squash;
    u.uCurveDepth.value = curveDepth;
    u.uIsCloseup.value = isCloseup ? 1 : 0;
    (u.uTint.value as THREE.Color).set(tint);
    (u.uRimColor.value as THREE.Color).set(rimColor);
    u.uRimStrength.value = rimStrength;
    u.uOpacity.value = opacity;
    u.uGhostMode.value = ghostMode ? 1 : 0;
    (u.uRimDir.value as THREE.Vector2).set(rimDir[0], rimDir[1]);
  }

  return (
    <mesh scale={[width, height, 1]} renderOrder={renderOrder}>
      <planeGeometry args={[1, 1, 28, 40]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={ANIME_CHAR_VERT}
        fragmentShader={ANIME_CHAR_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};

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
      z = lerp(11.8, 12.6, easeOutCubic(p)) - snap * 0.5;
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

/** Form 1: Glass Cage + Rigid Clicking Metronome Pendulum (0.00-6.28s) */
const CagePendulumMotif: React.FC<{ timeSec: number }> = ({ timeSec }) => {
  const intro = getIntroClickState(timeSec);
  const ang = intro.pendulumAngle;
  const flash = intro.clickPulse;
  const cageAlpha = timeSec > 5.9 ? clamp(1 - (timeSec - 5.9) / 0.35) : 1;

  return (
    <group position={[0, -0.1, 0]}>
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

      <mesh position={[0, 0.4, -0.9]}>
        <boxGeometry args={[0.025, 7.8, 0.02]} />
        <meshBasicMaterial color={COLORS.white} transparent opacity={0.28} />
      </mesh>

      <group position={[0, -3.5, 1.9]} rotation={[0, 0, -ang]}>
        <mesh position={[0, 4.1, 0]}>
          <boxGeometry args={[0.11 + flash * 0.05, 8.2, 0.11]} />
          <meshBasicMaterial color={COLORS.red} />
        </mesh>
        <mesh position={[0, 4.9, 0.05]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.52, 0.95, 4]} />
          <meshBasicMaterial color={COLORS.red} />
        </mesh>
        <mesh position={[0, 4.9, 0.12]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.22, 0.42, 4]} />
          <meshBasicMaterial color={COLORS.white} />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.38, 0.38, 0.25, 24]} />
          <meshBasicMaterial color={COLORS.white} />
        </mesh>
      </group>
    </group>
  );
};

/** Form 2: Elevated Midnight Platform, Infinite Overhead Catenary Gates & Red Laser Rulers (6.28-24.25s) */
const RailRulersMotif: React.FC<{ timeSec: number; cut: CutDef }> = ({ timeSec, cut }) => {
  const beat = getBeatInfo(timeSec);
  const speed = cut.section === "intro_band" ? 18 : 11;
  const zOffset = (timeSec * speed) % 8;

  const secondAngle =
    cut.id === "C09"
      ? -(Math.floor(beat.rawBeat) * 0.22 + easeOutExpo(beat.beatFrac) * 0.22)
      : Math.sin(beat.rawBeat * Math.PI * 0.5) * 0.42;

  return (
    <group>
      <mesh position={[0, -3.15, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[18, 60]} />
        <meshBasicMaterial color={COLORS.ink} />
      </mesh>
      <mesh position={[-4.8, -3.12, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.18, 60]} />
        <meshBasicMaterial color={COLORS.white} />
      </mesh>
      <mesh position={[4.8, -3.12, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.18, 60]} />
        <meshBasicMaterial color={COLORS.white} />
      </mesh>
      <mesh position={[0, -3.11, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.1 + beat.pulse * 0.08, 60]} />
        <meshBasicMaterial color={COLORS.red} />
      </mesh>

      {Array.from({ length: 12 }).map((_, i) => {
        const z = 8 - i * 4.5 + (zOffset % 4.5);
        const highlight = i % 2 === 0;
        return (
          <group key={i} position={[0, 0, z]}>
            <mesh position={[-5.4, 0.8, 0]}>
              <boxGeometry args={[0.18, 8.0, 0.18]} />
              <meshBasicMaterial color={COLORS.white} transparent opacity={0.45} />
            </mesh>
            <mesh position={[5.4, 0.8, 0]}>
              <boxGeometry args={[0.18, 8.0, 0.18]} />
              <meshBasicMaterial color={COLORS.white} transparent opacity={0.45} />
            </mesh>
            <mesh position={[0, 4.7, 0]}>
              <boxGeometry args={[11.0, 0.14, 0.18]} />
              <meshBasicMaterial color={highlight ? COLORS.red : COLORS.white} transparent opacity={0.7} />
            </mesh>
            <mesh position={[0, -3.09, 0]}>
              <boxGeometry args={[12.0, 0.05, highlight ? 0.14 : 0.06]} />
              <meshBasicMaterial color={COLORS.red} transparent opacity={highlight ? 0.9 : 0.45} />
            </mesh>
          </group>
        );
      })}

      {/* Backlight glow halo + giant floating second-hand ring behind character */}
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

/** Form 3: 3 Spinning Tilted Clock Rings + Cracking Glass + Grabbing Red Needle (24.25-35.65s) */
const CrackingRingsMotif: React.FC<{ timeSec: number; cut: CutDef }> = ({ timeSec, cut }) => {
  const beat = getBeatInfo(timeSec);
  const preProgress = clamp((timeSec - 24.25) / 11.4);
  const speedBoost = 1 + preProgress * 3.8;
  const grabP = cut.id === "C12" ? clamp((timeSec - 29.9) / 3.0) : cut.id === "C13" ? 1 : 0;

  return (
    <group>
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

      {(cut.id === "C11" || cut.id === "C12" || cut.id === "C13") && (
        <group position={[0, 0, 3.2]}>
          {[
            [-2.4, 1.6, 0.42, 6.2],
            [1.9, -1.2, -0.55, 5.8],
            [-0.4, -2.0, 0.18, 7.0],
            [2.6, 1.9, -0.28, 5.2],
            [0.2, 0.4, 0.85, 8.4],
          ].map(([cx, cy, rz, len], i) => {
            const reveal = smoothstep(27.3 + i * 0.45, 27.7 + i * 0.45, timeSec);
            return (
              <mesh key={i} position={[cx, cy, 0]} rotation={[0, 0, rz]} scale={[reveal, 1, 1]}>
                <boxGeometry args={[len, i === 4 ? 0.075 : 0.04, 0.02]} />
                <meshBasicMaterial color={i % 2 === 0 ? COLORS.red : COLORS.white} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Giant crimson needle framed right beside Minato's grabbing hand */}
      <group
        position={[lerp(3.5, 2.35, grabP), -3.2, cut.id === "C12" || cut.id === "C13" ? -0.4 : -2.2]}
        rotation={[
          0,
          0,
          cut.id === "C12" && timeSec >= 31.35
            ? 0.18 + Math.sin(timeSec * 55) * 0.025
            : cut.id === "C13"
              ? lerp(0.18, -1.25, easeInOutCubic(clamp((timeSec - 32.9) / 2.6)))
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

/** Form 4: Exploding Shattered Triangular Shards + Sweeping Baton Light Arcs + Speed Tunnel (35.65-62.60s) */
const ShatteredArcMotif: React.FC<{ timeSec: number; cut: CutDef; shards: ShardDatum[] }> = ({
  timeSec,
  cut,
  shards,
}) => {
  const beat = getBeatInfo(timeSec);
  const chorusT = Math.max(0, timeSec - 35.65);
  const isWhiteBg = cut.palette === "chorus_white";
  const zSpeed = (chorusT * 26) % 7;

  return (
    <group>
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

      {/* Giant sweeping conductor baton arcs framing behind Minato */}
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
            <mesh>
              <torusGeometry args={[radius, 0.2 - ri * 0.03 + beat.pulse * 0.06, 6, 48, Math.PI * 0.85]} />
              <meshBasicMaterial color={arcColor} />
            </mesh>
            <mesh position={[radius, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <coneGeometry args={[0.28, 0.95, 3]} />
              <meshBasicMaterial color={isWhiteBg ? COLORS.ink : COLORS.white} />
            </mesh>
          </group>
        );
      })}

      {/* 72 Deterministic Shattered Glass Triangular Shards */}
      {shards.map((sh, i) => {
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

      {/* Foreground 3D speed-streak depth particles sweeping past outer viewport */}
      {Array.from({ length: 8 }).map((_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const laneX = side * (4.4 + (i % 4) * 1.1);
        const laneY = ((i * 1.37) % 5.4) - 2.7;
        const streakZ = ((chorusT * 34 + i * 4.5) % 16) - 6;
        return (
          <mesh key={i} position={[laneX, laneY, streakZ]} renderOrder={10}>
            <boxGeometry args={[0.045, 0.045, 3.6]} />
            <meshBasicMaterial
              color={isWhiteBg ? COLORS.red : COLORS.white}
              transparent
              opacity={0.75}
            />
          </mesh>
        );
      })}
    </group>
  );
};

/** Form 5: Dawn Horizon Arc rising into ONE solitary vertical Red Metronome Needle (62.60-75.20s) */
const DawnHorizonNeedleMotif: React.FC<{ timeSec: number }> = ({ timeSec }) => {
  const outroT = clamp((timeSec - 62.6) / 12.6);
  const finalClick = TIMELINE.measured_final_click; // 74.26s
  const snapProgress = smoothstep(finalClick - 0.14, finalClick, timeSec);
  const clickRipple = timeSec >= finalClick ? Math.exp(-(timeSec - finalClick) * 4.5) : 0;

  const arcFade = 1 - smoothstep(0.55, 0.80, outroT);
  const needleRise = easeInOutCubic(smoothstep(0.36, 0.88, outroT));
  const needleAngle = lerp(0.14 * (1 - needleRise) + 0.04 * (1 - snapProgress), 0, snapProgress);

  return (
    <group>
      {arcFade > 0.01 && (
        <group position={[0, -2.0, -4.5]} rotation={[0.25, 0, lerp(-0.25, 0.12, outroT)]}>
          <mesh>
            <torusGeometry args={[7.2, 0.11, 8, 96, Math.PI * 0.9]} />
            <meshBasicMaterial color={COLORS.red} transparent opacity={arcFade} />
          </mesh>
        </group>
      )}

      {Array.from({ length: 9 }).map((_, i) => {
        const a = ((i - 4) / 4) * 0.6;
        const r = 4.6;
        const op = smoothstep(0.55, 0.78, outroT) * 0.55;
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

      <group
        position={[0, lerp(-5.5, -3.3, needleRise), 1.0]}
        rotation={[0, 0, needleAngle]}
      >
        <mesh position={[0, 3.8, 0]}>
          <boxGeometry args={[0.10 + clickRipple * 0.07, 7.6, 0.1]} />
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

      {timeSec >= finalClick - 0.02 && (
        <mesh position={[0, 1.4, 0.6]} scale={1 + (timeSec - finalClick) * 14}>
          <ringGeometry args={[0.45, 0.54, 48]} />
          <meshBasicMaterial color={COLORS.red} transparent opacity={clickRipple} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
};

/**
 * 3D-integrated organic shader character rig:
 * - Fluid wind/cloth/hair shader deformation (no rigid cardboard feel)
 * - Dynamic 逆光 backlight rim lighting
 * - Foot-grounded contact shadow on platform cuts
 * - Multi-layer staggered anime motion afterimage smears in Chorus & action peaks
 */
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

  const isSingingMouthOpen =
    activeLine !== null && Math.floor((timeSec - activeLine.start) / 0.185) % 2 === 0;
  const isBlinking = !activeLine && (timeSec % 3.4) > 3.24;

  let spriteKey: SpriteKey = "stand_base";
  let posX = 0;
  let posY = -0.35;
  let posZ = 0;
  let height = 7.4;
  let rotZ = 0;
  let opacity = 1;
  let tint = "#FFFFFF";
  let windAmp = 1.0;
  let windFreq = 4.5;
  let breath = 0.016;
  let squash = beat.pulse * 0.22;
  let isCloseup = false;
  let trailCount = 0;
  let trailDir: [number, number] = [-0.28, -0.05];
  let showGroundShadow = false;

  switch (cut.char) {
    case "intro_silhouette": {
      spriteKey = "closeup_closed";
      isCloseup = true;
      height = 6.2;
      posY = -0.15;
      posZ = -1.2;
      opacity = 0.22 + intro.clickPulse * 0.55;
      tint = intro.clickCount >= 3 ? "#F4F5F0" : "#8FA0D8";
      windAmp = 0.4;
      squash = intro.clickPulse * 0.3;
      break;
    }
    case "intro_eye_flash": {
      const eyesSnapped = timeSec >= 4.78;
      spriteKey = eyesSnapped ? "closeup_open" : "closeup_closed";
      isCloseup = true;
      const snapKick = eyesSnapped ? Math.exp(-Math.max(0, timeSec - 4.78) * 10) : 0;
      height = eyesSnapped ? 6.8 + snapKick * 0.45 : 6.3;
      posY = -0.1;
      posZ = -0.6;
      opacity = 0.88 + beat.pulse * 0.12;
      windAmp = eyesSnapped ? 1.5 : 0.6;
      windFreq = 7.2;
      squash = snapKick * 0.75 + beat.pulse * 0.2;
      break;
    }
    case "stand_center": {
      spriteKey = isBlinking ? "stand_blink" : "stand_base";
      height = 7.4;
      posX = 0;
      posY = -0.32;
      windAmp = 1.35;
      windFreq = 5.6;
      showGroundShadow = true;
      break;
    }
    case "stand_right": {
      spriteKey = isSingingMouthOpen ? "stand_sing" : isBlinking ? "stand_blink" : "stand_base";
      height = 7.6;
      posX = lerp(2.1, 2.45, p);
      posY = -0.34;
      windAmp = 1.45;
      windFreq = 5.4;
      showGroundShadow = true;
      break;
    }
    case "stand_left": {
      spriteKey = isSingingMouthOpen ? "stand_sing" : isBlinking ? "stand_blink" : "stand_base";
      height = 7.8;
      posX = lerp(-2.2, -1.85, p);
      posY = -0.32;
      windAmp = 1.5;
      windFreq = 5.8;
      showGroundShadow = true;
      break;
    }
    case "stand_low_focus": {
      spriteKey = isSingingMouthOpen ? "stand_sing" : "stand_base";
      height = 8.4;
      posX = lerp(-0.5, 0.7, p);
      posY = -0.68;
      rotZ = -0.025;
      windAmp = 1.7;
      windFreq = 6.5;
      showGroundShadow = true;
      break;
    }
    case "closeup_snap": {
      const snapped = timeSec >= 22.75;
      spriteKey = snapped ? "closeup_open" : "closeup_closed";
      isCloseup = true;
      const snapKick = snapped ? Math.exp(-Math.max(0, timeSec - 22.75) * 9) : 0;
      height = snapped ? 6.9 + snapKick * 0.45 : 6.4;
      posX = -1.2;
      posY = 0.1;
      windAmp = snapped ? 1.4 : 0.65;
      windFreq = 6.8;
      squash = snapKick * 0.8 + beat.pulse * 0.22;
      break;
    }
    case "reach_ready": {
      spriteKey = cut.id === "C11" && timeSec > 28.9 && isSingingMouthOpen ? "reach_grab" : "reach_down";
      height = 7.9;
      posX = cut.id === "C10" ? 0.5 : -0.6;
      posY = -0.45;
      windAmp = 1.85;
      windFreq = 7.2;
      squash = beat.pulse * 0.35;
      break;
    }
    case "reach_to_grab": {
      const grabbed = timeSec >= 31.35;
      spriteKey = grabbed ? "reach_grab" : "reach_down";
      const snapKick = grabbed ? Math.exp(-Math.max(0, timeSec - 31.35) * 8.5) : 0;
      height = grabbed ? 8.3 + snapKick * 0.5 : 7.8;
      posX = grabbed ? lerp(-0.8, -0.35, easeOutExpo(clamp((timeSec - 31.35) / 0.35))) : -0.8;
      posY = grabbed ? -0.32 : -0.55;
      windAmp = grabbed ? 2.4 : 1.7;
      windFreq = 8.4;
      squash = snapKick * 1.1 + beat.pulse * 0.32;
      trailCount = grabbed ? 2 : 0;
      trailDir = [-0.25, -0.14];
      break;
    }
    case "grab_to_closeup": {
      const isClose = timeSec >= 34.45;
      spriteKey = isClose ? "closeup_open" : "reach_grab";
      isCloseup = isClose;
      const snapKick = isClose ? Math.exp(-Math.max(0, timeSec - 34.45) * 9) : 0;
      height = isClose ? lerp(6.8, 8.8, clamp((timeSec - 34.45) / 1.15)) : 8.2;
      posX = isClose ? 0 : -0.3;
      posY = isClose ? 0.1 : -0.35;
      windAmp = 2.6;
      windFreq = 9.2;
      squash = snapKick * 1.1 + beat.pulse * 0.4;
      trailCount = 2;
      trailDir = [-0.22, -0.06];
      break;
    }
    case "chorus_slash_hero": {
      // Smooth elastic keyframe snap on slash/run transitions
      const useRun = beat.beatInBar === 3;
      spriteKey = useRun ? "chorus_run2" : "chorus_slash";
      height = 7.9 + beat.pulse * 0.25;
      posX = cut.id === "C14" ? lerp(2.0, 1.25, easeOutCubic(p)) : lerp(-1.5, -0.65, easeOutCubic(p));
      posY = -0.22 + Math.sin(beat.rawBeat * Math.PI) * 0.18;
      windAmp = 2.8;
      windFreq = 9.5;
      squash = beat.pulse * 0.72;
      trailCount = 3;
      trailDir = cut.id === "C14" ? [0.32, -0.08] : [-0.32, -0.08];
      break;
    }
    case "chorus_run_right": {
      spriteKey = beat.beatIndex % 2 === 0 ? "chorus_run1" : "chorus_run2";
      // Fluid parabolic stride arc synced to 160.64 BPM beat!
      const strideArc = Math.abs(Math.sin(beat.rawBeat * Math.PI));
      height = 7.0;
      posX = lerp(-2.1, 1.8, easeInOutCubic(p));
      posY = -0.35 + strideArc * 0.72;
      rotZ = lerp(-0.07, 0.04, strideArc);
      windAmp = 3.1;
      windFreq = 10.5;
      squash = beat.pulse * 0.85;
      trailCount = 3;
      trailDir = [-0.42, -0.08];
      break;
    }
    case "chorus_run_jump": {
      spriteKey = beat.beatIndex % 2 === 0 ? "chorus_run2" : "chorus_run1";
      const arcY = Math.sin(p * Math.PI);
      height = 7.3;
      posX = lerp(-1.0, 1.1, p);
      posY = lerp(-0.9, 1.05, arcY);
      rotZ = lerp(-0.10, 0.08, p);
      windAmp = 3.2;
      windFreq = 10.2;
      squash = beat.pulse * 0.75;
      trailCount = 3;
      trailDir = [-0.36, -0.22];
      break;
    }
    case "chorus_flash_tri": {
      if (p < 0.33) {
        spriteKey = "closeup_open";
        isCloseup = true;
        height = 7.6;
        posX = 0;
        posY = 0.05;
      } else if (p < 0.66) {
        spriteKey = "chorus_slash";
        height = 8.2;
        posX = 0.4;
        posY = -0.15;
      } else {
        spriteKey = "chorus_run2";
        height = 7.5;
        posX = lerp(-1.0, 1.1, (p - 0.66) / 0.34);
        posY = 0.15 + Math.sin(p * Math.PI * 3) * 0.25;
      }
      windAmp = 3.0;
      windFreq = 10.5;
      squash = beat.pulse * 0.9;
      trailCount = 3;
      trailDir = [-0.35, -0.08];
      break;
    }
    case "chorus_run_left_sweep": {
      spriteKey = beat.beatIndex % 2 === 0 ? "chorus_run2" : "chorus_run1";
      const strideArc = Math.abs(Math.sin(beat.rawBeat * Math.PI));
      height = 7.3;
      posX = lerp(-2.7, 2.4, p);
      posY = -0.15 + strideArc * 0.65;
      rotZ = -0.08 + strideArc * 0.05;
      windAmp = 3.4;
      windFreq = 11.2;
      squash = beat.pulse * 0.8;
      trailCount = 3;
      trailDir = [-0.48, -0.05];
      break;
    }
    case "chorus_grab_to_slash": {
      const slashed = timeSec >= 55.10;
      spriteKey = slashed ? "chorus_slash" : "reach_grab";
      const snapKick = slashed ? Math.exp(-Math.max(0, timeSec - 55.10) * 8.5) : 0;
      height = slashed ? 8.3 + snapKick * 0.45 : 7.8;
      posX = slashed ? 0.65 : -0.6;
      posY = slashed ? -0.15 : -0.45;
      windAmp = 3.0;
      windFreq = 9.8;
      squash = snapKick * 1.1 + beat.pulse * 0.65;
      trailCount = 3;
      trailDir = [-0.34, -0.12];
      break;
    }
    case "chorus_climax_hero": {
      spriteKey = beat.beatInBar === 2 ? "closeup_open" : "chorus_slash";
      isCloseup = spriteKey === "closeup_open";
      height = 8.4;
      posX = 0.3;
      posY = -0.18;
      windAmp = 3.2;
      windFreq = 10.8;
      squash = beat.pulse * 0.85;
      trailCount = 3;
      trailDir = [-0.30, -0.10];
      break;
    }
    case "chorus_exit_run": {
      spriteKey = beat.beatIndex % 2 === 0 ? "chorus_run1" : "chorus_run2";
      height = lerp(7.4, 4.8, easeInOutCubic(p));
      posX = lerp(-0.5, 2.4, p);
      posY = lerp(0.0, 1.5, p);
      opacity = 1 - smoothstep(0.65, 1.0, p);
      windAmp = 2.6;
      windFreq = 8.8;
      trailCount = 2;
      trailDir = [-0.36, -0.14];
      break;
    }
    case "outro_turn": {
      spriteKey = timeSec >= 64.0 ? "outro_smile" : "outro_back";
      height = 7.6;
      posX = lerp(1.6, 1.2, easeOutCubic(p));
      posY = -0.38;
      windAmp = 1.25;
      windFreq = 3.8;
      breath = 0.018;
      squash = 0;
      break;
    }
    case "outro_fade_out": {
      spriteKey = "outro_smile";
      height = lerp(7.6, 6.4, p);
      posX = lerp(1.2, 2.8, easeInOutCubic(p));
      posY = -0.38;
      opacity = 1 - smoothstep(0.22, 0.56, p);
      windAmp = 1.3;
      windFreq = 3.6;
      breath = 0.015;
      squash = 0;
      break;
    }
  }

  if (opacity <= 0.01) return null;

  const entry = textures.sprites[spriteKey];
  const width = height * entry.aspect;

  // Dynamic 逆光 backlight rim color unified to our strict 3-color palette
  const rimColor =
    cut.palette === "chorus_white" || cut.palette === "outro_white"
      ? COLORS.red
      : cut.palette === "chorus_red"
        ? COLORS.white
        : cut.palette === "pre"
          ? COLORS.red
          : COLORS.white;
  const rimStrength =
    cut.palette === "outro_white"
      ? 0.45
      : cut.palette === "chorus_red" || cut.palette === "chorus_white"
        ? 0.82 + beat.pulse * 0.18
        : 0.62 + beat.pulse * 0.25;
  const rimDir: [number, number] = posX >= 0 ? [-0.8, 0.6] : [0.8, 0.6];

  const trailColor1 = cut.palette === "chorus_red" ? COLORS.ink : COLORS.red;
  const trailColor2 = cut.palette === "chorus_white" ? COLORS.ink : COLORS.white;

  return (
    <group>
      {/* 3D Ground Contact Shadow so Minato stands physically planted on the station platform */}
      {showGroundShadow && (
        <mesh position={[posX, -3.08, posZ]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
          <circleGeometry args={[1.35, 32]} />
          <meshBasicMaterial color={COLORS.ink} transparent opacity={0.55} depthWrite={false} />
        </mesh>
      )}

      <group position={[posX, posY, posZ]} rotation={[0, 0, rotZ]}>
        {/* Multi-layer staggered anime motion afterimage smears */}
        {Array.from({ length: trailCount }).map((_, ti) => {
          const depth = ti + 1;
          const lagTime = timeSec - depth * 0.045;
          const trailOp = (0.36 / depth) * opacity * (0.7 + beat.pulse * 0.5);
          return (
            <group
              key={ti}
              position={[
                trailDir[0] * depth * (0.85 + beat.pulse * 0.45),
                trailDir[1] * depth,
                -0.32 * depth,
              ]}
            >
              <AnimeCharacterMesh
                tex={entry.tex}
                width={width}
                height={height}
                timeSec={lagTime}
                windAmp={windAmp * 1.15}
                windFreq={windFreq}
                breath={breath}
                squash={squash * 0.7}
                curveDepth={0.28}
                isCloseup={isCloseup}
                tint={ti % 2 === 0 ? trailColor1 : trailColor2}
                rimColor={rimColor}
                rimStrength={0}
                rimDir={rimDir}
                opacity={trailOp}
                ghostMode
                renderOrder={4 - ti}
              />
            </group>
          );
        })}

        {/* Primary subdivided shader-rigged character */}
        <AnimeCharacterMesh
          tex={entry.tex}
          width={width}
          height={height}
          timeSec={timeSec}
          windAmp={windAmp}
          windFreq={windFreq}
          breath={breath}
          squash={squash}
          curveDepth={isCloseup ? 0.16 : 0.34}
          isCloseup={isCloseup}
          tint={tint}
          rimColor={rimColor}
          rimStrength={rimStrength}
          rimDir={rimDir}
          opacity={opacity}
          renderOrder={5}
        />
      </group>
    </group>
  );
};

/** Oversized far-horizon illustrated 3D backdrop plate (zero edge clipping at any tilt/FOV) */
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
        ? lerp(0.85, 0.28, smoothstep(69.5, 74.2, timeSec))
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
