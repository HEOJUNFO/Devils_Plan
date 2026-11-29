/**
 * Chat in the lobby: what the people looking at the list of rooms say to
 * each other while they wait for a room or for someone to play with.
 *
 * Design: design/lobby-chat.md. The directory passes a line on to whoever is
 * looking at the list when it is said, and keeps none (as a room keeps none:
 * `chat.ts`). Whoever reads it did not choose who else is there, so a line
 * and the name it is said under are cleaned and covered as they are in a
 * room on the list (`mask.ts`), and one speaker may say fewer and shorter
 * lines than in a room. Pure functions over plain data.
 */
import { normalizeChat, paceChat, type ChatConfig, type ChatPace } from "./chat";
import { normalizeNick, type RoomConfig } from "./lobby";
import { maskLine, type MaskConfig } from "./mask";

/** How long a line may be and how fast one speaker may talk. Loaded from `chat` of `directory-config.json`. */
export type LobbyChatConfig = ChatConfig;

/** A line as it is passed on: the name it is said under, and what was said. */
export interface LobbyLine {
  nick: string;
  text: string;
}

/**
 * What a viewer's line is passed on as: the name and the words, each one
 * line with no control characters, cut to its length, with the words that
 * strangers are not shown covered. `null` where either is not text or
 * nothing is left of it.
 */
export function lobbyLine(rawNick: unknown, rawText: unknown, config: LobbyChatConfig, rooms: RoomConfig, mask: MaskConfig): LobbyLine | null {
  if (typeof rawNick !== "string" || typeof rawText !== "string") return null;
  const nick = normalizeNick(rawNick, rooms);
  const text = normalizeChat(rawText, config);
  if (nick === null || text === null) return null;
  return { nick: maskLine(nick, mask), text: maskLine(text, mask) };
}

/**
 * Whether a speaker whose pace so far is `previous` may say a line at `now`,
 * and their pace afterwards: counted in a short window and in a long one, as
 * in a room (`paceChat`), by the lobby's own numbers.
 */
export function paceSay(previous: ChatPace | undefined, now: number, config: LobbyChatConfig): { ok: boolean; pace: ChatPace } {
  return paceChat(previous, now, config);
}

/** How many hex digits of a digest make a speaker's number: 32 bits, which a page holds exactly. */
const SPEAKER_DIGITS = 8;

/**
 * The number a speaker is known by on the pages that hear them, so that a
 * page can cover what one speaker says (`hidden`, in the page): the start of
 * `digest`, a hex digest the directory makes of who is speaking and a secret
 * of its own. It says nothing of the speaker to anyone without the secret,
 * and is the same for as long as they come from the same place. 0 for what
 * is no digest.
 */
export function speakerOf(digest: string): number {
  const start = digest.slice(0, SPEAKER_DIGITS);
  return /^[0-9a-f]+$/iu.test(start) ? Number.parseInt(start, 16) : 0;
}
