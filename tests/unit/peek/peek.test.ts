import { describe, expect, it } from "vitest";
import type { RoomListing } from "../../../src/shared/directory";
import { DEFAULT_GAME, GAME_IDS } from "../../../src/shared/games";
import { PEEK_QUERY, PEEK_YES, asksToPeek, inLobby, lobbySeen, mayMoveTo, peekQuery, pickedOf } from "../../../src/shared/peek";

/** A room waiting for players, changed by `overrides`. */
function listing(code: string, overrides: Partial<RoomListing> = {}): RoomListing {
  return { code, game: DEFAULT_GAME, host: "ann", players: 1, maxPlayers: 4, playing: false, ...overrides };
}

describe("asksToPeek", () => {
  it("is yes for an address made with what a room's page adds to it", () => {
    const url = new URL("https://example.test/parties/room-directory/main");
    for (const [name, value] of Object.entries(peekQuery())) url.searchParams.set(name, value);

    expect(asksToPeek(url.href)).toBe(true);
  });

  it("is yes beside whatever else the address carries", () => {
    expect(asksToPeek(`https://example.test/parties/room-directory/main?_pk=abc&${PEEK_QUERY}=${PEEK_YES}`)).toBe(true);
  });

  it("is no for the lobby's own connection, which says nothing", () => {
    expect(asksToPeek("https://example.test/parties/room-directory/main?_pk=abc")).toBe(false);
  });

  it("is no for any other value", () => {
    expect(asksToPeek(`https://example.test/x?${PEEK_QUERY}=`)).toBe(false);
    expect(asksToPeek(`https://example.test/x?${PEEK_QUERY}=0`)).toBe(false);
    expect(asksToPeek(`https://example.test/x?${PEEK_QUERY}=true`)).toBe(false);
  });

  it("is no for what is not an address", () => {
    expect(asksToPeek("")).toBe(false);
    expect(asksToPeek("not an address")).toBe(false);
  });
});

describe("inLobby", () => {
  it("does not count whoever looks from inside a room", () => {
    expect(
      inLobby([
        { from: "a", peek: false },
        { from: "b", peek: true },
        { from: null, peek: true },
      ]),
    ).toBe(1);
  });

  it("counts the tabs of one address in the lobby as one person", () => {
    expect(
      inLobby([
        { from: "a", peek: false },
        { from: "a", peek: false },
        { from: null, peek: false },
      ]),
    ).toBe(2);
  });

  it("still counts someone in the lobby whose other tab is in a room", () => {
    expect(
      inLobby([
        { from: "a", peek: true },
        { from: "a", peek: false },
      ]),
    ).toBe(1);
  });

  it("is nobody when everyone is in a room", () => {
    expect(inLobby([{ from: "a", peek: true }])).toBe(0);
    expect(inLobby([])).toBe(0);
  });
});

describe("mayMoveTo", () => {
  it("is yes for a room with a place, waiting or in a game", () => {
    expect(mayMoveTo(listing("AAAAA", { players: 3 }))).toBe(true);
    expect(mayMoveTo(listing("AAAAA", { players: 3, playing: true }))).toBe(true);
  });

  it("is no for a room that is full", () => {
    expect(mayMoveTo(listing("AAAAA", { players: 4 }))).toBe(false);
  });
});

describe("pickedOf", () => {
  const rooms = [listing("AAAAA"), listing("BBBBB", { players: 4 })];

  it("is the room picked, as the list has it now", () => {
    expect(pickedOf(rooms, "AAAAA")).toEqual(rooms[0]);
  });

  it("is nothing where none was picked", () => {
    expect(pickedOf(rooms, null)).toBeNull();
  });

  it("is nothing for a room that is no longer on the list", () => {
    expect(pickedOf(rooms, "CCCCC")).toBeNull();
  });

  it("is nothing for a room that has filled since it was picked", () => {
    expect(pickedOf(rooms, "BBBBB")).toBeNull();
  });
});

describe("lobbySeen", () => {
  it("leaves the reader's own room out of the rows and out of the number", () => {
    const rooms = [listing("AAAAA"), listing("BBBBB"), listing("CCCCC")];

    const seen = lobbySeen(rooms, { [DEFAULT_GAME]: 3 }, null, "BBBBB", true);

    expect(seen.rooms.map((room) => room.code)).toEqual(["AAAAA", "CCCCC"]);
    expect(seen.total).toBe(2);
    expect(seen.more).toBe(0);
  });

  it("shows every room to someone in a room that is not on the list", () => {
    const rooms = [listing("AAAAA"), listing("BBBBB")];

    const seen = lobbySeen(rooms, { [DEFAULT_GAME]: 2 }, null, "ZZZZZ", false);

    expect(seen.rooms).toEqual(rooms);
    expect(seen.total).toBe(2);
  });

  it("takes the reader's own room out of the number when the list had no room to show it", () => {
    const rooms = [listing("AAAAA"), listing("BBBBB")];

    const seen = lobbySeen(rooms, { [DEFAULT_GAME]: 5 }, null, "ZZZZZ", true);

    expect(seen.rooms).toEqual(rooms);
    expect(seen.total).toBe(4);
    expect(seen.more).toBe(2);
  });

  it("says how many rooms there are beyond the rows", () => {
    const seen = lobbySeen([listing("AAAAA")], { [DEFAULT_GAME]: 4 }, null, "ZZZZZ", false);

    expect(seen.total).toBe(4);
    expect(seen.more).toBe(3);
  });

  it("is no rooms for the only room on the list", () => {
    const seen = lobbySeen([listing("AAAAA")], { [DEFAULT_GAME]: 1 }, null, "AAAAA", true);

    expect(seen).toEqual({ people: null, rooms: [], total: 0, more: 0 });
  });

  it("never says fewer rooms than it shows", () => {
    // the room's page takes its room to be listed a moment before the directory has heard so
    const seen = lobbySeen([listing("AAAAA")], { [DEFAULT_GAME]: 1 }, null, "ZZZZZ", true);

    expect(seen.rooms).toHaveLength(1);
    expect(seen.total).toBe(1);
    expect(seen.more).toBe(0);
  });

  it("goes by the rooms sent where a directory sends no counts", () => {
    const seen = lobbySeen([listing("AAAAA"), listing("BBBBB")], undefined, null, "AAAAA", true);

    expect(seen.rooms.map((room) => room.code)).toEqual(["BBBBB"]);
    expect(seen.total).toBe(1);
  });

  it("leaves out a room of a game this page has not heard of", () => {
    const unknown = { ...listing("BBBBB"), game: "a-game-of-later" } as unknown as RoomListing;

    const seen = lobbySeen([listing("AAAAA"), unknown], undefined, null, "ZZZZZ", false);

    expect(seen.rooms.map((room) => room.code)).toEqual(["AAAAA"]);
    expect(seen.total).toBe(1);
  });

  it("counts the rooms of every game", () => {
    const other = GAME_IDS.find((id) => id !== DEFAULT_GAME) ?? DEFAULT_GAME;
    const rooms = [listing("AAAAA"), listing("BBBBB", { game: other })];

    const seen = lobbySeen(rooms, { [DEFAULT_GAME]: 1, [other]: 1 }, null, "ZZZZZ", false);

    expect(seen.total).toBe(2);
  });

  it("passes on how many are looking as the directory told it", () => {
    expect(lobbySeen([], undefined, { count: 3, more: false }, "ZZZZZ", false).people).toEqual({ count: 3, more: false });
    expect(lobbySeen([], undefined, { count: 20, more: true }, "ZZZZZ", false).people).toEqual({ count: 20, more: true });
  });
});
