import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, display } from "../theme";
import { Window, Backdrop, BrowserShot, Chip, Eyebrow, Reveal, Title, useProgress } from "../ui";

const fadeOut = (frame: number, fps: number, at: number) =>
  interpolate(frame, [at * fps, (at + 0.4) * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

const STEPS: Array<[string, number]> = [["Link", -1], ["Funded", -1], ["Shipped", 0.4], ["Confirmed", 3.3], ["Paid", 5.0]];

const Step: React.FC<{ label: string; at: number; last: boolean }> = ({ label, at, last }) => {
  const prog = useProgress(Math.max(at, 0), 0.5);
  const p = at < 0 ? 1 : prog;
  const color = label === "Paid" ? C.mint : C.cobalt;
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, width: 220 }}>
        <div
          style={{
            width: 96, height: 96, borderRadius: 48, display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 48, fontWeight: 800, color: C.bg,
            background: p > 0.5 ? color : C.elevated, border: `3px solid ${p > 0.5 ? color : C.border}`,
            scale: String(1 + (p > 0 && p < 1 ? 0.12 : 0)), boxShadow: p > 0.5 ? `0 0 50px ${color}66` : "none",
          }}
        >
          {p > 0.5 ? "✓" : ""}
        </div>
        <div style={{ fontSize: 34, fontWeight: 600, color: p > 0.5 ? C.text : C.muted }}>{label}</div>
      </div>
      {!last && <div style={{ width: 70, height: 4, borderRadius: 2, background: p > 0.5 ? color : C.border, marginBottom: 50 }} />}
    </div>
  );
};

const Flag: React.FC<{ at: number; text: string }> = ({ at, text }) => (
  <Reveal at={at} y={16}>
    <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 36, padding: "18px 0", borderTop: `1px solid ${C.border}` }}>
      <span style={{ color: C.warning, fontSize: 34 }}>⚠</span> {text}
    </div>
  </Reveal>
);

// The solution in motion: happy path, dispute with bounded arbiter, proof.
export const Solution: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Backdrop glow={C.mint}>
      {/* 0 to 6.6s: ship, confirm, paid */}
      <Window from={0} to={6.8}>
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: fadeOut(frame, fps, 6.4) }}>
          <Reveal at={0}>
            <Title size={72} style={{ textAlign: "center", marginBottom: 90 }}>Nobody goes first. The contract does.</Title>
          </Reveal>
          <div style={{ display: "flex" }}>
            {STEPS.map(([l, at], i) => (
              <Step key={l} label={l} at={at} last={i === STEPS.length - 1} />
            ))}
          </div>
          <Reveal at={5.3} style={{ marginTop: 80 }}>
            <Chip color={C.mint} style={{ fontSize: 44 }}>Seller paid in seconds · 1% fee, only on release</Chip>
          </Reveal>
        </AbsoluteFill>
      </Window>

      {/* 6.8 to 15.2s: dispute, AI evidence, human arbiter */}
      <Window from={6.6} to={15.4}>
        <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", gap: 80, padding: "0 140px", opacity: fadeOut(frame, fps, 15.0) }}>
          <div style={{ flex: 1 }}>
            <Reveal at={6.8}>
              <Eyebrow color={C.warning}>If something goes wrong</Eyebrow>
            </Reveal>
            <Reveal at={7.3}>
              <div style={{ marginTop: 40, padding: "40px 50px", borderRadius: 30, background: C.surface, border: `1.5px solid ${C.border}` }}>
                <div style={{ fontFamily: display, fontWeight: 700, fontSize: 44, marginBottom: 16 }}>AI evidence review</div>
                <Flag at={8.0} text="Tracking says delivered in Denver, not Chicago" />
                <Flag at={8.6} text="Delivery date conflicts with the chat" />
                <Flag at={9.2} text="No proof of delivery uploaded" />
                <Reveal at={10.2}>
                  <div style={{ marginTop: 20, fontSize: 32, color: C.muted }}>AI flags. A human arbiter decides.</div>
                </Reveal>
              </div>
            </Reveal>
          </div>
          <div style={{ width: 640, display: "flex", flexDirection: "column", gap: 34 }}>
            <Reveal at={11.8}>
              <Chip color={C.mint} style={{ fontSize: 46, width: "100%", boxSizing: "border-box" }}>✓ Arbiter can split it</Chip>
            </Reveal>
            <Reveal at={13.0}>
              <Chip color={C.danger} style={{ fontSize: 46, width: "100%", boxSizing: "border-box" }}>✕ Arbiter can never take it</Chip>
            </Reveal>
          </div>
        </AbsoluteFill>
      </Window>

      {/* 15.4s on: every step is proof */}
      <Window from={15.3}>
        <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", gap: 70, padding: "0 110px" }}>
          <Reveal at={15.4} y={50}>
            <BrowserShot src="shots/verify.png" url="caparra.onrender.com/#/verify?c=6" width={1120} durSec={6} startSec={15.4} zoomTo={1.08} />
          </Reveal>
          <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
            <Reveal at={16.0}>
              <Title size={70}>Every step on Stellar.</Title>
            </Reveal>
            <Reveal at={17.4}>
              <div style={{ fontSize: 40, color: C.muted, lineHeight: 1.35 }}>A public receipt anyone can verify. No fake reviews, no deleted history.</div>
            </Reveal>
          </div>
        </AbsoluteFill>
      </Window>
    </Backdrop>
  );
};
