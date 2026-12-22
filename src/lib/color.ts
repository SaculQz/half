import type { Team } from "./types.ts";

type Lch = [number, number, number];

function toOklch(hex: string): Lch {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI];
}

const distance = (a: Lch, b: Lch) => {
  const xy = ([, c, h]: Lch) => [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  const [p, q] = [xy(a), xy(b)];
  return Math.hypot(a[0] - b[0], p[0] - q[0], p[1] - q[1]);
};

/** Team colours are made for white paper. Lift them into a band that reads on charcoal. */
const lift = (hex: string): Lch => {
  const [l, c, h] = toOklch(hex);
  return [Math.min(0.8, Math.max(0.62, l)), Math.min(c, 0.17), h];
};
const css = ([l, c, h]: Lch) => `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`;

const best = (t: Pick<Team, "color" | "altColor">): Lch => {
  const main = lift(t.color);
  const alt = lift(t.altColor);
  return main[1] < 0.03 && alt[1] >= 0.03 ? alt : main; // black or silver: prefer the colourful one
};

export const teamColor = (t: Pick<Team, "color" | "altColor">) => css(best(t));

/** The same hue, dark enough for white text and a logo to sit on. */
const sink = ([l, c, h]: Lch): Lch => [Math.min(0.42, Math.max(0.3, l * 0.62)), Math.min(c, 0.15), h];
export const deepColor = (t: Pick<Team, "color" | "altColor">) => css(sink(best(t)));

/** Two colours that can be told apart when the teams share a chart. */
export function matchColors(home: Pick<Team, "color" | "altColor">, away: Pick<Team, "color" | "altColor">) {
  const h = best(home);
  const options: Lch[] = [best(away), lift(away.altColor), lift(away.color), [0.86, 0.005, 140]];
  const a = options.find((o) => distance(o, h) > 0.15) ?? options[3];
  return { home: css(h), away: css(a), homeDeep: css(sink(h)), awayDeep: css(sink(a)) };
}
