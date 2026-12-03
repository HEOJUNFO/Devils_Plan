import { Server, type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { BUILD } from "../shared/build";
import directoryConfig from "../shared/directory-config.json";
import {
  beyondLimit,
  countRooms,
  isStale,
  listRooms,
  makeMemoryMs,
  mayMakeAnother,
  parseReport,
  watchingOf,
  type DirectoryConfig,
  type DirectoryEntry,
} from "../shared/directory";
import chatConfig from "../shared/chat-config.json";
import type { ChatPace } from "../shared/chat";
import { faultText, parseFaultNote, type FaultNote } from "../shared/fault";
import { normalizeFeedback, parseFlag, type Flag, type FlagConfig, type StoredWord } from "../shared/feedback";
import { comingOf, mayAnswer, mayGiveAnother } from "../shared/going";
import { isLang } from "../shared/lang";
import { isGameId, type GameId } from "../shared/games";
import { lobbyLine, paceSay, speakerOf } from "../shared/lobby-chat";
import maskConfigJson from "../shared/mask-config.json";
import type { MaskConfig } from "../shared/mask";
import meetConfig from "../shared/meet-config.json";
import { meetNear, type Meet, type MeetConfig } from "../shared/meet";
import numbersConfig from "../shared/numbers-config.json";
import { atMeet, cameCounts, countsOf, dayOf, firstKept, parseRoomEvent, visitCounts, type Count, type DayNumbers, type NumbersConfig } from "../shared/numbers";
import type { MessageLimit, RoomConfig } from "../shared/lobby";
import { fuller, pace, type Pace } from "../shared/pace";
import { asksToPeek, inLobby, type Looker } from "../shared/peek";
import {
  parseDirectoryRequest,
  type ComingNote,
  type DirectoryMessage,
  type DirectoryRequest,
  type FeedbackAnswer,
  type InboxAnswer,
  type NumbersAnswer,
  type OpeningNote,
  type SaidNote,
  type SayRefusal,
  type WantingNote,
  type WatchingNote,
} from "../shared/protocol";
import roomConfig from "../shared/room-config.json";
import { opener, wantingOf } from "../shared/want";
import { ADDRESS_HEADER, countedAs } from "./address";
import { inboxKey, sameKey, type InboxEnv } from "./inbox";

const config: DirectoryConfig = directoryConfig;
const rooms: RoomConfig = roomConfig;
const numbers: NumbersConfig = numbersConfig;
const meets: MeetConfig = meetConfig;
const flags: FlagConfig = chatConfig.flag;
const maskConfig: MaskConfig = maskConfigJson;

/** The path a room reports to, the path it asks at whether one more room may be made, and the path it says at what happened in it that is counted by the day. */
export const REPORT_PATH = "/report";
export const MAKE_PATH = "/make";
export const COUNT_PATH = "/count";
/** The path a room passes on at that one of its players pointed another out (`Flag`). */
export const FLAG_PATH = "/flag";
/** The longest an address is written: an IPv6 address with an IPv4 one for its end. */
const ADDRESS_MAX_LENGTH = 45;
/** How long a word about the game counts against the day's limit, in ms. */
const DAY_MS = 86_400_000;
/** Throws away all but the latest so many of what players wrote and of players pointed out. Faults are kept among them and counted apart (`takeFault`). */
const TRIM_WORDS = "DELETE FROM words WHERE fault IS NULL AND id NOT IN (SELECT id FROM words WHERE fault IS NULL ORDER BY id DESC LIMIT ?)";
/** How many senders' paces are remembered before those that have run out are looked for and forgotten. */
const SENDERS_REMEMBERED = 500;
/** How often at most the log is told that the numbers could not be written, in ms: while they cannot, every visit fails alike. */
const NOT_COUNTED_SAY_EVERY_MS = 60_000;

/**
 * What is kept of an address that made a room: a digest of what it is
 * counted as (`countedAs`), so that the table is not a list of addresses. It
 * is no secret (there are few enough addresses to try them all), and it is
 * kept no longer than the longest limit needs.
 */
async function keyOf(from: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(countedAs(from)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Who a kept flag is of and in which game, as its column has it; `null` for what is not that. */
function flagOf(kept: string): { nick: string; game: string } | null {
  try {
    const data: unknown = JSON.parse(kept);
    if (typeof data !== "object" || data === null) return null;
    const { nick, game } = data as { nick?: unknown; game?: unknown };
    return typeof nick === "string" && typeof game === "string" ? { nick, game } : null;
  } catch {
    return null;
  }
}

/**
 * What the directory keeps of someone looking at the list: the game whose
 * rooms they asked for, where they asked for one, and what the address they
 * came from is counted as (`keyOf`: a digest, not the address), where they
 * came with one, so that the tabs of one person are counted as one looking
 * (`peopleLooking`); and the game their hand is up for. Kept with the
 * connection and no longer than it, and so still known after the directory
 * has slept.
 */
interface ViewerState {
  game?: GameId;
  from?: string;
  /** The game this viewer's hand is up for (`want.ts`), where it is up. */
  want?: GameId;
  /**
   * How much this viewer has lately done of each thing that is paced by its
   * sender (`mayWrite`), by the thing. The directory forgets what it counts
   * by address when it sleeps, which it does ten seconds after the last
   * message: without this a page that waited that long between two never
   * came to its limit.
   */
  paced?: Record<string, Pace>;
  /** How much this viewer has lately said in the lobby (`paceSay`), kept here for the same reason. */
  said?: ChatPace;
  /**
   * That this viewer looks from inside a room (`peek.ts`): told what the
   * others are told, and not one of those the lobby counts as waiting in it.
   */
  peek?: true;
}

/** A viewer as the count of who is in the lobby goes by it (`inLobby`). */
function lookerOf(viewer: Connection<ViewerState>): Looker {
  return { from: viewer.state?.from ?? null, peek: viewer.state?.peek === true };
}

/** `state` with the game under `key` set to `value`, or let go where that is `null`; everything else of it as it was. */
function stateWith(state: ViewerState | null | undefined, key: "game" | "want", value: GameId | null): ViewerState {
  const next: ViewerState = { ...(state ?? {}) };
  if (value === null) delete next[key];
  else next[key] = value;
  return next;
}

/**
 * The list of rooms anyone can join: what players see before they are in a
 * room. There is one directory, named `DIRECTORY_NAME`.
 *
 * Rooms report to it from inside the Worker (`GameRoom.report`), by a request
 * that only another Durable Object can make: the Worker's entry point lets
 * nothing but WebSocket connections through to a party from outside
 * (`src/server/index.ts`). People looking at the list connect by WebSocket and
 * are sent the list when they connect and whenever it changes: the best rooms
 * to join of every game, or of the one game they asked for, which is the one
 * thing read of what they send (`DirectoryRequest`). However many rooms there
 * are, a viewer is sent no more than the list holds, with how many there are
 * of each game.
 *
 * It also keeps the one count there is of rooms made by each network address
 * (`config.makeLimits`), which a room asks before it is made. There is one
 * directory and it does one thing at a time, so the count is exact wherever
 * the rooms and their makers are: a count kept by each running copy of the
 * Worker, as Cloudflare's rate limiting binding keeps it, is not.
 *
 * It keeps as well who has said they will come to the next meeting
 * (`going.ts`): a row each until the meeting is over, told to those looking
 * as a number.
 *
 * Like a room, the directory hibernates between events, so the entries are
 * kept in SQLite and read back on each wake.
 */
export class RoomDirectory extends Server<Env> {
  static options = { hibernate: true };

  /** By room code. */
  private entries = new Map<string, DirectoryEntry>();
  /** How fast each viewer has been asking for another game, by connection id. Forgotten in sleep, when nobody is asking. */
  private readonly showPace = new Map<string, Pace>();
  /** The viewers who have said whether they came before (`came` of `DirectoryRequest`), by connection id: a connection is counted once. Forgotten in sleep, after which one that says it again is counted again: a page of ours says it once a day. */
  private readonly cameSaid = new Set<string>();
  /** What the viewers were last told of how many they are, as it was sent; nothing after the directory has slept, when it is worked out from who was there (`tellWatching`). */
  private watchingTold: string | null = null;
  /** The most of each kind last written to the day's numbers, and for which day: a most that has not grown is not written again (`count`). Forgotten in sleep. */
  private readonly mostKept = new Map<string, { day: number; n: number }>();
  /** When the log was last told that something could not be counted, in ms since the epoch. */
  private notCountedSaidAt = 0;
  /** What the viewers were last told of how many hands are up, as it was sent; nothing after the directory has slept, when everyone is told again. */
  private wantingTold: string | null = null;
  /** Until when (ms since the epoch) the room the hands for a game are waiting for is held for whoever said first they would open it (`opener`). */
  private opening = new Map<GameId, number>();
  /**
   * How much each sender has lately done of each thing that is written down
   * for them (`mayWrite`): by the thing and by what the sender's address is
   * counted as, or by connection id where there is none. Forgotten in sleep:
   * the limits of a day are kept, and what a connection has done is kept with
   * it as well (`ViewerState.paced`). No more than `SENDERS_REMEMBERED` are
   * held: past that the one written longest ago makes way.
   */
  private readonly senderPace = new Map<string, { pace: Pace; windowMs: number }>();
  /**
   * How much each speaker has lately said in the lobby (`takeSay`), by what
   * their address is counted as, or by connection id where there is none.
   * Forgotten in sleep, when what a connection has said is still kept with
   * it (`ViewerState.said`). No more than `SENDERS_REMEMBERED` are held.
   */
  private readonly sayPace = new Map<string, ChatPace>();
  /** The directory's own secret, which a speaker's number is made with (`speakerOf`); read from the store when first needed. */
  private speakerSecret: string | null = null;

  /** Runs on first start and on every wake from hibernation. */
  onStart(): void {
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at INTEGER NOT NULL)",
    );
    // one row for each room made, kept until the longest limit has no more use for it
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS made (key TEXT NOT NULL, at INTEGER NOT NULL)");
    this.ctx.storage.sql.exec("CREATE INDEX IF NOT EXISTS made_by_key ON made (key, at)");
    this.ctx.storage.sql.exec("CREATE INDEX IF NOT EXISTS made_by_time ON made (at)");
    // one row for each word about the game taken, kept a day: when, and nothing of what or who
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS feedback (at INTEGER NOT NULL)");
    // the words themselves, the latest `feedback.keep` of them: what was written, when, and the language and build of its page
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS words (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, text TEXT NOT NULL, lang TEXT NOT NULL, build TEXT NOT NULL)",
    );
    // A player pointed out in a room is kept among them, with who and in which game in a column of its own.
    // The table was made before there was one: it is added where the asking for it fails.
    try {
      this.ctx.storage.sql.exec("SELECT flag FROM words LIMIT 0");
    } catch {
      this.ctx.storage.sql.exec("ALTER TABLE words ADD COLUMN flag TEXT");
    }
    // Something that went wrong in a page (`fault.ts`) is kept among them too, with where, in which browser and how many times.
    try {
      this.ctx.storage.sql.exec("SELECT fault FROM words LIMIT 0");
    } catch {
      this.ctx.storage.sql.exec("ALTER TABLE words ADD COLUMN fault TEXT");
    }
    // one row for each fault taken, kept a day: when, and nothing of what or who
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS faulted (at INTEGER NOT NULL)");
    // one row for each wrong key the inbox was tried with, kept for as long as the limit on them looks back
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS misses (at INTEGER NOT NULL)");
    // the site's numbers by the day (`numbers.ts`): how many of each thing, and nothing of who
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS numbers (day INTEGER NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what))");
    // what the addresses that came today are counted as (`keyOf`), so that one person is one: thrown away when the day is over
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS seen (day INTEGER NOT NULL, key TEXT NOT NULL, PRIMARY KEY (day, key))");
    // one row for each "I'll come" given for a meeting (`going.ts`): the meeting's start, the number the browser is known by, and
    // what its address is counted as (`keyOf`) where it came with one. Thrown away when the meeting is over.
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS going (meet INTEGER NOT NULL, who TEXT NOT NULL, key TEXT, PRIMARY KEY (meet, who))");
    // the directory's own secrets by name: one, which the numbers speakers in the lobby are known by are made with (`speakerOf`). Nothing anyone said.
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS secrets (name TEXT PRIMARY KEY, v TEXT NOT NULL)");
    this.entries = new Map();
    const rows = this.ctx.storage.sql
      .exec<{ code: string; v: string; updated_at: number }>("SELECT code, v, updated_at FROM rooms")
      .toArray();
    for (const row of rows) {
      this.entries.set(row.code, { listing: JSON.parse(row.v) as DirectoryEntry["listing"], updatedAt: row.updated_at });
    }
  }

  /**
   * Someone is looking at the list: send it, the rooms of every game, and how
   * many are looking now. Someone who looks from inside a room (`asksToPeek`)
   * is sent the same and is not counted: not among those looking, not as a
   * visit to the lobby. What their address is counted as is kept all the
   * same: what a connection sends is paced by it.
   */
  async onConnect(connection: Connection<ViewerState>, context: ConnectionContext): Promise<void> {
    const now = Date.now();
    connection.send(this.message(now, null, this.counts(now)));
    // Noted before anything is waited for: someone else coming or going meanwhile would count this one as in the lobby.
    const peek = asksToPeek(context.request.url);
    if (peek) connection.setState({ peek: true });
    const from = context.request.headers.get(ADDRESS_HEADER);
    const key = from === null ? null : await keyOf(from.slice(0, ADDRESS_MAX_LENGTH));
    if (key !== null) connection.setState({ ...(connection.state ?? {}), from: key });
    this.tellWatching(connection, null);
    // the hands that are up and the meeting are the lobby's to answer: a room's page shows neither
    if (peek) return;
    this.tellWanting(connection, null);
    this.tellComing(connection, Date.now());
    this.countVisit(key, Date.now());
  }

  /**
   * A viewer picked a game, or every game again: they are sent that list now
   * and from now on. Or a viewer wrote a word about the game, which is kept,
   * or their page said that something went wrong in it, which is kept too;
   * raised or lowered a hand for a game; said they will come to the next
   * meeting; or said whether their browser has come before, which is
   * counted; or said a line to everyone in the lobby, which is passed on
   * and not kept. Anything else a viewer sends is not read.
   */
  async onMessage(connection: Connection<ViewerState>, message: WSMessage): Promise<void> {
    const request = parseDirectoryRequest(message);
    if (request === null) return;
    const now = Date.now();
    if (request.type === "feedback") return this.takeFeedback(connection, request, now);
    if (request.type === "fault") return this.takeFault(connection, request, now);
    if (request.type === "inbox") return this.readInbox(connection, request, now);
    if (request.type === "numbers") return this.readNumbers(connection, request.key, now);
    if (request.type === "say") return this.takeSay(connection, request, now);
    // A page of ours asks once for each game picked; one that is not may not make the directory sort without end.
    const paced = pace(this.showPace.get(connection.id), now, config.showLimit.burst, config.showLimit.windowSeconds);
    this.showPace.set(connection.id, paced.pace);
    if (!paced.ok) return;
    // what the viewer's address is counted as stays with the connection, whichever game is asked for; so do a hand that is up and what they have done lately
    const { from, want } = connection.state ?? {};
    if (request.type === "going") return this.takeGoing(connection, request, from, now);
    if (request.type === "came") {
      // counted for whoever runs the site: do those who come come back. The word is added to its number and not kept with anything.
      const how = request.lang !== undefined && request.touch !== undefined ? { lang: request.lang, touch: request.touch } : undefined;
      if (!this.cameSaid.has(connection.id)) this.count(cameCounts(request.since, how), now);
      this.cameSaid.add(connection.id);
      return;
    }
    if (request.type === "want") {
      // a hand up or down: the game whose rooms are listed stays the one it was
      connection.setState(stateWith(connection.state, "want", request.game));
      // counted for whoever runs the site: which game people came wanting. A hand that goes up and down without end is counted its few times.
      if (request.game !== null && request.game !== want && this.mayWrite("wanted", connection, config.wantCountLimit, now)) this.count([{ what: `wanted:${request.game}`, n: 1 }], now);
      return this.tellWanting(null, null, { id: connection.id, was: want });
    }
    if (request.type === "open") {
      // One of the hands that are enough is about to open the room: the first to say so has it, the others wait
      // for it on the list (`opener`). Only a hand that is up for the game is answered. Not kept through a sleep,
      // which comes ten seconds after the last word: longer than it is held.
      if (want !== request.game) return;
      const asked = opener(this.opening.get(request.game), now, config.wantOpenSeconds);
      this.opening.set(request.game, asked.until);
      const note: OpeningNote = { type: "opening", game: request.game, yours: asked.yours };
      connection.send(JSON.stringify(note));
      return;
    }
    connection.setState(stateWith(connection.state, "game", request.game));
    connection.send(this.message(now, request.game, this.counts(now)));
  }

  onClose(connection: Connection<ViewerState>): void {
    this.showPace.delete(connection.id);
    this.cameSaid.delete(connection.id);
    this.tellWatching(null, connection);
    this.tellWanting(null, connection);
  }

  /**
   * Tells the viewers how many hands are up for each game (`want.ts`): all
   * of them when that has changed, and `came`, who has just come, where any
   * are up (a page takes none to be up until it hears). `gone` has just left
   * and its hand is not counted. A hand is a connection's, not an address's:
   * two people in one house who both want a game are two. How many, never
   * whose; and none counted past `watchingMost`, as with those looking.
   * `moved` is the viewer whose hand has just gone up or down, with the game
   * it was up for before.
   */
  private tellWanting(came: Connection<ViewerState> | null, gone: Connection<ViewerState> | null, moved?: { id: string; was: GameId | undefined }): void {
    const viewers = [...this.getConnections<ViewerState>()].filter((viewer) => viewer.id !== gone?.id);
    const noteOf = (hands: readonly (GameId | undefined)[]): string => {
      const note: WantingNote = { type: "wanting", games: wantingOf(hands, config.watchingMost) };
      return JSON.stringify(note);
    };
    const data = noteOf(viewers.map((viewer) => viewer.state?.want));
    // After a sleep what was last told is not remembered: it is what was true before this coming, going or hand.
    const told =
      this.wantingTold ??
      noteOf([
        ...viewers.filter((viewer) => viewer.id !== came?.id).map((viewer) => (viewer.id === moved?.id ? moved.was : viewer.state?.want)),
        ...(gone === null ? [] : [gone.state?.want]),
      ]);
    this.wantingTold = data;
    const any = data !== noteOf([]);
    for (const viewer of viewers) if (data !== told || (viewer.id === came?.id && any)) viewer.send(data);
  }

  /** The meeting that is on at `now`, or else the next one (`meetNear`). A method of its own so that a test can set one. */
  meetNear(now: number): Meet | null {
    return meetNear(now, meets);
  }

  /**
   * Keeps a browser's word that it will come to the next meeting, or takes
   * it back (`going.ts`), and tells everyone looking how many are coming
   * now. Not for a meeting other than the one that is on or next; not a
   * second time for the same browser; and not past so many from one address
   * (`from`: what it is counted as, where the viewer came with one). None of
   * which is told to the viewer: their page counts its own word. Nor is a
   * word taken back more than a few times in a while by one sender: that
   * viewer alone is then told that their word stands (`ComingNote.mine`),
   * so that their page does not show it as taken back while it is counted.
   * A word newly given is counted in the day's numbers by its game, for
   * whoever runs the site to set against how many came.
   */
  private takeGoing(connection: Connection<ViewerState>, request: Extract<DirectoryRequest, { type: "going" }>, from: string | undefined, now: number): void {
    const near = this.meetNear(now);
    if (near === null || !mayAnswer(near, request.meet)) {
      // A word for a meeting that is not the one on or next by this clock (the page's clock is off, or the word is
      // an old one said again) is not taken, and the one who gave it is told: their page showed it as counted.
      if (request.on) {
        const note: ComingNote = { type: "coming", meet: request.meet, count: 0, more: false, not: request.meet };
        connection.send(JSON.stringify(note));
      }
      return;
    }
    // Nothing is waited for from here to the rows, so no other word comes between the count and the row.
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM going WHERE meet < ?", near.start);
    const given = sql.exec("SELECT 1 FROM going WHERE meet = ? AND who = ?", near.start, request.who).toArray().length > 0;
    if (request.on === given) return;
    if (request.on) {
      const fromHere = from === undefined ? 0 : sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM going WHERE meet = ? AND key = ?", near.start, from).one().n;
      if (!mayGiveAnother(fromHere, config.going)) return;
      sql.exec("INSERT INTO going (meet, who, key) VALUES (?, ?, ?)", near.start, request.who, from ?? null);
      this.count([{ what: `going:${near.game}`, n: 1 }], now);
    } else {
      // A word given and taken back without end is a row written and thrown away each time: taken back a few times, and then it stays.
      if (!this.mayWrite("going-back", connection, config.going.backLimit, now)) return this.tellComing(connection, now, true);
      sql.exec("DELETE FROM going WHERE meet = ? AND who = ?", near.start, request.who);
    }
    this.tellComing(null, now);
  }

  /**
   * Tells the viewers how many have said they will come to the meeting that
   * is on or next: all of them (`came` is `null`: the number has just
   * changed), or `came` alone, who has just come, where anyone has said so
   * (a page takes nobody to be coming until it hears). How many, never who.
   * With `stands`, `came` is told as well that their own word is among them:
   * it was not taken back.
   */
  private tellComing(came: Connection<ViewerState> | null, now: number, stands = false): void {
    const near = this.meetNear(now);
    if (near === null) return;
    const rows = this.ctx.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM going WHERE meet = ?", near.start).one().n;
    const note: ComingNote = { type: "coming", ...comingOf(near.start, rows, config.going), ...(stands ? { mine: true as const } : {}) };
    const data = JSON.stringify(note);
    if (came !== null) {
      if (rows > 0) came.send(data);
      return;
    }
    for (const viewer of this.getConnections<ViewerState>()) viewer.send(data);
  }

  /**
   * Tells the viewers how many of them there are, so that two people each
   * waiting in the lobby for a room to appear know of each other. `came`
   * has just come and is told whatever the number; the others are told only
   * when what is said changes, which past `watchingMost` it does not: a
   * crowd is not told of each coming and going. Nor is anyone told of a
   * second tab of someone already counted (`peopleLooking`), nor of someone
   * who looks from inside a room, who is not counted and is told the number
   * like the others (`inLobby`). `gone` has just left and is not counted. A
   * number and nothing else: who they are is not said.
   */
  private tellWatching(came: Connection<ViewerState> | null, gone: Connection<ViewerState> | null): void {
    const viewers = [...this.getConnections<ViewerState>()].filter((viewer) => viewer.id !== gone?.id);
    const noteOf = (looking: readonly Connection<ViewerState>[]): string => {
      const note: WatchingNote = { type: "watching", ...watchingOf(inLobby(looking.map(lookerOf)), config) };
      return JSON.stringify(note);
    };
    const data = noteOf(viewers);
    // After a sleep what was last told is not remembered: it is what was true before this coming or going.
    const told = this.watchingTold ?? noteOf([...viewers.filter((viewer) => viewer.id !== came?.id), ...(gone === null ? [] : [gone])]);
    this.watchingTold = data;
    for (const viewer of viewers) if (data !== told || viewer.id === came?.id) viewer.send(data);
  }

  /**
   * Passes a line a viewer said on to everyone looking at the list, the
   * speaker included (`lobby-chat.ts`). Nothing is kept: a line reaches
   * whoever is here when it is said, and costs the directory no write. The
   * name and the line are cleaned and cut, and the words strangers are not
   * shown are covered in both, as in a room on the list. A speaker who
   * talks too fast is told so and the line goes to nobody: counted by what
   * their address is counted as, so that more tabs bring no more lines.
   * With the line goes a number for its speaker (`speakerOf`), by which a
   * page can cover what one speaker says; it is made with a secret of the
   * directory's own, so that it tells nobody where the speaker comes from.
   */
  private async takeSay(connection: Connection<ViewerState>, request: Extract<DirectoryRequest, { type: "say" }>, now: number): Promise<void> {
    const line = lobbyLine(request.nick, request.text, config.chat, rooms, maskConfig);
    if (line === null) return;
    const sender = connection.state?.from ?? connection.id;
    // (the pace kept by sender is forgotten in sleep; what this connection has said is still with it)
    const paced = paceSay(this.sayPace.get(sender) ?? connection.state?.said, now, config.chat);
    this.sayPace.delete(sender);
    this.sayPace.set(sender, paced.pace);
    connection.setState({ ...(connection.state ?? {}), said: paced.pace });
    if (this.sayPace.size > SENDERS_REMEMBERED) {
      // those whose long window is over have nothing counted against them; past that, those written longest ago go
      for (const [other, kept] of this.sayPace) if (now - kept.long.since >= config.chat.sustained.windowSeconds * 1000) this.sayPace.delete(other);
      for (const other of this.sayPace.keys()) {
        if (this.sayPace.size <= SENDERS_REMEMBERED) break;
        this.sayPace.delete(other);
      }
    }
    if (!paced.ok) {
      const refusal: SayRefusal = { type: "not-said", reason: "too-fast" };
      connection.send(JSON.stringify(refusal));
      return;
    }
    const note: SaidNote = { type: "said", who: speakerOf(await this.speakerDigest(sender)), nick: line.nick, text: line.text, at: now };
    const data = JSON.stringify(note);
    const own = JSON.stringify({ ...note, mine: true } satisfies SaidNote);
    for (const viewer of this.getConnections<ViewerState>()) viewer.send(viewer.id === connection.id ? own : data);
  }

  /**
   * A digest of `sender` and the directory's secret, in hex: what a
   * speaker's number is taken from. The secret is made the first time
   * anyone speaks and kept, so that a speaker has one number through the
   * directory's sleeps.
   */
  private async speakerDigest(sender: string): Promise<string> {
    if (this.speakerSecret === null) {
      const sql = this.ctx.storage.sql;
      const kept = sql.exec<{ v: string }>("SELECT v FROM secrets WHERE name = 'speaker'").toArray()[0]?.v;
      // (written once, the first time anyone speaks: nothing is waited for between the reading and the writing)
      if (kept === undefined) sql.exec("INSERT INTO secrets (name, v) VALUES ('speaker', ?)", crypto.randomUUID());
      this.speakerSecret = kept ?? sql.exec<{ v: string }>("SELECT v FROM secrets WHERE name = 'speaker'").one().v;
    }
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${this.speakerSecret}:${sender}`));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  /**
   * Whether the sender on `connection` may have one more of `what` written
   * down now, when `limit` is how many in a while. The sender is what their
   * address is counted as, so that opening more connections brings no more;
   * where a connection came with no address (a test, a request from inside
   * the Worker) it is the connection. A refusal does not count against them.
   *
   * What they have done is counted here by the sender and kept with the
   * connection too, and the fuller of the two is gone by (`fuller`): the
   * first is forgotten when the directory sleeps, the second is not known to
   * the sender's other connections. A sender who sleeps the directory and
   * comes back on a new connection each time is held by neither, and by the
   * limits of a day alone.
   */
  private mayWrite(what: string, connection: Connection<ViewerState>, limit: MessageLimit, now: number): boolean {
    const key = `${what}:${connection.state?.from ?? connection.id}`;
    const before = fuller(this.senderPace.get(key)?.pace, connection.state?.paced?.[what], now, limit.windowSeconds);
    const paced = pace(before, now, limit.burst, limit.windowSeconds);
    // written last is kept longest: the order of the map is the order of writing
    this.senderPace.delete(key);
    this.senderPace.set(key, { pace: paced.pace, windowMs: limit.windowSeconds * 1000 });
    connection.setState({ ...(connection.state ?? {}), paced: { ...(connection.state?.paced ?? {}), [what]: paced.pace } });
    if (this.senderPace.size > SENDERS_REMEMBERED) {
      // those whose window has passed are forgotten, so that what is remembered is of the senders of the longest window;
      // where that is still too many, those written longest ago are, who are still counted by their connections
      for (const [other, kept] of this.senderPace) if (now - kept.pace.since >= kept.windowMs) this.senderPace.delete(other);
      for (const other of this.senderPace.keys()) {
        if (this.senderPace.size <= SENDERS_REMEMBERED) break;
        this.senderPace.delete(other);
      }
    }
    return paced.ok;
  }

  /**
   * Keeps a viewer's word about the game for whoever makes it to read
   * (`readInbox`), and tells the viewer that it was. Not when there is
   * nothing in it, when this viewer has sent their few for now, when the
   * day's words have all been taken, or where nobody could read it: none of
   * which is told apart to the viewer, who can only try again later.
   * Nothing of the viewer is kept, and the log gets that a word was kept,
   * never what it said.
   */
  private takeFeedback(connection: Connection<ViewerState>, request: Extract<DirectoryRequest, { type: "feedback" }>, now: number): void {
    const answer = (sent: boolean): void => {
      const said: FeedbackAnswer = { type: "feedback", sent };
      connection.send(JSON.stringify(said));
    };
    const limits = config.feedback;
    const text = normalizeFeedback(request.text, limits);
    if (text === null || !this.takesFeedback()) return answer(false);
    // By the address the viewer comes from, so that a new connection is not a new viewer. Asked last: a word with nothing in it,
    // or one nobody could read, is not one of the few a viewer may send.
    if (!this.mayWrite("feedback", connection, limits.viewerLimit, now)) return answer(false);
    // Nothing is waited for from here to the rows, so no other word comes between the count and the row.
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM feedback WHERE at <= ?", now - DAY_MS);
    if (sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM feedback").one().n >= limits.dayLimit) {
      console.log("feedback turned away: the day's words are all taken");
      return answer(false);
    }
    sql.exec("INSERT INTO feedback (at) VALUES (?)", now);
    sql.exec("INSERT INTO words (at, text, lang, build) VALUES (?, ?, ?, ?)", now, text, request.lang, request.build);
    // the latest so many are kept: the oldest make way
    sql.exec(TRIM_WORDS, limits.keep);
    console.log("feedback kept");
    answer(true);
  }

  /**
   * Sends whoever asked with the key the words that are kept, the latest
   * first, having thrown away the one they named if they named one. With no
   * key set, with a key that is not it, or after too many wrong keys from
   * everyone together in a while, the answer is that the inbox did not open,
   * and which of the three is not said. A wrong key is counted; the right
   * one is not, and after too many wrong ones it does not open either until
   * the while has passed: guessing is then no faster for being spread over
   * many connections, and the worst a stranger can do is keep the reader out
   * for that while.
   */
  private async readInbox(connection: Connection<ViewerState>, request: Extract<DirectoryRequest, { type: "inbox" }>, now: number): Promise<void> {
    const answer = (words: StoredWord[] | null): void => {
      const said: InboxAnswer = { type: "inbox", words };
      connection.send(JSON.stringify(said));
    };
    if (!(await this.opensWith(request.key, now))) return answer(null);
    const sql = this.ctx.storage.sql;
    if (request.drop !== undefined) sql.exec("DELETE FROM words WHERE id = ?", request.drop);
    const rows = sql
      .exec<{ id: number; at: number; text: string; lang: string; build: string; flag: string | null; fault: string | null }>("SELECT id, at, text, lang, build, flag, fault FROM words ORDER BY at DESC, id DESC")
      .toArray();
    answer(
      rows.map((row) => {
        const word: StoredWord = { id: row.id, at: row.at, text: row.text, lang: isLang(row.lang) ? row.lang : ("en" as const), build: row.build };
        const flag = row.flag === null ? null : flagOf(row.flag);
        if (flag !== null) word.flag = flag;
        const fault = row.fault === null ? null : parseFaultNote(row.fault);
        if (fault !== null) word.fault = fault;
        return word;
      }),
    );
  }

  /**
   * Keeps a player pointed out in a room (`Flag`) among the words about the
   * game, for whoever makes it to read with them. Not where nobody could
   * read it, nor once the day's flags from every room together have all been
   * taken: a room that flagged without end would otherwise push what players
   * wrote out of what is kept. The log gets that one was kept, never who.
   */
  private takeFlag(flag: Flag, now: number): void {
    if (!this.takesFeedback()) return;
    const sql = this.ctx.storage.sql;
    if (sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM words WHERE flag IS NOT NULL AND at > ?", now - DAY_MS).one().n >= flags.dayLimit) {
      console.log("a flag turned away: the day's flags are all taken");
      return;
    }
    sql.exec("INSERT INTO words (at, text, lang, build, flag) VALUES (?, ?, ?, ?, ?)", now, flag.lines.join("\n"), "", "", JSON.stringify({ nick: flag.nick, game: flag.game }));
    sql.exec(TRIM_WORDS, config.feedback.keep);
    console.log("a flag kept");
  }

  /**
   * Keeps what a viewer's page says went wrong in it (`fault.ts`) among the
   * words about the game, for whoever makes it to read with them. A fault
   * already kept from the same build is not kept twice: its count goes up
   * and its time, screen and browser become those of this one, and it is
   * read and kept as the latest (by its time: a fault that keeps coming is
   * the last to make way, not the first). Not where
   * nobody could read it, when this sender has sent their few for now, nor
   * once the day's faults from everyone together have all been taken: each
   * is a row written, and a page that is not ours could send them without
   * end. The sender is the address the page comes from, so that opening
   * more connections sends no more. Nothing is answered, and the log gets
   * that one was kept, never what it said.
   */
  private takeFault(connection: Connection<ViewerState>, request: Extract<DirectoryRequest, { type: "fault" }>, now: number): void {
    if (!this.takesFeedback()) return;
    const limits = config.faults;
    if (!this.mayWrite("fault", connection, limits.senderLimit, now)) return;
    // Nothing is waited for from here to the rows, so no other fault comes between the count and the row.
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM faulted WHERE at <= ?", now - DAY_MS);
    if (sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM faulted").one().n >= limits.dayLimit) {
      console.log("a fault turned away: the day's faults are all taken");
      return;
    }
    sql.exec("INSERT INTO faulted (at) VALUES (?)", now);
    const { where, browser } = request.fault;
    const text = faultText(request.fault);
    const known = sql.exec<{ id: number; fault: string }>("SELECT id, fault FROM words WHERE fault IS NOT NULL AND text = ? AND build = ? LIMIT 1", text, request.build).toArray()[0];
    const note: FaultNote = { where, browser, n: (known === undefined ? 0 : (parseFaultNote(known.fault)?.n ?? 0)) + 1 };
    if (known !== undefined) {
      sql.exec("UPDATE words SET at = ?, lang = ?, fault = ? WHERE id = ?", now, request.lang, JSON.stringify(note), known.id);
    } else {
      sql.exec("INSERT INTO words (at, text, lang, build, fault) VALUES (?, ?, ?, ?, ?)", now, text, request.lang, request.build, JSON.stringify(note));
      // The latest so many faults are kept, counted apart from what players wrote: neither pushes the other out. The latest
      // by when each last came, not by when it first did: the fault that comes most often is otherwise the first thrown away.
      sql.exec("DELETE FROM words WHERE fault IS NOT NULL AND id NOT IN (SELECT id FROM words WHERE fault IS NOT NULL ORDER BY at DESC, id DESC LIMIT ?)", limits.keep);
    }
    console.log("a fault kept");
  }

  /**
   * Whether `key` opens what is kept for whoever makes the game: the inbox
   * and the numbers. Not with no key set, with a key that is not it, or
   * after too many wrong keys from everyone together in a while (see
   * {@link readInbox}); a wrong one is counted.
   */
  private async opensWith(key: string, now: number): Promise<boolean> {
    const kept = this.inboxKey();
    if (kept === null) return false;
    const limit = config.feedback.readLimit;
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM misses WHERE at <= ?", now - limit.windowSeconds * 1000);
    if (sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM misses").one().n >= limit.burst) return false;
    if (await sameKey(key, kept)) return true;
    sql.exec("INSERT INTO misses (at) VALUES (?)", now);
    console.log("inbox not opened: a wrong key");
    return false;
  }

  /**
   * Sends whoever asked with the key the site's numbers by the day, the
   * latest day first, as many days as are kept; or, where the key does not
   * open them, that they were not given (as with the inbox, and counted with
   * it).
   */
  private async readNumbers(connection: Connection<ViewerState>, key: string, now: number): Promise<void> {
    const answer = (days: DayNumbers[] | null): void => {
      const said: NumbersAnswer = { type: "numbers", days };
      connection.send(JSON.stringify(said));
    };
    if (!(await this.opensWith(key, now))) return answer(null);
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM numbers WHERE day < ?", firstKept(dayOf(now, numbers), numbers));
    const days = new Map<number, DayNumbers>();
    for (const row of sql.exec<{ day: number; what: string; n: number }>("SELECT day, what, n FROM numbers ORDER BY day DESC").toArray()) {
      const day = days.get(row.day) ?? { day: row.day, counts: {} };
      day.counts[row.what] = row.n;
      days.set(row.day, day);
    }
    answer([...days.values()]);
  }

  /** Adds `counts` to the numbers of the day `now` is on. */
  private count(counts: readonly Count[], now: number): void {
    const day = dayOf(now, numbers);
    try {
      for (const { what, n, most } of counts) {
        if (most === true) {
          // A most that is no more than the one last written here is the same row written again: left alone.
          // What was last written is forgotten when the directory sleeps, and the next is then written once.
          const kept = this.mostKept.get(what);
          if (kept !== undefined && kept.day === day && n <= kept.n) continue;
        }
        this.ctx.storage.sql.exec(
          most === true
            ? "INSERT INTO numbers (day, what, n) VALUES (?, ?, ?) ON CONFLICT(day, what) DO UPDATE SET n = MAX(n, excluded.n)"
            : "INSERT INTO numbers (day, what, n) VALUES (?, ?, ?) ON CONFLICT(day, what) DO UPDATE SET n = n + excluded.n",
          day,
          what,
          n,
        );
        if (most === true) this.mostKept.set(what, { day, n });
      }
    } catch (error) {
      // The numbers are for whoever runs the site: no visitor is kept from the list, and no room from its
      // answer, because one could not be written. What was not written is lost.
      this.sayNotCounted(error);
    }
  }

  /** Says in the log that something could not be counted: once for a run of failures, not at every one. */
  private sayNotCounted(error: unknown): void {
    const now = Date.now();
    if (now - this.notCountedSaidAt < NOT_COUNTED_SAY_EVERY_MS) return;
    this.notCountedSaidAt = now;
    console.error("the directory could not count", error);
  }

  /**
   * Counts someone who has just come to the lobby: a visit, in its hour,
   * and one more person where what their address is counted as (`key`) has
   * not come today; with no address, a person each time. What addresses
   * were counted as on days before today is thrown away here: it is kept to
   * count a person once in a day and for nothing else.
   */
  private countVisit(key: string | null, now: number): void {
    const day = dayOf(now, numbers);
    const sql = this.ctx.storage.sql;
    let fresh = false;
    try {
      sql.exec("DELETE FROM seen WHERE day < ?", day);
      fresh = key === null || sql.exec("SELECT 1 FROM seen WHERE day = ? AND key = ?", day, key).toArray().length === 0;
      if (fresh && key !== null) sql.exec("INSERT INTO seen (day, key) VALUES (?, ?)", day, key);
    } catch (error) {
      // Nothing can be written (the day's allowance of writes is spent): the visit is still counted if it can be, as
      // nobody new, and whoever came is shown the list all the same.
      this.sayNotCounted(error);
    }
    const looking = inLobby([...this.getConnections<ViewerState>()].map(lookerOf));
    this.count(visitCounts(now, fresh, looking, numbers), now);
  }

  /** Whether a word about the game is taken here: where there is a key to read it with. */
  takesFeedback(): boolean {
    return this.inboxKey() !== null;
  }

  /** The key the inbox opens with, or `null` where none is set: see `inbox.ts`. A method of its own so that a test can set one. */
  inboxKey(): string | null {
    return inboxKey(this.env as unknown as InboxEnv);
  }

  /**
   * What a room asks of the directory, from inside the Worker: at
   * `MAKE_PATH` whether one more room may be made, at `COUNT_PATH` to count
   * something that happened in it, and anywhere else its report, how to
   * list it or that it is off the list.
   */
  async onRequest(request: Request): Promise<Response> {
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return new Response("Bad Request", { status: 400 });
    }
    const path = new URL(request.url).pathname;
    if (path === MAKE_PATH) return this.answerMake(raw);
    if (path === COUNT_PATH) {
      const event = parseRoomEvent(raw);
      if (event === null) return new Response("Bad Request", { status: 400 });
      const now = Date.now();
      // a game that began while a meeting for it is on is counted as one the meeting brought about
      this.count(countsOf(event, atMeet(event, this.meetNear(now))), now);
      return new Response(null, { status: 204 });
    }
    if (path === FLAG_PATH) {
      const flag = parseFlag(raw, { lines: flags.lines, lineLength: chatConfig.maxLength, nickLength: rooms.nickMaxLength });
      if (flag === null) return new Response("Bad Request", { status: 400 });
      this.takeFlag(flag, Date.now());
      return new Response(null, { status: 204 });
    }
    const report = parseReport(raw, rooms);
    if (report === null) return new Response("Bad Request", { status: 400 });

    const now = Date.now();
    if (report.listing === null) {
      this.entries.delete(report.code);
      this.ctx.storage.sql.exec("DELETE FROM rooms WHERE code = ?", report.code);
    } else {
      this.entries.set(report.code, { listing: report.listing, updatedAt: now });
      this.ctx.storage.sql.exec(
        "INSERT INTO rooms (code, v, updated_at) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at",
        report.code,
        JSON.stringify(report.listing),
        now,
      );
    }
    this.forgetStale(now);
    this.forgetBeyondLimit();
    this.tellViewers(now);
    return new Response(null, { status: 204 });
  }

  /**
   * Whether one more room may be made from the address in `raw` (`{ from }`),
   * answered as `{ ok }`; a yes is counted as a room made. A no is not
   * counted, so asking on does not push the day an address may make one again.
   */
  private async answerMake(raw: unknown): Promise<Response> {
    const from = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>).from : undefined;
    if (typeof from !== "string" || from === "" || from.length > ADDRESS_MAX_LENGTH) {
      return new Response("Bad Request", { status: 400 });
    }
    const key = await keyOf(from);
    // From here to the answer nothing is waited for, so no other room's question comes between the count and the row.
    const now = Date.now();
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM made WHERE at <= ?", now - makeMemoryMs(config.makeLimits));
    const madeAt = sql.exec<{ at: number }>("SELECT at FROM made WHERE key = ?", key).toArray().map((row) => row.at);
    const ok = mayMakeAnother(madeAt, now, config.makeLimits);
    if (ok) sql.exec("INSERT INTO made (key, at) VALUES (?, ?)", key, now);
    return Response.json({ ok });
  }

  /** Drops entries whose rooms have been silent too long: a room's last word can be lost. */
  private forgetStale(now: number): void {
    for (const [code, entry] of this.entries) {
      if (!isStale(entry.updatedAt, now, config)) continue;
      this.entries.delete(code);
      this.ctx.storage.sql.exec("DELETE FROM rooms WHERE code = ?", code);
    }
  }

  /** Keeps no more entries than the limit: past it, the rooms heard from longest ago go. */
  private forgetBeyondLimit(): void {
    for (const code of beyondLimit(this.entries, config)) {
      this.entries.delete(code);
      this.ctx.storage.sql.exec("DELETE FROM rooms WHERE code = ?", code);
    }
  }

  /** Sends every viewer the list as it now stands: each the rooms of the game they asked for. */
  private tellViewers(now: number): void {
    const counts = this.counts(now);
    // one list is made for each game asked for, however many are looking at it
    const lists = new Map<GameId | null, string>();
    for (const connection of this.getConnections<ViewerState>()) {
      const game = this.gameOf(connection);
      let list = lists.get(game);
      if (list === undefined) {
        list = this.message(now, game, counts);
        lists.set(game, list);
      }
      connection.send(list);
    }
  }

  /** The game whose rooms a viewer asked for; `null` for every game, and for a game there no longer is. */
  private gameOf(connection: Connection<ViewerState>): GameId | null {
    const game = connection.state?.game;
    return isGameId(game) ? game : null;
  }

  /** How many rooms of each game there are. */
  private counts(now: number): DirectoryMessage["counts"] {
    return countRooms([...this.entries.values()], now, config);
  }

  /** The list as sent to a viewer of `game`, or of every game. */
  private message(now: number, game: GameId | null, counts: DirectoryMessage["counts"]): string {
    const message: DirectoryMessage = { type: "rooms", rooms: listRooms([...this.entries.values()], now, config, game), of: game, counts, build: BUILD, feedback: this.takesFeedback() };
    return JSON.stringify(message);
  }
}
