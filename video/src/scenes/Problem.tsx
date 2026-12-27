import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, display } from "../theme";
import { Backdrop, Eyebrow, Reveal, Source, useProgress } from "../ui";

const Bubble: React.FC<{ at: number; side: "left" | "right"; who: string; text: string }> = ({ at, side, who, text }) => {
  const p = useProgress(at, 0.5);
  return (
    <div style={{ alignSelf: side === "left" ? "flex-start" : "flex-end", opacity: p, scale: String(0.9 + p * 0.1), transformOrigin: side === "left" ? "0% 100%" : "100% 100%" }}>
      <div style={{ fontSize: 26, color: C.muted, marginBottom: 10, textAlign: side }}>{who}</div>
      <div
        style={{
          fontSize: 56,
          fontWeight: 600,
          padding: "30px 44px",
          borderRadius: 36,
          borderBottomLeftRadius: side === "left" ? 8 : 36,
          borderBottomRightRadius: side === "right" ? 8 : 36,
          background: side === "left" ? C.elevated : `${C.cobalt}33`,
          border: `1.5px solid ${side === "left" ? C.border : `${C.cobalt}77`}`,
        }}
      >
        {text}
      </div>
    </div>
  );
};

const Counter: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const v = interpolate(frame, [at * fps, (at + 2.2) * fps], [0, 1.03], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <span>${v.toFixed(2)} trillion</span>;
};

// The first-move problem, then the cost of getting it wrong.
export const Problem: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const out = interpolate(frame, [9.4 * fps, 9.9 * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const statIn = useProgress(9.8, 0.6);
  return (
    <Backdrop glow={C.danger}>
      <AbsoluteFill style={{ padding: "110px 200px", opacity: out }}>
        <Reveal at={3.9}>
          <Eyebrow color={C.warning}>The first-move problem</Eyebrow>
        </Reveal>
        <div style={{ display: "flex", flexDirection: "column", gap: 50, marginTop: 70 }}>
          <Bubble at={0.2} side="left" who="Buyer" text="I won't pay until you ship." />
          <Bubble at={1.9} side="right" who="Seller" text="I won't ship until you pay." />
        </div>
        <Reveal at={7.0} style={{ position: "absolute", left: 200, bottom: 110 }}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 64 }}>
            Whoever blinks first takes <span style={{ color: C.danger }}>all the risk.</span>
          </div>
        </Reveal>
      </AbsoluteFill>

      <AbsoluteFill style={{ justifyContent: "center", padding: "0 200px", opacity: statIn }}>
        <div style={{ fontSize: 40, color: C.muted, marginBottom: 20 }}>Lost to scams worldwide in a single year</div>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: 200, letterSpacing: -6, lineHeight: 1, color: C.text }}>
          <Counter at={10.0} />
        </div>
        <Reveal at={15.8} style={{ marginTop: 50 }}>
          <div style={{ fontFamily: display, fontWeight: 700, fontSize: 76 }}>
            Only <span style={{ color: C.danger }}>4%</span> got it back.
          </div>
        </Reveal>
        <Source>Source: Global Anti-Scam Alliance and Feedzai, Global State of Scams 2024 (survey estimate)</Source>
      </AbsoluteFill>
    </Backdrop>
  );
};
