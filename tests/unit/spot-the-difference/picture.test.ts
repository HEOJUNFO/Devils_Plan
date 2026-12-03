import { describe, expect, it } from "vitest";
import { KIND_IDS, isKind, kindOf } from "../../../src/shared/games/spot-the-difference/kinds";
import { INKS, PALETTE, PICTURE_H, PICTURE_W, THEMES, TINTS, boxOf, isThing, paint, sizeOf, spriteOf, tintsApart, type Thing } from "../../../src/shared/games/spot-the-difference/picture";

const thing = (kind: Thing["kind"], over: Partial<Thing> = {}): Thing => ({ kind, x: 10, y: 10, tints: Array.from({ length: kindOf(kind).tints }, (_, slot) => slot), parts: 0, flip: false, ...over });

describe("the things a picture is made of", () => {
  it("are each drawn in rows of one length, in letters that are colours", () => {
    for (const id of KIND_IDS) {
      const kind = kindOf(id);
      const letters = new Set([...kind.rows, ...(kind.parts ?? []).flatMap((stamps) => stamps.flatMap((stamp) => stamp.rows))].join(""));
      expect(kind.rows.every((row) => row.length === kind.rows[0].length), id).toBe(true);
      for (const letter of letters) expect(letter === "." || "AaBbCc".includes(letter) || letter in INKS, `${id}: ${letter}`).toBe(true);
    }
  });

  it("say how many colours of their own they have: no letter beyond that, and none of them unused", () => {
    for (const id of KIND_IDS) {
      const kind = kindOf(id);
      const drawn = [...kind.rows, ...(kind.parts ?? []).flatMap((stamps) => stamps.flatMap((stamp) => stamp.rows)), ...(kind.lines ?? []).map((line) => line[4]), ...(kind.rings ?? []).map((ring) => ring[3])].join("");
      const used = ["A", "B", "C"].filter((letter) => drawn.includes(letter) || drawn.includes(letter.toLowerCase())).length;
      expect(used, id).toBe(kind.tints);
      expect(kind.tints === 0 || drawn.includes("ABC"[kind.tints - 1]) || drawn.includes("abc"[kind.tints - 1]), id).toBe(true);
    }
  });

  it("keep what they may have inside themselves, and it can be seen", () => {
    for (const id of KIND_IDS) {
      const kind = kindOf(id);
      (kind.parts ?? []).forEach((stamps, part) => {
        for (const stamp of stamps) {
          expect(stamp.x >= 0 && stamp.y >= 0 && stamp.y + stamp.rows.length <= kind.rows.length && stamp.rows.every((row) => stamp.x + row.length <= kind.rows[0].length), `${id} part ${part}`).toBe(true);
        }
        const without = spriteOf(thing(id)).px;
        const having = spriteOf(thing(id, { parts: 1 << part })).px;
        expect(without.filter((ink, at) => ink !== having[at]).length, `${id} part ${part}`).toBeGreaterThan(3);
      });
    }
  });

  it("are known by their names", () => {
    expect(KIND_IDS.length).toBeGreaterThanOrEqual(36);
    expect([isKind("boat"), isKind("toString"), isKind(3)]).toEqual([true, false, false]);
  });
});

