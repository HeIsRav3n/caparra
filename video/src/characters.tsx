import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "./theme";

/**
 * Caparra's illustrated cast. Flat vector style: bold rounded shapes, no
 * outlines, one soft floor shadow, brand-palette clothing, warm skin tones.
 * See .claude/skills/caparra-video/SKILL.md for the style rules.
 */
export type Expression = "happy" | "worried" | "neutral" | "delighted";
export type Pose = "idle" | "phone" | "box" | "wave" | "scales" | "cheer";

export type Look = {
  skin: string;
  hair: string;
  hairStyle: "bob" | "short" | "bun" | "curly";
  top: string;
  bottom: string;
  shoes: string;
  accent: string;
  extra?: "earrings" | "beard" | "glasses";
};

/** Darken a #rrggbb colour by a factor (0..1). */
const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(v * f).toString(16).padStart(2, "0");
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
};

export const EMMA: Look = { skin: "#f2c4a0", hair: "#3b2a24", hairStyle: "bob", top: C.cobalt, bottom: "#24345f", shoes: "#f2f6ff", accent: C.ice, extra: "earrings" };
export const MASON: Look = { skin: "#8d5a3b", hair: "#1c1410", hairStyle: "short", top: C.mint, bottom: "#1e3a4a", shoes: "#0b1733", accent: "#f0c078", extra: "beard" };
export const ARBITER: Look = { skin: "#c98e62", hair: "#d9dde6", hairStyle: "curly", top: "#f0c078", bottom: "#33405c", shoes: "#0b1733", accent: C.cobalt, extra: "glasses" };

const Hair: React.FC<{ look: Look }> = ({ look }) => {
  const h = look.hair;
  switch (look.hairStyle) {
    case "bob":
      return (
        <g fill={h}>
          <path d="M56 96 C54 52 146 52 144 96 L146 128 C140 132 132 130 130 124 L130 92 C118 84 84 84 70 92 L70 124 C68 130 60 132 54 128 Z" />
          <path d="M62 80 C78 50 128 48 140 82 C120 70 92 68 62 80 Z" />
          <path d="M78 66 C92 58 112 58 124 64" stroke="#fff" strokeOpacity="0.18" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>
      );
    case "short":
      return <path fill={h} d="M60 90 C58 52 142 52 140 90 C132 76 112 70 100 72 C86 70 68 76 60 90 Z" />;
    case "bun":
      return (
        <g fill={h}>
          <circle cx="100" cy="46" r="18" />
          <path d="M58 94 C56 56 144 56 142 94 C130 78 70 78 58 94 Z" />
        </g>
      );
    case "curly":
      return (
        <g fill={h}>
          {[60, 76, 92, 108, 124, 140].map((x, i) => (
            <circle key={x} cx={x} cy={i % 2 ? 66 : 74} r="16" />
          ))}
        </g>
      );
  }
};

const Face: React.FC<{ expression: Expression; blink: number }> = ({ expression, blink }) => {
  const mouth = {
    happy: "M88 112 Q100 122 112 112",
    delighted: "M86 110 Q100 128 114 110 Z",
    worried: "M89 118 Q100 110 111 118",
    neutral: "M90 115 L110 115",
  }[expression];
  return (
    <g>
      {[86, 114].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="100" rx="5" ry={6 * blink} fill="#1a1a2e" />
          {blink > 0.5 && <circle cx={x + 1.8} cy="97.5" r="1.7" fill="#fff" />}
        </g>
      ))}
      {expression !== "worried" && (
        <g stroke="#1a1a2e" strokeWidth="3" strokeLinecap="round" opacity="0.7">
          <path d={expression === "delighted" ? "M79 85 Q86 80 93 84" : "M79 87 Q86 84 93 86"} fill="none" />
          <path d={expression === "delighted" ? "M107 84 Q114 80 121 85" : "M107 86 Q114 84 121 87"} fill="none" />
        </g>
      )}
      <path d="M99 103 Q96 110 101 111" stroke="#00000033" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {expression === "worried" && (
        <g stroke="#1a1a2e" strokeWidth="3" strokeLinecap="round">
          <path d="M79 88 L92 85" />
          <path d="M121 88 L108 85" />
        </g>
      )}
      {(expression === "happy" || expression === "delighted") && (
        <g fill="#ff8f9a" opacity="0.45">
          <circle cx="78" cy="110" r="6" />
          <circle cx="122" cy="110" r="6" />
        </g>
      )}
      <path d={mouth} stroke="#1a1a2e" strokeWidth="3.5" strokeLinecap="round" fill={expression === "delighted" ? "#7a2e3a" : "none"} />
    </g>
  );
};

/** Hand targets per pose: [left, right] in the 200x360 character box. */
const HANDS: Record<Pose, [[number, number], [number, number]]> = {
  idle: [[52, 238], [148, 238]],
  phone: [[52, 238], [122, 168]],
  box: [[66, 214], [134, 214]],
  wave: [[52, 238], [162, 92]],
  scales: [[52, 238], [176, 150]],
  cheer: [[40, 96], [160, 96]],
};

