import { describe, expect, it } from "vitest";
import type { Candidate, Presence, StartRequest } from "../../../src/shared/hosting";
import botJson from "../../../src/shared/games/symmetrical-puzzle/bot-config.json";
import configJson from "../../../src/shared/games/symmetrical-puzzle/config.json";
import hostJson from "../../../src/shared/games/symmetrical-puzzle/host-config.json";
import { symHost, type SymSession, type SymSnapshot } from "../../../src/shared/games/symmetrical-puzzle/host";
import sets from "../../../src/shared/games/symmetrical-puzzle/sets.json";

const T0 = 2_000_000;
const STEP_MS = botJson.stepSeconds * 1000;
/** (the time of the first level, which a room that chooses none plays at) */
const ALL_MS = configJson.levels[0].seconds * 1000;
const LOCK_MS = configJson.lockSeconds * 1000;

const people = (count: number): Candidate[] => Array.from({ length: count }, (_, slot) => ({ slot, token: `t${slot}`, nick: `P${slot}`, seq: slot }));
const all = (players: Candidate[]): Presence => ({ connected: new Set(players.map((each) => each.token)), seated: new Set(players.map((each) => each.token)) });
const request = (over: Partial<StartRequest> = {}): StartRequest => ({ by: "t0", bots: false, allowBots: true, seed: 5, now: T0, turnSeconds: 60, ...over });

const seen = (session: SymSession, viewer: string | null, presence: Presence, now: number): SymSnapshot => symHost.view(session, viewer, presence, now) as SymSnapshot;

function started(count: number, over: Partial<StartRequest> = {}): { session: SymSession; presence: Presence } {
  const players = people(count);
  const presence = all(players);
  const result = symHost.start(null, players, request(over), presence);
  if (!result.ok) throw new Error(result.reason);
  return { session: result.session, presence };
}

/** `session` after the player holding `token` did `action`, which the game must take. */
function did(session: SymSession, token: string, action: unknown, presence: Presence, now: number): SymSession {
  const result = symHost.act(session, token, action, presence, now);
  if (!result.ok) throw new Error(result.reason);
  return result.session;
}

/** `session` after the player holding `token` laid every piece where the stored answer has it and pressed the buzzer. */
function passed(session: SymSession, token: string, presence: Presence, now: number): SymSession {
  let next = session;
  const mine = session.state.boards.find((board) => board.player === session.players.find((seat) => seat.token === token)?.id);
  sets[session.state.set].puzzles.forEach((puzzle, at) => {
    puzzle.answer.forEach(([x, y, turn], piece) => {
      const lies = mine?.laid[at][piece];
      // (a piece that began where its answer is stays)
      if (lies?.x === x && lies.y === y && lies.turn === turn) return;
      next = did(next, token, { type: "place", puzzle: at, piece, x, y, turn }, presence, now);
    });
  });
  return did(next, token, { type: "buzz" }, presence, now);
}

/** The game the room starts after `session`, which must be over. */
function next(session: SymSession, over: Partial<StartRequest> = {}): SymSession {
  const players = people(2);
  const result = symHost.start(session, players, request(over), all(players));
  if (!result.ok) throw new Error(result.reason);
  return result.session;
}

