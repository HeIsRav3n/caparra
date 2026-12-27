import { Audio } from "@remotion/media";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Sequence, staticFile } from "remotion";
import { Hook } from "./scenes/Hook";
import { Outro } from "./scenes/Outro";
import { Problem } from "./scenes/Problem";
import { Product } from "./scenes/Product";
import { Solution } from "./scenes/Solution";
import { FPS } from "./theme";
import { cue, cueCount, sceneSec, type SceneId } from "./timeline";

export const XFADE = 12;

const SCENES: Array<{ id: SceneId; C: React.FC; extra?: number }> = [
  { id: "hook", C: Hook },
  { id: "problem", C: Problem },
  { id: "product", C: Product },
  { id: "solution", C: Solution },
  { id: "outro", C: Outro, extra: 1.2 },
];

const frames = (s: (typeof SCENES)[number]) => Math.ceil((sceneSec(s.id) + (s.extra ?? 0)) * FPS);

export const DEMO_FRAMES = SCENES.reduce((n, s) => n + frames(s), 0) - XFADE * (SCENES.length - 1);

/** Every narration cue plays at the exact time its visuals expect. */
const Voice: React.FC<{ id: SceneId }> = ({ id }) => (
  <>
    {Array.from({ length: cueCount(id) }, (_, i) => (
      <Sequence key={i} from={Math.round(cue(id, i) * FPS)} name={`voice ${id} ${i + 1}`}>
        <Audio src={staticFile(`vo/${id}-${i}.wav`)} />
      </Sequence>
    ))}
  </>
);

export const Demo: React.FC = () => (
  <TransitionSeries>
    {SCENES.flatMap((s, i) => [
      <TransitionSeries.Sequence key={s.id} name={s.id} durationInFrames={frames(s)}>
        <s.C />
        <Voice id={s.id} />
      </TransitionSeries.Sequence>,
      ...(i < SCENES.length - 1
        ? [<TransitionSeries.Transition key={`${s.id}-x`} presentation={fade()} timing={linearTiming({ durationInFrames: XFADE })} />]
        : []),
    ])}
  </TransitionSeries>
);
