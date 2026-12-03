import { env } from "cloudflare:workers";
import { runDurableObjectAlarm } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import config from "../../../src/shared/games/symmetrical-puzzle/config.json";
import sets from "../../../src/shared/games/symmetrical-puzzle/sets.json";
import { advanceClock, closeAll, join, scheduledAlarm, type SymMessage, type TestClient } from "../support";

const GAME = "symmetrical-puzzle" as const;

/** Connects to `room`, a room of 대칭 퍼즐, and joins as player `player`. */
function open(room: string, player: number, create = false): Promise<TestClient> {
  return join(room, { player, create, game: GAME });
}

/** Opens `room` with `count` players, player 0 making it, and waits until they see each other. */
async function players(room: string, count: number): Promise<TestClient[]> {
  const clients: TestClient[] = [];
  for (let n = 0; n < count; n++) clients.push(await open(room, n, n === 0));
  await Promise.all(clients.map((client) => client.lobbyOf(count)));
  return clients;
}

/** Starts a game at `clients` and returns each client's first view of it, in client order. */
async function startGame(clients: TestClient[]): Promise<SymMessage[]> {
  clients[0].send({ type: "start", bots: false });
  return Promise.all(clients.map((client) => client.symWhere()));
}

/** `client` asks `action` of the game. */
function act(client: TestClient, action: unknown): void {
  client.send({ type: "action", action });
}

/** An answer to each puzzle of the set `game` is played on: the room drew the set by chance, and it is known by its pieces. */
function answersOf(game: SymMessage): number[][][] {
  const pieces = JSON.stringify(game.view.puzzles);
  const stored = sets.find((each) => JSON.stringify(each.puzzles.map((puzzle) => puzzle.pieces)) === pieces);
  if (stored === undefined) throw new Error("the room's set is none of the game's");
  return stored.puzzles.map((puzzle) => puzzle.answer);
}

/** Runs the room's next alarm at the moment it is due. */
async function runAlarm(stub: DurableObjectStub): Promise<void> {
  const due = await scheduledAlarm(stub);
  advanceClock(Math.max(0, due - Date.now()) + 1);
  await runDurableObjectAlarm(stub);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("GameRoom: a room of 대칭 퍼즐", () => {
  it("gives two the same three puzzles, shows a piece laid to its player alone, counts a buzzer pressed too soon, and is over when one makes the three shapes", async () => {
    const clients = await players("SYMAA", 2);
    const games = await startGame(clients);

    games.forEach((game, n) => {
      expect(game).toMatchObject({ room: "SYMAA", game: GAME, frozen: false });
      expect(game.view).toMatchObject({ phase: "play", you: n, players: [0, 1], passed: [], places: null, ended: null, answer: null, faults: null, level: "easy" });
      expect(game.view.board).toEqual(config.board);
      expect(game.view.puzzles).toHaveLength(config.puzzles);
      expect(game.rules).toEqual({ seconds: config.levels[0].seconds, lockSeconds: config.lockSeconds });
    });
    expect(games[0].view.puzzles).toEqual(games[1].view.puzzles);
    expect(games[0].view.laid).toEqual(games[1].view.laid);
    const answers = answersOf(games[0]);

    act(clients[0], { type: "place", puzzle: 0, piece: 0, x: 99, y: 0, turn: 0 });
    const refused = await clients[0].nextOf("refused");
    act(clients[0], { type: "place", puzzle: 0, piece: 0, x: 5, y: 5, turn: 1 });
    const one = await Promise.all(clients.map((client) => client.symWhere((game) => game.view.standings[0].moves === 1)));
    act(clients[0], { type: "buzz" });
    const wrong = await Promise.all(clients.map((client) => client.symWhere((game) => game.view.standings[0].wrong === 1)));
    let moves = 0;
    answers.forEach((answer, puzzle) => {
      answer.forEach(([x, y, turn], piece) => {
        const lies = games[1].view.laid[puzzle][piece];
        // (a piece that began where its answer has it is not laid again: nothing would change)
        if (lies.x === x && lies.y === y && lies.turn === turn) return;
        act(clients[1], { type: "place", puzzle, piece, x, y, turn });
        moves += 1;
      });
    });
    act(clients[1], { type: "buzz" });
    const over = await Promise.all(clients.map((client) => client.symWhere((game) => game.view.phase === "ended")));

    expect(refused).toMatchObject({ reason: "off-board" });
    expect(one[0].view.laid[0][0]).toEqual({ x: 5, y: 5, turn: 1 });
    expect(one[1].view.laid).toEqual(games[1].view.laid);
    // what was wrong is said to the player who pressed, whose buzzer is locked; the other is told only that it was wrong
    expect(wrong[0].view.faults).toHaveLength(config.puzzles);
    expect(wrong[0].view.faults?.every((fault) => fault !== null)).toBe(true);
    expect(wrong[0].clock.lock).toBeGreaterThan(0);
    expect(wrong[1].view.faults).toBeNull();
    expect(wrong[1].clock.lock).toBe(0);
    expect(wrong[1].view.history.at(-1)).toEqual({ type: "wrong", player: 0 });
    for (const game of over) {
      expect(game.view).toMatchObject({ ended: "played", passed: [1] });
      expect(game.view.places).toEqual([
        { player: 1, place: 1 },
        { player: 0, place: 2 },
      ]);
      expect(game.view.standings[1]).toMatchObject({ moves, wrong: 0 });
      expect(game.view.history.at(-2)).toMatchObject({ type: "passed", player: 1, place: 1 });
      // an answer to each puzzle comes with the game that is over
      expect(game.view.answer?.map((puzzle) => puzzle.map((each) => [each.x, each.y, each.turn]))).toEqual(answers);
    }
    closeAll(clients);
  });

  it("is not started by one player alone", async () => {
    const clients = await players("SYMAB", 1);

    clients[0].send({ type: "start", bots: false });
    const refused = await clients[0].nextOf("refused");

    expect(refused).toMatchObject({ reason: "too-few" });
    closeAll(clients);
  });

  it("is over when the room's clock says the time is up, with nobody ahead of anybody", async () => {
    const stub = env.GameRoom.getByName("SYMAC");
    const clients = await players("SYMAC", 2);
    await startGame(clients);

    await runAlarm(stub);
    const over = await Promise.all(clients.map((client) => client.symWhere((game) => game.view.phase === "ended")));

    for (const game of over) {
      expect(game.view).toMatchObject({ ended: "time", passed: [] });
      expect(game.view.places).toEqual([
        { player: 0, place: 1 },
        { player: 1, place: 1 },
      ]);
      expect(game.clock.turn).toBeNull();
    }
    closeAll(clients);
  });

  it("goes on for two when a third leaves the room", async () => {
    const clients = await players("SYMAD", 3);
    await startGame(clients);

    clients[2].send({ type: "leave" });
    const left = await Promise.all(clients.slice(0, 2).map((client) => client.symWhere((game) => game.view.standings[2].left)));
    act(clients[0], { type: "place", puzzle: 1, piece: 0, x: 4, y: 4, turn: 2 });
    const on = await clients[0].symWhere((game) => game.view.laid[1][0].turn === 2);

    for (const game of left) {
      expect(game.view.phase).toBe("play");
      expect(game.view.history.at(-1)).toEqual({ type: "left", player: 2 });
    }
    expect(on.view).toMatchObject({ phase: "play", ended: null });
    closeAll(clients.slice(0, 2));
  });
});
