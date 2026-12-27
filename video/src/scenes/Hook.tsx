import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, display } from "../theme";
import { Backdrop, useProgress } from "../ui";

const WORDS = "Online, someone always has to go first.".split(" ");

const Word: React.FC<{ w: string; i: number }> = ({ w, i }) => {
  const p = useProgress(0.15 + i * 0.28, 0.45);
  return <span style={{ display: "inline-block", marginRight: 26, opacity: p, translate: `0px ${(1 - p) * 30}px` }}>{w}</span>;
};

// 0 to ~7s. Line one word by word, then the answer lands.
export const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const answer = useProgress(3.0, 0.7);
  const dim = interpolate(frame, [3.0 * fps, 3.6 * fps], [1, 0.45], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const underline = useProgress(4.2, 0.8);
  return (
    <Backdrop>
      <AbsoluteFill style={{ justifyContent: "center", padding: "0 160px" }}>
        <div style={{ fontFamily: display, fontWeight: 700, fontSize: 92, letterSpacing: -2, lineHeight: 1.1, opacity: dim }}>
          {WORDS.map((w, i) => (
            <Word key={i} w={w} i={i} />
          ))}
        </div>
        <div
          style={{
            marginTop: 40,
            fontFamily: display,
            fontWeight: 800,
            fontSize: 120,
            letterSpacing: -3,
            lineHeight: 1.05,
            opacity: answer,
            scale: String(0.94 + answer * 0.06),
            transformOrigin: "0% 50%",
          }}
        >
          <span style={{ color: C.cobalt }}>Caparra</span> makes sure
          <br />
          <span style={{ position: "relative" }}>
            nobody does.
            <span style={{ position: "absolute", left: 0, bottom: -6, height: 10, borderRadius: 5, width: `${underline * 100}%`, background: `linear-gradient(90deg, ${C.cobalt}, ${C.ice})` }} />
          </span>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
