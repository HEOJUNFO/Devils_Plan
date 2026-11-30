import { describe, expect, it } from "vitest";
import { againOf, waitsOnHost, type WaitingPlayer } from "../../../src/shared/again";
import { createLobby, joinLobby, nextHost, playersIn, setKnockout, setReady, setTeam, setWatching, viewLobby, waitingOnHost, withOuts, type LobbyState } from "../../../src/shared/lobby";
import { parseClientMessage } from "../../../src/shared/protocol";
import roomConfig from "../../../src/shared/room-config.json";

const token = (n: number): string => `player-token-${String(n).padStart(4, "0")}`;
const ALL: ReadonlySet<number> = new Set([0, 1, 2, 3]);

/** A lobby of players 0..count-1 for a game two can play, playing 탈락전 or not. Player 0 came first and is the host. */
function lobbyOf(count: number, knockout = false): LobbyState {
  let state: LobbyState = { ...createLobby(), game: "under-thirteen" };
  for (let n = 0; n < count; n++) {
    const result = joinLobby(state, { token: token(n), nick: `p${n}` }, roomConfig);
    if (!result.ok) throw new Error(`fixture join refused: ${result.reason}`);
    state = result.state;
  }
  return setKnockout(state, knockout);
}

/** The slots a game started now would be for. */
const playing = (state: LobbyState): number[] => playersIn(state).map((p) => p.slot);
/** The slots of those 탈락전 has put out. */
const outs = (state: LobbyState): number[] => state.players.filter((p) => p.out === true).map((p) => p.slot);

describe("setWatching", () => {
  it("takes whoever chose to watch out of the games started in the room, and no one else", () => {
    const state = setWatching(lobbyOf(3), token(0), true);

    expect(playing(state)).toEqual([1, 2]);
    expect(state.players).toHaveLength(3);
  });

  it("puts them back when they take it back", () => {
    const watching = setWatching(lobbyOf(3), token(1), true);

    expect(playing(setWatching(watching, token(1), false))).toEqual([0, 1, 2]);
  });

  it("returns the state unchanged when it is already so, and for someone not in the room", () => {
    const state = lobbyOf(2);
    const watching = setWatching(state, token(1), true);

    expect(setWatching(state, token(1), false)).toBe(state);
    expect(setWatching(watching, token(1), true)).toBe(watching);
    expect(setWatching(state, token(9), true)).toBe(state);
  });

  it("does not modify the state it is given", () => {
    const state = lobbyOf(2);
    const before = JSON.stringify(state);

    setWatching(state, token(1), true);

    expect(JSON.stringify(state)).toBe(before);
  });

  it("takes back the word that they are ready, and their team", () => {
    const teamed = setTeam({ ...lobbyOf(3), game: "count-rectangles" }, token(1), 1, roomConfig);
    if (teamed === null) throw new Error("fixture team refused");
    const state = setWatching(setReady(teamed, token(1), true), token(1), true);
    const one = state.players.find((p) => p.slot === 1);

    expect(one?.ready).toBeUndefined();
    expect(one?.team).toBeUndefined();
    expect(one?.teamSince).toBeUndefined();
    expect(one?.watching).toBe(true);
  });

  it("holds over a connection that goes and comes back", () => {
    const state = setWatching(lobbyOf(2), token(1), true);
    const back = joinLobby(state, { token: token(1), nick: "p1" }, roomConfig);

    expect(back.ok && playing(back.state)).toEqual([0]);
  });
});

