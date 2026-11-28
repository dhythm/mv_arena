import React from "react";
import { Composition } from "remotion";
import { MainMV, ChorusPreview } from "./MainMV";
import { TIMELINE } from "./theme";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="MainMV"
        component={MainMV}
        durationInFrames={TIMELINE.total_frames}
        fps={TIMELINE.fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="ChorusPreview"
        component={ChorusPreview}
        durationInFrames={315}
        fps={TIMELINE.fps}
        width={1920}
        height={1080}
      />
    </>
  );
};
