export type ChromeTabGroupColor =
  | "grey"
  | "blue"
  | "red"
  | "yellow"
  | "green"
  | "pink"
  | "purple"
  | "cyan"
  | "orange";

type Rgb = readonly [r: number, g: number, b: number];
type Oklab = readonly [L: number, a: number, b: number];

/**
 * Reference light-theme RGB values for the nine native Chrome tab group colors
 * (specs/04-action/tab-title/spec.md §1 rule 6).
 */
export const TAB_GROUP_COLOR_PALETTE: Readonly<Record<ChromeTabGroupColor, string>> = {
  grey: "#5F6368",
  blue: "#1A73E8",
  red: "#D93025",
  yellow: "#F9AB00",
  green: "#188038",
  pink: "#D01884",
  purple: "#9334E6",
  cyan: "#007B83",
  orange: "#E8710A",
};

const DIRECT_GROUP_NAMES: Readonly<Record<string, ChromeTabGroupColor>> = {
  grey: "grey",
  gray: "grey",
  blue: "blue",
  red: "red",
  yellow: "yellow",
  green: "green",
  pink: "pink",
  purple: "purple",
  cyan: "cyan",
  orange: "orange",
};

/**
 * Common CSS named colors outside the nine native tab group names, stored as 24-bit RGB.
 * Kept self-contained because the MV3 background service worker has no DOM.
 */
const NAMED_COLORS: Readonly<Record<string, Rgb>> = {
  aqua: [0, 255, 255],
  black: [0, 0, 0],
  brown: [165, 42, 42],
  chocolate: [210, 105, 30],
  coral: [255, 127, 80],
  crimson: [220, 20, 60],
  darkblue: [0, 0, 139],
  darkcyan: [0, 139, 139],
  darkgray: [169, 169, 169],
  darkgreen: [0, 100, 0],
  darkgrey: [169, 169, 169],
  darkmagenta: [139, 0, 139],
  darkorange: [255, 140, 0],
  darkred: [139, 0, 0],
  darkviolet: [148, 0, 211],
  deeppink: [255, 20, 147],
  deepskyblue: [0, 191, 255],
  dimgray: [105, 105, 105],
  dimgrey: [105, 105, 105],
  dodgerblue: [30, 144, 255],
  firebrick: [178, 34, 34],
  forestgreen: [34, 139, 34],
  fuchsia: [255, 0, 255],
  gold: [255, 215, 0],
  hotpink: [255, 105, 180],
  indianred: [205, 92, 92],
  indigo: [75, 0, 130],
  lavender: [230, 230, 250],
  lightblue: [173, 216, 230],
  lightgray: [211, 211, 211],
  lightgreen: [144, 238, 144],
  lightgrey: [211, 211, 211],
  lime: [0, 255, 0],
  limegreen: [50, 205, 50],
  magenta: [255, 0, 255],
  maroon: [128, 0, 0],
  navy: [0, 0, 128],
  olive: [128, 128, 0],
  orangered: [255, 69, 0],
  orchid: [218, 112, 214],
  plum: [221, 160, 221],
  rebeccapurple: [102, 51, 153],
  royalblue: [65, 105, 225],
  salmon: [250, 128, 114],
  seagreen: [46, 139, 87],
  silver: [192, 192, 192],
  skyblue: [135, 206, 235],
  slategray: [112, 128, 144],
  slategrey: [112, 128, 144],
  steelblue: [70, 130, 180],
  teal: [0, 128, 128],
  tomato: [255, 99, 71],
  turquoise: [64, 224, 208],
  violet: [238, 130, 238],
  white: [255, 255, 255],
};

/**
 * Lightness weight in OKLab distance. Down-weighting L relative to chromaticity (a, b)
 * keeps dark and bright shades on their own hue while keeping achromatic tones on grey.
 */
const OKLAB_LIGHTNESS_WEIGHT = 0.25;

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function parseHexColor(c: string): Rgb | null {
  if (!c.startsWith("#")) return null;
  const digits = c.slice(1);
  if (!/^[0-9a-f]+$/.test(digits)) return null;

  if (digits.length === 3 || digits.length === 4) {
    return [
      parseInt(digits[0] + digits[0], 16),
      parseInt(digits[1] + digits[1], 16),
      parseInt(digits[2] + digits[2], 16),
    ];
  }
  if (digits.length === 6 || digits.length === 8) {
    return [
      parseInt(digits.slice(0, 2), 16),
      parseInt(digits.slice(2, 4), 16),
      parseInt(digits.slice(4, 6), 16),
    ];
  }
  return null;
}

function parseRgbChannel(token: string): number | null {
  const pct = /^([+-]?(?:\d+\.?\d*|\.\d+))%$/.exec(token);
  if (pct) return clampByte((parseFloat(pct[1]) / 100) * 255);
  const num = /^([+-]?(?:\d+\.?\d*|\.\d+))$/.exec(token);
  if (num) return clampByte(parseFloat(num[1]));
  return null;
}

function parseAlphaToken(token: string): boolean {
  return /^[+-]?(?:\d+\.?\d*|\.\d+)%?$/.test(token);
}