const Prop: React.FC<{ pose: Pose; look: Look; glow: number }> = ({ pose, look, glow }) => {
  if (pose === "phone")
    return (
      <g>
        <rect x="108" y="138" width="30" height="50" rx="6" fill="#0b1733" />
        <rect x="111" y="142" width="24" height="40" rx="3" fill={look.accent} opacity={0.6 + glow * 0.4} />
      </g>
    );
  if (pose === "box")
    return (
      <g>
        <rect x="58" y="186" width="84" height="64" rx="6" fill="#c8915a" />
        <rect x="58" y="186" width="84" height="14" fill="#a87447" />
        <rect x="94" y="186" width="12" height="64" fill="#e8c07a" />
      </g>
    );
  if (pose === "scales")
    return (
      <g stroke={C.warning} strokeWidth="4" fill="none" strokeLinecap="round">
        <path d="M176 150 L176 92" />
        <path d="M146 98 L206 98" />
        <path d="M146 98 L134 126 L158 126 Z" fill={`${C.warning}55`} />
        <path d="M206 98 L194 126 L218 126 Z" fill={`${C.warning}55`} />
      </g>
    );
  return null;
};

export const Character: React.FC<{
  look: Look;
  expression?: Expression;
  pose?: Pose;
  height?: number;
  flip?: boolean;
  /** Seconds offset so a group of characters does not bob in unison. */
  phase?: number;
  style?: React.CSSProperties;
}> = ({ look, expression = "neutral", pose = "idle", height = 520, flip = false, phase = 0, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps + phase;
  const bob = Math.sin(t * 2.2) * 3;
  // Blink for ~0.12s every 3.4s.
  const cycle = (t % 3.4) / 3.4;
  const blink = cycle > 0.965 ? 0.1 : 1;
  const wave = pose === "wave" ? Math.sin(t * 9) * 10 : 0;
  const glow = (Math.sin(t * 4) + 1) / 2;
  const [[lx, ly], [rx, ry]] = HANDS[pose];
  const rxw = rx + wave;
  return (
    <svg viewBox="0 0 200 360" style={{ height, overflow: "visible", scale: flip ? "-1 1" : undefined, ...style }}>
      <ellipse cx="100" cy="350" rx="62" ry="9" fill="#000" opacity="0.35" />
      <g transform={`translate(0 ${bob})`}>
        {/* legs */}
        <rect x="72" y="238" width="24" height="100" rx="12" fill={look.bottom} />
        <rect x="104" y="238" width="24" height="100" rx="12" fill={look.bottom} />
        <rect x="64" y="326" width="36" height="16" rx="8" fill={look.shoes} />
        <rect x="100" y="326" width="36" height="16" rx="8" fill={look.shoes} />
        <rect x="64" y="338" width="36" height="5" rx="2.5" fill={shade(look.shoes === "#f2f6ff" ? "#c9d3e8" : "#3a4a6a", 1)} />
        <rect x="100" y="338" width="36" height="5" rx="2.5" fill={shade(look.shoes === "#f2f6ff" ? "#c9d3e8" : "#3a4a6a", 1)} />
        {/* back arm */}
        <path d={`M72 156 Q${(72 + lx) / 2 - 8} ${(156 + ly) / 2} ${lx} ${ly}`} stroke={shade(look.top, 0.78)} strokeWidth="20" strokeLinecap="round" fill="none" />
        <circle cx={lx} cy={ly} r="11" fill={look.skin} />
        {/* torso */}
        <path d="M62 166 Q62 140 88 138 L112 138 Q138 140 138 166 L134 248 Q100 258 66 248 Z" fill={look.top} />
        <path d="M66 248 Q100 258 134 248 L135 236 Q100 246 65 236 Z" fill={shade(look.top, 0.8)} />
        <path d="M120 142 Q136 150 136 170 L132 244 Q126 246 120 247 Z" fill="#000" opacity="0.08" />
        <path d="M86 139 L100 162 L114 139 Z" fill={look.skin} />
        <path d="M84 138 L100 164 L116 138" stroke={shade(look.top, 0.72)} strokeWidth="4" fill="none" strokeLinejoin="round" />
        <rect x="68" y="244" width="64" height="8" rx="4" fill={shade(look.bottom, 0.7)} />
        {/* neck and head */}
        <rect x="90" y="120" width="20" height="24" rx="8" fill={look.skin} />
        <circle cx="61" cy="100" r="8" fill={shade(look.skin, 0.9)} />
        <circle cx="139" cy="100" r="8" fill={shade(look.skin, 0.9)} />
        <circle cx="100" cy="96" r="40" fill={look.skin} />
        {look.extra === "beard" && <path d="M64 104 Q66 140 100 140 Q134 140 136 104 Q128 124 100 126 Q72 124 64 104 Z" fill={look.hair} opacity="0.9" />}
        <Hair look={look} />
        <Face expression={expression} blink={blink} />
        {look.extra === "earrings" && (
          <g fill={look.accent}>
            <circle cx="60" cy="114" r="4.5" />
            <circle cx="140" cy="114" r="4.5" />
          </g>
        )}
        {look.extra === "glasses" && (
          <g stroke="#1a1a2e" strokeWidth="3" fill="#ffffff22">
            <circle cx="86" cy="100" r="11" />
            <circle cx="114" cy="100" r="11" />
            <path d="M97 100 L103 100" />
          </g>
        )}
        <Prop pose={pose} look={look} glow={glow} />
        {/* front arm */}
        <path d={`M128 156 Q${(128 + rxw) / 2 + 8} ${(156 + ry) / 2} ${rxw} ${ry}`} stroke={look.top} strokeWidth="20" strokeLinecap="round" fill="none" />
        <circle cx={rxw} cy={ry} r="11" fill={look.skin} />
      </g>
    </svg>
  );
};

/** A floating speech bubble above a character. */
export const SpeechBubble: React.FC<{ children: React.ReactNode; side?: "left" | "right"; tone?: string; style?: React.CSSProperties }> = ({ children, side = "left", tone = C.elevated, style }) => (
  <div style={{ position: "relative", ...style }}>
    <div style={{ background: tone, border: `1.5px solid ${C.border}`, borderRadius: 32, padding: "26px 36px", fontSize: 44, fontWeight: 600, color: C.text, boxShadow: "0 20px 60px rgba(0,0,0,0.4)" }}>
      {children}
    </div>
    <div
      style={{
        position: "absolute",
        bottom: -18,
        [side === "left" ? "left" : "right"]: 60,
        width: 0,
        height: 0,
        borderLeft: "18px solid transparent",
        borderRight: "18px solid transparent",
        borderTop: `20px solid ${tone}`,
      }}
    />
  </div>
);

/** The escrow vault: a rounded safe with a glowing Stellar-blue dial. */
export const Vault: React.FC<{ size?: number; open?: number }> = ({ size = 420, open = 0 }) => {
  const frame = useCurrentFrame();
  const spin = interpolate(frame % 120, [0, 120], [0, 360]);
  return (
    <svg viewBox="0 0 240 240" style={{ width: size, height: size, overflow: "visible" }}>
      <ellipse cx="120" cy="228" rx="90" ry="10" fill="#000" opacity="0.35" />
      <rect x="20" y="20" width="200" height="196" rx="34" fill={C.elevated} />
      <rect x="34" y="34" width="172" height="168" rx="24" fill={C.surface} stroke={`${C.mint}88`} strokeWidth="3" />
      <g transform={`rotate(${spin * (1 - open)} 120 118)`}>
        <circle cx="120" cy="118" r="44" fill={C.bg2} stroke={C.cobalt} strokeWidth="6" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <rect key={a} x="117" y="78" width="6" height="14" rx="3" fill={C.ice} transform={`rotate(${a} 120 118)`} />
        ))}
        <circle cx="120" cy="118" r="12" fill={C.mint} />
      </g>
      <rect x="212" y="70" width="12" height="40" rx="6" fill={C.muted} />
      <rect x="212" y="130" width="12" height="40" rx="6" fill={C.muted} />
    </svg>
  );
};

