#!/usr/bin/env node
/**
 * Free local voice-over with Kokoro (Apache-2.0, no API key, runs offline
 * after the first model download). Reads scripts/voiceover.json:
 *   { "voice": "am_michael", "lines": [{ "id": "intro", "text": "..." }] }
 * and writes public/vo/<id>.wav for <Audio src={staticFile("vo/intro.wav")} />.
 *
 *   npm run vo                list voices: npm run vo -- --voices
 */
import { readFileSync, mkdirSync } from "node:fs";
import { KokoroTTS } from "kokoro-js";

const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
if (process.argv.includes("--voices")) {
  console.log(Object.keys(tts.voices).join("\n"));
  process.exit(0);
}
const cfg = JSON.parse(readFileSync(new URL("./voiceover.json", import.meta.url), "utf8"));
mkdirSync(new URL("../public/vo/", import.meta.url), { recursive: true });
const durations = {};
for (const line of cfg.lines) {
  const audio = await tts.generate(line.text, { voice: line.voice ?? cfg.voice ?? "am_michael" });
  const out = new URL(`../public/vo/${line.id}.wav`, import.meta.url);
  await audio.save(out.pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  durations[line.id] = audio.audio.length / audio.sampling_rate;
  console.log(`vo/${line.id}.wav  (${(audio.audio.length / audio.sampling_rate).toFixed(1)}s)`);
}

// Scene lengths in the video follow the narration.
import { writeFileSync } from "node:fs";
writeFileSync(new URL("../src/durations.json", import.meta.url), JSON.stringify(durations, null, 2) + "\n");
