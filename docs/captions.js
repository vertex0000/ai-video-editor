// The premium caption styles: finished designs, each with letters, arrangement and movement of its own. They are written like the
// styles that Claude makes (see recipe.js), so everything about them can be changed in the editor.
import { STYLES } from "./core.js?v=34";
import { readRecipe, styleOf } from "./recipe.js?v=34";

const SOFT = { color: "#000000", opacity: 0.42, blur: 0.32, x: 0, y: 0.05 };
/** color: the accent. paints: "mark" or "box" when the accent lies behind the word and not in its letters. */
const made = (name, color, recipe, paints) => {
  const st = styleOf(readRecipe(JSON.stringify({ kind: "caption", y: 0.72, enter: "blur", enterTime: 0.32, ...recipe, name }), "caption").recipe);
  st.start.highlight = color;
  return { ...st, highlight: color, paints, premium: true };
};

export const PREMIUM = {
  aura: made("Aura", "#ffd9a0", { maxWords: 4, lineGap: 1.08, text: { font: "inter", size: 0.078, color: "#ffffff", spacing: -0.035, shadow: SOFT }, key: { color: "#ffd9a0", glow: { strength: 0.22 } } }),
  editor: made("Editor", "#ffc9a3", { maxWords: 5, arrange: "keyline", lineGap: 1.06, enterTime: 0.4, text: { font: "inter", size: 0.05, weight: "normal", color: "#ffffff", spacing: -0.02, shadow: SOFT }, key: { font: "serif", size: 0.15, italic: true, color: "#ffc9a3", spacing: -0.03 } }),
  spotlight: made("Spotlight", "#ffffff", { maxWords: 6, lineGap: 1.16, enter: "none", text: { font: "inter", size: 0.07, color: "#ffffff", opacity: 0.6, spacing: -0.035, shadow: SOFT }, active: { opacity: 1, color: "#ffffff" } }),
  glass: made("Glass", "#8fd3ff", { maxWords: 5, lineGap: 1.18, width: 0.74, enter: "none", box: { color: "#0c0e14", opacity: 0.62, radius: 0.5, pad: 0.42 }, text: { font: "poppins", size: 0.056, weight: "normal", color: "#ffffff", spacing: -0.02 }, active: { color: "#8fd3ff" } }),
  highlighter: made("Highlighter", "#ffe066", { maxWords: 4, lineGap: 1.2, enter: "rise", text: { font: "grotesk", size: 0.074, color: "#ffffff", spacing: -0.045, shadow: SOFT }, key: { color: "#101114", shadow: { color: "#000000", opacity: 0, blur: 0 } }, mark: { type: "marker", color: "#ffe066", on: "key", width: 0.1 } }, "mark"),
  underline: made("Underline", "#7ee0c0", { maxWords: 4, lineGap: 1.26, enter: "rise", text: { font: "poppins", size: 0.07, color: "#ffffff", spacing: -0.035, shadow: SOFT }, key: { color: "#ffffff" }, mark: { type: "underline", color: "#7ee0c0", on: "key", width: 0.075 } }, "mark"),
  luxe: made("Luxe", "#e8c98a", { maxWords: 4, arrange: "keyline", lineGap: 1.08, enterTime: 0.45, text: { font: "inter", size: 0.034, weight: "normal", color: "#f8f3ea", upper: true, spacing: 0.16, shadow: SOFT }, key: { font: "playfair", size: 0.12, gradient: ["#fff0cf", "#d9ab5c"], upper: false, spacing: -0.02 } }),
  billboard: made("Billboard", "#ff6a3d", { maxWords: 4, arrange: "keyline", lineGap: 0.98, enter: "rise", enterTime: 0.28, text: { font: "oswald", size: 0.058, weight: "normal", color: "#ffffff", shadow: SOFT }, key: { font: "anton", size: 0.17, color: "#ff6a3d", upper: true, spacing: -0.01 } }),
  tag: made("Tag", "#b7a4ff", { maxWords: 4, lineGap: 1.3, enter: "rise", text: { font: "grotesk", size: 0.066, color: "#ffffff", spacing: -0.04, shadow: SOFT }, key: { color: "#101114", shadow: { color: "#000000", opacity: 0, blur: 0 }, box: { color: "#b7a4ff", opacity: 1, radius: 0.35, pad: 0.16 } } }, "box"),
  column: made("Column", "#ff9ec4", { maxWords: 3, arrange: "stacked", align: "left", lineGap: 0.98, enter: "slide", enterTime: 0.3, text: { font: "archivo", size: 0.09, color: "#ffffff", spacing: -0.045, shadow: SOFT }, key: { color: "#ff9ec4" } }),
};
Object.assign(STYLES, PREMIUM);
