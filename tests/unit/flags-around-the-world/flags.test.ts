import { describe, expect, it } from "vitest";
import flagsJson from "../../../src/shared/games/flags-around-the-world/flags.json";
import { FLAG_BIG_CELL, FLAG_BIG_SHEET, FLAG_CELL, FLAG_IDS, FLAG_SHEET, FLAG_TWINS, flagBigSpot, flagSpot, isFlag, twinsOf } from "../../../src/shared/games/flags-around-the-world/flags";

describe("the flags of 만국기", () => {
  it("are those of the 193 member states of the United Nations and of 42 other places with a flag of their own, each once, by two letters", () => {
    expect(FLAG_IDS).toHaveLength(235);
    expect(new Set(FLAG_IDS).size).toBe(235);
    expect(FLAG_IDS.every((id) => /^[a-z]{2}$/.test(id))).toBe(true);
    expect(["kr", "kp", "jp", "us", "gb", "ie", "ci", "nl", "jm", "ru"].every(isFlag)).toBe(true);
    // not members, and in the game since a player asked for more flags (2026-12-03)
    expect(["tw", "ps", "xk", "va", "hk", "mo", "gl", "pr", "fo", "gi"].every(isFlag)).toBe(true);
    // the members are the first 193, where they were: a flag's place in the list is its place on the sheet
    expect(FLAG_IDS.slice(0, 193)).toEqual([...FLAG_IDS.slice(0, 193)].sort());
    expect([FLAG_IDS[0], FLAG_IDS[192], FLAG_IDS[193], FLAG_IDS[234]]).toEqual(["ad", "zw", "ai", "xk"]);
    // no flag of an organization, of Antarctica, or of a place that flies another's flag (France's, the Netherlands', Britain's, Norway's, Australia's, the United States')
    expect(["eu", "un", "aq", "gf", "gp", "re", "yt", "bq", "sh", "sj", "bv", "hm", "um", "KR", "", 3, null].some(isFlag)).toBe(false);
  });

  it("have a cell each on a sheet as large as the list needs, in the order of the list", () => {
    expect(FLAG_CELL).toEqual([44, 33]);
    expect(flagSpot(FLAG_IDS[0])).toEqual([0, 0]);
    expect(flagSpot(FLAG_IDS[1])).toEqual([44, 0]);
    expect(flagSpot(FLAG_IDS[flagsJson.columns])).toEqual([0, 33]);
    expect(flagSpot("zz")).toBeNull();
    // (the picture itself is drawn from the same list by tools/flag-sprite.mjs: a test here reads no file)
    expect(FLAG_SHEET).toBe("/flags-v1.png");
    const last = flagSpot(FLAG_IDS[FLAG_IDS.length - 1]);
    expect(last).toEqual([((FLAG_IDS.length - 1) % flagsJson.columns) * 44, Math.floor((FLAG_IDS.length - 1) / flagsJson.columns) * 33]);
  });

  it("have a cell four times as large each way on a second sheet, laid out as the first", () => {
    // (a player wrote that the flags came out broken: the flag on show was the small picture made four times as large)
    expect(FLAG_BIG_CELL).toEqual([FLAG_CELL[0] * 4, FLAG_CELL[1] * 4]);
    expect(FLAG_BIG_SHEET).toBe("/flags-big-v1.webp");
    expect(flagBigSpot(FLAG_IDS[0])).toEqual([0, 0]);
    expect(flagBigSpot(FLAG_IDS[1])).toEqual([176, 0]);
    expect(flagBigSpot(FLAG_IDS[flagsJson.columns])).toEqual([0, 132]);
    expect(flagBigSpot("zz")).toBeNull();
    for (const id of FLAG_IDS) expect(flagBigSpot(id)).toEqual(flagSpot(id)?.map((each) => each * 4));
  });

  it("name the flags that look the same, in groups of two or more, each flag in one group at most", () => {
    expect(FLAG_TWINS.every((group) => group.length >= 2 && group.every(isFlag))).toBe(true);
    expect(new Set(FLAG_TWINS.flat()).size).toBe(FLAG_TWINS.flat().length);
    expect(twinsOf("ro")).toEqual(["td"]);
    expect(twinsOf("mc")).toEqual(["id"]);
    expect(twinsOf("kr")).toEqual([]);
    // the British territories whose flag is a blue ensign with a badge: at 44 by 33 the badge is a few pixels
    expect(twinsOf("ky")).toEqual(["ai", "fk", "gs", "ms", "pn", "tc", "vg"]);
    expect(twinsOf("vg")).toHaveLength(7);
    // (Australia's and New Zealand's have stars and no badge, and are told apart as they were)
    expect(twinsOf("au")).toEqual([]);
  });
});
