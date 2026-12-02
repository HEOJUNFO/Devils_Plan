import { describe, expect, it } from "vitest";
import { quitCost, quitWait, withQuit, type Quit, type QuitConfig } from "../../../src/shared/quit";
import shipped from "../../../src/shared/quit-config.json";

/** A short time out and a short list, so both are reached in a few steps. */
const CONFIG: QuitConfig = { seconds: 20, keep: 3 };
/** An arbitrary moment the tests call "now", in ms. */
const NOW = 1_000_000;

/** A game being played by the players of `tokens`. */
const game = (tokens: string[], running = true) => ({ running, holds: (token: string) => tokens.includes(token) });

describe("what leaving a room costs", () => {
  it("is the time out for a player of a game being played with someone else who is there", () => {
    expect(quitCost(game(["a", "b"]), new Set(["a", "b"]), "a", CONFIG)).toBe(CONFIG.seconds);
  });

  it("is nothing while no game is being played: in the waiting room, and once a game is over", () => {
    expect(quitCost(null, new Set(["a", "b"]), "a", CONFIG)).toBe(0);
    expect(quitCost(game(["a", "b"], false), new Set(["a", "b"]), "a", CONFIG)).toBe(0);
  });

  it("is nothing for someone who has no place in the game: who came in after it began, watches, or sits out", () => {
    expect(quitCost(game(["a", "b"]), new Set(["a", "b", "c"]), "c", CONFIG)).toBe(0);
  });

  it("is nothing where nobody else plays it: alone, with bots, or with everyone else gone or not connected", () => {
    // alone, or with bots: a bot holds no token
    expect(quitCost(game(["a"]), new Set(["a"]), "a", CONFIG)).toBe(0);
    // the other player's line has dropped, or they have left
    expect(quitCost(game(["a", "b"]), new Set(["a"]), "a", CONFIG)).toBe(0);
    // someone else is there, and only watches
    expect(quitCost(game(["a"]), new Set(["a", "c"]), "a", CONFIG)).toBe(0);
  });
});

describe("who left a game being played", () => {
  it("is kept out until the time out is over, and no longer", () => {
    const quits = withQuit(undefined, "a", NOW, CONFIG);

    expect(quits).toEqual([{ token: "a", until: NOW + CONFIG.seconds * 1000 }]);
    expect(quitWait(quits, "a", NOW)).toBe(CONFIG.seconds);
    expect(quitWait(quits, "a", NOW + CONFIG.seconds * 1000 - 1)).toBe(1);
    expect(quitWait(quits, "a", NOW + CONFIG.seconds * 1000)).toBe(0);
  });

  it("says the wait in whole seconds, rounded up: a wait is never said as over while it is not", () => {
    const quits = withQuit(undefined, "a", NOW, CONFIG);

    expect(quitWait(quits, "a", NOW + 500)).toBe(CONFIG.seconds);
    expect(quitWait(quits, "a", NOW + 1000)).toBe(CONFIG.seconds - 1);
  });

  it("keeps nobody else out, nor anybody where nobody has left", () => {
    expect(quitWait(withQuit(undefined, "a", NOW, CONFIG), "b", NOW)).toBe(0);
    expect(quitWait(undefined, "a", NOW)).toBe(0);
    expect(quitWait([], "a", NOW)).toBe(0);
  });

  it("is noted once: leaving again starts the time out again", () => {
    const first = withQuit(undefined, "a", NOW, CONFIG);
    const again = withQuit(first, "a", NOW + 5000, CONFIG);

    expect(again).toEqual([{ token: "a", until: NOW + 5000 + CONFIG.seconds * 1000 }]);
  });

  it("is forgotten once the time out is over, and the list holds the latest few", () => {
    const old: Quit[] = [{ token: "x", until: NOW }, { token: "y", until: NOW + 1 }];
    expect(withQuit(old, "a", NOW, CONFIG).map((quit) => quit.token)).toEqual(["y", "a"]);

    let quits: Quit[] | undefined;
    for (const token of ["a", "b", "c", "d"]) quits = withQuit(quits, token, NOW, CONFIG);
    expect(quits?.map((quit) => quit.token)).toEqual(["b", "c", "d"]);
  });

  it("leaves the list it was given as it was", () => {
    const quits: Quit[] = [{ token: "a", until: NOW + 1 }];
    withQuit(quits, "b", NOW, CONFIG);
    expect(quits).toEqual([{ token: "a", until: NOW + 1 }]);
  });
});

describe("the shipped time out", () => {
  it("is a minute, as the player who asked for it said, and the list has room for a full room", () => {
    expect(shipped.seconds).toBe(60);
    expect(shipped.keep).toBeGreaterThanOrEqual(16);
  });
});
