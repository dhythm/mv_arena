import React, { useLayoutEffect } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { LyricsBack, LyricsFront, Title } from "./text/Lyrics";

// 文字のはみ出し検査用：文字の層だけを描き、見えている各文字の外接矩形が安全域の外なら console に出す
const SAFE = { x: 40, y: 30 };
export const TextCheck: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  useLayoutEffect(() => {
    const bad: string[] = [];
    document.querySelectorAll<HTMLElement>("[data-ch]").forEach((el) => {
      const ch = el.getAttribute("data-ch");
      if (!ch) return;
      // 行のマスク（親）で切り取られた後の見えている範囲で測る
      const r0 = el.getBoundingClientRect();
      const m = el.parentElement!.getBoundingClientRect();
      const r = { left: Math.max(r0.left, m.left), top: Math.max(r0.top, m.top), right: Math.min(r0.right, m.right), bottom: Math.min(r0.bottom, m.bottom), width: r0.width };
      if (r.width === 0 || r.right <= r.left || r.bottom <= r.top) return;
      if (r.left < SAFE.x || r.top < SAFE.y || r.right > width - SAFE.x || r.bottom > height - SAFE.y) {
        bad.push(`${ch}(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`);
      }
    });
    const title = document.querySelector<HTMLElement>("[data-title]");
    if (title) {
      const r = title.getBoundingClientRect();
      if (r.left < SAFE.x || r.top < SAFE.y || r.right > width - SAFE.x || r.bottom > height - SAFE.y) bad.push(`TITLE(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`);
    }
    if (bad.length) console.log(`BOUNDS frame=${frame} t=${t.toFixed(2)} ${bad.join(" ")}`);
  });
  return (
    <AbsoluteFill style={{ background: "#141B3D" }}>
      <LyricsBack t={t} />
      <LyricsFront t={t} />
      <Title t={t} />
    </AbsoluteFill>
  );
};