describe("a room in which someone watches", () => {
  it("shows everyone who watches", () => {
    const view = viewLobby(setWatching(lobbyOf(3), token(0), true), ALL, 1, roomConfig);

    expect(view.players.map((p) => p.watching === true)).toEqual([true, false, false]);
    // (nothing is sent of it for those who play: a page older than this reads the room as before)
    expect("watching" in view.players[1]).toBe(false);
    // the one who came first is the host still, watching or not
    expect(view.host).toBe(0);
  });

  it("waits on a host who watches once the others are ready, where they are enough for the game", () => {
    const watching = setWatching(lobbyOf(3), token(0), true);
    const ready = setReady(setReady(watching, token(1), true), token(2), true);

    expect(waitingOnHost(watching, ALL)).toBe(false);
    expect(waitingOnHost(ready, ALL)).toBe(true);
    // one player and a host who watches are too few for a game of two
    expect(waitingOnHost(setReady(setWatching(lobbyOf(2), token(0), true), token(1), true), ALL)).toBe(false);
  });

  it("does not wait for someone who watches to be ready, nor count them towards a game", () => {
    const state = setReady(setWatching(lobbyOf(3), token(2), true), token(1), true);

    expect(waitingOnHost(state, ALL)).toBe(true);
    expect(waitingOnHost(setWatching(setReady(lobbyOf(2), token(1), true), token(1), true), ALL)).toBe(false);
  });

  it("does not pass to someone who watches when its host does not answer", () => {
    // (as a stored room could have it: the room itself takes the word back, and takes none from someone watching)
    const stale = setWatching(lobbyOf(3), token(1), true);
    const state = setReady({ ...stale, players: stale.players.map((p) => (p.slot === 1 ? { ...p, ready: true as const } : p)) }, token(2), true);

    expect(nextHost(state, ALL)?.slot).toBe(2);
  });
});

describe("watching in a room playing 탈락전", () => {
  it("has its winner when one player is left beside those who watch", () => {
    // the host watches three play: the first game puts one out, the second leaves one
    const state = setWatching(lobbyOf(4, true), token(0), true);
    const first = withOuts(state, [token(3)]);
    const second = withOuts(first.state, [token(2)]);

    expect(first.champion).toBeNull();
    expect(outs(first.state)).toEqual([3]);
    expect(playing(first.state)).toEqual([1, 2]);
    expect(second.champion).toBe(1);
    expect(outs(second.state)).toEqual([]);
    // everyone is in again, and whoever watched watches still
    expect(playing(second.state)).toEqual([1, 2, 3]);
  });

  it("brings nobody back whom a game put out when they stop watching", () => {
    const out = withOuts(lobbyOf(4, true), [token(3)]).state;
    const state = setWatching(setWatching(out, token(3), true), token(3), false);

    expect(outs(state)).toEqual([3]);
    expect(playing(state)).toEqual([0, 1, 2]);
  });

  it("puts everyone in again when watching leaves one player to play", () => {
    const out = withOuts(lobbyOf(3, true), [token(2)]).state;
    const state = setWatching(out, token(1), true);

    expect(outs(state)).toEqual([]);
    expect(playing(state)).toEqual([0, 2]);
  });
});

describe("the waiting room's page, of someone who watches", () => {
  const there = (slot: number, more: Partial<WaitingPlayer> = {}): WaitingPlayer => ({ slot, ready: false, out: false, connected: true, ...more });

  it("does not offer them another game over the results", () => {
    const room = [there(0), there(1, { watching: true }), there(2, { ready: true })];

    expect(againOf(room, 1, false, false)).toEqual({ count: 1, mine: false, press: false });
    expect(againOf(room, 2, false, false)).toEqual({ count: 1, mine: true, press: true });
  });

  it("reads the room as waiting on its host as the room does", () => {
    const hostWatches = [there(0, { watching: true }), there(1, { ready: true }), there(2, { ready: true })];
    const guestWatches = [there(0), there(1, { ready: true }), there(2, { watching: true })];

    expect(waitsOnHost(hostWatches, 0, false, 2)).toBe(true);
    expect(waitsOnHost(hostWatches, 0, false, 3)).toBe(false);
    expect(waitsOnHost(guestWatches, 0, false, 2)).toBe(true);
    expect(waitsOnHost(guestWatches, 0, false, 3)).toBe(false);
  });
});

describe("the word a page sends for it", () => {
  it("is taken on or off, and nothing else", () => {
    expect(parseClientMessage(JSON.stringify({ type: "watch", on: true }))).toEqual({ type: "watch", on: true });
    expect(parseClientMessage(JSON.stringify({ type: "watch", on: false }))).toEqual({ type: "watch", on: false });
    expect(parseClientMessage(JSON.stringify({ type: "watch", on: "yes" }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "watch" }))).toBeNull();
  });
});
