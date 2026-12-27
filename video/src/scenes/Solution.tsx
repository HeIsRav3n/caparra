import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { ARBITER, Character, Coin, EMMA, MASON, Truck, Vault } from "../characters";
import { C, display } from "../theme";
import { cue } from "../timeline";
import { Backdrop, BrowserShot, Chip, Eyebrow, Reveal, Title, useProgress, Window } from "../ui";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const Step: React.FC<{ label: string; at: number; color?: string }> = ({ label, at, color = C.cobalt }) => {
  const p = useProgress(Math.max(at, 0), 0.4);
  const on = at < 0 || p > 0.5;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, fontWeight: 600, color: on ? C.text : C.muted }}>
      <div style={{ width: 44, height: 44, borderRadius: 22, background: on ? color : C.elevated, color: C.bg, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, boxShadow: on ? `0 0 30px ${color}88` : "none" }}>
        {on ? "✓" : ""}
      </div>
      {label}
    </div>
  );
};

const Flag: React.FC<{ at: number; text: string }> = ({ at, text }) => (
  <Reveal at={at} y={14}>
    <div style={{ display: "flex", gap: 18, fontSize: 32, padding: "16px 0", borderTop: `1px solid ${C.border}` }}>
      <span style={{ color: C.warning }}>⚠</span> {text}
    </div>
  </Reveal>
);

export const Solution: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = frame / fps;
  const [ships, confirms, wrong, split, proof] = [0, 1, 2, 3, 4].map((i) => cue("solution", i));
  const out = (at: number) => interpolate(frame, [at * fps, (at + 0.35) * fps], [1, 0], clamp);

  const truckX = interpolate(s, [ships + 0.3, confirms + 0.4], [-400, 1230], clamp);
  const payT = interpolate(s, [confirms + 1.6, confirms + 3.0], [0, 1], clamp);

  return (
    <Backdrop glow={C.mint}>
      {/* Ship, confirm, paid */}
      <Window from={0} to={wrong}>
        <AbsoluteFill style={{ opacity: out(wrong - 0.35) }}>
          <div style={{ position: "absolute", top: 70, width: "100%", display: "flex", justifyContent: "center", gap: 46 }}>
            <Step label="Link" at={-1} />
            <Step label="Funded" at={-1} />
            <Step label="Shipped" at={ships + 0.4} />
            <Step label="Delivered" at={confirms} />
            <Step label="Paid" at={confirms + 2.9} color={C.mint} />
          </div>
          <div style={{ position: "absolute", left: 120, bottom: 50 }}>
            <Character look={MASON} expression="happy" pose={s < confirms ? "box" : "cheer"} height={480} />
          </div>
          <div style={{ position: "absolute", left: 760, top: 330 }}>
            <Vault size={330} open={payT} />
          </div>
          <div style={{ position: "absolute", right: 120, bottom: 50 }}>
            <Character look={EMMA} expression={s >= confirms ? "delighted" : "neutral"} pose={s >= confirms ? "box" : "phone"} height={480} phase={0.6} />
          </div>
          <div style={{ position: "absolute", left: truckX, bottom: 20 }}>
            <Truck size={300} />
          </div>
          {[0, 1, 2].map((k) => {
            const t = Math.min(1, Math.max(0, payT * 1.4 - k * 0.2));
            return (
              <div key={k} style={{ position: "absolute", left: interpolate(t, [0, 1], [900, 300]) - 35, top: interpolate(t, [0, 0.5, 1], [470, 300, 560]) - 35, opacity: t > 0 && t < 1 ? 1 : 0 }}>
                <Coin size={70} />
              </div>
            );
          })}
          <Reveal at={confirms + 3.0} style={{ position: "absolute", top: 200, width: "100%", textAlign: "center" }}>
            <Chip color={C.mint} style={{ fontSize: 44 }}>Mason paid in seconds · 1% fee, only on release</Chip>
          </Reveal>
        </AbsoluteFill>
      </Window>

      {/* Dispute: AI lines up evidence, a human arbiter decides */}
      <Window from={wrong - 0.1} to={proof}>
        <AbsoluteFill style={{ opacity: out(proof - 0.35) }}>
          <Reveal at={wrong} style={{ position: "absolute", top: 70, left: 140 }}>
            <Eyebrow color={C.warning}>If something goes wrong</Eyebrow>
          </Reveal>
          <Reveal at={wrong + 0.3} y={40} style={{ position: "absolute", left: 160, bottom: 50 }}>
            <Character look={ARBITER} expression="neutral" pose="scales" height={560} />
            <div style={{ textAlign: "center", fontFamily: display, fontWeight: 700, fontSize: 36 }}>Human arbiter</div>
          </Reveal>
          <Reveal at={wrong + 0.6} style={{ position: "absolute", left: 720, top: 180, width: 1040 }}>
            <div style={{ padding: "36px 46px", borderRadius: 30, background: C.surface, border: `1.5px solid ${C.border}` }}>
              <div style={{ fontFamily: display, fontWeight: 700, fontSize: 42, marginBottom: 12 }}>✨ AI evidence review</div>
              <Flag at={wrong + 1.2} text="Tracking says delivered in Denver, not Chicago" />
              <Flag at={wrong + 1.8} text="Delivery date conflicts with the chat" />
              <Flag at={wrong + 2.4} text="No proof of delivery uploaded" />
              <div style={{ marginTop: 14, fontSize: 28, color: C.muted }}>AI flags conflicts. It never decides.</div>
            </div>
          </Reveal>
          <div style={{ position: "absolute", left: 720, top: 760, display: "flex", gap: 24 }}>
            <Reveal at={split}>
              <Chip color={C.mint} style={{ fontSize: 40 }}>✓ Can split the money</Chip>
            </Reveal>
            <Reveal at={split + 1.4}>
              <Chip color={C.danger} style={{ fontSize: 40 }}>✕ Can never take it</Chip>
            </Reveal>
          </div>
        </AbsoluteFill>
      </Window>

      {/* Every step is public proof */}
      <Window from={proof - 0.1}>
        <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", gap: 60, padding: "0 100px" }}>
          <Reveal at={proof} y={40}>
            <BrowserShot src="shots/verify.png" url="caparra.onrender.com/#/verify?c=6" width={1150} durSec={5} startSec={proof} zoomTo={1.08} />
          </Reveal>
          <div>
            <Reveal at={proof + 0.4}>
              <Title size={70}>Every step on Stellar.</Title>
            </Reveal>
            <Reveal at={proof + 1.4}>
              <div style={{ fontSize: 38, color: C.muted, lineHeight: 1.35, marginTop: 24 }}>A public receipt anyone can verify.</div>
            </Reveal>
          </div>
        </AbsoluteFill>
      </Window>
    </Backdrop>
  );
};
