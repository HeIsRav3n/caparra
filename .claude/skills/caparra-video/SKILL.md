---
name: caparra-video
description: Edit, extend or re-render the Caparra explainer video in video/ (Remotion). Use for any change to its scenes, characters, illustration style, narration or timing, so new work matches the established look.
---

# Caparra explainer video

The video lives in `video/` and is built with Remotion. Also load the
`remotion-best-practices` skill for Remotion API rules.

## Story structure (keep it)

1. **Hook, 5 to 10 seconds:** "Online, someone always has to go first. Caparra makes sure nobody does."
2. **Problem:** Emma (buyer) and Mason (seller) in the standoff, then the worldwide scam figure with its source on screen.
3. **Product:** "Caparra turns a deal between strangers into verifiable proof." One protected link, shared anywhere, funded by anyone; the money waits in the contract.
4. **Solution:** ship, confirm, paid; then the dispute (AI flags, a human arbiter decides, the arbiter can split but never take); then the live verify page.
5. **Close:** "Nobody goes first. Everything is proven."

## Narration and timing

- The script is `video/scripts/voiceover.json`: scenes made of short **cues**, one sentence or phrase each.
- `npm run vo` generates one wav per cue (`public/vo/<scene>-<n>.wav`) with Kokoro and writes exact lengths to `src/durations.json`. The voice is `af_heart`.
- Visuals key off `cue(scene, i)` from `src/timeline.ts`, never hard-coded seconds. Change the words, rerun `npm run vo`, and everything re-syncs.
- Use `Window` (not `Sequence`) to show a block between scene times; `Sequence` restarts the frame count and breaks cue timing.

## Illustration style

- **Flat vector**, drawn as inline SVG in `src/characters.tsx`. Bold rounded shapes, **no outlines** on bodies, one soft floor shadow per figure.
- **Shading:** one darker tone of the same colour only (`shade(hex, 0.78)`) for the back arm, hem and the far side of the torso. No gradients on people.
- **Faces:** dot eyes with a white highlight, a soft eyebrow line, a small nose curve, a mouth per expression (`happy`, `delighted`, `worried`, `neutral`). Cheeks blush only when happy.
- **Cast:** each character wears a brand colour and has one signature detail.
  - Emma: cobalt top, bob haircut, ice earrings.
  - Mason: mint top, short hair, beard.
  - Arbiter: amber top, silver curly hair, glasses, holds the scales.
- **Poses:** `idle`, `phone`, `box`, `wave`, `scales`, `cheer`. Add a pose by adding hand targets to `HANDS` and, if needed, a prop to `Prop`.
- **Motion:** gentle idle bob, blinks every 3.4 seconds, `phase` offsets so characters never move in unison. Entrances use `Reveal` (fade and rise) with the brand ease.
- **Objects:** the vault (escrow), coins (money in motion) and the truck (shipping) share the same flat style.
- **Palette and type:** from `src/theme.ts`, matching the web app: navy `#050b1e` background, cobalt, ice, mint, amber for warnings, coral for risk. Headings in Sora, body in Geist.
- **Real product:** show the real app in `BrowserShot` frames, using screenshots in `public/shots/` captured from the live site (never `localhost` URLs on screen).

## Honesty rules on screen

- Every figure carries its source on screen.
- The 500 USDC deal is an illustration; the web app settles in XLM today.
- AI only flags. The arbiter decides, and can never take funds.

## Commands (run in `video/`)

| Command | What it does |
|---|---|
| `npm run vo` | Regenerate narration and timings |
| `npm run studio` | Open Remotion Studio to preview |
| `npm run render` | Render `out/caparra-demo.mp4` |
| `npx remotion still src/index.ts CaparraDemo out/f.png --frame=N` | Check a single frame |
