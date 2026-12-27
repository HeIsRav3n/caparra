import { AbsoluteFill } from "remotion";
import { Character, EMMA, MASON } from "../characters";
import { C, body, display } from "../theme";
import { Backdrop, Reveal } from "../ui";

export const Outro: React.FC = () => (
  <Backdrop>
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 150, textAlign: "center" }}>
      <Reveal at={0.1}>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: 170, letterSpacing: 14 }}>CAPARRA</div>
      </Reveal>
      <Reveal at={0.9}>
        <div style={{ fontFamily: display, fontWeight: 700, fontSize: 66 }}>
          Nobody goes first. <span style={{ color: C.mint }}>Everything is proven.</span>
        </div>
      </Reveal>
      <Reveal at={2.2}>
        <div style={{ fontFamily: body, fontSize: 36, color: C.muted, marginTop: 50, display: "flex", gap: 46 }}>
          <span>caparra.onrender.com</span>
          <span style={{ color: C.ice }}>@iCaparra_bot</span>
          <span>Built on Stellar</span>
        </div>
      </Reveal>
    </AbsoluteFill>
    <Reveal at={0.4} y={60} style={{ position: "absolute", left: 140, bottom: 30 }}>
      <Character look={EMMA} expression="happy" pose="wave" height={400} />
    </Reveal>
    <Reveal at={0.6} y={60} style={{ position: "absolute", right: 140, bottom: 30 }}>
      <Character look={MASON} expression="happy" pose="wave" height={400} phase={0.7} flip />
    </Reveal>
  </Backdrop>
);
