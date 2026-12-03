import { describe, expect, it } from "vitest";
import type { Candidate, Presence, StartRequest } from "../../../src/shared/hosting";
import botJson from "../../../src/shared/games/spot-the-difference/bot-config.json";
import configJson from "../../../src/shared/games/spot-the-difference/config.json";
import hostJson from "../../../src/shared/games/spot-the-difference/host-config.json";
import { spotHost, type SpotSession, type SpotSnapshot } from "../../../src/shared/games/spot-the-difference/host";
import type { SpotConfig } from "../../../src/shared/games/spot-the-difference/rules";

const config: SpotConfig = configJson;
const T0 = 2_000_000;
const BOT_MS = botJson.afterSeconds * 1000;
const LOOK_MS = config.lookSeconds * 1000;
const GAP_MS = config.gapSeconds * 1000;
const MARK_MS = config.markSeconds * 1000;
const REVEAL_MS = config.revealSeconds * 1000;
/** When the altered picture of the first round is out. */
const OUT = T0 + LOOK_MS + GAP_MS;

const people = (count: number): Candidate[] => Array.from({ length: count }, (_, slot) => ({ slot, token: `t${slot}`, nick: `P${slot}`, seq: slot }));
const all = (players: Candidate[]): Presence => ({ connected: new Set(players.map((each) => each.token)), seated: new Set(players.map((each) => each.token)) });
const request = (over: Partial<StartRequest> = {}): StartRequest => ({ by: "t0", bots: false, allowBots: true, seed: 5, now: T0, turnSeconds: 60, ...over });

const seen = (session: SpotSession, viewer: string | null, presence: Presence, now: number): SpotSnapshot => spotHost.view(session, viewer, presence, now) as SpotSnapshot;

function started(count: number, over: Partial<StartRequest> = {}): { session: SpotSession; presence: Presence } {
  const players = people(count);
  const presence = all(players);
  const result = spotHost.start(null, players, request(over), presence);
  if (!result.ok) throw new Error(result.reason);
  return { session: result.session, presence };
}

/** `session` with the altered picture of its round out: its clock run out twice. */
function out(session: SpotSession, presence: Presence): SpotSession {
  const hidden = spotHost.tick(session, presence, T0 + LOOK_MS);
  return spotHost.tick(hidden, presence, OUT);
}

/** `session` after the player holding `token` did `action`, which the game must take. */
function did(session: SpotSession, token: string, action: unknown, presence: Presence, now: number): SpotSession {
  const result = spotHost.act(session, token, action, presence, now);
  if (!result.ok) throw new Error(result.reason);
  return result.session;
}

/** The middle of the `at`th difference of `session`'s round, as a mark. */
const middle = (session: SpotSession, at: number): { type: "mark"; x: number; y: number } => {
  const [x, y, w, h] = session.state.spots[at];
  return { type: "mark", x: x + Math.floor(w / 2), y: y + Math.floor(h / 2) };
};

describe("starting 달라진 그림 찾기 in a room", () => {
  it("is the host's to do, with two players or more", () => {
    expect(spotHost.start(null, people(2), request({ by: "t1" }), all(people(2)))).toEqual({ ok: false, reason: "not-host" });
    expect(spotHost.start(null, people(1), request(), all(people(1)))).toEqual({ ok: false, reason: "too-few" });
    expect(spotHost.start(null, people(config.maxPlayers + 1), request(), all(people(config.maxPlayers + 1)))).toEqual({ ok: false, reason: "too-many" });
    expect(started(5).session.state.players).toEqual([0, 1, 2, 3, 4]);
  });

  it("is refused while a game is being played, and bots where the room offers none", () => {
    const { session, presence } = started(2);
    expect(spotHost.start(session, people(2), request(), presence)).toEqual({ ok: false, reason: "already-playing" });
    expect(spotHost.start(null, people(1), request({ bots: true, allowBots: false }), all(people(1)))).toEqual({ ok: false, reason: "bots-not-allowed" });
  });

  it("gives the second place to a bot when bots are asked for, and no place where two are here", () => {
    expect(started(1, { bots: true }).session.players.map((seat) => [seat.id, seat.token, seat.nick])).toEqual([
      [0, "t0", "P0"],
      [1, null, "봇 1"],
    ]);
    expect(started(3, { bots: true }).session.players.every((seat) => seat.token !== null)).toBe(true);
  });

  it("makes the pictures from the numbers the room gives for what nobody may work out", () => {
    const chance = (salt: number): number[] => Array.from({ length: 256 }, (_, n) => ((n + salt) * 2654435761) >>> 0);
    expect(started(2, { chance: chance(1) }).session.state.original).not.toEqual(started(2, { chance: chance(2) }).session.state.original);
  });
});

