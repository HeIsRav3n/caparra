import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, body, display } from "./theme";

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** 0 → 1 over `dur` seconds starting at `at` seconds. */
export const useProgress = (at: number, dur = 0.6) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return interpolate(frame, [at * fps, (at + dur) * fps], [0, 1], { ...clamp, easing: ease });
};

/** Fades and rises its children in at `at` seconds. */
export const Reveal: React.FC<{ at: number; dur?: number; y?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ at, dur = 0.6, y = 28, style, children }) => {
  const p = useProgress(at, dur);
  return <div style={{ opacity: p, translate: `0px ${(1 - p) * y}px`, ...style }}>{children}</div>;
};

/** Background used by every scene: navy with a soft cobalt glow. */
export const Backdrop: React.FC<{ children: React.ReactNode; glow?: string }> = ({ children, glow = C.cobalt }) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(1200px 700px at 75% 20%, ${glow}22, transparent 60%), radial-gradient(900px 600px at 10% 90%, ${C.ice}14, transparent 60%), ${C.bg}`,
      color: C.text,
      fontFamily: body,
    }}
  >
    {children}
  </AbsoluteFill>
);

export const Eyebrow: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = C.ice }) => (
  <div
    style={{
      display: "inline-block",
      fontFamily: body,
      fontWeight: 600,
      fontSize: 26,
      letterSpacing: 4,
      textTransform: "uppercase",
      color,
      border: `1.5px solid ${color}55`,
      borderRadius: 999,
      padding: "10px 24px",
    }}
  >
    {children}
  </div>
);

export const Title: React.FC<{ children: React.ReactNode; size?: number; color?: string; style?: React.CSSProperties }> = ({ children, size = 88, color = C.text, style }) => (
  <div style={{ fontFamily: display, fontWeight: 800, fontSize: size, lineHeight: 1.08, letterSpacing: -2, color, ...style }}>{children}</div>
);

/** Shows children only between `from` and `to` seconds, without shifting time (unlike Sequence). */
export const Window: React.FC<{ from: number; to?: number; children: React.ReactNode }> = ({ from, to = Infinity, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from * fps || frame >= to * fps) return null;
  return <>{children}</>;
};

/** A browser window showing a real Caparra screenshot, with a slow push-in. */
export const BrowserShot: React.FC<{ src: string; url: string; width: number; zoomFrom?: number; zoomTo?: number; durSec: number; startSec?: number }> = ({ src, url, width, zoomFrom = 1, zoomTo = 1.06, durSec, startSec = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const z = interpolate(frame, [startSec * fps, (startSec + durSec) * fps], [zoomFrom, zoomTo], clamp);
  return (
    <div
      style={{
        width,
        borderRadius: 22,
        overflow: "hidden",
        border: `1.5px solid ${C.border}`,
        background: C.surface,
        boxShadow: `0 40px 120px rgba(0,0,0,0.55), 0 0 0 1px ${C.cobalt}22`,
      }}
    >
      <div style={{ height: 52, display: "flex", alignItems: "center", gap: 10, padding: "0 20px", background: C.elevated }}>
        {["#ff6b6b", "#f0c078", "#5fd3a5"].map((c) => (
          <div key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c }} />
        ))}
        <div style={{ marginLeft: 18, flex: 1, height: 32, borderRadius: 10, background: C.bg2, color: C.muted, fontSize: 20, display: "flex", alignItems: "center", padding: "0 16px" }}>
          🔒 {url}
        </div>
      </div>
      <div style={{ overflow: "hidden", aspectRatio: "1600 / 1000" }}>
        <Img src={staticFile(src)} style={{ width: "100%", display: "block", scale: String(z), transformOrigin: "50% 30%" }} />
      </div>
    </div>
  );
};

export const Chip: React.FC<{ children: React.ReactNode; color?: string; style?: React.CSSProperties }> = ({ children, color = C.cobalt, style }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 12,
      fontSize: 32,
      fontWeight: 600,
      color: C.text,
      background: `${color}1f`,
      border: `1.5px solid ${color}66`,
      borderRadius: 18,
      padding: "16px 26px",
      ...style,
    }}
  >
    {children}
  </div>
);

export const Source: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ position: "absolute", left: 120, bottom: 60, fontSize: 22, color: C.muted }}>{children}</div>
);
