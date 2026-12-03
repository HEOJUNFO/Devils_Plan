/**
 * The lobby as someone inside a room sees it (`design/lobby-peek.md`): how
 * many people are looking at the list of rooms, and which other rooms are on
 * it. A page in a waiting room connects to the directory to be told, and says
 * as it connects that it is looking from a room (`PEEK_QUERY`): it is then
 * not one of the people the lobby counts as waiting there for a room.
 */
import { peopleLooking, roomsShown, type RoomCounts, type RoomListing, type Watching } from "./directory";

/** The name in a connection's address that says it looks at the lobby from inside a room, and the value that says so. */
export const PEEK_QUERY = "peek";
export const PEEK_YES = "1";

/** What a page that looks from inside a room adds to the address it connects to the directory by. */
export function peekQuery(): Record<string, string> {
  return { [PEEK_QUERY]: PEEK_YES };
}

/** Whether the connection asked for at `url` says it looks from inside a room. Anything that is not an address says nothing. */
export function asksToPeek(url: string): boolean {
  try {
    return new URL(url).searchParams.get(PEEK_QUERY) === PEEK_YES;
  } catch {
    return false;
  }
}

/** A connection to the directory, as far as counting who is in the lobby goes: what its address is counted as, and whether it looks from a room. */
export interface Looker {
  from: string | null;
  peek: boolean;
}

/**
 * How many people are in the lobby, of `viewers`: those who look from inside
 * a room are in their room and not counted, the rest as `peopleLooking`
 * counts them (the tabs of one address are one person).
 */
export function inLobby(viewers: readonly Looker[]): number {
  return peopleLooking(viewers.filter((viewer) => !viewer.peek).map((viewer) => viewer.from));
}

/** Whether someone can go over to `room` from the room they are in: it has a place. In a game or not: whoever comes in during one watches it. */
export function mayMoveTo(room: Pick<RoomListing, "players" | "maxPlayers">): boolean {
  return room.players < room.maxPlayers;
}

/**
 * The room picked to go over to, `picked` by its code, as the list now has
 * it: `null` where none was picked, where it is no longer among `rooms`
 * (it emptied, or was taken off the list), and where it has filled since.
 */
export function pickedOf(rooms: readonly RoomListing[], picked: string | null): RoomListing | null {
  if (picked === null) return null;
  const room = rooms.find((each) => each.code === picked);
  return room !== undefined && mayMoveTo(room) ? room : null;
}

/** What a room's page shows of the lobby. */
export interface LobbySeen {
  /** How many people are looking at the list of rooms, as the directory tells it; `null` before it has. */
  people: Watching | null;
  /** The other rooms on the list, in the order sent: the reader's own is not among them. */
  rooms: RoomListing[];
  /** How many other rooms there are, among `rooms` or not. */
  total: number;
  /** How many of those are not among `rooms`. */
  more: number;
}

/**
 * What the page of the room `own` shows of the list the directory sent
 * (`rooms`, and `counts` of each game) and of how many it says are looking
 * (`people`). The reader's own room is taken out of the rows and out of the
 * number: `ownListed` says that it is on the list, for when the list has no
 * room to show it and only the number tells of it. Nothing is taken on trust
 * that `roomsShown` does not take.
 */
export function lobbySeen(rooms: readonly RoomListing[], counts: RoomCounts | undefined, people: Watching | null, own: string, ownListed: boolean): LobbySeen {
  const shown = roomsShown(rooms, counts, null);
  const others = shown.rooms.filter((room) => room.code !== own);
  const mine = others.length < shown.rooms.length || ownListed ? 1 : 0;
  const total = Math.max(others.length, shown.total - mine);
  return { people, rooms: others, total, more: total - others.length };
}
