/** The colors of the page. app/colors.css has the values. The choice stays in this browser, so a phone and a laptop can differ. The Camberbot app and the track finder each have this same file. */

/** `id` is data-colors in app/colors.css. `swatch`: the main color, and the color of what the coach points at. */
export const COLORS = [
  { id: "orange", name: "Papaya orange", swatch: ["#ff7a00", "#0061a8"] },
  { id: "red", name: "Kit-box red", swatch: ["#d3121b", "#0a51a8"] },
  { id: "pink", name: "Hot pink", swatch: ["#e0006c", "#1650b8"] },
  { id: "blue", name: "Le Mans blue", swatch: ["#8acbe8", "#c24200"] },
  { id: "yellow", name: "Speed yellow", swatch: ["#ffd800", "#a63a00"] },
  { id: "green", name: "Racing green", swatch: ["#00512e", "#b33a00"] },
] as const;
export type ColorsId = (typeof COLORS)[number]["id"];

/** "device" follows the setting of the phone or computer. */
export const MODES = ["device", "light", "dark"] as const;
export type Mode = (typeof MODES)[number];

export type Look = { colors: ColorsId; mode: Mode };
export const DEFAULT_LOOK: Look = { colors: "orange", mode: "device" };

const [COLORS_KEY, MODE_KEY] = ["camberbot-colors", "camberbot-mode"];

/**
 * Puts the saved look on <html>, now and after each change. It runs in the page before anything is drawn, so that the page does not flash in the wrong colors.
 * The page gets it as text, so it may use nothing from outside itself.
 */
function keepLook(colorsKey: string, modeKey: string, ids: string[], first: string) {
  const root = document.documentElement;
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const put = () => {
    let [colors, mode]: (string | null)[] = [null, null];
    try {
      [colors, mode] = [localStorage.getItem(colorsKey), localStorage.getItem(modeKey)];
    } catch (error) {
      console.warn("This browser keeps no settings, so the page has its first colors:", error);
    }
    root.dataset.colors = colors !== null && ids.includes(colors) ? colors : first;
    root.dataset.modeChoice = mode ?? "";
    root.dataset.mode = mode === "dark" || (mode !== "light" && dark.matches) ? "dark" : "light";
  };
  put();
  dark.addEventListener("change", put);
  addEventListener("storage", put);
}
export const LOOK_SCRIPT = `(${keepLook.toString()})(${[COLORS_KEY, MODE_KEY, COLORS.map(({ id }) => id), DEFAULT_LOOK.colors].map((value) => JSON.stringify(value)).join(",")})`;

/** A browser tells only its other tabs, so this tells the own one. */
function save(key: string, value: string) {
  localStorage.setItem(key, value);
  dispatchEvent(new StorageEvent("storage", { key }));
}
export const saveColors = (colors: ColorsId) => save(COLORS_KEY, colors);
export const saveMode = (mode: Mode) => save(MODE_KEY, mode);

export const savedMode = (): Mode => MODES.find((mode) => mode === document.documentElement.dataset.modeChoice) ?? DEFAULT_LOOK.mode;
export const shownColors = (): ColorsId => COLORS.find(({ id }) => id === document.documentElement.dataset.colors)?.id ?? DEFAULT_LOOK.colors;
export function onLookChange(tell: () => void) {
  addEventListener("storage", tell);
  return () => removeEventListener("storage", tell);
}
