import { env } from "cloudflare:workers";
import { runDurableObjectAlarm } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PICTURE_W, paint, type Scene } from "../../../src/shared/games/spot-the-difference/picture";
import { isOn, type Mark } from "../../../src/shared/games/spot-the-difference/rules";
import { advanceClock, closeAll, join, scheduledAlarm, type SpotMessage, type TestClient } from "../support";

const GAME = "spot-the-difference" as const;

/** Connects to `room`, a room of 달라진 그림 찾기, and joins as player `player`. */
function open(room: string, player: number, create = false): Promise<TestClient> {
  return join(room, { player, create, game: GAME });
}

/** Opens `room` with players 0..count-1, player 0 making it, and waits until all see each other. */
async function players(room: string, count: number): Promise<TestClient[]> {
  const clients: TestClient[] = [];
  for (let n = 0; n < count; n++) clients.push(await open(room, n, n === 0));
  await Promise.all(clients.map((client) => client.lobbyOf(count)));
  return clients;
}

/** Starts a game at `clients` and returns each client's first view of it, in client order. */
async function startGame(clients: TestClient[]): Promise<SpotMessage[]> {
  clients[0].send({ type: "start", bots: false });
  return Promise.all(clients.map((client) => client.spotWhere()));
}

/** `client` asks `action` of the game. */
function act(client: TestClient, action: unknown): void {
  client.send({ type: "action", action });
}

/** Runs the room's next alarm at the moment it is due. */
async function runAlarm(stub: DurableObjectStub): Promise<void> {
  const due = await scheduledAlarm(stub);
  advanceClock(Math.max(0, due - Date.now()) + 1);
  await runDurableObjectAlarm(stub);
}

/** Where `altered` is not painted as `original` is: what a player with a perfect memory sees. */
function changed(original: Scene, altered: Scene): Mark[] {
  const before = paint(original);
  const after = paint(altered);
  const places: Mark[] = [];
  for (let at = 0; at < before.length; at++) if (before[at] !== after[at]) places.push([at % PICTURE_W, Math.floor(at / PICTURE_W)]);
  return places;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("GameRoom: a room of 달라진 그림 찾기", () => {
  it("plays a round for two: the original picture, nothing, then the altered one, and a point for each difference a player marked", async () => {
    const stub = env.GameRoom.getByName("SPAAA");
    const clients = await players("SPAAA", 2);
    const games = await startGame(clients);

    games.forEach((game, n) => {
      expect(game).toMatchObject({ room: "SPAAA", game: GAME, frozen: false });
      expect(game.view).toMatchObject({ phase: "look", round: 1, tiebreak: 0, you: n, altered: null, spots: null, results: null, ready: [] });
      expect(game.view.original?.things.length).toBeGreaterThan(10);
      expect(game.rules).toMatchObject({ lookSeconds: 63, gapSeconds: 10, markSeconds: 42, differences: 5, marks: 5, rounds: 3 });
    });
    expect(games[1].view.original).toEqual(games[0].view.original);
    const original = games[0].view.original as Scene;

    // a mark made before the altered picture is out
    act(clients[0], { type: "mark", x: 10, y: 10 });
    expect((await clients[0].nextOf("refused")).reason).toBe("not-marking");

    // both have looked enough: the picture is hidden without waiting for its time
    act(clients[0], { type: "ready" });
    await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.ready.length === 1)));
    act(clients[1], { type: "ready" });
    const hidden = await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.phase === "wait")));
    for (const game of hidden) expect(game.view).toMatchObject({ original: null, altered: null, spots: null });

    await runAlarm(stub);
    const out = await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.phase === "mark")));
    for (const game of out) {
      // the original is not sent beside the altered picture, nor where the two differ
      expect(game.view).toMatchObject({ original: null, spots: null, results: null, ready: [] });
      expect(JSON.stringify(game)).not.toContain("spots\":[");
    }
    const altered = out[0].view.altered as Scene;
    expect(out[1].view.altered).toEqual(altered);
    const places = changed(original, altered);
    expect(places.length).toBeGreaterThan(40);

    // player 1 marks the first place that changed and the last; player 0 marks nothing
    const marks: Mark[] = [places[0], places[places.length - 1]];
    for (const [x, y] of marks) act(clients[1], { type: "mark", x, y });
    const marked = await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.marked.some((each) => each.player === 1 && each.marks === 2))));
    // where one marked is not shown to the other before the round is scored
    expect(marked[0].view.mine).toEqual({ marks: [], done: false });
    expect(marked[1].view.mine).toEqual({ marks, done: false });
    expect(JSON.stringify(marked[0])).not.toContain(JSON.stringify(marks[0]));

    act(clients[1], { type: "done" });
    await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.ready.length === 1)));
    act(clients[1], { type: "mark", x: 1, y: 1 });
    expect((await clients[1].nextOf("refused")).reason).toBe("already-done");
    act(clients[0], { type: "done" });
    const scored = await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.phase === "reveal")));

    for (const game of scored) {
      const spots = game.view.spots ?? [];
      expect(spots).toHaveLength(5);
      expect(game.view.original).toEqual(original);
      expect(game.view.altered).toEqual(altered);
      // every place that changed is in one of the five, and each of the five has a place that changed
      for (const place of places) expect(spots.some((spot) => isOn(place, spot, 0))).toBe(true);
      for (const spot of spots) expect(places.some((place) => isOn(place, spot, 0))).toBe(true);
      const found = spots.filter((spot) => marks.some((mark) => isOn(mark, spot, game.rules.reach))).length;
      expect(found).toBeGreaterThanOrEqual(1);
      expect(game.view.results?.map((each) => [each.player, each.marks.length, each.points])).toEqual([
        [0, 0, 0],
        [1, 2, found],
      ]);
      expect(game.view.totals).toEqual([
        { player: 0, rounds: [0], total: 0 },
        { player: 1, rounds: [found], total: found },
      ]);
    }
    closeAll(clients);
  });

  it("goes on by the room's own clock: the picture is hidden when its time is up, the round is scored without whoever marked nothing, and the next round has another ground", async () => {
    const stub = env.GameRoom.getByName("SPAAB");
    const clients = await players("SPAAB", 2);
    const games = await startGame(clients);
    const first = games[0].view.original as Scene;

    await runAlarm(stub);
    await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.phase === "wait")));
    await runAlarm(stub);
    const out = await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.phase === "mark")));
    const place = changed(first, out[0].view.altered as Scene)[0];
    act(clients[0], { type: "mark", x: place[0], y: place[1] });
    await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.marked.some((each) => each.player === 0 && each.marks === 1))));

    await runAlarm(stub);
    const scored = await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.phase === "reveal")));
    for (const game of scored) {
      expect(game.view.results?.map((each) => [each.player, each.marks.length, each.points])).toEqual([
        [0, 1, 1],
        [1, 0, 0],
      ]);
    }

    await runAlarm(stub);
    const next = await Promise.all(clients.map((client) => client.spotWhere((game) => game.view.phase === "look" && game.view.round === 2)));
    for (const game of next) {
      expect(game.view.original?.theme).not.toBe(first.theme);
      expect(game.view).toMatchObject({ altered: null, spots: null, results: null, ready: [] });
      expect(game.view.totals).toEqual([
        { player: 0, rounds: [1], total: 1 },
        { player: 1, rounds: [0], total: 0 },
      ]);
    }
    closeAll(clients);
  });
});
