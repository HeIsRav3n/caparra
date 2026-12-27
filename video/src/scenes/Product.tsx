import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, display } from "../theme";
import { Window, Backdrop, BrowserShot, Chip, Reveal, Title, useProgress } from "../ui";

const fadeOut = (frame: number, fps: number, at: number) =>
  interpolate(frame, [at * fps, (at + 0.4) * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

const PLACES = ["Chicago", "Berlin", "São Paulo", "Lagos", "Jakarta", "Tokyo", "London", "Mumbai"];

// The product: one protected link, funded by anyone, held by a contract.
export const Product: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vault = useProgress(12.5, 0.7);
  return (
    <Backdrop>
      {/* 0 to 3.5s: the concept line */}
      <AbsoluteFill style={{ justifyContent: "center", padding: "0 180px", opacity: fadeOut(frame, fps, 3.3) }}>
        <Reveal at={0.1}>
          <Title size={96}>
            Caparra turns a deal between strangers into <span style={{ color: C.mint }}>verifiable proof.</span>
          </Title>
        </Reveal>
      </AbsoluteFill>

      {/* 3.6 to 10s: create the link, share it anywhere */}
      <Window from={3.6} to={10.2}>
        <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", gap: 70, padding: "0 110px", opacity: fadeOut(frame, fps, 9.8) }}>
          <Reveal at={3.6} y={50}>
            <BrowserShot src="shots/create.png" url="caparra.onrender.com/#/create" width={1060} durSec={6.6} startSec={3.6} />
          </Reveal>
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            <Reveal at={4.6}>
              <Title size={64}>One protected link.</Title>
            </Reveal>
            <Reveal at={5.4}>
              <Chip color={C.ice} style={{ fontSize: 26, fontFamily: "monospace" }}>caparra.onrender.com/#/s/12/buyer</Chip>
            </Reveal>
            <div style={{ display: "flex", gap: 18, marginTop: 20 }}>
              {["A chat", "A comment", "A bio"].map((t, i) => (
                <Reveal key={t} at={7.8 + i * 0.55}>
                  <Chip>{t}</Chip>
                </Reveal>
              ))}
            </div>
          </div>
        </AbsoluteFill>
      </Window>

      {/* 10.2 to 12.4s: anyone, anywhere */}
      <Window from={10.1} to={12.7}>
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: fadeOut(frame, fps, 12.3) }}>
          <Reveal at={10.2}>
            <Title size={110} style={{ textAlign: "center" }}>
              Anyone. <span style={{ color: C.ice }}>Anywhere.</span>
            </Title>
          </Reveal>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 16, marginTop: 60, width: 1780 }}>
            {PLACES.map((p, i) => (
              <Reveal key={p} at={10.5 + i * 0.12} y={16}>
                <Chip color={C.cobalt} style={{ fontSize: 26, padding: "12px 20px" }}>📍 {p}</Chip>
              </Reveal>
            ))}
          </div>
        </AbsoluteFill>
      </Window>

      {/* 12.5s on: the money waits in the contract */}
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: vault }}>
        <div
          style={{
            width: 1100,
            padding: "60px 70px",
            borderRadius: 36,
            background: `linear-gradient(160deg, ${C.elevated}, ${C.surface})`,
            border: `2px solid ${C.mint}66`,
            boxShadow: `0 0 120px ${C.mint}22`,
            scale: String(0.94 + vault * 0.06),
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontFamily: display, fontWeight: 700, fontSize: 52 }}>🔒 Held by a Stellar smart contract</div>
          </div>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 150, marginTop: 30, color: C.mint, letterSpacing: -4 }}>500 USDC</div>
          <Reveal at={14.6}>
            <div style={{ fontSize: 44, color: C.muted, marginTop: 10 }}>
              Not with the seller. <span style={{ color: C.text }}>Not with Caparra.</span> In code anyone can check.
            </div>
          </Reveal>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
