/**
 * How a picture of 달라진 그림 찾기 is drawn: a ground (a beach, a park, a
 * street) and the things standing on it, as one colour number for every
 * pixel. It is drawn the same on every screen and by the room, which counts
 * on it that a difference can be seen (design/games/spot-the-difference.md).
 *
 * Everything here is a pure function of what it is given: no screen is
 * needed to draw, so a test can look at every pixel.
 */
import { isKind, kindOf, type KindId } from "./kinds";

/** The size of a picture, in pixels. */
export const PICTURE_W = 288;
export const PICTURE_H = 180;

/** The colour each letter of a drawing stands for. */
export const INKS: Readonly<Record<string, string>> = {
  k: "#1a1c2c",
  w: "#f6f6f2",
  v: "#cfd3dc",
  g: "#8b93a6",
  G: "#555d73",
  s: "#f2c9a0",
  S: "#d99a6c",
  h: "#6b4226",
  H: "#3b2a20",
  y: "#c68b4f",
  Y: "#9a6535",
  n: "#5fb04a",
  N: "#2f7d3c",
  e: "#f1dfa0",
  E: "#d9bf78",
  l: "#ffd84a",
  L: "#e2823a",
  r: "#d9453b",
  q: "#bfe6ff",
  // the grounds
  "1": "#7cc4f0",
  "2": "#a5d8f6",
  "3": "#cdeafb",
  "4": "#3f8fd2",
  "5": "#58aee6",
  "6": "#dff3fb",
  "7": "#86c860",
  "8": "#6aae4f",
  "9": "#5a9a6a",
  "0": "#e2cf9c",
  x: "#5a6072",
  X: "#474c5c",
  z: "#b9bcc4",
  Z: "#9a9eaa",
  m: "#9db1cf",
  M: "#879cbd",
};

/**
 * The colours a part of a thing can have, each with its shade. They stand in
 * a ring (red beside orange, pink beside red), and white apart from it: a
 * difference never changes a colour to one beside it.
 */
export const TINTS: readonly { id: string; light: string; dark: string }[] = [
  { id: "red", light: "#e0483e", dark: "#a82a35" },
  { id: "orange", light: "#f08a2e", dark: "#b85a1e" },
  { id: "yellow", light: "#f6d04a", dark: "#c79a22" },
  { id: "green", light: "#57b55a", dark: "#2f7f4a" },
  { id: "blue", light: "#4a8fe0", dark: "#2f5aa8" },
  { id: "purple", light: "#9a5fd0", dark: "#643a98" },
  { id: "pink", light: "#f08ab8", dark: "#c0527f" },
  { id: "white", light: "#f2f2ee", dark: "#b9bcc8" },
];

/** How many of `TINTS` stand in the ring; the rest are apart from it. */
const RING = 7;

/** Whether a difference may change the colour `from` to `to`: not the same, and not one beside it in the ring. */
export function tintsApart(from: number, to: number): boolean {
  if (from === to) return false;
  if (from >= RING || to >= RING) return true;
  const steps = Math.abs(from - to);
  return Math.min(steps, RING - steps) >= 2;
}

const LETTERS = Object.keys(INKS);
/** The number of the first colour of `TINTS` in {@link PALETTE}. */
const TINT_BASE = LETTERS.length + 1;

/** Every colour a picture uses, by its number. Number 0 is nothing. */
export const PALETTE: readonly string[] = ["#000000", ...LETTERS.map((letter) => INKS[letter]), ...TINTS.flatMap((tint) => [tint.light, tint.dark])];

const INK_AT: Readonly<Record<string, number>> = Object.fromEntries(LETTERS.map((letter, at) => [letter, at + 1]));
const OUTLINE = INK_AT.k;

/** The names of the grounds a picture can have. */
export const THEMES = ["beach", "park", "street"] as const;
export type ThemeId = (typeof THEMES)[number];

/** One thing of a picture. */
export interface Thing {
  kind: KindId;
  /** Where the top left of it is, the dark line around it included. */
  x: number;
  y: number;
  /** The colour of each of its parts that can have one, as a place in `TINTS`. */
  tints: number[];
  /** What it has of what it may have: bit `n` for its `n`th part. */
  parts: number;
  /** Whether it is seen from the other side. */
  flip: boolean;
}

/** A picture: its ground and its things, the ones behind first. */
export interface Scene {
  theme: ThemeId;
  things: Thing[];
}

/** A part of a picture: left, top, width, height. */
export type Box = [number, number, number, number];

/** A thing drawn by itself: its size and the colour number of each pixel, row by row; 0 is nothing. */
export interface Sprite {
  w: number;
  h: number;
  px: Uint8Array;
}

