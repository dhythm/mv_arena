import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import {
  COLORS,
  FONTS,
  TIMELINE,
  TimelineLine,
  clamp,
  easeOutCubic,
  easeOutExpo,
  getBeatInfo,
  lerp,
  smoothstep,
} from "../theme";
import { CUTS, LyricLayout } from "../cuts";

interface PhraseProps {
  text: string;
  progress: number; // 0..1 reveal
  exitProgress: number; // 0..1 exit
  fontSize: number;
  color: string;
  bgColor?: string;
  accentBorder?: string;
  vertical?: boolean;
  fontFamily?: string;
  driftX?: number;
  driftY?: number;
  padding?: string;
  letterSpacing?: string;
}

/**
 * Row-masked kinetic phrase block:
 * - Characters rise cleanly out of clip mask (no jitter/wobble distortion)
 * - Continuous smooth drift while readable so typography feels alive
 */
const KineticPhrase: React.FC<PhraseProps> = ({
  text,
  progress,
  exitProgress,
  fontSize,
  color,
  bgColor,
  accentBorder,
  vertical = false,
  fontFamily = FONTS.gothic,
  driftX = 0,
  driftY = 0,
  padding = "10px 22px",
  letterSpacing = "0.05em",
}) => {
  if (progress <= 0.001) return null;

  const chars = Array.from(text);
  const boxIn = easeOutExpo(clamp(progress * 2.2));
  const exitSlide = easeOutCubic(exitProgress) * (vertical ? -42 : -36);
  const opacity = clamp(progress * 5) * (1 - smoothstep(0.15, 1.0, exitProgress));

  return (
    <div
      style={{
        display: "inline-flex",
        flexDirection: vertical ? "column" : "row",
        alignItems: "center",
        writingMode: "horizontal-tb",
        backgroundColor: bgColor,
        borderLeft: !vertical && accentBorder ? `10px solid ${accentBorder}` : undefined,
        borderTop: vertical && accentBorder ? `10px solid ${accentBorder}` : undefined,
        padding: bgColor ? padding : "4px 6px",
        overflow: "hidden",
        opacity,
        clipPath: vertical
          ? `inset(0 0 ${(1 - boxIn) * 100}% 0)`
          : `inset(0 ${(1 - boxIn) * 100}% 0 0)`,
        transform: `translate3d(${driftX}px, ${driftY + exitSlide}px, 0)`,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "inline-flex",
          flexDirection: vertical ? "column" : "row",
          alignItems: "center",
          fontFamily,
          fontWeight: 900,
          fontSize,
          lineHeight: vertical ? 1.04 : 1.08,
          letterSpacing: vertical ? "0em" : letterSpacing,
          color,
          fontFeatureSettings: '"palt"',
          whiteSpace: "nowrap",
        }}
      >
        {chars.map((ch, idx) => {
          const stagger = chars.length > 1 ? (idx / (chars.length - 1)) * 0.35 : 0;
          const cp = clamp((progress - stagger) / 0.65);
          const eased = easeOutExpo(cp);
          const shift = lerp(fontSize * 0.9, 0, eased);
          return (
            <span
              key={idx}
              style={{
                display: "inline-block",
                transform: vertical
                  ? `translateX(${shift}px)`
                  : `translateY(${shift}px)`,
                opacity: clamp(cp * 2.2),
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export const TypographyLayer: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const beat = getBeatInfo(timeSec);

  // Strictly find active lyric line from timeline.json!
  const line: TimelineLine | undefined = TIMELINE.lines.find(
    (l) => timeSec >= l.start && timeSec <= l.end + 0.14
  );

  if (!line) return null;
  const assignedCut = CUTS.find((c) => c.lyricId === line.id);
  if (!assignedCut?.lyricLayout) return null;

  const p1 = line.phrases[0] ?? line.text;
  const p2 = line.phrases[1] ?? "";
  const totalDur = Math.max(0.4, line.end - line.start);
  const elapsed = timeSec - line.start;
  const norm = clamp(elapsed / totalDur);

  const reveal1 = clamp(elapsed / 0.30);
  const p2Delay = Math.max(0.18, Math.min(totalDur * 0.55, line.phrase2_start - line.start));
  const reveal2 = clamp((elapsed - p2Delay) / 0.30);
  const exitP = clamp((timeSec - (line.end - 0.08)) / 0.22);

  const layout: LyricLayout = assignedCut.lyricLayout;

  // Render exact layout tailored to each cut & character placement (strictly inside safe margins 64px x 52px!)
  const renderLayout = () => {
    switch (layout) {
      // L01: 同じ速さで / 並べと言われて (Minato right -> Vertical left)
      case "vert_left":
        return (
          <div
            style={{
              position: "absolute",
              left: 96,
              top: 100,
              display: "flex",
              flexDirection: "row-reverse",
              gap: 28,
              alignItems: "flex-start",
            }}
          >
            <KineticPhrase
              text={p1}
              progress={reveal1}
              exitProgress={exitP}
              fontSize={74}
              color={COLORS.white}
              bgColor={COLORS.ink}
              accentBorder={COLORS.red}
              vertical
              driftY={lerp(0, -18, norm)}
            />
            {p2 && (
              <KineticPhrase
                text={p2}
                progress={reveal2}
                exitProgress={exitP}
                fontSize={64}
                color={COLORS.ink}
                bgColor={COLORS.white}
                vertical
                driftY={lerp(24, 46, norm)}
              />
            )}
          </div>
        );

      // L02: 白いホームで / 息を止めてた (Minato left -> Bold horizontal right)
      case "horiz_right_block":
        return (
          <div
            style={{
              position: "absolute",
              right: 88,
              top: 280,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 22,
            }}
          >
            <KineticPhrase
              text={p1}
              progress={reveal1}
              exitProgress={exitP}
              fontSize={82}
              color={COLORS.ink}
              bgColor={COLORS.white}
              accentBorder={COLORS.red}
              driftX={lerp(18, -18, norm)}
            />
            {p2 && (
              <KineticPhrase
                text={p2}
                progress={reveal2}
                exitProgress={exitP}
                fontSize={66}
                color={COLORS.white}
                bgColor={COLORS.ink}
                driftX={lerp(-18, 16, norm)}
              />
            )}
          </div>
        );

      // L03: 赤い目盛りが / 足元を切る (Split upper-left & lower-right with red energy)
      case "diag_center_band":
        return (
          <>
            <div style={{ position: "absolute", left: 84, top: 130 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={86}
                color={COLORS.white}
                bgColor={COLORS.red}
                driftX={lerp(-20, 28, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 84, bottom: 120 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={86}
                  color={COLORS.ink}
                  bgColor={COLORS.white}
                  accentBorder={COLORS.red}
                  driftX={lerp(24, -26, norm)}
                />
              </div>
            )}
          </>
        );

      // L04: 遅れた秒針 / 胸に刺さる (Minato close-up left -> Vertical right + sharp bottom-right)
      case "vert_right_split":
        return (
          <>
            <div style={{ position: "absolute", right: 110, top: 90 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={86}
                color={COLORS.white}
                bgColor={COLORS.ink}
                accentBorder={COLORS.red}
                vertical
                driftY={lerp(-10, 18, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 270, bottom: 110 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={76}
                  color={COLORS.white}
                  bgColor={COLORS.red}
                  driftX={lerp(18, -14, norm)}
                />
              </div>
            )}
          </>
        );

      // L05: 誰の拍子に / 合わせてるんだ (Pre-Chorus Top-Left & Bottom-Right opposing flow)
      case "split_top_bottom":
        return (
          <>
            <div style={{ position: "absolute", left: 88, top: 96 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={88}
                color={COLORS.white}
                bgColor={COLORS.red}
                driftX={lerp(0, 32, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 88, bottom: 96 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={82}
                  color={COLORS.ink}
                  bgColor={COLORS.white}
                  driftX={lerp(0, -32, norm)}
                />
              </div>
            )}
          </>
        );

      // L06: ガラスの向こう / 軋む音 (Staggered crack-offset right)
      case "crack_offset":
        return (
          <div
            style={{
              position: "absolute",
              right: 88,
              top: 220,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 32,
            }}
          >
            <KineticPhrase
              text={p1}
              progress={reveal1}
              exitProgress={exitP}
              fontSize={78}
              color={COLORS.white}
              bgColor={COLORS.ink}
              accentBorder={COLORS.white}
              driftX={lerp(-16, 16, norm)}
            />
            {p2 && (
              <KineticPhrase
                text={p2}
                progress={reveal2}
                exitProgress={exitP}
                fontSize={96}
                color={COLORS.white}
                bgColor={COLORS.red}
                driftX={lerp(24, -18, norm)}
              />
            )}
          </div>
        );

      // L07: 今ここで / 針を掴んで (Corner slam!)
      case "corner_slam":
        return (
          <>
            <div style={{ position: "absolute", right: 92, top: 100 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={80}
                color={COLORS.ink}
                bgColor={COLORS.white}
                driftX={lerp(18, -16, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", left: 88, bottom: 108 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={108}
                  color={COLORS.white}
                  bgColor={COLORS.red}
                  accentBorder={COLORS.white}
                  driftX={lerp(-20, 22, norm)}
                />
              </div>
            )}
          </>
        );

      // L08: 逆光の中 / 振り抜くよ (Expanding climax right into white flash!)
      case "expand_flash":
        return (
          <>
            <div style={{ position: "absolute", left: 88, top: 96 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={96}
                color={COLORS.white}
                bgColor={COLORS.ink}
                accentBorder={COLORS.red}
                driftX={lerp(0, 24, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 88, bottom: 96 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={114}
                  color={COLORS.ink}
                  bgColor={COLORS.white}
                  accentBorder={COLORS.red}
                  driftX={lerp(18, -18, norm)}
                />
              </div>
            )}
          </>
        );

      // L09 CHORUS DROP: 壊せ / 正しいテンポなんて (MEGA 164px "壊せ" on Red bg!)
      case "chorus_mega_left":
        return (
          <>
            <div
              style={{
                position: "absolute",
                left: 84,
                top: 110,
                transform: `scale(${1 + beat.pulse * 0.04})`,
                transformOrigin: "left top",
              }}
            >
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={164}
                color={COLORS.white}
                bgColor={COLORS.ink}
                accentBorder={COLORS.white}
                padding="12px 34px"
                driftX={lerp(-14, 24, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", left: 84, bottom: 96 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={86}
                  color={COLORS.ink}
                  bgColor={COLORS.white}
                  driftX={lerp(28, -14, norm)}
                />
              </div>
            )}
          </>
        );

      // L10: 私のリズムで / 夜を裂いていく (Dynamic diagonal opposing slide on Red bg)
      case "chorus_diag_slide":
        return (
          <>
            <div style={{ position: "absolute", left: 84, top: 88 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={92}
                color={COLORS.ink}
                bgColor={COLORS.white}
                driftX={lerp(-24, 38, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 84, bottom: 92 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={96}
                  color={COLORS.white}
                  bgColor={COLORS.ink}
                  accentBorder={COLORS.white}
                  driftX={lerp(30, -34, norm)}
                />
              </div>
            )}
          </>
        );

      // L11: 赤い光の / 輪を描いたら (Top-left + bold bottom-right sweeping with the ring!)
      case "chorus_arc_center":
        return (
          <>
            <div style={{ position: "absolute", left: 96, top: 90 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={92}
                color={COLORS.white}
                bgColor={COLORS.ink}
                driftX={lerp(-16, 28, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 96, bottom: 92 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={106}
                  color={COLORS.ink}
                  bgColor={COLORS.white}
                  accentBorder={COLORS.ink}
                  driftX={lerp(22, -26, norm)}
                />
              </div>
            )}
          </>
        );

      // L12 (White Chorus bg!): 止まった世界が / 動き出す (Vertical right + Huge Red horizontal bottom-right)
      case "chorus_asymmetric":
        return (
          <>
            <div style={{ position: "absolute", right: 92, top: 86 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={74}
                color={COLORS.white}
                bgColor={COLORS.ink}
                accentBorder={COLORS.red}
                vertical
                driftY={lerp(-12, 22, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 248, bottom: 100 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={126}
                  color={COLORS.white}
                  bgColor={COLORS.red}
                  driftX={lerp(28, -22, norm)}
                />
              </div>
            )}
          </>
        );

      // L13 (Red Chorus bg!): 誰にも追いつけない / 速度で (Wide high-speed top + punchy bottom-left)
      case "chorus_full_sweep":
        return (
          <>
            <div style={{ position: "absolute", left: 80, top: 86 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={82}
                color={COLORS.white}
                bgColor={COLORS.ink}
                driftX={lerp(-24, 38, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 92, bottom: 96 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={132}
                  color={COLORS.ink}
                  bgColor={COLORS.white}
                  accentBorder={COLORS.ink}
                  driftX={lerp(26, -26, norm)}
                />
              </div>
            )}
          </>
        );

      // L14 (White Chorus bg!): この一歩から / 鳴らし直せ (Mega beat drop!)
      case "chorus_beat_drop":
        return (
          <>
            <div style={{ position: "absolute", left: 88, top: 92 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={86}
                color={COLORS.white}
                bgColor={COLORS.ink}
                driftX={lerp(-14, 24, norm)}
              />
            </div>
            {p2 && (
              <div
                style={{
                  position: "absolute",
                  right: 84,
                  bottom: 92,
                  transform: `scale(${1 + beat.pulse * 0.04})`,
                  transformOrigin: "right bottom",
                }}
              >
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={126}
                  color={COLORS.white}
                  bgColor={COLORS.red}
                  accentBorder={COLORS.ink}
                  driftX={lerp(20, -20, norm)}
                />
              </div>
            )}
          </>
        );

      // L15 (Red Chorus Climax!): 逆光のまま / 駆け抜けろ (Towering Hero Stack!)
      case "chorus_climax_stack":
        return (
          <>
            <div style={{ position: "absolute", left: 84, top: 84 }}>
              <KineticPhrase
                text={p1}
                progress={reveal1}
                exitProgress={exitP}
                fontSize={114}
                color={COLORS.ink}
                bgColor={COLORS.white}
                accentBorder={COLORS.ink}
                driftX={lerp(-20, 26, norm)}
              />
            </div>
            {p2 && (
              <div style={{ position: "absolute", right: 84, bottom: 88 }}>
                <KineticPhrase
                  text={p2}
                  progress={reveal2}
                  exitProgress={exitP}
                  fontSize={132}
                  color={COLORS.white}
                  bgColor={COLORS.ink}
                  accentBorder={COLORS.white}
                  driftX={lerp(24, -24, norm)}
                />
              </div>
            )}
          </>
        );

      // L16 (Outro White Dawn!): 新しい鼓動が / 今、始まる (Refined Mincho editorial elegance!)
      case "outro_serene":
        return (
          <div
            style={{
              position: "absolute",
              left: 96,
              top: 250,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 28,
            }}
          >
            <KineticPhrase
              text={p1}
              progress={reveal1}
              exitProgress={exitP}
              fontSize={76}
              fontFamily={FONTS.mincho}
              color={COLORS.ink}
              bgColor="rgba(244, 245, 240, 0.88)"
              accentBorder={COLORS.red}
              driftX={lerp(0, 18, norm)}
            />
            {p2 && (
              <KineticPhrase
                text={p2}
                progress={reveal2}
                exitProgress={exitP}
                fontSize={92}
                fontFamily={FONTS.mincho}
                color={COLORS.red}
                bgColor="rgba(244, 245, 240, 0.92)"
                driftX={lerp(18, 36, norm)}
              />
            )}
          </div>
        );
    }
  };

  return (
    <div
      data-lyric-layer="true"
      data-lyric-id={line.id}
      data-lyric-text={line.text}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {renderLayout()}
    </div>
  );
};