/** A coin with the asset code, for money-in-motion moments. */
export const Coin: React.FC<{ label?: string; size?: number }> = ({ label = "$", size = 90 }) => (
  <svg viewBox="0 0 100 100" style={{ width: size, height: size }}>
    <circle cx="50" cy="50" r="46" fill="#e8b96d" />
    <circle cx="50" cy="50" r="36" fill="#f0c078" stroke="#c99540" strokeWidth="4" />
    <text x="50" y="62" textAnchor="middle" fontSize="34" fontWeight="800" fill="#8a5d1c" fontFamily="sans-serif">{label}</text>
  </svg>
);

/** A delivery truck that drives across the frame. */
export const Truck: React.FC<{ size?: number }> = ({ size = 360 }) => {
  const frame = useCurrentFrame();
  const wheel = (frame * 12) % 360;
  return (
    <svg viewBox="0 0 220 120" style={{ width: size, overflow: "visible" }}>
      <rect x="10" y="20" width="130" height="70" rx="10" fill={C.cobalt} />
      <rect x="20" y="32" width="54" height="22" rx="5" fill={C.ice} opacity="0.85" />
      <path d="M140 42 L180 42 L205 66 L205 90 L140 90 Z" fill="#5f7fe0" />
      <rect x="152" y="50" width="30" height="20" rx="4" fill={C.ice} />
      {[50, 170].map((x) => (
        <g key={x} transform={`rotate(${wheel} ${x} 94)`}>
          <circle cx={x} cy="94" r="16" fill="#0b1733" />
          <rect x={x - 2} y="82" width="4" height="24" fill={C.muted} />
        </g>
      ))}
    </svg>
  );
};