/** The colour number `letter` stands for on a thing with `tints`; 0 for nothing. */
function inkOf(letter: string, tints: readonly number[]): number {
  if (letter === ".") return 0;
  const slot = "AaBbCc".indexOf(letter);
  if (slot < 0) return INK_AT[letter] ?? 0;
  const tint = tints[slot >> 1] ?? 0;
  return TINT_BASE + (((tint % TINTS.length) + TINTS.length) % TINTS.length) * 2 + (slot & 1);
}

/** How large a thing of `kind` is, the dark line around it included. */
export function sizeOf(kind: KindId): { w: number; h: number } {
  const { rows, outline } = kindOf(kind);
  const edge = outline === false ? 0 : 2;
  return { w: rows[0].length + edge, h: rows.length + edge };
}

/** The part of the picture `thing` takes. */
export function boxOf(thing: Pick<Thing, "kind" | "x" | "y">): Box {
  const { w, h } = sizeOf(thing.kind);
  return [thing.x, thing.y, w, h];
}

/** `thing` drawn by itself. */
export function spriteOf(thing: Pick<Thing, "kind" | "tints" | "parts" | "flip">): Sprite {
  const kind = kindOf(thing.kind);
  const w = kind.rows[0].length;
  const h = kind.rows.length;
  const px = new Uint8Array(w * h);
  const dot = (x: number, y: number, ink: number): void => {
    if (ink !== 0 && x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = ink;
  };
  for (const [cx, cy, radius, letter] of kind.rings ?? []) {
    const ink = inkOf(letter, thing.tints);
    for (let y = -radius; y <= radius; y++) {
      for (let x = -radius; x <= radius; x++) {
        const far = Math.sqrt(x * x + y * y);
        if (far > radius - 0.6 && far <= radius + 0.4) dot(cx + x, cy + y, ink);
      }
    }
  }
  for (const [x0, y0, x1, y1, letter] of kind.lines ?? []) {
    const ink = inkOf(letter, thing.tints);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let step = 0; step <= steps; step++) dot(Math.round(x0 + ((x1 - x0) * step) / steps), Math.round(y0 + ((y1 - y0) * step) / steps), ink);
  }
  const lay = (rows: readonly string[], left: number, top: number): void => {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) dot(left + x, top + y, inkOf(row[x], thing.tints));
    });
  };
  lay(kind.rows, 0, 0);
  (kind.parts ?? []).forEach((stamps, part) => {
    if ((thing.parts >> part) & 1) for (const stamp of stamps) lay(stamp.rows, stamp.x, stamp.y);
  });
  if (thing.flip) {
    for (let y = 0; y < h; y++) px.subarray(y * w, y * w + w).reverse();
  }
  if (kind.outline === false) return { w, h, px };
  const lined = new Uint8Array((w + 2) * (h + 2));
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : px[y * w + x]);
  for (let y = -1; y <= h; y++) {
    for (let x = -1; x <= w; x++) {
      const own = at(x, y);
      const beside = at(x - 1, y) !== 0 || at(x + 1, y) !== 0 || at(x, y - 1) !== 0 || at(x, y + 1) !== 0;
      lined[(y + 1) * (w + 2) + x + 1] = own !== 0 ? own : beside ? OUTLINE : 0;
    }
  }
  return { w: w + 2, h: h + 2, px: lined };
}

/** A number in [0, 1) that is always the same for one pixel: for grain that does not change from one drawing to the next. */
function grain(x: number, y: number): number {
  let value = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519);
  value = Math.imul(value ^ (value >>> 13), 3266489917);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

