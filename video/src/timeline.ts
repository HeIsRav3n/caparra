import durations from "./durations.json";

/**
 * Narration-driven timing. Each scene is a list of spoken cues; every cue
 * starts after the previous one plus a short breath. Visuals key off cue
 * start times, so they stay in sync when the narration is regenerated.
 */
export type SceneId = keyof typeof durations;

export const LEAD = 0.3; // seconds before the first cue
export const GAP = 0.35; // breath between cues
export const TAIL = 0.9; // hold after the last cue

/** Start of cue `i` in scene `s`, in seconds from the scene start. */
export const cue = (s: SceneId, i: number): number => {
  let t = LEAD;
  for (let j = 0; j < i; j++) t += durations[s][j] + GAP;
  return t;
};

/** End of cue `i`. */
export const cueEnd = (s: SceneId, i: number): number => cue(s, i) + durations[s][i];

/** Length of a scene in seconds. */
export const sceneSec = (s: SceneId): number => cueEnd(s, durations[s].length - 1) + TAIL;

export const cueCount = (s: SceneId): number => durations[s].length;
