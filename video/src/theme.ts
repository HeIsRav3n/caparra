import { loadFont as loadSora } from "@remotion/google-fonts/Sora";
import { loadFont as loadGeist } from "@remotion/google-fonts/Geist";

// Caparra brand: the deep navy glass theme from web/src/styles.css.
export const C = {
  bg: "#050b1e",
  bg2: "#07122e",
  surface: "#0b1733",
  elevated: "#10203f",
  border: "rgba(140, 170, 255, 0.18)",
  cobalt: "#7ea2ff",
  ice: "#8bdcf5",
  mint: "#5fd3a5",
  warning: "#f0c078",
  danger: "#ff8f9a",
  text: "#f2f6ff",
  muted: "#a9bad6",
};

export const display = loadSora("normal", { weights: ["600", "700", "800"], subsets: ["latin"] }).fontFamily;
export const body = loadGeist("normal", { weights: ["400", "500", "600"], subsets: ["latin"] }).fontFamily;

export const FPS = 30;
