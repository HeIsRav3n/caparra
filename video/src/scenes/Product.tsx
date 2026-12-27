import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Character, Coin, EMMA, MASON, Vault } from "../characters";
import { C } from "../theme";
import { cue, cueEnd } from "../timeline";
import { Backdrop, BrowserShot, Chip, Reveal, Title, Window } from "../ui";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const PLACES = ["Chicago", "Berlin", "São Paulo", "Lagos", "Jakarta", "Tokyo", "London", "Mumbai"];

export const Product: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [proof, link, where, anyone, pays] = [0, 1, 2, 3, 4].map((i) => cue("product", i));
  const s = frame / fps;
  const out = (at: number) => interpolate(frame, [at * fps, (at + 0.35) * fps], [1, 0], clamp);

  // Coin path: Emma's hand to the vault, a short arc.
  const coinT = interpolate(s, [pays + 0.8, pays + 2.2], [0, 1], clamp);
  const coinX = interpolate(coinT, [0, 1], [520, 960]);
  const coinY = interpolate(coinT, [0, 0.5, 1], [560, 380, 520]);

  return (
    <Backdrop>
      <Window from={0} to={link}>
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: "0 200px", opacity: out(link - 0.35) }}>
          <Reveal at={proof}>
            <Title size={100} style={{ textAlign: "center" }}>
              Caparra turns a deal between strangers into <span style={{ color: C.mint }}>verifiable proof.</span>
            </Title>
          </Reveal>
        </AbsoluteFill>
      </Window>

      {/* Mason creates the link and shares it anywhere */}
      <Window from={link - 0.1} to={anyone}>
        <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", padding: "0 100px", gap: 40, opacity: out(anyone - 0.35) }}>
          <Reveal at={link} y={40} style={{ alignSelf: "flex-end", marginBottom: 40 }}>
            <Character look={MASON} expression="happy" pose="phone" height={560} />
          </Reveal>
          <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
            <Reveal at={link + 0.3} y={40}>
              <BrowserShot src="shots/create.png" url="caparra.onrender.com/#/create" width={1080} durSec={cueEnd("product", 2) - link} startSec={link} />
            </Reveal>
            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <Reveal at={link + 1.6}>
                <Chip color={C.ice} style={{ fontSize: 26, fontFamily: "monospace" }}>🔗 caparra.onrender.com/#/s/12/buyer</Chip>
              </Reveal>
              {["💬 A chat", "🗨️ A comment", "👤 A bio"].map((t, i) => (
                <Reveal key={t} at={where + i * 0.45} y={20}>
                  <Chip style={{ fontSize: 28, padding: "14px 22px" }}>{t}</Chip>
                </Reveal>
              ))}
            </div>
          </div>
        </AbsoluteFill>
      </Window>

      {/* Anyone, anywhere */}
      <Window from={anyone - 0.1} to={pays}>
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: out(pays - 0.35) }}>
          <Reveal at={anyone}>
            <Title size={120} style={{ textAlign: "center" }}>
              Anyone. <span style={{ color: C.ice }}>Anywhere.</span>
            </Title>
          </Reveal>
          <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 60, width: 1800, flexWrap: "wrap" }}>
            {PLACES.map((p, i) => (
              <Reveal key={p} at={anyone + 0.3 + i * 0.12} y={16}>
                <Chip style={{ fontSize: 26, padding: "12px 20px" }}>📍 {p}</Chip>
              </Reveal>
            ))}
          </div>
        </AbsoluteFill>
      </Window>

      {/* Emma pays into the vault, not to Mason */}
      <Window from={pays - 0.1}>
        <AbsoluteFill>
          <Reveal at={pays} y={40} style={{ position: "absolute", left: 180, bottom: 50 }}>
            <Character look={EMMA} expression="happy" pose="phone" height={500} />
          </Reveal>
          <Reveal at={pays + 0.2} y={40} style={{ position: "absolute", left: 760, top: 300 }}>
            <Vault size={400} />
          </Reveal>
          <Reveal at={pays + 0.4} y={40} style={{ position: "absolute", right: 180, bottom: 50 }}>
            <Character look={MASON} expression="neutral" pose="idle" height={500} phase={0.8} />
          </Reveal>
          <div style={{ position: "absolute", left: coinX - 45, top: coinY - 45, opacity: coinT > 0 && coinT < 1 ? 1 : 0 }}>
            <Coin label="$" />
          </div>
          <Reveal at={pays + 2.3} style={{ position: "absolute", top: 90, width: "100%", textAlign: "center" }}>
            <Title size={66}>
              🔒 Held by a Stellar smart contract. <span style={{ color: C.mint }}>Not with Mason.</span>
            </Title>
          </Reveal>
          <Reveal at={pays + 2.6} style={{ position: "absolute", left: 760, top: 720, width: 400, textAlign: "center" }}>
            <Chip color={C.mint} style={{ fontSize: 40 }}>500 USDC held</Chip>
          </Reveal>
        </AbsoluteFill>
      </Window>
    </Backdrop>
  );
};
