import { describe, expect, it } from "vitest";
import {
  HISTORY_KEPT,
  abandon,
  applyAction,
  applyTimeout,
  awaited,
  closeIfLeft,
  createGame,
  deadline,
  drawable,
  faultsOf,
  isValidConfig,
  layOn,
  levelIn,
  lockLeft,
  parseAction,
  piecesOf,
  placesOf,
  shiftClock,
  startOfSet,
  viewFor,
  type StoredPuzzle,
  type SymAction,
  type SymConfig,
  type SymState,
} from "../../../src/shared/games/symmetrical-puzzle/rules";
import { SHOW_PASSED, SHOW_PLAYERS, SHOW_PUZZLES } from "./documented";
import configJson from "../../../src/shared/games/symmetrical-puzzle/config.json";

const T0 = 1_000_000;

/** Two puzzles of two pieces each, small enough to be laid by hand. */
const LJ: StoredPuzzle = {
  pieces: [
    ["#.", "#.", "##"],
    [".#", ".#", "##"],
  ],
  answer: [
    [2, 0, 0],
    [0, 0, 0],
  ],
};
const SZ: StoredPuzzle = {
  pieces: [
    [".##", "##."],
    ["##.", ".##"],
  ],
  answer: [
    [0, 0, 0],
    [3, 0, 0],
  ],
};
const CONFIG: SymConfig = {
  board: { width: 12, height: 12 },
  puzzles: 2,
  lockSeconds: 15,
  minPlayers: 2,
  maxPlayers: 6,
  levels: [
    { id: "easy", seconds: 600 },
    { id: "hard", seconds: 1200 },
  ],
  sets: [
    { level: "easy", puzzles: [LJ, SZ] },
    { level: "hard", puzzles: [SZ, LJ] },
    { level: "easy", puzzles: [SZ, SZ] },
    { level: "easy", puzzles: [LJ, LJ] },
  ],
};

function game(players: number[] = [0, 1], over: { chance?: number; level?: string; past?: number[] } = {}): SymState {
  const created = createGame({ players, now: T0, chance: 0, ...over }, CONFIG);
  if (!created.ok) throw new Error(created.reason);
  return created.state;
}

