import { AbsoluteFill, Audio, staticFile, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const Intro = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rise = spring({ frame, fps, config: { damping: 200 } });
  const tagline = interpolate(frame, [30, 60], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "#0b0d10", color: "#f4f4f5", justifyContent: "center", alignItems: "center", fontFamily: "Inter, system-ui, sans-serif" }}>
      <Audio src={staticFile("vo/intro.wav")} />
      <div style={{ fontSize: 180, fontWeight: 800, letterSpacing: 12, transform: `translateY(${(1 - rise) * 60}px)`, opacity: rise }}>CAPARRA</div>
      <div style={{ fontSize: 56, marginTop: 24, opacity: tagline }}>Trust should be programmable.</div>
    </AbsoluteFill>
  );
};