describe("what a player is sent of 달라진 그림 찾기", () => {
  it("is the game's numbers, the round's clock, and the original picture while it is shown", () => {
    const { session, presence } = started(2);
    const snapshot = seen(session, "t1", presence, T0 + 4000);
    expect(snapshot.rules).toEqual({
      lookSeconds: config.lookSeconds,
      tiebreakLookSeconds: config.tiebreakLookSeconds,
      gapSeconds: 10,
      markSeconds: config.markSeconds,
      differences: 5,
      marks: 5,
      rounds: 3,
      tiebreaks: config.tiebreaks,
      reach: config.reach,
    });
    expect(snapshot.clock).toEqual({ turn: LOOK_MS - 4000, stand: null });
    expect([snapshot.view.you, snapshot.view.original?.things.length, snapshot.view.altered]).toEqual([1, session.state.original.things.length, null]);
    expect(snapshot.players.map((each) => [each.id, each.nick, each.bot, each.connected, each.left])).toEqual([
      [0, "P0", false, true, false],
      [1, "P1", false, true, false],
    ]);
    expect(JSON.stringify(snapshot)).not.toContain("token");
    expect(spotHost.deadline(session)).toBe(T0 + LOOK_MS);
  });

  it("is the altered picture only once it is out, and never where it differs before the round is scored", () => {
    const { session, presence } = started(2);
    const hidden = spotHost.tick(session, presence, T0 + LOOK_MS);
    expect([hidden.state.phase, seen(hidden, "t0", presence, T0 + LOOK_MS).view.original, seen(hidden, "t0", presence, T0 + LOOK_MS).view.altered]).toEqual(["wait", null, null]);
    const marking = out(session, presence);
    for (const viewer of ["t0", "t1", null]) {
      const view = seen(marking, viewer, presence, OUT).view;
      expect([view.phase, view.original, view.altered?.things.length, view.spots, view.results]).toEqual(["mark", null, marking.state.altered.things.length, null, null]);
    }
    expect(spotHost.deadline(marking)).toBe(OUT + MARK_MS);
  });
});

describe("playing 달라진 그림 찾기 in a room", () => {
  it("takes a mark from one of its players only, and only what the rules take", () => {
    const { session, presence } = started(2);
    const marking = out(session, presence);
    expect(spotHost.act(null, "t0", { type: "done" }, presence, OUT)).toEqual({ ok: false, reason: "no-game" });
    expect(spotHost.act(marking, "t9", { type: "done" }, presence, OUT)).toEqual({ ok: false, reason: "not-seated" });
    expect(spotHost.act(marking, "t0", { type: "circle" }, presence, OUT)).toEqual({ ok: false, reason: "bad-action" });
    expect(spotHost.act(session, "t0", { type: "mark", x: 5, y: 5 }, presence, T0 + 1000)).toEqual({ ok: false, reason: "not-marking" });
    expect(spotHost.act(marking, "t0", { type: "mark", x: 5000, y: 5 }, presence, OUT)).toEqual({ ok: false, reason: "off-picture" });
  });

  it("hides the original when both have looked enough, scores the round when both are done, and refuses a mark that comes after the time", () => {
    const { session, presence } = started(2);
    const ready = did(did(session, "t0", { type: "ready" }, presence, T0 + 3000), "t1", { type: "ready" }, presence, T0 + 5000);
    expect([ready.state.phase, spotHost.deadline(ready)]).toEqual(["wait", T0 + 5000 + GAP_MS]);

    const marking = out(session, presence);
    let one = marking;
    for (let at = 0; at < 3; at++) one = did(one, "t0", middle(marking, at), presence, OUT + 2000 + at);
    one = did(one, "t0", { type: "done" }, presence, OUT + 9000);
    expect(seen(one, "t1", presence, OUT + 9000).view.ready).toEqual([0]);
    let both = one;
    for (let at = 0; at < 5; at++) both = did(both, "t1", middle(marking, at), presence, OUT + 10_000 + at);
    both = did(both, "t1", { type: "done" }, presence, OUT + 20_000);
    expect(both.state.phase).toBe("reveal");
    expect(seen(both, null, presence, OUT + 20_000).view.results?.map((each) => each.points)).toEqual([3, 5]);
    expect(spotHost.deadline(both)).toBe(OUT + 20_000 + REVEAL_MS);
    // the room's alarm is late: what the clock has brought due comes first
    expect(spotHost.act(one, "t1", middle(marking, 0), presence, OUT + MARK_MS + 5)).toEqual({ ok: false, reason: "not-marking" });
  });

  it("has a bot say it has looked enough, mark five places and say it is done, one thing at a time", () => {
    const { session, presence } = started(1, { bots: true });
    expect(spotHost.deadline(session)).toBe(T0 + BOT_MS);
    const looked = spotHost.tick(session, presence, T0 + BOT_MS);
    expect([looked.state.phase, looked.state.ready]).toEqual(["look", [1]]);
    expect(spotHost.deadline(looked)).toBe(T0 + LOOK_MS);
    let marking = out(looked, presence);
    for (let at = 0; at < config.marks + 1; at++) marking = spotHost.tick(marking, presence, spotHost.deadline(marking) as number);
    expect(marking.state.marks.map((each) => [each.player, each.at.length, each.done])).toEqual([
      [0, 0, false],
      [1, config.marks, true],
    ]);
    expect(spotHost.deadline(marking)).toBe(OUT + MARK_MS);
  });

  it("is played to its end by a bot and a player who never marks, each of them placed", () => {
    for (const seed of [1, 2, 3]) {
      let { session, presence } = started(1, { bots: true, seed });
      let steps = 0;
      for (; steps < 600 && spotHost.running(session); steps++) session = spotHost.tick(session, presence, spotHost.deadline(session) as number);
      expect(session.state.ended).toBe("played");
      const places = spotHost.places?.(session) ?? [];
      expect(places.map((each) => each.token)).toEqual(["t0", null]);
      expect([...places.map((each) => each.place)].sort()).toContain(1);
      presence = all(people(1));
    }
  });
});