describe("starting 대칭 퍼즐 in a room", () => {
  it("is the host's to do, with two players to six", () => {
    expect(symHost.start(null, people(2), request({ by: "t1" }), all(people(2)))).toEqual({ ok: false, reason: "not-host" });
    // multiplayer is the product: one alone does not start
    expect(symHost.start(null, people(1), request(), all(people(1)))).toEqual({ ok: false, reason: "too-few" });
    expect(symHost.start(null, people(7), request(), all(people(7)))).toEqual({ ok: false, reason: "too-many" });
    expect(started(6).session.state.players).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("is refused while a game is being played, and bots where the room offers none", () => {
    const { session, presence } = started(2);
    expect(symHost.start(session, people(2), request(), presence)).toEqual({ ok: false, reason: "already-playing" });
    expect(symHost.start(null, people(1), request({ bots: true, allowBots: false }), all(people(1)))).toEqual({ ok: false, reason: "bots-not-allowed" });
  });

  it("gives the second place to a bot when bots are asked for, and adds none to a room of two", () => {
    expect(started(1, { bots: true }).session.players.map((seat) => [seat.id, seat.token, seat.nick])).toEqual([
      [0, "t0", "P0"],
      [1, null, "봇 1"],
    ]);
    expect(started(2, { bots: true }).session.players.map((seat) => seat.token)).toEqual(["t0", "t1"]);
  });

  it("draws the set by the room's chance: the same for a seed, and not one set for every seed", () => {
    expect(started(2, { seed: 9 }).session.state.set).toBe(started(2, { seed: 9 }).session.state.set);
    expect(new Set(Array.from({ length: 40 }, (_, seed) => started(2, { seed }).session.state.set)).size).toBeGreaterThan(10);
  });

  it("plays at the level the room asks for, with that level's time, and at the first where it asks for none", () => {
    for (const level of configJson.levels) {
      const { session, presence } = started(2, { variant: level.id });
      expect(sets[session.state.set].level).toBe(level.id);
      const view = seen(session, "t0", presence, T0);
      expect(view.view.level).toBe(level.id);
      expect(view.rules).toEqual({ seconds: level.seconds, lockSeconds: configJson.lockSeconds });
      expect(view.clock.turn).toBe(level.seconds * 1000);
    }
    expect(sets[started(2).session.state.set].level).toBe(configJson.levels[0].id);
  });
});

describe("a room's games of 대칭 퍼즐, one after another", () => {
  it("are never on a set the room has had, until it has had every one of the level", () => {
    let { session, presence } = started(2, { seed: 1 });
    const had = [session.state.set];
    const many = sets.filter((stored) => stored.level === configJson.levels[0].id).length;
    for (let game = 1; game < many; game++) {
      session = next(passed(session, "t0", presence, T0 + game), { seed: game * 7919, now: T0 + game });
      expect(had).not.toContain(session.state.set);
      had.push(session.state.set);
    }
    expect(new Set(had).size).toBe(many);
    // through the level: it starts over, with any set but the one just played
    const again = next(passed(session, "t0", presence, T0 + many), { seed: 3, now: T0 + many });
    expect(again.state.set).not.toBe(session.state.set);
    expect(again.past).toEqual([session.state.set]);
  });

  it("keep what each level has had apart", () => {
    const { session, presence } = started(2, { seed: 1 });
    const hard = next(passed(session, "t0", presence, T0 + 1), { variant: "hard", now: T0 + 1 });
    expect(hard.past).toEqual([session.state.set]);
    const easy = next(passed(hard, "t0", presence, T0 + 2), { now: T0 + 2 });
    expect(easy.state.set).not.toBe(session.state.set);
    expect(easy.past).toEqual([session.state.set, hard.state.set]);
  });
});

describe("playing 대칭 퍼즐 in a room", () => {
  it("lets each player lay their own pieces, and nobody watching", () => {
    const { session, presence } = started(2);
    const moved = did(session, "t1", { type: "place", puzzle: 0, piece: 0, x: 5, y: 5, turn: 1 }, presence, T0 + 1000);
    expect(seen(moved, "t1", presence, T0 + 1000).view.laid[0][0]).toEqual({ x: 5, y: 5, turn: 1 });
    expect(seen(moved, "t0", presence, T0 + 1000).view.laid).toEqual(seen(session, "t0", presence, T0).view.laid);
    expect(symHost.act(moved, "t9", { type: "buzz" }, presence, T0 + 2000)).toEqual({ ok: false, reason: "not-seated" });
    expect(symHost.act(moved, "t0", { type: "flip" }, presence, T0 + 2000)).toEqual({ ok: false, reason: "bad-action" });
    expect(symHost.act(null, "t0", { type: "buzz" }, presence, T0 + 2000)).toEqual({ ok: false, reason: "no-game" });
  });

  it("locks the buzzer after shapes that are wrong, and shows the player how long", () => {
    const { session, presence } = started(2);
    const wrong = did(session, "t0", { type: "buzz" }, presence, T0 + 1000);
    expect(seen(wrong, "t0", presence, T0 + 1000).clock.lock).toBe(LOCK_MS);
    expect(seen(wrong, "t1", presence, T0 + 1000).clock.lock).toBe(0);
    expect(seen(wrong, "t0", presence, T0 + 1000).view.faults).toHaveLength(configJson.puzzles);
    expect(symHost.act(wrong, "t0", { type: "buzz" }, presence, T0 + 2000)).toEqual({ ok: false, reason: "locked" });
  });

  it("is over for two when one passes, with the places of both and an answer to see", () => {
    const { session, presence } = started(2);
    const over = passed(session, "t1", presence, T0 + 30_000);
    expect(symHost.running(over)).toBe(false);
    expect(symHost.places?.(over)).toEqual([
      { token: "t0", place: 2 },
      { token: "t1", place: 1 },
    ]);
    expect(symHost.done?.(over, "t1")).toBe(true);
    expect(symHost.done?.(over, "t0")).toBe(false);
    expect(seen(over, "t0", presence, T0 + 30_000).view.answer).toHaveLength(configJson.puzzles);
    expect(symHost.deadline(over)).toBeNull();
  });

  it("is over when the time is up, and something asked after that is too late", () => {
    const { session, presence } = started(2);
    expect(symHost.deadline(session)).toBe(T0 + ALL_MS);
    expect(symHost.tick(session, presence, T0 + ALL_MS - 1)).toBe(session);
    expect(symHost.tick(session, presence, T0 + ALL_MS).state.ended).toBe("time");
    expect(symHost.act(session, "t0", { type: "buzz" }, presence, T0 + ALL_MS + 5)).toEqual({ ok: false, reason: "game-over" });
  });

  it("stands still while nobody is connected, and is ended if that lasts", () => {
    const { session, presence } = started(2);
    const nobody: Presence = { connected: new Set(), seated: presence.seated };
    const frozen = symHost.attend(session, nobody, T0 + 10_000);
    expect(frozen.frozenAt).toBe(T0 + 10_000);
    expect(seen(frozen, "t0", nobody, T0 + 20_000).frozen).toBe(true);
    const back = symHost.attend(frozen, presence, T0 + 40_000);
    expect(back.frozenAt).toBeNull();
    expect(back.state.until).toBe(T0 + ALL_MS + 30_000);
    expect(symHost.tick(frozen, nobody, T0 + 10_000 + hostJson.standSeconds * 1000).state.ended).toBe("abandoned");
  });

  it("is over with no places when one of two leaves the room", () => {
    const { session, presence } = started(2);
    const gone: Presence = { connected: new Set(["t0"]), seated: new Set(["t0"]) };
    const over = symHost.attend(session, gone, T0 + 5000);
    expect(over.state.ended).toBe("left");
    expect(symHost.places?.(over)).toBeNull();
    void presence;
  });
});

describe("the bot of 대칭 퍼즐", () => {
  it("lays a piece every few seconds where the stored answer has it, and then passes", () => {
    let { session, presence } = started(1, { bots: true });
    expect(symHost.deadline(session)).toBe(T0 + STEP_MS);
    expect(symHost.tick(session, presence, T0 + STEP_MS - 1)).toBe(session);
    let now = T0;
    for (let step = 0; step < 40 && symHost.running(session); step++) {
      now += STEP_MS;
      session = symHost.tick(session, presence, now);
    }
    expect(session.state.passed).toEqual([1]);
    expect(session.state.ended).toBe("played");
    expect(session.state.boards[1].wrong).toBe(0);
  });
});

describe("a stored game of 대칭 퍼즐", () => {
  it("is carried on with when it is one, and not when it is something else", () => {
    const { session } = started(2);
    expect(symHost.usable(JSON.parse(JSON.stringify(session)))).toBe(true);
    expect(symHost.usable({ ...session, version: 2 })).toBe(false);
    expect(symHost.usable({ ...session, state: { ...session.state, set: sets.length } })).toBe(false);
    expect(symHost.usable(null)).toBe(false);
  });

  it("is the same game until something of it changes", () => {
    const { session, presence } = started(2);
    expect(symHost.same?.(session, symHost.tick(session, presence, T0 + 1))).toBe(true);
    expect(symHost.same?.(session, did(session, "t0", { type: "buzz" }, presence, T0 + 1))).toBe(false);
  });
});
