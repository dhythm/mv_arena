import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { NAVY, PAPER, RED } from "./lib/palette";
import { camAt, chorusMix } from "./shots";

// 空はカメラの向きに合わせて動く遠景（DOM）。地平線の位置をカメラの仰角から計算する。
export const SkyLayer: React.FC<{ t: number }> = ({ t }) => {
  const c = camAt(t);
  const d = c.target.clone().sub(c.pos).normalize();
  const yaw = Math.atan2(d.x, d.z);
  const pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
  const H = 1080;
  const W = 1920;
  const f = H / 2 / Math.tan(((c.fov * Math.PI) / 180) / 2);
  // 地平線（画面座標）
  const horizon = H / 2 + Math.tan(pitch) * f;
  const cm = chorusMix(t);
  const skyW = 3600;
  const skyH = skyW / 1.5;
  const x = -((yaw / (Math.PI * 2)) * skyW * 2) % skyW;
  const rollDeg = (-c.roll * 180) / Math.PI;
  return (
    <AbsoluteFill style={{ background: NAVY, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: W / 2,
          top: H / 2,
          width: 0,
          height: 0,
          transform: `rotate(${rollDeg}deg)`,
        }}
      >
        {[-1, 0, 1].map((k) => (
          <Img
            key={k}
            src={staticFile("img/09_sky.jpg")}
            style={{
              position: "absolute",
              width: skyW,
              height: skyH,
              left: x + k * skyW - skyW / 2,
              top: horizon - H / 2 - skyH * 0.92,
              opacity: 1 - cm,
            }}
          />
        ))}
        {/* 地平線より下は夜の霧の色 */}
        <div style={{ position: "absolute", left: -2400, width: 4800, top: horizon - H / 2 - 4, height: 3000, background: cm > 0 ? `color-mix(in srgb, ${NAVY} ${100 - cm * 100}%, ${RED})` : NAVY }} />
        {/* サビの朱の空：網点の太陽 */}
        {cm > 0.001 ? (
          <div style={{ position: "absolute", left: -2400, width: 4800, top: horizon - H / 2 - 3000, height: 3000, background: RED, opacity: cm }}>
            <div
              style={{
                position: "absolute",
                left: 2400 + x * 0.3 - 420,
                bottom: 120,
                width: 840,
                height: 840,
                borderRadius: "50%",
                background: `radial-gradient(circle, ${PAPER} 0 55%, transparent 56%)`,
                opacity: 0.95,
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                backgroundImage: `radial-gradient(${NAVY} 22%, transparent 24%)`,
                backgroundSize: "26px 26px",
                maskImage: "linear-gradient(to bottom, rgba(0,0,0,0.0) 40%, rgba(0,0,0,0.35) 100%)",
                WebkitMaskImage: "linear-gradient(to bottom, rgba(0,0,0,0.0) 40%, rgba(0,0,0,0.35) 100%)",
              }}
            />
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
