import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import * as THREE from "three";
import { Scene3D } from "./Scene3D";
import { SkyLayer } from "./SkyLayer";
import { LyricsBack, LyricsFront, Title } from "./text/Lyrics";
import { Overlay } from "./Overlay";
import { useTextures } from "./three/useTextures";

export const IMAGES = [
  "02_bust_open.png",
  "03_bust_closed.png",
  "04_bust_sing.png",
  "05_back_raise.png",
  "06_throw.png",
  "07_hands_letter.png",
  "08_smile_letter.png",
  "10_sit_edge.png",
];

export const Main: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps; // 時刻はフレーム番号から計算する
  const tex = useTextures(IMAGES);
  return (
    <AbsoluteFill style={{ backgroundColor: "#141B3D" }}>
      <SkyLayer t={t} />
      <AbsoluteFill>
        <LyricsBack t={t} />
      </AbsoluteFill>
      {tex ? (
        <ThreeCanvas
          width={width}
          height={height}
          flat
          linear={false}
          gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, toneMapping: THREE.NoToneMapping }}
          camera={{ fov: 50, near: 0.05, far: 3000, position: [0, 70, -20] }}
          style={{ position: "absolute", inset: 0 }}
        >
          <Scene3D t={t} tex={tex} />
        </ThreeCanvas>
      ) : null}
      <AbsoluteFill>
        <LyricsFront t={t} />
        <Title t={t} />
      </AbsoluteFill>
      <Overlay t={t} frame={frame} />
      <Audio src={staticFile("song.mp3")} />
    </AbsoluteFill>
  );
};
