import { createRoot } from "react-dom/client";
import { PultProvider } from "../pult/remotion";
import { Hybrid } from "./hybrid";
import type { Production } from "./world";

import {Performance} from "./ensemble";
import type {Ensemble} from "../../shared/whatif-ensemble";

type Preview = (Production|Ensemble) & { event: string; totalFrames: number };

// Use the production sampler for every seek. Wall time only chooses the frame.
export function play(
  container: HTMLElement,
  data: Preview,
  menu: HTMLSelectElement,
  button: HTMLButtonElement,
  seek: HTMLInputElement,
) {
  const root = createRoot(container);
  const { events, fps } = data.tracks;
  const config = {
    id: "WhatIf",
    fps,
    width: 1280,
    height: 720,
    props: {},
    defaultProps: {},
    durationInFrames: data.totalFrames,
  };
  let handle = 0,
    first = 0,
    count = 0,
    previous = -1;
  const captions = events.map((e) => new Option(`${e.passage + 1} · ${e.action} · “${e.cue.phrase}”`, e.id));
  menu.replaceChildren(...captions);
  menu.value = data.event;
  function draw(frame: number) {
    if (frame === previous) return;
    seek.value = String(frame);
    root.render(
      <PultProvider frame={frame} config={config}>
        {"production" in data.assets?<Performance tracks={(data as Ensemble).tracks}/>:<Hybrid {...data as Production}/> }
      </PultProvider>,
    );
    previous = frame;
  }
  function pause() {
    cancelAnimationFrame(handle);
    handle = 0;
    button.textContent = "Play";
  }
  function resume() {
    const start = performance.now(),
      offset = previous - first;
    const tick = (now: number) => {
      draw(first + ((offset + Math.floor((Math.max(0, now - start) * fps) / 1000)) % count));
      handle = requestAnimationFrame(tick);
    };
    button.textContent = "Pause";
    tick(start);
  }
  function select() {
    pause();
    const event = events[menu.selectedIndex];
    first = Math.max(0, event.start - 28);
    const last = Math.min(data.totalFrames - 1, event.end + 36);
    count = last - first + 1;
    seek.min = String(first);
    seek.max = String(last);
    draw(first);
    resume();
  }
  button.onclick = () => (handle ? pause() : resume());
  menu.onchange = select;
  seek.oninput = () => {
    pause();
    draw(Number(seek.value));
  };
  select();
  return () => {
    cancelAnimationFrame(handle);
    button.onclick = menu.onchange = seek.oninput = null;
    root.unmount();
  };
}
