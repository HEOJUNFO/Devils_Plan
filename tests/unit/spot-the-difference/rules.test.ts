import { describe, expect, it } from "vitest";
import configJson from "../../../src/shared/games/spot-the-difference/config.json";
import { PICTURE_H, PICTURE_W, type Box } from "../../../src/shared/games/spot-the-difference/picture";
import {
  abandon,
  applyAction,
  applyTimeout,
  awaited,
  closeIfLeft,
  createGame,
  deadline,
  isOn,
  isValidConfig,
  judged,
  lookMs,
  parseAction,
  placesOf,
  shiftClock,
  totalsOf,
  viewFor,
  type Mark,
  type SpotAction,
  type SpotConfig,
  type SpotState,
} from "../../../src/shared/games/spot-the-difference/rules";
import { DIFFERENCES, MARKS, ROUNDS, SHOW_GAP_SECONDS, SHOW_LOOK_SECONDS, SHOW_MARK_SECONDS, SHOW_TIEBREAK, SHOW_TIEBREAK_LOOK_SECONDS, SHOW_TOTALS, TIME_SHARE } from "./documented";

const config: SpotConfig = configJson;
const T0 = 1_000_000;
const LOOK_MS = config.lookSeconds * 1000;
const GAP_MS = config.gapSeconds * 1000;
const MARK_MS = config.markSeconds * 1000;
const REVEAL_MS = config.revealSeconds * 1000;

function game(players: number[] = [0, 1, 2], over: { seed?: number; chance?: number[] } = {}): SpotState {
  const created = createGame({ players, seed: over.seed ?? 3, now: T0, chance: over.chance }, config);
  if (!created.ok) throw new Error(created.reason);
  return created.state;
}

/** `state` once its clock has run out, as many times as `steps`. */
function after(state: SpotState, steps = 1): SpotState {
  let next = state;
  for (let i = 0; i < steps; i++) next = applyTimeout(next, next.until as number, config);
  return next;
}