function parseRgbFunction(c: string): Rgb | null {
  const match = /^rgba?\(\s*([^)]+?)\s*\)$/.exec(c);
  if (!match) return null;
  const body = match[1];

  let channels: string[];
  if (body.includes(",")) {
    // Legacy comma-separated syntax: rgb(r, g, b) or rgba(r, g, b, a)
    if (body.includes("/")) return null;
    const parts = body.split(",").map((p) => p.trim());
    if (parts.length !== 3 && parts.length !== 4) return null;
    if (parts.length === 4 && !parseAlphaToken(parts[3])) return null;
    channels = parts.slice(0, 3);
  } else {
    // CSS Color 4 space-separated syntax: rgb(r g b) or rgb(r g b / a)
    const slashParts = body.split("/");
    if (slashParts.length > 2) return null;
    if (slashParts.length === 2 && !parseAlphaToken(slashParts[1].trim())) return null;
    channels = slashParts[0].trim().split(/\s+/);
    if (channels.length !== 3) return null;
  }

  const r = parseRgbChannel(channels[0]);
  const g = parseRgbChannel(channels[1]);
  const b = parseRgbChannel(channels[2]);
  if (r === null || g === null || b === null) return null;
  return [r, g, b];
}

function parseHueAngle(token: string): number | null {
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?$/.exec(token);
  if (!match) return null;
  const val = parseFloat(match[1]);
  const unit = match[2] || "deg";
  let deg: number;
  if (unit === "deg") deg = val;
  else if (unit === "rad") deg = (val * 180) / Math.PI;
  else if (unit === "grad") deg = val * 0.9;
  else deg = val * 360;
  return ((deg % 360) + 360) % 360;
}

function parsePercent(token: string): number | null {
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))%$/.exec(token);
  if (!match) return null;
  return Math.max(0, Math.min(100, parseFloat(match[1]))) / 100;
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const hPrime = h / 60;
  const x = chroma * (1 - Math.abs((hPrime % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hPrime < 1) [r1, g1, b1] = [chroma, x, 0];
  else if (hPrime < 2) [r1, g1, b1] = [x, chroma, 0];
  else if (hPrime < 3) [r1, g1, b1] = [0, chroma, x];
  else if (hPrime < 4) [r1, g1, b1] = [0, x, chroma];
  else if (hPrime < 5) [r1, g1, b1] = [x, 0, chroma];
  else [r1, g1, b1] = [chroma, 0, x];

  const m = l - chroma / 2;
  return [clampByte((r1 + m) * 255), clampByte((g1 + m) * 255), clampByte((b1 + m) * 255)];
}

function parseHslFunction(c: string): Rgb | null {
  const match = /^hsla?\(\s*([^)]+?)\s*\)$/.exec(c);
  if (!match) return null;
  const body = match[1];

  let channels: string[];
  if (body.includes(",")) {
    if (body.includes("/")) return null;
    const parts = body.split(",").map((p) => p.trim());
    if (parts.length !== 3 && parts.length !== 4) return null;
    if (parts.length === 4 && !parseAlphaToken(parts[3])) return null;
    channels = parts.slice(0, 3);
  } else {
    const slashParts = body.split("/");
    if (slashParts.length > 2) return null;
    if (slashParts.length === 2 && !parseAlphaToken(slashParts[1].trim())) return null;
    channels = slashParts[0].trim().split(/\s+/);
    if (channels.length !== 3) return null;
  }

  const h = parseHueAngle(channels[0]);
  const s = parsePercent(channels[1]);
  const l = parsePercent(channels[2]);
  if (h === null || s === null || l === null) return null;
  return hslToRgb(h, s, l);
}

function parseCssColor(normalized: string): Rgb | null {
  const named = NAMED_COLORS[normalized];
  if (named) return named;
  return parseHexColor(normalized) ?? parseRgbFunction(normalized) ?? parseHslFunction(normalized);
}

function srgbChannelToLinear(channel: number): number {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgbToOklab([r, g, b]: Rgb): Oklab {
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);

  const l = Math.cbrt(0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl);
  const m = Math.cbrt(0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl);
  const s = Math.cbrt(0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl);

  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

const REFERENCE_OKLAB: ReadonlyArray<readonly [ChromeTabGroupColor, Oklab]> = (
  Object.entries(TAB_GROUP_COLOR_PALETTE) as Array<[ChromeTabGroupColor, string]>
).map(([name, hex]) => {
  const rgb = parseHexColor(hex.toLowerCase());
  if (!rgb) throw new Error(`Invalid reference palette hex for ${name}: ${hex}`);
  return [name, rgbToOklab(rgb)] as const;
});

/**
 * Maps any CSS color string (named color, hex, rgb/rgba, hsl/hsla) to the nearest
 * of the nine native Chrome Tab Group colors. Unparseable inputs fall back to "cyan".
 */
export function mapToChromeTabGroupColor(colorStr: string): ChromeTabGroupColor {
  const normalized = (colorStr || "").toLowerCase().trim();
  if (!normalized) return "cyan";

  const direct = DIRECT_GROUP_NAMES[normalized];
  if (direct) return direct;

  const rgb = parseCssColor(normalized);
  if (!rgb) return "cyan";

  const target = rgbToOklab(rgb);
  let nearest: ChromeTabGroupColor = "cyan";
  let bestDistance = Infinity;

  for (const [name, ref] of REFERENCE_OKLAB) {
    const dL = (target[0] - ref[0]) * OKLAB_LIGHTNESS_WEIGHT;
    const da = target[1] - ref[1];
    const db = target[2] - ref[2];
    const distance = dL * dL + da * da + db * db;
    if (distance < bestDistance) {
      bestDistance = distance;
      nearest = name;
    }
  }

  return nearest;
}