/** `state` after `player` did `action`, which the game must take. */
function did(state: SymState, player: number, action: SymAction, now = T0 + 1000): SymState {
  const result = applyAction(state, player, action, now, CONFIG);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

/** `state` after `player` laid every piece where the stored answer has it. */
function solved(state: SymState, player: number, now = T0 + 1000): SymState {
  let next = state;
  CONFIG.sets[state.set].puzzles.forEach((puzzle, at) => {
    puzzle.answer.forEach(([x, y, turn], piece) => {
      next = did(next, player, { type: "place", puzzle: at, piece, x, y, turn }, now);
    });
  });
  return next;
}

const passed = (state: SymState, player: number, now = T0 + 1000): SymState => did(solved(state, player, now), player, { type: "buzz" }, now);

describe("the numbers of 대칭 퍼즐", () => {
  it("are a game that can be played", () => {
    expect(isValidConfig(CONFIG)).toBe(true);
  });

  it("are no game where an answer is not one, a piece is not one, or a level has no set", () => {
    const wrong: StoredPuzzle = { ...LJ, answer: [[0, 1, 0], [1, 0, 0]] };
    /** The game with `puzzles` as its first set, and a set of the other level as it is. */
    const withFirst = (puzzles: StoredPuzzle[]): SymConfig => ({ ...CONFIG, sets: [{ level: "easy", puzzles }, CONFIG.sets[1]] });
    expect(isValidConfig(withFirst([LJ, SZ]))).toBe(true);
    expect(isValidConfig(withFirst([wrong, SZ]))).toBe(false);
    expect(isValidConfig(withFirst([{ ...LJ, pieces: [["#.", ".#"], LJ.pieces[1]] }, SZ]))).toBe(false);
    expect(isValidConfig(withFirst([LJ]))).toBe(false);
    expect(isValidConfig({ ...CONFIG, sets: CONFIG.sets.filter((stored) => stored.level === "easy") })).toBe(false);
    expect(isValidConfig({ ...CONFIG, minPlayers: 7 })).toBe(false);
  });

  it("ask for three puzzles before the buzzer, as the show did", () => {
    expect(configJson.puzzles).toBe(SHOW_PUZZLES);
  });
});

describe("starting 대칭 퍼즐", () => {
  it("gives every player the same pieces, where they begin, and the time of the level", () => {
    const state = game([3, 1]);
    expect(state.players).toEqual([1, 3]);
    expect(state.set).toBe(0);
    expect(state.boards.map((board) => board.laid)).toEqual([startOfSet(CONFIG, CONFIG.sets[0]), startOfSet(CONFIG, CONFIG.sets[0])]);
    expect(state.until).toBe(T0 + 600_000);
    expect(deadline(state)).toBe(T0 + 600_000);
    expect(levelIn(state, CONFIG).id).toBe("easy");
    expect(game([0, 1], { level: "hard" }).until).toBe(T0 + 1_200_000);
    // a level the game has not is the first
    expect(levelIn(game([0, 1], { level: "none" }), CONFIG).id).toBe("easy");
  });

  it("needs two players to six, each once", () => {
    expect(createGame({ players: [0], now: T0, chance: 0 }, CONFIG)).toEqual({ ok: false, reason: "too-few" });
    expect(createGame({ players: [0, 1, 2, 3, 4, 5, 6], now: T0, chance: 0 }, CONFIG)).toEqual({ ok: false, reason: "too-many" });
    expect(createGame({ players: [0, 0], now: T0, chance: 0 }, CONFIG)).toEqual({ ok: false, reason: "bad-players" });
    expect(createGame({ players: [0, 1], now: T0, chance: 0 }, { ...CONFIG, sets: [] })).toEqual({ ok: false, reason: "bad-config" });
  });

  it("draws a set of the level by chance, from those the room has not had", () => {
    expect(game([0, 1], { chance: 0.99 }).set).toBe(3);
    expect(game([0, 1], { level: "hard", chance: 0.99 }).set).toBe(1);
    expect(drawable(CONFIG, "easy")).toEqual([0, 2, 3]);
    expect(drawable(CONFIG, "easy", [0, 3])).toEqual([2]);
    // all had: any but the latest
    expect(drawable(CONFIG, "easy", [0, 3, 2])).toEqual([0, 3]);
    expect(drawable(CONFIG, "hard", [1])).toEqual([1]);
    expect(game([0, 1], { chance: 0, past: [0] }).set).toBe(2);
  });
});

describe("laying a piece", () => {
  it("puts it where the player says, turned so, on their own board alone", () => {
    const state = did(game(), 0, { type: "place", puzzle: 0, piece: 1, x: 4, y: 5, turn: 3 });
    expect(state.boards[0].laid[0][1]).toEqual({ x: 4, y: 5, turn: 3 });
    expect(state.boards[0].moves).toBe(1);
    expect(state.boards[1].laid).toEqual(startOfSet(CONFIG, CONFIG.sets[0]));
    expect(state.boards[1].moves).toBe(0);
  });

  it("may be on another piece: that is wrong at the buzzer, not before", () => {
    const start = startOfSet(CONFIG, CONFIG.sets[0])[0][0];
    const state = did(game(), 0, { type: "place", puzzle: 0, piece: 1, ...start });
    expect(faultsOf(CONFIG.sets[0].puzzles.map(piecesOf), state.boards[0].laid)[0]).toBe("overlap");
  });

  it("is refused off the board, where it lies already, and for a piece there is not", () => {
    const state = game();
    const at = state.boards[0].laid[0][0];
    const ask = (action: SymAction) => applyAction(state, 0, action, T0, CONFIG);
    expect(ask({ type: "place", puzzle: 0, piece: 0, x: 11, y: 0, turn: 0 })).toEqual({ ok: false, reason: "off-board" });
    expect(ask({ type: "place", puzzle: 0, piece: 0, x: 0, y: 0, turn: 4 })).toEqual({ ok: false, reason: "off-board" });
    expect(ask({ type: "place", puzzle: 0, piece: 0, ...at })).toEqual({ ok: false, reason: "no-change" });
    expect(ask({ type: "place", puzzle: 2, piece: 0, x: 0, y: 0, turn: 0 })).toEqual({ ok: false, reason: "bad-piece" });
    expect(ask({ type: "place", puzzle: 0, piece: 2, x: 0, y: 0, turn: 0 })).toEqual({ ok: false, reason: "bad-piece" });
    expect(applyAction(state, 5, { type: "buzz" }, T0, CONFIG)).toEqual({ ok: false, reason: "not-playing" });
  });

  it("is the same on the screen as in the room", () => {
    const state = game();
    const action: SymAction = { type: "place", puzzle: 1, piece: 0, x: 5, y: 5, turn: 1 };
    const here = layOn(CONFIG.board, CONFIG.sets[0].puzzles.map(piecesOf), state.boards[0].laid, action);
    expect(here.ok && here.laid).toEqual(did(state, 0, action).boards[0].laid);
    expect(layOn(CONFIG.board, CONFIG.sets[0].puzzles.map(piecesOf), state.boards[0].laid, { type: "buzz" })).toEqual({ ok: false, reason: "bad-action" });
  });

  it("is undone for one puzzle by putting its pieces back where they began", () => {
    const moved = did(did(game(), 0, { type: "place", puzzle: 0, piece: 0, x: 5, y: 5, turn: 2 }), 0, { type: "place", puzzle: 1, piece: 0, x: 5, y: 5, turn: 2 });
    const back = did(moved, 0, { type: "reset", puzzle: 0 });
    expect(back.boards[0].laid[0]).toEqual(startOfSet(CONFIG, CONFIG.sets[0])[0]);
    expect(back.boards[0].laid[1][0]).toEqual({ x: 5, y: 5, turn: 2 });
    expect(applyAction(back, 0, { type: "reset", puzzle: 0 }, T0, CONFIG)).toEqual({ ok: false, reason: "no-change" });
  });

  it("is read from what a player sent, and nothing else is", () => {
    expect(parseAction({ type: "place", puzzle: 0, piece: 1, x: 2, y: 3, turn: 1 })).toEqual({ type: "place", puzzle: 0, piece: 1, x: 2, y: 3, turn: 1 });
    expect(parseAction({ type: "place", puzzle: 0, piece: 1, x: 2.5, y: 3, turn: 1 })).toBeNull();
    expect(parseAction({ type: "reset", puzzle: 1 })).toEqual({ type: "reset", puzzle: 1 });
    expect(parseAction({ type: "buzz" })).toEqual({ type: "buzz" });
    expect(parseAction({ type: "flip", puzzle: 0, piece: 0 })).toBeNull();
    expect(parseAction(null)).toBeNull();
  });
});

describe("the buzzer", () => {
  it("passes a player whose puzzles are all right, in the order they pressed", () => {
    const state = passed(game([0, 1, 2]), 1, T0 + 42_000);
    expect(state.passed).toEqual([1]);
    expect(state.boards[1].done).toBe(42_000);
    expect(state.history.at(-1)).toEqual({ type: "passed", player: 1, place: 1, ms: 42_000 });
    expect(state.phase).toBe("play");
    expect(awaited(state)).toEqual([0, 2]);
    expect(applyAction(state, 1, { type: "buzz" }, T0 + 50_000, CONFIG)).toEqual({ ok: false, reason: "already-passed" });
  });

  it("says which puzzles are wrong and how, counts it, and is locked a while", () => {
    // the first puzzle right, the second where it began
    let state = game();
    LJ.answer.forEach(([x, y, turn], piece) => (state = did(state, 0, { type: "place", puzzle: 0, piece, x, y, turn })));
    state = did(state, 0, { type: "buzz" }, T0 + 5000);
    expect(state.boards[0].faults).toEqual([null, "apart"]);
    expect(state.boards[0].wrong).toBe(1);
    expect(state.passed).toEqual([]);
    expect(state.history.at(-1)).toEqual({ type: "wrong", player: 0 });
    expect(lockLeft(state, 0, T0 + 5000)).toBe(15_000);
    expect(lockLeft(state, 1, T0 + 5000)).toBe(0);
    expect(applyAction(state, 0, { type: "buzz" }, T0 + 19_999, CONFIG)).toEqual({ ok: false, reason: "locked" });
    // the pieces can be moved while it is locked, and what was wrong is no longer said
    state = did(state, 0, { type: "place", puzzle: 1, piece: 0, x: 0, y: 0, turn: 0 }, T0 + 6000);
    expect(state.boards[0].faults).toBeNull();
    state = did(state, 0, { type: "place", puzzle: 1, piece: 1, x: 3, y: 0, turn: 0 }, T0 + 7000);
    expect(did(state, 0, { type: "buzz" }, T0 + 20_000).passed).toEqual([0]);
  });

  it("takes any shape with a line of symmetry, not the stored answer alone", () => {
    // the same shape somewhere else on the board, turned round
    let state = game();
    state = did(state, 0, { type: "place", puzzle: 0, piece: 0, x: 5, y: 6, turn: 2 });
    state = did(state, 0, { type: "place", puzzle: 0, piece: 1, x: 7, y: 6, turn: 2 });
    state = did(state, 0, { type: "place", puzzle: 1, piece: 0, x: 4, y: 2, turn: 0 });
    state = did(state, 0, { type: "place", puzzle: 1, piece: 1, x: 7, y: 2, turn: 0 });
    expect(faultsOf(CONFIG.sets[0].puzzles.map(piecesOf), state.boards[0].laid)).toEqual([null, null]);
    expect(did(state, 0, { type: "buzz" }).passed).toEqual([0]);
  });
});

describe("the end of 대칭 퍼즐", () => {
  it("comes when all but one have passed: the one left is last, as on the show", () => {
    let state = game(Array.from({ length: SHOW_PLAYERS }, (_, player) => player));
    state = passed(state, 2, T0 + 10_000);
    expect(state.phase).toBe("play");
    state = passed(state, 0, T0 + 20_000);
    expect(state.passed).toHaveLength(SHOW_PASSED);
    expect(state.phase).toBe("ended");
    expect(state.ended).toBe("played");
    expect(placesOf(state)).toEqual([
      { player: 2, place: 1 },
      { player: 0, place: 2 },
      { player: 1, place: 3 },
    ]);
    expect(applyAction(state, 1, { type: "buzz" }, T0 + 30_000, CONFIG)).toEqual({ ok: false, reason: "game-over" });
  });

  it("comes for two when one of them passes", () => {
    const state = passed(game(), 1);
    expect(state.ended).toBe("played");
    expect(placesOf(state)).toEqual([
      { player: 1, place: 1 },
      { player: 0, place: 2 },
    ]);
  });

  it("comes when the time is up: whoever has not passed shares the place after those who did", () => {
    const state = passed(game([0, 1, 2]), 1, T0 + 10_000);
    expect(applyTimeout(state, T0 + 599_999)).toBe(state);
    const over = applyTimeout(state, T0 + 600_000);
    expect(over.ended).toBe("time");
    expect(deadline(over)).toBeNull();
    expect(placesOf(over)).toEqual([
      { player: 1, place: 1 },
      { player: 0, place: 2 },
      { player: 2, place: 2 },
    ]);
  });

  it("comes with no places when too few are left in the room, or nobody is", () => {
    const state = game();
    expect(closeIfLeft(state, () => true)).toBe(state);
    const left = closeIfLeft(state, (player) => player !== 1);
    expect(left.ended).toBe("left");
    expect(left.boards[1].left).toBe(true);
    expect(placesOf(left)).toBeNull();
    expect(abandon(state).ended).toBe("abandoned");
    // of three, one gone leaves a race of two
    const three = closeIfLeft(game([0, 1, 2]), (player) => player !== 2);
    expect(three.phase).toBe("play");
    expect(awaited(three)).toEqual([0, 1]);
    // and the one left at their puzzles after another has passed is last
    expect(passed(three, 0).ended).toBe("played");
  });

  it("keeps the latest of what happened, and counts all of it", () => {
    let state = game();
    for (let at = 0; at < HISTORY_KEPT + 3; at++) state = did(state, 0, { type: "buzz" }, T0 + at * 20_000 + 1);
    expect(state.history).toHaveLength(HISTORY_KEPT);
    expect(state.events).toBe(HISTORY_KEPT + 3);
  });
});

describe("a clock that stood still", () => {
  it("moves every time of the game on by as long", () => {
    const wrong = did(game(), 0, { type: "buzz" }, T0 + 1000);
    const shifted = shiftClock(wrong, 5000);
    expect(shifted.startedAt).toBe(T0 + 5000);
    expect(shifted.until).toBe(T0 + 605_000);
    expect(shifted.boards[0].lockedUntil).toBe(T0 + 21_000);
    expect(shiftClock(wrong, 0)).toBe(wrong);
  });
});

describe("what a player is sent", () => {
  it("is where their own pieces lie, and of the others only how far they are", () => {
    const state = did(did(game(), 0, { type: "place", puzzle: 0, piece: 0, x: 5, y: 5, turn: 1 }), 1, { type: "buzz" }, T0 + 2000);
    const mine = viewFor(state, 0, CONFIG);
    const theirs = viewFor(state, 1, CONFIG);
    expect(mine.laid[0][0]).toEqual({ x: 5, y: 5, turn: 1 });
    expect(theirs.laid).toEqual(startOfSet(CONFIG, CONFIG.sets[0]));
    expect(mine.faults).toBeNull();
    expect(theirs.faults).toEqual(["apart", "apart"]);
    expect(mine.standings).toEqual([
      { player: 0, moves: 1, wrong: 0, done: null, left: false },
      { player: 1, moves: 0, wrong: 1, done: null, left: false },
    ]);
    expect(mine.puzzles).toEqual([LJ.pieces, SZ.pieces]);
    expect(mine.board).toEqual({ width: 12, height: 12 });
    expect(mine.level).toBe("easy");
    expect(JSON.stringify(theirs)).not.toContain('"x":5,"y":5,"turn":1');
  });

  it("has an answer to each puzzle only once the game is over", () => {
    const state = game();
    expect(viewFor(state, 0, CONFIG).answer).toBeNull();
    expect(viewFor(state, null, CONFIG).answer).toBeNull();
    const over = viewFor(passed(state, 0), 1, CONFIG);
    expect(over.answer).toEqual([
      [
        { x: 2, y: 0, turn: 0 },
        { x: 0, y: 0, turn: 0 },
      ],
      [
        { x: 0, y: 0, turn: 0 },
        { x: 3, y: 0, turn: 0 },
      ],
    ]);
    expect(over.places).toEqual([
      { player: 0, place: 1 },
      { player: 1, place: 2 },
    ]);
  });

  it("is, for someone watching, the pieces where they begin and nobody's own", () => {
    const state = did(game(), 0, { type: "place", puzzle: 0, piece: 0, x: 5, y: 5, turn: 1 });
    const view = viewFor(state, null, CONFIG);
    expect(view.you).toBeNull();
    expect(view.laid).toEqual(startOfSet(CONFIG, CONFIG.sets[0]));
  });
});
