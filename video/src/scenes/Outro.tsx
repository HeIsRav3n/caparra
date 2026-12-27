import { AbsoluteFill } from "remotion";
import { C, body, display } from "../theme";
import { Backdrop, Reveal } from "../ui";

export const Outro: React.FC = () => (
  <Backdrop>
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
      <Reveal at={0.1}>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: 190, letterSpacing: 14, color: C.text }}>CAPARRA</div>
      </Reveal>
      <Reveal at={0.9}>
        <div style={{ fontFamily: display, fontWeight: 700, fontSize: 72, marginTop: 10 }}>
          Nobody goes first. <span style={{ color: C.mint }}>Everything is proven.</span>
        </div>
      </Reveal>
      <Reveal at={2.2}>
        <div style={{ fontFamily: body, fontSize: 38, color: C.muted, marginTop: 70, display: "flex", gap: 50 }}>
          <span>caparra.onrender.com</span>
          <span style={{ color: C.ice }}>@iCaparra_bot</span>
          <span>Built on Stellar</span>
        </div>
      </Reveal>
    </AbsoluteFill>
  </Backdrop>
);
