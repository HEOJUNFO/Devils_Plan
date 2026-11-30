import { describe, expect, it } from "vitest";
import { closeAll, join, type TestClient } from "../support";

/** The game watching is tried with: 무거운 13, where whoever plays is dealt a hand and whoever only watches is not. */
const GAME = "under-thirteen" as const;

/** Opens `room` with players 0..count-1, player 0 making it, and waits until all see each other. */
async function players(room: string, count: number): Promise<TestClient[]> {
  const clients: TestClient[] = [];
  for (let n = 0; n < count; n++) clients.push(await join(room, { player: n, create: n === 0, game: GAME }));
  await Promise.all(clients.map((client) => client.lobbyOf(count)));
  return clients;
}

/** The player in `slot` says they watch, or play again, and everyone in `clients` sees it. */
async function watch(clients: TestClient[], slot: number, on: boolean): Promise<void> {
  clients[slot].send({ type: "watch", on });
  await Promise.all(clients.map((client) => client.lobbyWhere((lobby) => (lobby.players.find((p) => p.slot === slot)?.watching === true) === on)));
}

describe("GameRoom: watching the room's games by choice", () => {
  it("lets a host who watches start the game for the others, and deals them no hand", async () => {
    const clients = await players("WTAAA", 3);
    await watch(clients, 0, true);

    clients[0].send({ type: "start", bots: false });
    const games = await Promise.all(clients.map((client) => client.underWhere()));

    expect(games[0].view.hand).toBeNull();
    expect(games[0].players).toHaveLength(2);
    expect(games[0].players.map((p) => p.id)).not.toContain(0);
    expect(games[1].view.hand).not.toBeNull();
    expect(games[2].view.hand).not.toBeNull();
    closeAll(clients);
  });

  it("leaves a guest who watches out of the game, and only the host starts it still", async () => {
    const clients = await players("WTAAB", 3);
    await watch(clients, 2, true);

    clients[1].send({ type: "start", bots: false });
    const guest = await clients[1].refusal();
    clients[0].send({ type: "start", bots: false });
    const games = await Promise.all(clients.map((client) => client.underWhere()));

    expect(guest.reason).toBe("not-host");
    expect(games[2].view.hand).toBeNull();
    expect(games[2].players).toHaveLength(2);
    expect(games[2].players.map((p) => p.id)).not.toContain(2);
    expect(games[0].view.hand).not.toBeNull();
    closeAll(clients);
  });

  it("starts no game for fewer than it takes once those who watch are left out, and takes no word of watching during one", async () => {
    const clients = await players("WTAAC", 2);
    await watch(clients, 0, true);

    clients[0].send({ type: "start", bots: false });
    const few = await clients[0].refusal();
    await watch(clients, 0, false);
    clients[0].send({ type: "start", bots: false });
    await Promise.all(clients.map((client) => client.underWhere()));
    clients[1].send({ type: "watch", on: true });
    const during = await clients[1].refusal();

    expect(few.reason).toBe("too-few");
    expect(during.reason).toBe("already-playing");
    closeAll(clients);
  });
});
