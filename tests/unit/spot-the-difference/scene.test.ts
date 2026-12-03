import { describe, expect, it } from "vitest";
import configJson from "../../../src/shared/games/spot-the-difference/config.json";
import { PICTURE_H, PICTURE_W, THEMES, boxOf, isThing, paint, type Box, type Scene } from "../../../src/shared/games/spot-the-difference/picture";
import { sceneRules, type SpotConfig } from "../../../src/shared/games/spot-the-difference/rules";
import { between, makeScene, type Made } from "../../../src/shared/games/spot-the-difference/scene";

const config: SpotConfig = configJson;
const rules = sceneRules(config);

/** Numbers in [0, 1), the same for the same `seed`. */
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

/** Every pair the room could be given for these seeds, and how often chance left it without one. */
function pairs(seeds: number): { made: Made[]; none: number } {
  const made: Made[] = [];
  let none = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    for (const theme of THEMES) {
      for (const things of [...config.things, config.tiebreakThings]) {
        const pair = makeScene(sequence(seed * 97 + things), theme, things, rules);
        if (pair === null) none += 1;
        else made.push(pair);
      }
    }
  }
  return { made, none };
}

const inside = (column: number, row: number, box: Box): boolean => column >= box[0] && column < box[0] + box[2] && row >= box[1] && row < box[1] + box[3];

describe("the two pictures of a round", () => {
  const { made, none } = pairs(40);

  it("are made nearly every time they are asked for, on every ground and with every number of things", () => {
    expect(made.length).toBeGreaterThan(400);
    expect(none).toBeLessThan(5);
  });

  it("differ in five places, and in nothing outside them", () => {
    for (const pair of made) {
      expect(pair.spots).toHaveLength(config.differences);
      const before = paint(pair.original);
      const after = paint(pair.altered);
      const changed = pair.spots.map(() => 0);
      for (let at = 0; at < before.length; at++) {
        if (before[at] === after[at]) continue;
        const spot = pair.spots.findIndex((box) => inside(at % PICTURE_W, Math.floor(at / PICTURE_W), box));
        expect(spot, `a pixel changed outside every difference, on ${pair.original.theme}`).toBeGreaterThanOrEqual(0);
        changed[spot] += 1;
      }
      // each can be seen
      for (const count of changed) expect(count).toBeGreaterThanOrEqual(config.minChanged);
    }
  });

  it("have their differences so far apart that a mark is on one of them at most", () => {
    for (const pair of made) {
      pair.spots.forEach((spot, at) => {
        for (const other of pair.spots.slice(at + 1)) expect(between(spot, other)).toBeGreaterThanOrEqual(config.reach * 2 + 2);
        expect(spot[0] >= 0 && spot[1] >= 0 && spot[0] + spot[2] <= PICTURE_W && spot[1] + spot[3] <= PICTURE_H).toBe(true);
      });
    }
  });

  it("have things that stand apart from each other, inside the picture, each a thing a picture can have", () => {
    const apart = (scene: Scene): void => {
      scene.things.forEach((thing, at) => {
        expect(isThing(thing)).toBe(true);
        const box = boxOf(thing);
        expect(box[0] >= 0 && box[1] >= 0 && box[0] + box[2] <= PICTURE_W && box[1] + box[3] <= PICTURE_H).toBe(true);
        for (const other of scene.things.slice(at + 1)) expect(between(box, boxOf(other))).toBeGreaterThanOrEqual(config.gap);
      });
    };
    for (const pair of made) {
      apart(pair.original);
      apart(pair.altered);
      expect(pair.original.theme).toBe(pair.altered.theme);
    }
  });

  it("have about as many things as were asked for", () => {
    for (const things of config.things) {
      const counts = THEMES.map((theme) => makeScene(sequence(things), theme, things, rules)?.original.things.length ?? 0);
      for (const count of counts) expect(Math.abs(count - things)).toBeLessThanOrEqual(6);
    }
  });

  it("differ in every way the game knows, over many rounds: a colour most often", () => {
    const ways = { tint: 0, part: 0, flip: 0, gone: 0, new: 0, kind: 0 };
    for (const pair of made) for (const how of pair.ways) ways[how] += 1;
    for (const count of Object.values(ways)) expect(count).toBeGreaterThan(10);
    expect(ways.tint).toBeGreaterThan(Math.max(ways.part, ways.flip, ways.gone, ways.new, ways.kind));
    // (the show's players spoke of colours and of little else)
    expect(ways.tint / (made.length * config.differences)).toBeGreaterThan(0.4);
  });

  it("are the same for the same numbers, and others for other numbers", () => {
    const one = makeScene(sequence(7), "beach", 24, rules);
    expect(makeScene(sequence(7), "beach", 24, rules)).toEqual(one);
    expect(makeScene(sequence(8), "beach", 24, rules)).not.toEqual(one);
  });
});

describe("how far apart two parts of a picture are", () => {
  it("is 0 where they touch or overlap, and else the wider of the two gaps", () => {
    expect(between([0, 0, 10, 10], [5, 5, 10, 10])).toBe(0);
    expect(between([0, 0, 10, 10], [10, 0, 5, 5])).toBe(0);
    expect(between([0, 0, 10, 10], [14, 0, 5, 5])).toBe(4);
    expect(between([0, 0, 10, 10], [14, 17, 5, 5])).toBe(7);
  });
});