describe("players who are not here", () => {
  it("does not wait for one who has left the room, and ends the game where fewer than two are left", () => {
    const { session, presence } = started(3);
    const marking = out(session, presence);
    const stayed = new Set(["t0", "t1"]);
    const after = spotHost.attend(marking, { connected: stayed, seated: stayed }, OUT + 4000);
    expect([after.state.phase, after.state.gone]).toEqual(["mark", [2]]);
    expect(seen(after, "t0", { connected: stayed, seated: stayed }, OUT + 4000).players[2]).toMatchObject({ left: true });
    const alone = spotHost.attend(marking, { connected: new Set(["t0"]), seated: new Set(["t0"]) }, OUT + 4000);
    expect([alone.state.phase, alone.state.ended]).toEqual(["ended", "left"]);
    expect(spotHost.places?.(alone)).toBeNull();
  });

  it("stands still while nobody is connected, moves its clock on when someone is back, and is given up after a while", () => {
    const { session, presence } = started(2);
    const nobody: Presence = { connected: new Set(), seated: presence.seated };
    const still = spotHost.attend(session, nobody, T0 + 10_000);
    expect(still.frozenAt).toBe(T0 + 10_000);
    expect(seen(still, "t0", nobody, T0 + 50_000)).toMatchObject({ frozen: true, clock: { turn: LOOK_MS - 10_000 } });
    expect(spotHost.deadline(still)).toBe(T0 + 10_000 + hostJson.standSeconds * 1000);

    const back = spotHost.attend(still, presence, T0 + 70_000);
    expect(back.frozenAt).toBeNull();
    expect(spotHost.deadline(back)).toBe(T0 + LOOK_MS + 60_000);

    const given = spotHost.tick(still, nobody, T0 + 10_000 + hostJson.standSeconds * 1000);
    expect([given.state.phase, given.state.ended]).toEqual(["ended", "abandoned"]);
  });

  it("knows a seat by its token, a stored game by its version, and a game that has not changed", () => {
    const { session } = started(2);
    expect(spotHost.holdsPlace(session, "t1")).toBe(true);
    expect(spotHost.holdsPlace(session, "t5")).toBe(false);
    expect(spotHost.usable(JSON.parse(JSON.stringify(session)))).toBe(true);
    expect(spotHost.usable({ ...session, version: 0 })).toBe(false);
    expect(spotHost.usable(null)).toBe(false);
    expect(spotHost.same(session, { ...session })).toBe(true);
  });
});