describe("a thing drawn by itself", () => {
  it("has a dark line around it, which its size counts in", () => {
    const sprite = spriteOf(thing("ball"));
    expect([sprite.w, sprite.h]).toEqual([11, 11]);
    expect(sizeOf("ball")).toEqual({ w: 11, h: 11 });
    expect(boxOf(thing("ball"))).toEqual([10, 10, 11, 11]);
    // the top row of the ball is `..AAwBB..`: over its third pixel the line, over its first nothing
    expect(PALETTE[sprite.px[3]]).toBe(INKS.k);
    expect(sprite.px[1]).toBe(0);
  });

  it("has none where its kind says so", () => {
    expect(sizeOf("cloud")).toEqual({ w: 22, h: 9 });
    expect(spriteOf(thing("cloud")).px.includes(PALETTE.indexOf(INKS.k))).toBe(false);
  });

  it("takes the colours it is given, light and in shade", () => {
    const red = spriteOf(thing("bucket", { tints: [0] }));
    const blue = spriteOf(thing("bucket", { tints: [4] }));
    const colours = (px: Uint8Array): Set<string> => new Set([...px].filter((ink) => ink !== 0).map((ink) => PALETTE[ink]));
    expect(colours(red.px).has(TINTS[0].light) && colours(red.px).has(TINTS[0].dark)).toBe(true);
    expect(colours(blue.px).has(TINTS[4].light) && !colours(blue.px).has(TINTS[0].light)).toBe(true);
  });

  it("is mirrored when seen from the other side", () => {
    const one = spriteOf(thing("fish"));
    const other = spriteOf(thing("fish", { flip: true }));
    for (let y = 0; y < one.h; y++) {
      for (let x = 0; x < one.w; x++) expect(other.px[y * one.w + x]).toBe(one.px[y * one.w + (one.w - 1 - x)]);
    }
    expect(Array.from(one.px)).not.toEqual(Array.from(other.px));
  });
});

describe("the colours a difference changes", () => {
  it("are never changed to the same or to the one beside it in the ring", () => {
    const id = (name: string): number => TINTS.findIndex((tint) => tint.id === name);
    expect(tintsApart(id("red"), id("red"))).toBe(false);
    expect(tintsApart(id("red"), id("orange"))).toBe(false);
    expect(tintsApart(id("red"), id("pink"))).toBe(false);
    expect(tintsApart(id("red"), id("yellow"))).toBe(true);
    expect(tintsApart(id("white"), id("yellow"))).toBe(true);
    expect(tintsApart(id("pink"), id("white"))).toBe(true);
  });

  it("are all different, and none is a colour of the grounds", () => {
    const tints = TINTS.flatMap((tint) => [tint.light, tint.dark]);
    expect(new Set(tints).size).toBe(tints.length);
    expect(new Set(PALETTE.slice(1)).size).toBe(PALETTE.length - 1);
  });
});

describe("a picture", () => {
  it("is drawn over every pixel, whatever its ground", () => {
    for (const theme of THEMES) {
      const px = paint({ theme, things: [] });
      expect(px.length).toBe(PICTURE_W * PICTURE_H);
      expect(px.includes(0)).toBe(false);
    }
  });

  it("has each thing where it stands, and only what is inside the picture of one that stands over the edge", () => {
    const empty = paint({ theme: "beach", things: [] });
    const boat = thing("boat", { x: 40, y: 70 });
    const drawn = paint({ theme: "beach", things: [boat] });
    const [x, y, w, h] = boxOf(boat);
    let changed = 0;
    for (let at = 0; at < drawn.length; at++) {
      if (drawn[at] === empty[at]) continue;
      changed += 1;
      const column = at % PICTURE_W;
      const row = Math.floor(at / PICTURE_W);
      expect(column >= x && column < x + w && row >= y && row < y + h).toBe(true);
    }
    expect(changed).toBeGreaterThan(100);
    expect(() => paint({ theme: "park", things: [thing("tree", { x: PICTURE_W - 5, y: -8 })] })).not.toThrow();
  });

  it("knows a thing it can have from one it cannot", () => {
    expect(isThing(thing("kid", { tints: [0, 1, 2], parts: 1 }))).toBe(true);
    expect(isThing(thing("kid", { tints: [0, 1] }))).toBe(false);
    expect(isThing(thing("kid", { tints: [0, 1, 9] }))).toBe(false);
    expect(isThing(thing("kid", { parts: 2 }))).toBe(false);
    expect(isThing({ ...thing("kid"), kind: "dragon" })).toBe(false);
    expect(isThing(null)).toBe(false);
  });
});
