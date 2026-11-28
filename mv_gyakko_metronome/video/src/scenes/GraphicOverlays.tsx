import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import {
  COLORS,
  FONTS,
  TIMELINE,
  clamp,
  easeInOutCubic,
  easeOutCubic,
  easeOutExpo,
  getBeatInfo,
  getIntroClickState,
  lerp,
  smoothstep,
} from "../theme";
import { getCutAtTime } from "../cuts";

export const GraphicOverlays: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const cut = getCutAtTime(timeSec);
  const beat = getBeatInfo(timeSec);
  const intro = getIntroClickState(timeSec);

  const isChorusRed = cut.palette === "chorus_red";
  const isLightBg = cut.palette === "chorus_white" || cut.palette === "outro_white";
  const hudColor = isLightBg ? COLORS.ink : COLORS.white;
  const accentColor = isChorusRed ? COLORS.ink : COLORS.red;

  // Major transition flashes / wipes anchored on ACE Music Version A exact musical boundaries:
  // 1) Intro 1 -> Intro 2 band drop at 6.28s (white slash wipe)
  const bandDropWipe =
    timeSec >= 6.08 && timeSec <= 6.50
      ? 1 - Math.abs((timeSec - 6.28) / 0.21)
      : 0;

  // 2) Pre-Chorus -> Chorus explosion at 35.65s (1-beat blinding Paper White flash right into 壊せ!)
  const chorusFlash =
    timeSec >= 35.34 && timeSec <= 35.96
      ? timeSec < 35.65
        ? smoothstep(35.34, 35.63, timeSec)
        : 1 - smoothstep(35.65, 35.96, timeSec)
      : 0;

  // 3) Chorus -> Outro dawn purification white flash around 62.35-62.95s
  const outroFlash =
    timeSec >= 62.35 && timeSec <= 62.95
      ? timeSec < 62.60
        ? smoothstep(62.35, 62.60, timeSec)
        : 1 - smoothstep(62.60, 62.95, timeSec)
      : 0;

  // 4) Crisp beat-hit color bar swipe at major section cuts
  const swipeTriggers = [12.26, 24.25, 45.05, 48.00, 54.20, 57.10];
  let swipeP = 0;
  for (const st of swipeTriggers) {
    if (timeSec >= st - 0.08 && timeSec <= st + 0.16) {
      swipeP = clamp((timeSec - (st - 0.08)) / 0.24);
    }
  }

  // Title C04 (6.28-9.27s): "逆光メトロノーム"
  const mainTitleActive = cut.showTitle === "main";
  const mainTitleT = clamp((timeSec - 6.28) / 0.45);
  const mainTitleExit = smoothstep(8.92, 9.27, timeSec);

  // Subtitle C05 (9.27-12.26s): "BACKLIGHT METRONOME"
  const subTitleActive = cut.showTitle === "subtitle";
  const subTitleT = clamp((timeSec - 9.27) / 0.4);
  const subTitleExit = smoothstep(11.90, 12.26, timeSec);

  // Chorus Break C17 (45.05-48.00s): Giant kinetic graphic typographic banner
  const breakActive = cut.showTitle === "break_banner";
  const breakP = clamp((timeSec - 45.05) / 2.95);

  // Finale End Title C24 (71.6-75.20s — enters right as outro band drops at 71.95s -> final hit at 74.26s!)
  const endTitleVisible = timeSec >= 71.5;
  const endTitleIn = easeOutCubic(clamp((timeSec - 71.5) / 0.7));
  const finalSnap = timeSec >= TIMELINE.measured_final_click;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {/* Top & bottom minimalist calibration tick ruler (strictly 3-color graphic frame) */}
      {timeSec < 71.5 && (
        <div
          style={{
            position: "absolute",
            top: 22,
            left: 56,
            right: 56,
            height: 14,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            opacity: cut.section === "outro" ? 0.35 : 0.7,
          }}
        >
          {Array.from({ length: 33 }).map((_, i) => {
            const isActiveTick = i === Math.floor((timeSec / TIMELINE.duration_sec) * 32);
            const isMajor = i % 8 === 0;
            return (
              <div
                key={i}
                style={{
                  width: isActiveTick ? 5 : isMajor ? 3 : 1.5,
                  height: isActiveTick ? 14 : isMajor ? 10 : 5,
                  backgroundColor: isActiveTick ? accentColor : hudColor,
                  transform: isActiveTick ? `scaleY(${1 + beat.pulse * 0.4})` : undefined,
                }}
              />
            );
          })}
        </div>
      )}

      {/* Intro C01-C02 subtle BPM telemetry pulse in top-right safe area */}
      {timeSec < 5.6 && (
        <div
          style={{
            position: "absolute",
            top: 48,
            right: 64,
            fontFamily: FONTS.mono,
            fontSize: 22,
            letterSpacing: "0.18em",
            color: COLORS.white,
            display: "flex",
            alignItems: "center",
            gap: 14,
            opacity: 0.9,
          }}
        >
          <span
            style={{
              display: "inline-block",
              width: 12,
              height: 12,
              backgroundColor: COLORS.red,
              transform: `scale(${0.85 + intro.clickPulse * 0.75})`,
            }}
          />
          <span>BPM 160 // 00:0{Math.floor(timeSec)}</span>
        </div>
      )}

      {/* C04 Main Title: 逆光メトロノーム */}
      {mainTitleActive && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "80px 84px",
            opacity: 1 - mainTitleExit,
          }}
        >
          <div style={{ overflow: "hidden", alignSelf: "flex-start" }}>
            <div
              style={{
                fontFamily: FONTS.gothic,
                fontWeight: 900,
                fontSize: 126,
                lineHeight: 1.05,
                letterSpacing: "0.06em",
                color: COLORS.white,
                backgroundColor: COLORS.ink,
                padding: "10px 28px",
                borderLeft: `14px solid ${COLORS.red}`,
                fontFeatureSettings: '"palt"',
                transform: `translateY(${lerp(140, 0, easeOutExpo(mainTitleT))}px) translateX(${lerp(0, 26, (timeSec - 6.28) / 3.0)}px)`,
              }}
            >
              逆光
            </div>
          </div>
          <div style={{ overflow: "hidden", alignSelf: "flex-end" }}>
            <div
              style={{
                fontFamily: FONTS.gothic,
                fontWeight: 900,
                fontSize: 108,
                lineHeight: 1.08,
                letterSpacing: "0.04em",
                color: COLORS.ink,
                backgroundColor: COLORS.white,
                padding: "10px 30px",
                borderRight: `14px solid ${COLORS.red}`,
                fontFeatureSettings: '"palt"',
                transform: `translateY(${lerp(-140, 0, easeOutExpo(mainTitleT))}px) translateX(${lerp(0, -30, (timeSec - 6.28) / 3.0)}px)`,
              }}
            >
              メトロノーム
            </div>
          </div>
        </div>
      )}

      {/* C05 Subtitle Ribbon: BACKLIGHT METRONOME */}
      {subTitleActive && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 72,
            overflow: "hidden",
            opacity: 1 - subTitleExit,
          }}
        >
          <div
            style={{
              backgroundColor: COLORS.red,
              color: COLORS.white,
              fontFamily: FONTS.gothic,
              fontWeight: 900,
              fontSize: 44,
              letterSpacing: "0.28em",
              padding: "14px 64px",
              whiteSpace: "nowrap",
              transform: `translateX(${lerp(180, -40, easeOutCubic(subTitleT))}px)`,
            }}
          >
            BACKLIGHT METRONOME // 160 BPM
          </div>
        </div>
      )}

      {/* C17 Chorus Break Giant Kinetic Kinetic Graphic Band */}
      {breakActive && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "56px 64px",
          }}
        >
          <div style={{ overflow: "hidden" }}>
            <div
              style={{
                fontFamily: FONTS.gothic,
                fontWeight: 900,
                fontSize: 96,
                letterSpacing: "0.14em",
                color: COLORS.white,
                opacity: 0.92,
                whiteSpace: "nowrap",
                transform: `translateX(${lerp(-120, 80, breakP)}px)`,
              }}
            >
              BREAK THE TEMPO
            </div>
          </div>
          <div style={{ overflow: "hidden", alignSelf: "flex-end" }}>
            <div
              style={{
                fontFamily: FONTS.gothic,
                fontWeight: 900,
                fontSize: 96,
                letterSpacing: "0.14em",
                color: COLORS.ink,
                backgroundColor: COLORS.white,
                padding: "4px 26px",
                whiteSpace: "nowrap",
                transform: `translateX(${lerp(120, -80, breakP)}px)`,
              }}
            >
              MY OWN BEAT
            </div>
          </div>
        </div>
      )}

      {/* C24 Finale End Title flanking the vertical red needle */}
      {endTitleVisible && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "88px 80px 76px",
            opacity: endTitleIn,
          }}
        >
          <div
            style={{
              fontFamily: FONTS.mincho,
              fontWeight: 700,
              fontSize: 78,
              letterSpacing: finalSnap ? "0.26em" : "0.22em",
              color: COLORS.ink,
              backgroundColor: "rgba(244, 245, 240, 0.85)",
              padding: "8px 32px",
              fontFeatureSettings: '"palt"',
              transform: `translateY(${lerp(24, 0, endTitleIn)}px)`,
            }}
          >
            逆光メトロノーム
          </div>

          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 22,
              letterSpacing: "0.34em",
              color: finalSnap ? COLORS.red : COLORS.ink,
              backgroundColor: "rgba(244, 245, 240, 0.9)",
              padding: "6px 20px",
              borderTop: `2px solid ${COLORS.red}`,
            }}
          >
            BACKLIGHT METRONOME
          </div>
        </div>
      )}

      {/* Crisp geometric color-plane swipe transition on major cut shifts */}
      {swipeP > 0 && swipeP < 1 && (
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${lerp(-30, 110, easeInOutCubic(swipeP))}%`,
            width: "28%",
            backgroundColor: isChorusRed ? COLORS.white : COLORS.red,
            transform: "skewX(-16deg)",
          }}
        />
      )}

      {/* Intro 1 -> Intro 2 crisp white flash */}
      {bandDropWipe > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: COLORS.white,
            opacity: clamp(bandDropWipe),
          }}
        />
      )}

      {/* Pre-Chorus -> Chorus 1-beat blinding white flash explosion! */}
      {chorusFlash > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: COLORS.white,
            opacity: clamp(chorusFlash),
          }}
        />
      )}

      {/* Chorus -> Outro dawn purification white flash */}
      {outroFlash > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: COLORS.white,
            opacity: clamp(outroFlash),
          }}
        />
      )}
    </div>
  );
};