/** The ground of a picture, drawn over the whole of `px`. */
function ground(theme: ThemeId, px: Uint8Array): void {
  const ink = (letter: string): number => INK_AT[letter];
  const fill = (x: number, y: number, w: number, h: number, letter: string): void => {
    for (let row = Math.max(0, y); row < Math.min(PICTURE_H, y + h); row++) px.fill(ink(letter), row * PICTURE_W + Math.max(0, x), row * PICTURE_W + Math.min(PICTURE_W, x + w));
  };
  const dot = (x: number, y: number, letter: string): void => {
    if (x >= 0 && y >= 0 && x < PICTURE_W && y < PICTURE_H) px[y * PICTURE_W + x] = ink(letter);
  };
  /** A sky down to row `to`, in three bands with their edges broken up. */
  const sky = (to: number): void => {
    const first = Math.round(to * 0.34);
    const second = Math.round(to * 0.7);
    fill(0, 0, PICTURE_W, first, "1");
    fill(0, first, PICTURE_W, second - first, "2");
    fill(0, second, PICTURE_W, to - second, "3");
    for (let x = 0; x < PICTURE_W; x++) {
      if ((x & 1) === 0) dot(x, first, "1");
      if ((x & 1) === 0) dot(x, second, "2");
    }
  };
  if (theme === "beach") {
    sky(62);
    fill(0, 62, PICTURE_W, 12, "4");
    fill(0, 74, PICTURE_W, 32, "5");
    for (let y = 66; y < 102; y += 5) {
      for (let x = 0; x < PICTURE_W; x += 3) if (grain(x, y) < 0.16) fill(x, y, 5, 1, "6");
    }
    for (let x = 0; x < PICTURE_W; x++) {
      const shore = 105 + Math.round(1.6 * Math.sin(x / 9));
      fill(x, shore, 1, PICTURE_H - shore, "e");
      dot(x, shore - 1, "6");
      dot(x, shore - 2, "6");
    }
    for (let y = 110; y < PICTURE_H; y++) {
      for (let x = 0; x < PICTURE_W; x++) if (grain(x, y) < 0.03) dot(x, y, "E");
    }
  } else if (theme === "park") {
    sky(72);
    for (let x = 0; x < PICTURE_W; x++) {
      const hill = 62 - Math.round(8 * Math.sin(x / 31) + 4 * Math.sin(x / 13 + 2));
      fill(x, hill, 1, 72 - hill + 2, "9");
    }
    fill(0, 72, PICTURE_W, PICTURE_H - 72, "7");
    for (let y = 74; y < PICTURE_H; y++) {
      for (let x = 0; x < PICTURE_W; x++) if (grain(x, y) < 0.035) fill(x, y, 1, 2, "8");
    }
    for (let x = 0; x < PICTURE_W; x++) {
      const middle = 150 + Math.round(9 * Math.sin(x / 40));
      fill(x, middle - 5, 1, 11, "0");
      dot(x, middle - 6, "8");
      dot(x, middle + 6, "8");
    }
  } else {
    sky(60);
    // houses far off, each as wide as tall enough to be seen above the ones in front
    const far = [34, 46, 28, 52, 38, 30, 48, 36, 44, 32, 50, 40];
    far.forEach((height, at) => {
      fill(at * 24, 112 - height - 30, 24, height + 30, at % 2 === 0 ? "m" : "M");
      for (let y = 112 - height - 26; y < 108; y += 8) {
        for (let x = at * 24 + 4; x < at * 24 + 20; x += 7) fill(x, y, 3, 4, "3");
      }
    });
    fill(0, 112, PICTURE_W, 18, "z");
    fill(0, 129, PICTURE_W, 1, "Z");
    fill(0, 130, PICTURE_W, 34, "x");
    for (let x = 6; x < PICTURE_W; x += 22) fill(x, 146, 12, 2, "w");
    fill(0, 164, PICTURE_W, 1, "X");
    fill(0, 165, PICTURE_W, PICTURE_H - 165, "z");
    for (let x = 0; x < PICTURE_W; x += 18) {
      fill(x, 113, 1, 16, "Z");
      fill(x + 9, 166, 1, PICTURE_H - 166, "Z");
    }
  }
}

/** `scene` drawn: the colour number of each pixel, row by row. */
export function paint(scene: Scene): Uint8Array {
  const px = new Uint8Array(PICTURE_W * PICTURE_H);
  ground(scene.theme, px);
  for (const thing of scene.things) {
    const sprite = spriteOf(thing);
    for (let y = 0; y < sprite.h; y++) {
      const row = thing.y + y;
      if (row < 0 || row >= PICTURE_H) continue;
      for (let x = 0; x < sprite.w; x++) {
        const column = thing.x + x;
        const ink = sprite.px[y * sprite.w + x];
        if (ink !== 0 && column >= 0 && column < PICTURE_W) px[row * PICTURE_W + column] = ink;
      }
    }
  }
  return px;
}

/** Whether `value` is a thing a picture can have: a kind there is, inside the picture, with colours and parts its kind has. */
export function isThing(value: unknown): value is Thing {
  if (typeof value !== "object" || value === null) return false;
  const thing = value as Partial<Thing>;
  if (!isKind(thing.kind) || !Number.isInteger(thing.x) || !Number.isInteger(thing.y) || typeof thing.flip !== "boolean") return false;
  if (!Array.isArray(thing.tints) || !Number.isInteger(thing.parts)) return false;
  const kind = kindOf(thing.kind);
  return thing.tints.length === kind.tints && thing.tints.every((tint) => Number.isInteger(tint) && tint >= 0 && tint < TINTS.length) && (thing.parts as number) >= 0 && (thing.parts as number) < 1 << (kind.parts?.length ?? 0);
}
