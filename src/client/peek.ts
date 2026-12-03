/**
 * A room's page looking at the lobby (`design/lobby-peek.md`): a connection
 * to the directory, open while a waiting room is on the screen, which hears
 * the list of rooms and how many people are looking at it. The directory is
 * told that this page looks from inside a room (`peekQuery`), so it is not
 * counted as someone waiting in the lobby. Nothing is said on it: it listens.
 */
import { PartySocket } from "partysocket";
import type { RoomCounts, RoomListing, Watching } from "../shared/directory";
import { peekQuery } from "../shared/peek";
import { DIRECTORY_NAME, DIRECTORY_PARTY, parseDirectoryMessage, parseWatchingNote } from "../shared/protocol";

/** What the directory has said on this connection, each `null` until it has. */
export interface PeekHeard {
  /** The rooms of every game as last sent, with how many there are of each. */
  list: { rooms: readonly RoomListing[]; counts?: RoomCounts } | null;
  /** How many people are looking at the list in the lobby. */
  people: Watching | null;
}

/** The page's look at the lobby from inside a room. */
export interface Peek {
  /** Whether the look is wanted as things stand: opens the connection, or lets go of it. */
  want(wanted: boolean): void;
  /**
   * The page is in front again, or back on a network: a connection that was
   * let go of while nobody looked is opened anew, and one that is down is
   * asked for again (at its next try, where one is already waited for).
   */
  wake(): void;
  /** What has been heard on the connection that is open; nothing of one that has closed. */
  heard(): PeekHeard;
}

/**
 * Makes the look. `reconnecting` is how a connection that closed is opened
 * again (the page's own, as for its other connections) and `changed` is
 * called whenever what was heard is different.
 */
/**
 * How long the look has to have been wanted before its connection is opened,
 * in milliseconds. A page that comes into a room whose game is on hears of
 * the room first and of the game a moment later: the waiting room is on its
 * screen for that moment only, and a connection opened for it would wake the
 * directory for nothing.
 */
const OPEN_AFTER_MS = 400;

export function createPeek(options: {
  reconnecting: () => { minReconnectionDelay: number; reconnectionDelayGrowFactor: number; maxReconnectionDelay: number };
  changed: () => void;
}): Peek {
  let socket: PartySocket | null = null;
  let wanted = false;
  /** The wait before the connection is opened, while one is on (`OPEN_AFTER_MS`). */
  let opening: ReturnType<typeof setTimeout> | null = null;
  let heard: PeekHeard = { list: null, people: null };

  const forget = (): void => {
    if (heard.list === null && heard.people === null) return;
    heard = { list: null, people: null };
    options.changed();
  };

  const close = (): void => {
    if (opening !== null) clearTimeout(opening);
    opening = null;
    socket?.close();
    socket = null;
    forget();
  };

  const open = (): void => {
    if (socket !== null) return;
    const current = new PartySocket({ host: location.host, party: DIRECTORY_PARTY, room: DIRECTORY_NAME, query: peekQuery(), maxEnqueuedMessages: 0, ...options.reconnecting() });
    socket = current;
    current.addEventListener("message", (event) => {
      if (socket !== current) return;
      const people = parseWatchingNote(event.data);
      if (people !== null) {
        heard = { ...heard, people: { count: people.count, more: people.more } };
        return options.changed();
      }
      const list = parseDirectoryMessage(event.data);
      if (list === null) return;
      heard = { ...heard, list: { rooms: list.rooms, counts: list.counts } };
      options.changed();
    });
    current.addEventListener("close", () => {
      if (socket !== current) return;
      // what was heard is no longer known to be so
      forget();
      // A connection that goes down on a page nobody is looking at is not asked for again and again: every try
      // that gets as far as the server is counted against what the game has for a day. `wake` opens it anew.
      if (document.visibilityState === "hidden") {
        current.close();
        socket = null;
      }
    });
  };

  return {
    want(now: boolean): void {
      wanted = now;
      if (!wanted) return close();
      if (socket !== null || opening !== null) return;
      opening = setTimeout(() => {
        opening = null;
        // still wanted (it is let go of otherwise, and the wait with it); a page nobody is looking at opens it when it is looked at
        if (document.visibilityState === "visible") open();
      }, OPEN_AFTER_MS);
    },
    wake(): void {
      if (!wanted || document.visibilityState !== "visible" || opening !== null) return;
      if (socket === null) open();
      else if (socket.readyState === WebSocket.CLOSED) socket.reconnect();
    },
    heard: () => heard,
  };
}
