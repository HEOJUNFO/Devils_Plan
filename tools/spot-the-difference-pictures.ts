/**
 * Draws pictures of 달라진 그림 찾기 as PNG files, to look at them: every
 * kind of thing on one sheet, and for each ground a pair of pictures as the
 * room would make them, the original beside the altered one beside the
 * altered one with its differences boxed.
 *
 *   npx esbuild tools/spot-the-difference-pictures.ts --bundle --platform=node --format=esm --outfile=/tmp/spot.mjs
 *   node /tmp/spot.mjs <folder to write to> [seed] [things]
 *
 * It changes nothing in the game: the pictures of a round are made by the
 * room when the round begins (`scene.ts`). This is for whoever draws a new
 * thing or a new ground and wants to see it.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import config from "../src/shared/games/spot-the-difference/config.json";
import { KIND_IDS, kindOf } from "../src/shared/games/spot-the-difference/kinds";
import { PALETTE, PICTURE_H, PICTURE_W, THEMES, TINTS, paint, sizeOf, spriteOf, type Box } from "../src/shared/games/spot-the-difference/picture";
import { makeScene } from "../src/shared/games/spot-the-difference/scene";

const SCALE = 3;

/** A picture of colours, three bytes a pixel. */
interface Bitmap {
  w: number;
  h: number;
  rgb: Uint8Array;
}

const bitmap = (w: number, h: number, colour: string): Bitmap => {
  const rgb = new Uint8Array(w * h * 3);
  const [r, g, b] = rgbOf(colour);
  for (let at = 0; at < w * h; at++) rgb.set([r, g, b], at * 3);
  return { w, h, rgb };
};

function rgbOf(colour: string): [number, number, number] {
  return [parseInt(colour.slice(1, 3), 16), parseInt(colour.slice(3, 5), 16), parseInt(colour.slice(5, 7), 16)];
}

/** Lays `px` (colour numbers, `w` across; 0 is nothing) on `on` at (`left`, `top`), each pixel `SCALE` large. */
function lay(on: Bitmap, px: Uint8Array, w: number, left: number, top: number): void {
  const h = px.length / w;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ink = px[y * w + x];
      if (ink === 0) continue;
      const colour = rgbOf(PALETTE[ink]);
      for (let dy = 0; dy < SCALE; dy++) {
        for (let dx = 0; dx < SCALE; dx++) {
          const column = left + x * SCALE + dx;
          const row = top + y * SCALE + dy;
          if (column >= 0 && row >= 0 && column < on.w && row < on.h) on.rgb.set(colour, (row * on.w + column) * 3);
        }
      }
    }
  }
}

/** A line around `box` of a picture laid at (`left`, `top`). */
function frame(on: Bitmap, box: Box, left: number, top: number, colour: string): void {
  const [r, g, b] = rgbOf(colour);
  const dot = (x: number, y: number): void => {
    if (x >= 0 && y >= 0 && x < on.w && y < on.h) on.rgb.set([r, g, b], (y * on.w + x) * 3);
  };
  const [x, y, w, h] = box.map((each) => each * SCALE);
  for (let at = 0; at < w; at++) {
    dot(left + x + at, top + y);
    dot(left + x + at, top + y + h - 1);
  }
  for (let at = 0; at < h; at++) {
    dot(left + x, top + y + at);
    dot(left + x + w - 1, top + y + at);
  }
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function png(picture: Bitmap): Buffer {
  const chunk = (type: string, data: Uint8Array): Buffer => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(picture.w, 0);
  head.writeUInt32BE(picture.h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc((picture.w * 3 + 1) * picture.h);
  for (let y = 0; y < picture.h; y++) raw.set(picture.rgb.subarray(y * picture.w * 3, (y + 1) * picture.w * 3), y * (picture.w * 3 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array(0))]);
}

/** A number in [0, 1) after another, the same for the same `seed`. */
function sequence(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const [folder, seedText, thingsText] = process.argv.slice(2);
if (folder === undefined) throw new Error("say which folder to write to");
mkdirSync(folder, { recursive: true });
const seed = Number(seedText ?? 1);
const count = Number(thingsText ?? config.things[config.things.length - 1]);

// every kind, with everything it may have, in four of its colours
const sheet = bitmap(1500, 900, "#86c860");
let left = 8;
let top = 8;
let tallest = 0;
for (const kind of KIND_IDS) {
  const made = kindOf(kind);
  const looks = made.tints > 0 || (made.parts?.length ?? 0) > 0 ? 3 : 1;
  for (let look = 0; look < looks; look++) {
    const { w, h } = sizeOf(kind);
    if (left + w * SCALE + 8 > sheet.w) {
      left = 8;
      top += tallest + 12;
      tallest = 0;
    }
    const tints = Array.from({ length: made.tints }, (_, slot) => (look * 3 + slot * 2) % TINTS.length);
    const sprite = spriteOf({ kind, tints, parts: look === 1 ? 0 : (1 << (made.parts?.length ?? 0)) - 1, flip: look === 2 && made.flips === true });
    lay(sheet, sprite.px, sprite.w, left, top);
    left += w * SCALE + 10;
    tallest = Math.max(tallest, h * SCALE);
  }
}
writeFileSync(`${folder}/kinds.png`, png(sheet));

const rules = { differences: config.differences, minChanged: config.minChanged, apart: config.reach * 2 + 2, gap: config.gap, changes: config.changes };
for (const theme of THEMES) {
  const random = sequence(seed * 31 + THEMES.indexOf(theme));
  let made = makeScene(random, theme, count, rules);
  for (let tries = 0; made === null && tries < 50; tries++) made = makeScene(random, theme, count, rules);
  if (made === null) throw new Error(`no picture of ${theme}`);
  const pair = bitmap(PICTURE_W * SCALE * 2 + 12, PICTURE_H * SCALE * 2 + 12, "#0d1021");
  lay(pair, paint(made.original), PICTURE_W, 0, 0);
  lay(pair, paint(made.altered), PICTURE_W, PICTURE_W * SCALE + 12, 0);
  lay(pair, paint(made.altered), PICTURE_W, 0, PICTURE_H * SCALE + 12);
  for (const spot of made.spots) frame(pair, spot, 0, PICTURE_H * SCALE + 12, "#ff2a6d");
  writeFileSync(`${folder}/${theme}-${seed}.png`, png(pair));
  console.log(theme, "things", made.original.things.length, made.altered.things.length, "spots", JSON.stringify(made.spots));
}
