import * as THREE from "three";
import { NAVY, PAPER, RED } from "../lib/palette";

// イラストを3色に寄せて舞台と色調をそろえるシェーダー。
// 板に見えないように：
//  - 風：下端を固定し、上と左右の端（髪・マフラー）ほど大きくしなる変形
//  - 呼吸：足元を基準にわずかに伸び縮み
//  - 輪郭の光：光の来る側の縁だけを舞台の光の色で光らせる
//  - 縁ぼかし：絵の切れ目（胸像の下端など）を夜の色へ溶かす
export function makePaletteMaterial(tex: THREE.Texture): THREE.ShaderMaterial {
  const img = tex.image as { width?: number; height?: number } | undefined;
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      map: { value: tex },
      texel: { value: new THREE.Vector2(1 / (img?.width ?? 1024), 1 / (img?.height ?? 1024)) },
      navy: { value: new THREE.Color(NAVY) },
      paper: { value: new THREE.Color(PAPER) },
      red: { value: new THREE.Color(RED) },
      opacity: { value: 1 },
      fogMix: { value: 0 },
      fogColor: { value: new THREE.Color(NAVY) },
      silhouette: { value: 0 },
      sway: { value: 0 },
      time: { value: 0 },
      wind: { value: 0.012 },
      breathe: { value: 0.006 },
      rimColor: { value: new THREE.Color(PAPER) },
      rimAmt: { value: 0.8 },
      lightDir: { value: new THREE.Vector2(-0.8, 0.6) },
      // 縁ぼかし（uv の割合）：下・左右・上
      feather: { value: new THREE.Vector4(0.0, 0.0, 0.0, 0.0) },
      // 下端を夜の色に沈める量（切れ目を目立たせない）
      footShade: { value: 0.0 },
      // 部位ごとの動き：首元（uv）を基準に、マフラー（朱）と髪の毛先（紺）だけを波打たせる
      anchor: { value: new THREE.Vector2(0.5, 0.4) },
      flutter: { value: 1.0 },
      // 人物の上を流れる光の帯
      sweep: { value: 0.14 },
    },
    vertexShader: /* glsl */ `
      uniform float sway; uniform float time; uniform float wind; uniform float breathe;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float pin = smoothstep(0.12, 1.0, uv.y);
        float side = abs(uv.x - 0.5) * 2.0;
        // 風：上と端ほど大きく、ゆっくりした波と細かい波を重ねる
        float w = sin(time * 2.3 + uv.y * 4.0 + uv.x * 2.0) * 0.6 + sin(time * 5.3 + uv.y * 9.0 - uv.x * 3.0) * 0.25;
        p.x += wind * pin * pin * w * (0.35 + side);
        p.y += wind * 0.35 * pin * side * sin(time * 3.1 + uv.x * 6.0);
        // 呼吸（足元基準）
        p.y = (p.y + 0.5) * (1.0 + breathe * sin(time * 1.9)) - 0.5;
        p.x += sway * (p.y + 0.5) * (p.y + 0.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform vec2 texel;
      uniform vec3 navy; uniform vec3 paper; uniform vec3 red; uniform vec3 fogColor; uniform vec3 rimColor;
      uniform float opacity; uniform float fogMix; uniform float silhouette; uniform float rimAmt; uniform float footShade;
      uniform vec2 lightDir; uniform vec4 feather;
      uniform vec2 anchor; uniform float flutter; uniform float time; uniform float sweep;
      varying vec2 vUv;
      void main() {
        // ぼかした絵（ミップマップ）から部位の目印を作る
        vec4 b = texture2D(map, vUv, 4.5);
        vec3 bc = b.a > 0.001 ? b.rgb / max(b.a, 0.001) : vec3(0.0);
        float redM = smoothstep(0.08, 0.3, bc.r - max(bc.g, bc.b)) * smoothstep(0.02, 0.2, b.a);
        float lum = dot(bc, vec3(0.299, 0.587, 0.114));
        float darkM = (1.0 - smoothstep(0.12, 0.35, lum)) * smoothstep(anchor.y + 0.05, anchor.y + 0.3, vUv.y) * (1.0 - b.a * 0.75) * smoothstep(0.02, 0.15, b.a);
        float dist = length(vUv - anchor);
        vec2 flow = vec2(sin(time * 3.4 + vUv.y * 13.0 + vUv.x * 5.0) + 0.5 * sin(time * 7.1 + vUv.y * 29.0),
                         cos(time * 2.7 + vUv.x * 11.0 - vUv.y * 4.0));
        vec2 off = flow * (redM * 0.012 + darkM * 0.0045) * smoothstep(0.06, 0.4, dist) * flutter;
        vec2 uv2 = vUv + off;
        vec4 c = texture2D(map, uv2);
        if (c.a < 0.02) discard;
        float L = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        float redness = c.r - max(c.g, c.b);
        vec3 base = mix(navy, paper, smoothstep(0.22, 0.72, L));
        vec3 mapped = mix(base, red, smoothstep(0.18, 0.38, redness));
        vec3 col = mix(c.rgb, mapped, 0.75);
        // 輪郭の光：光の来る側に透明があれば縁
        float a1 = texture2D(map, uv2 + lightDir * texel * 7.0).a;
        float a2 = texture2D(map, uv2 + lightDir * texel * 14.0).a;
        float rim = c.a * (1.0 - min(a1, a2));
        col = mix(col, rimColor, rim * rimAmt);
        // 街の光の帯がゆっくり斜めに横切る
        float band = exp(-pow((vUv.x * 0.6 + vUv.y * 0.8 - fract(time * 0.23) * 2.4 + 0.6) * 5.0, 2.0));
        col = mix(col, rimColor, band * sweep);
        // 足元を夜に沈める
        col = mix(col, navy, footShade * (1.0 - smoothstep(0.0, 0.4, vUv.y)));
        col = mix(col, navy, silhouette);
        col = mix(col, fogColor, fogMix);
        float a = c.a * opacity;
        if (feather.x > 0.0) a *= smoothstep(0.0, feather.x, vUv.y);
        if (feather.y > 0.0) a *= smoothstep(0.0, feather.y, vUv.x) * smoothstep(0.0, feather.y, 1.0 - vUv.x);
        if (feather.z > 0.0) a *= smoothstep(0.0, feather.z, 1.0 - vUv.y);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}
