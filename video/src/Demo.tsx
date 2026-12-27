import { Audio } from "@remotion/media";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Sequence, staticFile } from "remotion";
import durations from "./durations.json";
import { FPS } from "./theme";
import { Hook } from "./scenes/Hook";
import { Outro } from "./scenes/Outro";
import { Problem } from "./scenes/Problem";
import { Product } from "./scenes/Product";
import { Solution } from "./scenes/Solution";

// Each scene lasts as long as its narration plus a short breath.
const LEAD = 6; // frames of silence before the voice starts
const TAIL = 30; // frames after the voice ends
export const XFADE = 12;
const len = (id: keyof typeof durations) => Math.ceil(durations[id] * FPS) + LEAD + TAIL;

export const SCENES = [
  { id: "hook", C: Hook, frames: len("hook") },
  { id: "problem", C: Problem, frames: len("problem") },
  { id: "product", C: Product, frames: len("product") },
  { id: "solution", C: Solution, frames: len("solution") },
  { id: "outro", C: Outro, frames: len("outro") + 30 },
] as const;

export const DEMO_FRAMES = SCENES.reduce((n, s) => n + s.frames, 0) - XFADE * (SCENES.length - 1);

export const Demo: React.FC = () => (
  <TransitionSeries>
    {SCENES.flatMap(({ id, C, frames }, i) => [
      <TransitionSeries.Sequence key={id} name={id} durationInFrames={frames}>
        <C />
        <Sequence from={LEAD} name={`voice: ${id}`}>
          <Audio src={staticFile(`vo/${id}.wav`)} />
        </Sequence>
      </TransitionSeries.Sequence>,
      ...(i < SCENES.length - 1
        ? [<TransitionSeries.Transition key={`${id}-x`} presentation={fade()} timing={linearTiming({ durationInFrames: XFADE })} />]
        : []),
    ])}
  </TransitionSeries>
);
