import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Character, EMMA, MASON } from "../characters";
import { C, display } from "../theme";
import { cue } from "../timeline";
import { Backdrop, useProgress } from "../ui";

const WORDS = "Online, someone always has to go first.".split(" ");

const Word: React.FC<{ w: string; i: number }> = ({ w, i }) => {
  const p = useProgress(cue("hook", 0) + i * 0.4, 0.4);
  return <span style={{ display: "inline-block", marginRight: 22, opacity: p, translate: `0px ${(1 - p) * 26}px` }}>{w}</span>;
};

// Two strangers, a gap of distrust, then the answer lands and the gap closes.
export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t1 = cue("hook", 1);
  const answer = useProgress(t1, 0.6);
  const people = useProgress(0, 0.8);
  const bridge = useProgress(t1 + 0.3, 0.9);
  const q = interpolate(frame, [(t1 - 0.2) * fps, t1 * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const mood = frame >= t1 * fps ? "happy" : "worried";
  return (
    <Backdrop>
      <AbsoluteFill style={{ padding: "110px 150px 0" }}>
        <div style={{ fontFamily: display, fontWeight: 700, fontSize: 78, letterSpacing: -2, lineHeight: 1.1, opacity: 1 - answer * 0.5 }}>
          {WORDS.map((w, i) => (
            <Word key={i} w={w} i={i} />
          ))}
        </div>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: 104, letterSpacing: -3, marginTop: 18, opacity: answer, translate: `0px ${(1 - answer) * 24}px` }}>
          <span style={{ color: C.cobalt }}>Caparra</span> makes sure <span style={{ color: C.mint }}>nobody does.</span>
        </div>
      </AbsoluteFill>

      {/* The cast, with the gap between them */}
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 30 }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 40, opacity: people, translate: `0px ${(1 - people) * 60}px` }}>
          <Character look={EMMA} expression={mood} pose="phone" height={470} />
          <div style={{ width: 520, height: 300, position: "relative" }}>
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: display, fontWeight: 800, fontSize: 200, color: C.warning, opacity: q }}>?</div>
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 150,
                height: 12,
                borderRadius: 6,
                width: `${bridge * 100}%`,
                background: `linear-gradient(90deg, ${C.cobalt}, ${C.mint})`,
                boxShadow: `0 0 40px ${C.mint}88`,
              }}
            />
          </div>
          <Character look={MASON} expression={mood} pose="box" height={470} phase={1.3} />
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
