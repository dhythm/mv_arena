import React from "react";
import { Composition } from "remotion";
import { Main } from "./Main";
import { TextCheck } from "./TextCheck";
import { TL } from "./lib/timeline";

export const RemotionRoot: React.FC = () => {
  const fps = 30;
  const frames = Math.ceil(TL.duration * fps);
  return (
    <>
      <Composition id="MV" component={Main} durationInFrames={frames} fps={fps} width={1920} height={1080} />
      <Composition id="TextCheck" component={TextCheck} durationInFrames={frames} fps={fps} width={1920} height={1080} />
    </>
  );
};
