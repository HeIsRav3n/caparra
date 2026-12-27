#!/usr/bin/env node
/**
 * Free local narration with Kokoro (Apache-2.0, no API key, offline after the
 * first model download). scripts/voiceover.json lists scenes, each a list of
 * short cues. Every cue becomes public/vo/<scene>-<n>.wav, and the exact cue
 * lengths go to src/durations.json, so animations land on the words.
 *
 *   npm run vo               regenerate all narration
 *   npm run vo -- --voices   list voices
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { KokoroTTS } from "kokoro-js";

const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
if (process.argv.includes("--voices")) {
  console.log(Object.keys(tts.voices).join("\n"));
  process.exit(0);
}
const cfg = JSON.parse(readFileSync(new URL("./voiceover.json", import.meta.url), "utf8"));
mkdirSync(new URL("../public/vo/", import.meta.url), { recursive: true });
const durations = {};
for (const scene of cfg.scenes) {
  durations[scene.id] = [];
  for (const [i, text] of scene.cues.entries()) {
    const audio = await tts.generate(text, { voice: scene.voice ?? cfg.voice });
    await audio.save(fileURLToPath(new URL(`../public/vo/${scene.id}-${i}.wav`, import.meta.url)));
    const sec = audio.audio.length / audio.sampling_rate;
    durations[scene.id].push(Number(sec.toFixed(3)));
    console.log(`vo/${scene.id}-${i}.wav  ${sec.toFixed(1)}s`);
  }
}
writeFileSync(new URL("../src/durations.json", import.meta.url), JSON.stringify(durations, null, 2) + "\n");
