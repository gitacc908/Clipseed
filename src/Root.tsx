import type { FC } from "react";
import { Composition, getStaticFiles, type CalculateMetadataFunction } from "remotion";
import { AiWrapper } from "./AiWrapper";
import { defaultProps, type BaseProps } from "./types";

const calculateMetadata: CalculateMetadataFunction<BaseProps> = async ({ props, compositionId }) => {
  const files = props.jobId && props.voiceFile ? [] : getStaticFiles();
  const preview = compositionId === "AiScene" && !props.jobId && files.find((file) => file.name === "secondlook-preview.json" || file.name === "whatif-preview.json");
  const localVoice = files.find((file) => file.name === "voiceover.mp3")?.src;
  if (preview) {
    const saved: BaseProps = await (await fetch(preview.src)).json();
    const music = saved.musicFile.split("/").pop();
    props = {
      ...saved,
      voiceFile: localVoice,
      musicFile: files.find((file) => file.name === music)?.src ?? "",
    };
  }
  return {
    durationInFrames: Math.max(1, Math.round(props.durationInSeconds * props.fps)),
    props: { ...props, voiceFile: props.voiceFile ?? localVoice },
    fps: props.fps,
    width: props.width,
    height: props.height,
  };
};

export const SceneComposition = ({ id, component }: { id: string; component: FC<BaseProps> }) => (
  <Composition
    id={id}
    component={component}
    durationInFrames={300}
    fps={defaultProps.fps}
    width={defaultProps.width}
    height={defaultProps.height}
    defaultProps={defaultProps}
    calculateMetadata={calculateMetadata}
  />
);

export const RemotionRoot = () => <SceneComposition id="AiScene" component={AiWrapper} />;