/** `state` after `player` did `action`, which the game must take. */
function did(state: SpotState, player: number, action: SpotAction, now = state.at + 1000): SpotState {
  const result = applyAction(state, player, action, now, config);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

/** The middle of a difference. */
const middle = (spot: Box): Mark => [spot[0] + Math.floor(spot[2] / 2), spot[1] + Math.floor(spot[3] / 2)];

/** A place of the picture that is on none of `spots`. */
function miss(spots: readonly Box[]): Mark {
  for (let y = 0; y < PICTURE_H; y += 7) {
    for (let x = 0; x < PICTURE_W; x += 7) if (!spots.some((spot) => isOn([x, y], spot, config.reach))) return [x, y];
  }
  throw new Error("nowhere to miss");
}

/** `state`, with its altered picture out, after `player` marked `found` of its differences, missed with the rest of `marks`, and said they are done. */
function marked(state: SpotState, player: number, found: number, marks = found): SpotState {
  let next = state;
  for (let at = 0; at < marks; at++) {
    const [x, y] = at < found ? middle(state.spots[at]) : miss(state.spots);
    next = did(next, player, { type: "mark", x, y });
  }
  return did(next, player, { type: "done" });
}

/** A whole round of `state` played: each player of it finds as many as `found` says, in the order of `state.playing`. Ends where its differences are on show. */
function round(state: SpotState, found: readonly number[]): SpotState {
  let next = after(state, 2);
  next.playing.forEach((player, at) => {
    next = marked(next, player, found[at]);
  });
  return next;
}

describe("the numbers of 달라진 그림 찾기", () => {
  it("are the show's: five differences, five marks, three rounds, and the pause of ten seconds", () => {
    expect([config.differences, config.marks, config.rounds, config.gapSeconds]).toEqual([DIFFERENCES, MARKS, ROUNDS, SHOW_GAP_SECONDS]);
  });

  it("give the share of the show's time that every game of the site gives", () => {
    expect(config.lookSeconds).toBe(Math.round(SHOW_LOOK_SECONDS * TIME_SHARE));
    expect(config.markSeconds).toBe(Math.round(SHOW_MARK_SECONDS * TIME_SHARE));
    expect(config.tiebreakLookSeconds).toBe(Math.round(SHOW_TIEBREAK_LOOK_SECONDS * TIME_SHARE));
  });

  it("can be played with, and cannot where a number is off", () => {
    expect(isValidConfig(config)).toBe(true);
    expect(isValidConfig({ ...config, differences: 0 })).toBe(false);
    expect(isValidConfig({ ...config, things: [20, 26] })).toBe(false);
    expect(isValidConfig({ ...config, things: [20, 26, 9] })).toBe(false);
    expect(isValidConfig({ ...config, markSeconds: 0 })).toBe(false);
    expect(isValidConfig({ ...config, minPlayers: 1 })).toBe(false);
    expect(isValidConfig({ ...config, changes: { tint: 0, part: 0, flip: 0, gone: 0, new: 0, kind: 0 } })).toBe(false);
  });
});

describe("starting a game of 달라진 그림 찾기", () => {
  it("shows the first original picture to everyone, with nothing marked and nobody ahead", () => {
    const state = game([2, 0, 1]);
    expect([state.players, state.round, state.tiebreak, state.phase, state.playing]).toEqual([[0, 1, 2], 1, 0, "look", [0, 1, 2]]);
    expect(state.until).toBe(T0 + LOOK_MS);
    expect(state.spots).toHaveLength(DIFFERENCES);
    expect(state.original.things.length).toBeGreaterThan(12);
    expect(totalsOf(state).map((each) => each.total)).toEqual([0, 0, 0]);
    expect(state.history).toEqual([{ type: "round", round: 1, tiebreak: 0 }]);
  });

  it("is refused for too few, too many, or players that are not players", () => {
    const start = (players: number[]) => createGame({ players, seed: 1, now: T0 }, config);
    expect(start([0])).toEqual({ ok: false, reason: "too-few" });
    expect(start(Array.from({ length: config.maxPlayers + 1 }, (_, n) => n))).toEqual({ ok: false, reason: "too-many" });
    expect(start([0, 0])).toEqual({ ok: false, reason: "bad-players" });
    expect(start([0, -1])).toEqual({ ok: false, reason: "bad-players" });
    expect(createGame({ players: [0, 1], seed: 1, now: T0 }, { ...config, rounds: 0 })).toEqual({ ok: false, reason: "bad-config" });
  });

  it("makes its pictures from the numbers the room gives for what nobody may work out", () => {
    const chance = (salt: number): number[] => Array.from({ length: 256 }, (_, n) => ((n + salt) * 2654435761) >>> 0);
    expect(game([0, 1], { chance: chance(1) }).original).not.toEqual(game([0, 1], { chance: chance(2) }).original);
    // while the room's numbers last (four a round), nothing of a picture comes from the seed, which is few enough to try every one
    let one = game([0, 1], { chance: chance(1), seed: 3 });
    let other = game([0, 1], { chance: chance(1), seed: 99 });
    for (let at = 0; at < ROUNDS; at++) {
      expect([one.original, one.altered, one.spots]).toEqual([other.original, other.altered, other.spots]);
      one = after(round(one, [1, 0]));
      other = after(round(other, [1, 0]));
    }
    expect(one.spare.length).toBe(64 - 4 * ROUNDS);
    // without them the seed is all there is
    expect(game([0, 1], { seed: 3 }).original).not.toEqual(game([0, 1], { seed: 99 }).original);
  });
});

describe("a round of 달라진 그림 찾기", () => {
  it("shows the original, hides it, and ten seconds later has the altered picture out to be marked", () => {
    const state = game();
    expect(applyTimeout(state, T0 + LOOK_MS - 1, config)).toBe(state);
    const hidden = after(state);
    expect([hidden.phase, hidden.until]).toEqual(["wait", T0 + LOOK_MS + GAP_MS]);
    const out = after(hidden);
    expect([out.phase, out.until]).toEqual(["mark", T0 + LOOK_MS + GAP_MS + MARK_MS]);
    expect(deadline(out)).toBe(out.until);
  });

  it("hides the original at once when everyone has looked enough", () => {
    const one = did(game(), 0, { type: "ready" }, T0 + 5000);
    expect([one.phase, one.ready, awaited(one)]).toEqual(["look", [0], [1, 2]]);
    expect(applyAction(one, 0, { type: "ready" }, T0 + 6000, config)).toEqual({ ok: false, reason: "already-ready" });
    const all = did(did(one, 1, { type: "ready" }, T0 + 7000), 2, { type: "ready" }, T0 + 9000);
    expect([all.phase, all.until]).toEqual(["wait", T0 + 9000 + GAP_MS]);
  });

  it("takes five marks of a player at most, on the picture, and lets one be taken away again", () => {
    const out = after(game(), 2);
    expect(applyAction(out, 0, { type: "mark", x: PICTURE_W, y: 0 }, out.at + 1, config)).toEqual({ ok: false, reason: "off-picture" });
    expect(applyAction(out, 0, { type: "mark", x: 0, y: -1 }, out.at + 1, config)).toEqual({ ok: false, reason: "off-picture" });
    let next = out;
    for (let at = 0; at < MARKS; at++) next = did(next, 0, { type: "mark", x: 10 + at, y: 20 });
    expect(applyAction(next, 0, { type: "mark", x: 50, y: 50 }, next.at + 1, config)).toEqual({ ok: false, reason: "no-marks-left" });
    expect(applyAction(next, 0, { type: "unmark", mark: MARKS }, next.at + 1, config)).toEqual({ ok: false, reason: "no-such-mark" });
    const fewer = did(next, 0, { type: "unmark", mark: 1 });
    expect(fewer.marks[0].at).toEqual([
      [10, 20],
      [12, 20],
      [13, 20],
      [14, 20],
    ]);
    expect(did(fewer, 0, { type: "mark", x: 50, y: 50 }).marks[0].at).toHaveLength(MARKS);
    // (what one player marks changes nothing of another's)
    expect(next.marks.slice(1).every((each) => each.at.length === 0)).toBe(true);
    expect(out.marks[0].at).toEqual([]);
  });

  it("takes no mark while the original is shown or hidden, and none from who has said they are done", () => {
    const state = game();
    expect(applyAction(state, 0, { type: "mark", x: 1, y: 1 }, T0 + 1, config)).toEqual({ ok: false, reason: "not-marking" });
    expect(applyAction(after(state), 0, { type: "done" }, T0 + LOOK_MS + 1, config)).toEqual({ ok: false, reason: "not-marking" });
    const out = after(state, 2);
    expect(applyAction(out, 0, { type: "ready" }, out.at + 1, config)).toEqual({ ok: false, reason: "not-looking" });
    expect(applyAction(out, 7, { type: "done" }, out.at + 1, config)).toEqual({ ok: false, reason: "not-playing" });
    const done = did(out, 0, { type: "done" });
    expect(applyAction(done, 0, { type: "mark", x: 1, y: 1 }, done.at + 1, config)).toEqual({ ok: false, reason: "already-done" });
    expect(applyAction(done, 0, { type: "done" }, done.at + 1, config)).toEqual({ ok: false, reason: "already-done" });
    expect(awaited(done)).toEqual([1, 2]);
  });

  it("gives a point for each difference marked when the time is up, whoever said they were done or not", () => {
    const out = after(game(), 2);
    let next = marked(out, 0, 3, 5);
    for (const spot of out.spots) next = did(next, 1, { type: "mark", x: middle(spot)[0], y: middle(spot)[1] });
    expect(next.phase).toBe("mark");
    const scored = after(next);
    expect(scored.phase).toBe("reveal");
    expect(scored.until).toBe((next.until as number) + REVEAL_MS);
    expect(scored.results.map((each) => [each.player, each.points, each.hits.filter(Boolean).length, each.marks.length])).toEqual([
      [0, 3, 3, 5],
      [1, 5, 5, 5],
      [2, 0, 0, 0],
    ]);
    expect(totalsOf(scored).map((each) => each.rounds)).toEqual([[3], [5], [0]]);
    expect(scored.history.at(-1)).toEqual({ type: "scored", round: 1, tiebreak: 0, points: [3, 5, 0].map((points, player) => ({ player, points })) });
  });

  it("is scored at once when everyone has said they are done", () => {
    const scored = round(game(), [2, 0, 4]);
    expect(scored.phase).toBe("reveal");
    expect(scored.results.map((each) => each.points)).toEqual([2, 0, 4]);
  });

  it("goes on to the next round with another ground, and is over after the third", () => {
    let state = game([0, 1]);
    const grounds = [state.original.theme];
    for (let at = 0; at < ROUNDS - 1; at++) {
      state = after(round(state, [1 + at, 0]));
      expect([state.phase, state.round, state.marks.map((each) => each.at.length), state.ready]).toEqual(["look", at + 2, [0, 0], []]);
      grounds.push(state.original.theme);
    }
    expect(new Set(grounds).size).toBe(ROUNDS);
    const over = after(round(state, [0, 0]));
    expect([over.phase, over.ended, over.until]).toEqual(["ended", "played", null]);
    expect(placesOf(over)).toEqual([
      { player: 0, place: 1 },
      { player: 1, place: 2 },
    ]);
  });

  it("has more things in a later round's picture", () => {
    let state = game([0, 1], { seed: 11 });
    const counts = [state.original.things.length];
    for (let at = 0; at < ROUNDS - 1; at++) {
      state = after(round(state, [1, 0]));
      counts.push(state.original.things.length);
    }
    expect(counts[2]).toBeGreaterThan(counts[0]);
  });
});

describe("a mark", () => {
  const spot: Box = [100, 50, 12, 20];

  it("is on a difference when its middle is, or no farther beside it than the game allows", () => {
    expect(isOn([100, 50], spot, 0)).toBe(true);
    expect(isOn([111, 69], spot, 0)).toBe(true);
    expect(isOn([112, 69], spot, 0)).toBe(false);
    expect(isOn([99, 50], spot, 0)).toBe(false);
    expect(isOn([97, 47], spot, 3)).toBe(true);
    expect(isOn([114, 72], spot, 3)).toBe(true);
    expect(isOn([96, 50], spot, 3)).toBe(false);
    expect(isOn([100, 73], spot, 3)).toBe(false);
  });

  it("finds a difference once however many marks are on it", () => {
    const other: Box = [10, 10, 8, 8];
    expect(judged([[105, 60], [106, 61], [12, 12], [200, 100]], [spot, other], 3)).toEqual({ hits: [true, true, true, false], points: 2 });
    expect(judged([], [spot, other], 3)).toEqual({ hits: [], points: 0 });
  });
});

describe("the end of a game of 달라진 그림 찾기", () => {
  /** A game of `totals.length` players played through its three rounds so that each has as many points as `totals` says. */
  function played(totals: readonly number[]): SpotState {
    let state = game(totals.map((_, player) => player));
    for (let at = 0; at < ROUNDS; at++) {
      const left = ROUNDS - at;
      const found = totals.map((total, player) => {
        const had = totalsOf(state)[player].total;
        return Math.min(DIFFERENCES, Math.ceil((total - had) / left));
      });
      state = after(round(state, found));
    }
    return state;
  }

  it("places the show's four by their points, the two on nine sharing the second place", () => {
    const over = played(SHOW_TOTALS);
    expect(totalsOf(over).map((each) => each.total)).toEqual(SHOW_TOTALS);
    expect([over.phase, over.ended]).toEqual(["ended", "played"]);
    expect(placesOf(over)).toEqual([
      { player: 0, place: 1 },
      { player: 1, place: 2 },
      { player: 2, place: 2 },
      { player: 3, place: 4 },
    ]);
  });

  it("has those level at the top play a further round, with the two minutes' share to look, which alone parts them", () => {
    const level = played([9, 9, 4]);
    expect([level.phase, level.tiebreak, level.round, level.playing]).toEqual(["look", 1, ROUNDS + 1, [0, 1]]);
    expect(level.until).toBe(level.at + lookMs(level, config));
    expect(lookMs(level, config)).toBe(config.tiebreakLookSeconds * 1000);
    expect(level.history.slice(-2)).toEqual([
      { type: "tied", players: [0, 1] },
      { type: "round", round: ROUNDS + 1, tiebreak: 1 },
    ]);
    // the one who is not in it marks nothing
    const out = after(level, 2);
    expect(applyAction(out, 2, { type: "mark", x: 1, y: 1 }, out.at + 1, config)).toEqual({ ok: false, reason: "not-playing" });
    expect(viewFor(out, 2).mine).toBeNull();
    const over = after(round(level, SHOW_TIEBREAK));
    expect([over.phase, over.ended]).toEqual(["ended", "played"]);
    // (its points are not added to the nine)
    expect(totalsOf(over).map((each) => each.total)).toEqual([9, 9, 4]);
    expect(placesOf(over)).toEqual([
      { player: 1, place: 1 },
      { player: 0, place: 2 },
      { player: 2, place: 3 },
    ]);
  });

  it("lets them share the place when they are level after the last further round too", () => {
    let state = played([7, 7]);
    for (let at = 0; at < config.tiebreaks; at++) {
      expect(state.tiebreak).toBe(at + 1);
      state = after(round(state, [2, 2]));
    }
    expect([state.phase, state.ended]).toEqual(["ended", "played"]);
    expect(placesOf(state)).toEqual([
      { player: 0, place: 1 },
      { player: 1, place: 1 },
    ]);
  });
});

describe("what a player is shown of 달라진 그림 찾기", () => {
  it("is the original alone while it is shown, nothing while it is hidden, and the altered picture alone while it is marked", () => {
    const state = game();
    const look = viewFor(state, 0);
    expect([look.phase, look.you, look.original?.things.length, look.altered, look.spots, look.results]).toEqual(["look", 0, state.original.things.length, null, null, null]);
    const hidden = viewFor(after(state), 0);
    expect([hidden.phase, hidden.original, hidden.altered, hidden.spots]).toEqual(["wait", null, null, null]);
    const out = after(state, 2);
    for (const viewer of [0, 1, null]) {
      const view = viewFor(out, viewer);
      expect([view.phase, view.original, view.altered?.things.length, view.spots, view.results]).toEqual(["mark", null, out.altered.things.length, null, null]);
    }
    expect(JSON.stringify(viewFor(out, 0))).not.toContain(JSON.stringify(out.spots[0]));
  });

  it("is their own marks and how many the others have made, never where", () => {
    const out = after(game(), 2);
    const one = did(did(out, 0, { type: "mark", x: 31, y: 41 }), 1, { type: "mark", x: 59, y: 26 });
    const done = did(one, 1, { type: "done" });
    expect(viewFor(done, 0).mine).toEqual({ marks: [[31, 41]], done: false });
    expect(viewFor(done, 1).mine).toEqual({ marks: [[59, 26]], done: true });
    expect(viewFor(done, null).mine).toBeNull();
    for (const viewer of [0, 1, 2, null]) {
      expect(viewFor(done, viewer).marked).toEqual([
        { player: 0, marks: 1 },
        { player: 1, marks: 1 },
        { player: 2, marks: 0 },
      ]);
      expect(viewFor(done, viewer).ready).toEqual([1]);
    }
    expect(JSON.stringify(viewFor(done, 0))).not.toContain("[59,26]");
  });

  it("is both pictures, where they differ and what everyone marked once the round is scored", () => {
    const scored = round(game(), [1, 2, 3]);
    for (const viewer of [0, null]) {
      const view = viewFor(scored, viewer);
      expect(view.phase).toBe("reveal");
      expect(view.original).toEqual(scored.original);
      expect(view.altered).toEqual(scored.altered);
      expect(view.spots).toEqual(scored.spots);
      expect(view.results?.map((each) => [each.player, each.points, each.marks.length])).toEqual([
        [0, 1, 1],
        [1, 2, 2],
        [2, 3, 3],
      ]);
      expect(view.totals.map((each) => each.total)).toEqual([1, 2, 3]);
    }
    // what is sent is a copy: changing it changes nothing of the game
    const view = viewFor(scored, 0);
    view.original?.things.splice(0);
    (view.spots as Box[])[0][0] = -1;
    expect(scored.original.things.length).toBeGreaterThan(0);
    expect(scored.spots[0][0]).toBeGreaterThanOrEqual(0);
  });

  it("is someone watching for a player the game does not have", () => {
    expect(viewFor(game(), 9).you).toBeNull();
    expect(viewFor(game(), 9).mine).toBeNull();
  });
});

describe("what a player may send", () => {
  it("is read as one of the four things a player can ask, or as nothing", () => {
    expect(parseAction({ type: "ready" })).toEqual({ type: "ready" });
    expect(parseAction({ type: "done", more: 1 })).toEqual({ type: "done" });
    expect(parseAction({ type: "mark", x: 3, y: 4 })).toEqual({ type: "mark", x: 3, y: 4 });
    expect(parseAction({ type: "unmark", mark: 2 })).toEqual({ type: "unmark", mark: 2 });
    for (const raw of [null, 3, "mark", {}, { type: "mark", x: 1.5, y: 2 }, { type: "mark", x: "1", y: 2 }, { type: "unmark" }, { type: "pick" }]) expect(parseAction(raw)).toBeNull();
  });

  it("is refused once the game is over", () => {
    const over = abandon(game());
    expect(applyAction(over, 0, { type: "ready" }, T0 + 1, config)).toEqual({ ok: false, reason: "game-over" });
  });
});

describe("a game of 달라진 그림 찾기 whose players are not there", () => {
  it("does not wait for one who has left the room, while it is looked at or marked", () => {
    const state = did(did(game(), 0, { type: "ready" }), 1, { type: "ready" });
    const left = closeIfLeft(state, (player) => player !== 2, state.at + 500, config);
    expect([left.phase, left.gone]).toEqual(["wait", [2]]);
    expect(closeIfLeft(left, (player) => player !== 2, left.at + 900, config)).toBe(left);

    const out = marked(marked(after(game(), 2), 0, 2), 1, 1);
    const scored = closeIfLeft(out, (player) => player !== 2, out.at + 500, config);
    expect([scored.phase, scored.results.map((each) => each.points)]).toEqual(["reveal", [2, 1, 0]]);
  });

  it("ends with nobody placed where fewer than two are left, or it is given up", () => {
    const state = game();
    const alone = closeIfLeft(state, (player) => player === 0, T0 + 2000, config);
    expect([alone.phase, alone.ended, alone.until]).toEqual(["ended", "left", null]);
    expect(placesOf(alone)).toBeNull();
    expect(closeIfLeft(state, () => true, T0 + 2000, config)).toBe(state);
    const given = abandon(state);
    expect([given.phase, given.ended]).toEqual(["ended", "abandoned"]);
    expect(abandon(given)).toBe(given);
    expect(deadline(given)).toBeNull();
  });

  it("moves its clock on by as long as it stood still", () => {
    const state = game();
    const moved = shiftClock(state, 30_000);
    expect([moved.at, moved.until]).toEqual([T0 + 30_000, T0 + LOOK_MS + 30_000]);
    expect(shiftClock(state, 0)).toBe(state);
    expect(shiftClock(abandon(state), 500).until).toBeNull();
  });
});
