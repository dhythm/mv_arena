import React from "react";
import { AbsoluteFill } from "remotion";
import { NAVY, PAPER, RED } from "./lib/palette";
import { easeInOutCubic, easeOutCubic, prog } from "./lib/ease";
import { CUTS, T_THROW } from "./shots";

// 画面全体にかける効果：紙の粒子、切り替えのワイプ、サビ頭の閃光
export const Overlay: React.FC<{ t: number; frame: number }> = ({ t, frame }) => {
  const items: React.ReactNode[] = [];

  // サビ頭：生成りの閃光（3フレーム）→ 朱へ
  const fl = 1 - prog(t, CUTS.c1, CUTS.c1 + 0.14);
  if (t >= CUTS.c1 && fl > 0) items.push(<AbsoluteFill key="flash" style={{ background: PAPER, opacity: fl }} />);

  // 投げてからサビまでの溜め：画面がすっと暗くなる（ブレイク）
  const br = prog(t, T_THROW + 0.1, CUTS.c1);
  if (t > T_THROW && t < CUTS.c1) items.push(<AbsoluteFill key="break" style={{ background: NAVY, opacity: easeInOutCubic(br) * 0.55 }} />);

  // 「夜を切り裂いて」：斜めの紺の帯が画面を切り裂く
  if (t >= CUTS.c2 - 0.05 && t < CUTS.c2 + 0.6) {
    const k = easeOutCubic(prog(t, CUTS.c2 - 0.05, CUTS.c2 + 0.35));
    const o = 1 - prog(t, CUTS.c2 + 0.35, CUTS.c2 + 0.6);
    items.push(
      <div key="slash" style={{ position: "absolute", left: -400, top: 540 - 40, width: 2720 * k, height: 80, background: NAVY, transform: "rotate(-24deg)", transformOrigin: "left center", opacity: o, boxShadow: `0 18px 0 ${RED}` }} />,
    );
  }

  // カットの境目のワイプ（生成りの面が横切る）
  const wipes = [CUTS.i2, CUTS.v1a, CUTS.v2a, CUTS.p1a, CUTS.c4, CUTS.c6, CUTS.o1];
  for (const w of wipes) {
    const k = prog(t, w - 0.18, w + 0.18);
    if (k > 0 && k < 1) {
      const x = -2400 + easeInOutCubic(k) * 4400;
      items.push(<div key={`w${w}`} style={{ position: "absolute", top: -200, left: x, width: 900, height: 1480, background: PAPER, transform: "skewX(-18deg)", boxShadow: `120px 0 0 ${RED}` }} />);
    }
  }

  // 終わり：最後の1機が画面を覆って暗転（冒頭の紺へつながる）
  const endK = prog(t, CUTS.end - 0.35, CUTS.end);
  if (endK > 0) items.push(<AbsoluteFill key="end" style={{ background: NAVY, opacity: endK }} />);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {items}
      {/* 版画の紙の粒子（固定の種：フレーム番号） */}
      <AbsoluteFill style={{ mixBlendMode: "multiply", opacity: 0.16 }}>
        <svg width="1920" height="1080">
          <filter id={`g${frame}`}>
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={frame % 7} />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="1920" height="1080" filter={`url(#g${frame})`} />
        </svg>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, transparent 55%, ${NAVY} 140%)` }} />
    </AbsoluteFill>
  );
};
