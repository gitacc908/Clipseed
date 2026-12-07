import type { FC } from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useVideoConfig } from "remotion";
import { Scene } from "../agent-workspace/Scene";
import { DefaultNicheCtx, DefaultThemeCtx } from "./kit";
import { setCueSegments } from "./kit/core/captions";
import { IntroCard } from "./kit/intro";
import { FlatIntro } from "./flat/intro";
import { HeroIntro } from "./flat/private";
import { StockIntro } from "./stock";
import { LessonIntro } from "./lesson";
import { NicheNote } from "./kit/niche";
import { DemoMark } from "./kit/demo-mark";
import type { BaseProps } from "./types";
import { isGainScanTheme } from "./gainscan/family";

// Оборачивает сцену, написанную ИИ: голос и музыку добавляем мы, ИИ про аудио думать не должен.
export const AiWrapper: FC<BaseProps> = (props) => {
  const { fps, durationInFrames } = useVideoConfig();
  setCueSegments(props.segments); // cue ищет слово и в других абзацах, если ИИ ошибся абзацем
  // часть «Ролика целиком» с заголовком раздела: номер главы — подзаголовком заставки (у «Хроники» — своя карточка главы)
  const sub = props.subtitle || (props.chapter ? `${/[А-Яа-яЁё]/.test(props.title) ? "Глава" : "Chapter"} ${props.chapter}` : "");
  return (
    <AbsoluteFill lang={props.language}>
      <DefaultThemeCtx.Provider value={props.theme}>
        <DefaultNicheCtx.Provider value={props.niche}>
          <Scene {...props} />
          {/* заставка с заголовком поверх первой сцены; уходит переходом стиля */}
          {props.intro && props.theme === "flat" && props.niche === "hero" ? <HeroIntro title={props.title} subtitle={sub} dur={props.intro} />
            : props.intro && props.theme === "flat" ? <FlatIntro title={props.title} subtitle={sub} dur={props.intro} />
            : props.intro && props.theme === "lesson" ? <LessonIntro title={props.title} subtitle={props.subtitle} chapter={props.chapter} dur={props.intro} />
            : props.intro && props.theme === "stock" ? <StockIntro title={props.title} subtitle={props.subtitle} chapter={props.chapter} dur={props.intro} />
            : props.intro && props.theme !== "anime" && props.theme !== "chalkgym" && props.theme !== "gymmotion" && props.theme !== "gymcomic" && props.theme !== "stickstory" && props.theme !== "chronicle" && !isGainScanTheme(props.theme) ? <IntroCard title={props.title} subtitle={sub} dur={props.intro} theme={props.theme} bg={props.introBg} characters={props.introCast ?? props.characters} /> : null}
          {/* то, что ниша добавляет сама (пометка «Not financial advice» в конце) */}
          <NicheNote niche={props.niche} end={props.durationInSeconds} />
        </DefaultNicheCtx.Provider>
      </DefaultThemeCtx.Provider>
      {/* демо-версия: водяной знак поверх всего ролика (server/demo.js) */}
      {props.demo ? <DemoMark /> : null}
      {props.voiceFile && (
        <Sequence from={Math.round(props.voiceDelay * fps)}>
          <Audio src={props.voiceFile} />
        </Sequence>
      )}
      {props.musicFile ? (
        <Audio
          src={/^(https?:\/\/|\/)/.test(props.musicFile) ? props.musicFile : staticFile(props.musicFile)}
          loop
          volume={(f) =>
            props.musicVolume *
            interpolate(
              f,
              [0, fps * 0.5, Math.max(fps, durationInFrames - fps * 1.5), Math.max(fps + 1, durationInFrames)],
              [0, 1, 1, 0],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
            )
          }
        />
      ) : null}
    </AbsoluteFill>
  );
};
