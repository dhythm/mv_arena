import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { Stage3D } from "./scenes/Stage3D";
import { GraphicOverlays } from "./scenes/GraphicOverlays";
import { TypographyLayer } from "./scenes/TypographyLayer";

export const MainMV: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#0B1026", overflow: "hidden" }}>
      <Audio src={staticFile("audio/song_master.mp3")} />
      <Stage3D />
      <GraphicOverlays />
      <TypographyLayer />
    </AbsoluteFill>
  );
};

/** 10.5-second Chorus prototype (35.0s .. 45.5s = frames 1050 .. 1365) */
export const ChorusPreview: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#0B1026", overflow: "hidden" }}>
      <Sequence from={-1050}>
        <MainMV />
      </Sequence>
    </AbsoluteFill>
  );
};
