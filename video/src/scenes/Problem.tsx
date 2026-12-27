import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Character, EMMA, MASON, SpeechBubble } from "../characters";
import { C, display } from "../theme";
import { cue } from "../timeline";
import { Backdrop, Eyebrow, Reveal, Source, useProgress } from "../ui";

const Name: React.FC<{ name: string; role: string }> = ({ name, role }) => (
  <div style={{ textAlign: "center", marginTop: 8 }}>
    <div style={{ fontFamily: display, fontWeight: 700, fontSize: 40 }}>{name}</div>
    <div style={{ fontSize: 26, color: C.muted }}>{role}</div>
  </div>
);

const Counter: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const v = interpolate(frame, [at * fps, (at + 2.4) * fps], [0, 1.03], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <span>${v.toFixed(2)} trillion</span>;
};

export const Problem: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [meet, pay, ship, standoff, stat, back] = [0, 1, 2, 3, 4, 5].map((i) => cue("problem", i));
  const emmaIn = useProgress(meet, 0.8);
  const masonIn = useProgress(meet + 1.6, 0.8);
  const bubblesOut = interpolate(frame, [standoff * fps, (standoff + 0.4) * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const castOut = interpolate(frame, [(stat - 0.4) * fps, stat * fps], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const statIn = useProgress(stat, 0.6);
  return (
    <Backdrop glow={C.danger}>
      <AbsoluteFill style={{ opacity: castOut }}>
        <Reveal at={standoff + 0.2} style={{ position: "absolute", top: 90, width: "100%", textAlign: "center" }}>
          <Eyebrow color={C.warning}>The first-move problem</Eyebrow>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 76, marginTop: 34 }}>
            Whoever blinks first takes <span style={{ color: C.danger }}>all the risk.</span>
          </div>
        </Reveal>

        <div style={{ position: "absolute", left: 230, bottom: 40, opacity: emmaIn, translate: `${(1 - emmaIn) * -200}px 0px` }}>
          <div style={{ position: "absolute", bottom: 560, left: -40, width: 640, opacity: bubblesOut }}>
            <Reveal at={pay}>
              <SpeechBubble side="left">I won't pay until you ship.</SpeechBubble>
            </Reveal>
          </div>
          <Character look={EMMA} expression={frame >= pay * fps ? "worried" : "happy"} pose="phone" height={480} />
          <Name name="Emma" role="Buyer" />
        </div>

        <div style={{ position: "absolute", right: 230, bottom: 40, opacity: masonIn, translate: `${(1 - masonIn) * 200}px 0px` }}>
          <div style={{ position: "absolute", bottom: 560, right: -40, width: 640, opacity: bubblesOut }}>
            <Reveal at={ship}>
              <SpeechBubble side="right" tone="#163257">I won't ship until you pay.</SpeechBubble>
            </Reveal>
          </div>
          <Character look={MASON} expression={frame >= ship * fps ? "worried" : "neutral"} pose="box" height={480} phase={1.1} />
          <Name name="Mason" role="Seller, never met" />
        </div>
      </AbsoluteFill>

      <AbsoluteFill style={{ justifyContent: "center", padding: "0 200px", opacity: statIn }}>
        <div style={{ fontSize: 40, color: C.muted, marginBottom: 20 }}>Lost to scams worldwide in a single year</div>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: 200, letterSpacing: -6, lineHeight: 1 }}>
          <Counter at={stat + 0.2} />
        </div>
        <Reveal at={back} style={{ marginTop: 50 }}>
          <div style={{ fontFamily: display, fontWeight: 700, fontSize: 80 }}>
            Only <span style={{ color: C.danger }}>4%</span> got it back.
          </div>
        </Reveal>
        <Source>Source: Global Anti-Scam Alliance and Feedzai, Global State of Scams 2024 (survey estimate)</Source>
      </AbsoluteFill>
    </Backdrop>
  );
};
