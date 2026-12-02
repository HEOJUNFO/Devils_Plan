/**
 * Leaving a game that is being played: what it costs, and who is kept out
 * for it (design/leave-penalty.md).
 *
 * A player who presses the way out of a game others are still playing hands
 * their seat to the room, and the others play on against it. That costs the
 * leaver a short time out: the room does not let them back in, and their
 * page goes into no other room meanwhile. A line that drops costs nothing,
 * nor does leaving a waiting room, a game that is over, or a game nobody
 * else is playing.
 *
 * Pure, so the same reckoning is unit-tested directly and run in the room.
 */

/** How long leaving costs, and how many leavers a room remembers (`quit-config.json`). */
export interface QuitConfig {
  /** Seconds a player who left a game being played is kept out. */
  seconds: number;
  /** The most leavers a room remembers at once: the latest. */
  keep: number;
}

/**
 * A player who left a game being played. `token` is a browser's, not a
 * person's: this keeps out whoever does not go to the trouble of a new one,
 * and no more than that (as the room's list of those its host sent out).
 */
export interface Quit {
  token: string;
  /** The moment they may come in again, in ms since the epoch. */
  until: number;
}

/**
 * How many seconds leaving now would keep the player holding `token` out
 * for: the time out while they have a place in a game that is being played
 * and someone else who has one is connected, and 0 otherwise.
 *
 * `game` is the room's game (`null` for none): whether it is being played,
 * and whether it holds a place for a token. A bot holds none, nor does
 * someone who watches, sits out or came in after it began, so a game played
 * alone or with bots costs nothing to leave. `connected` is the tokens of
 * the room's players who are connected now.
 */
export function quitCost(
  game: { running: boolean; holds: (token: string) => boolean } | null,
  connected: ReadonlySet<string>,
  token: string,
  config: QuitConfig,
): number {
  if (game === null || !game.running || !game.holds(token)) return 0;
  for (const other of connected) if (other !== token && game.holds(other)) return config.seconds;
  return 0;
}

/**
 * `quits` with the player holding `token` on it as having left at `now`:
 * kept out for the time out from now, whatever was left of an earlier one.
 * Those whose time out is over are dropped, and of the rest the latest
 * `keep` stay. The list given is not modified.
 */
export function withQuit(quits: readonly Quit[] | undefined, token: string, now: number, config: QuitConfig): Quit[] {
  const kept = (quits ?? []).filter((quit) => quit.token !== token && quit.until > now);
  return [...kept, { token, until: now + config.seconds * 1000 }].slice(-config.keep);
}

/**
 * How many seconds the player holding `token` is still kept out for at
 * `now`, rounded up to a whole second; 0 for someone who is not, or no
 * longer.
 */
export function quitWait(quits: readonly Quit[] | undefined, token: string, now: number): number {
  const quit = quits?.find((each) => each.token === token);
  return quit === undefined || quit.until <= now ? 0 : Math.ceil((quit.until - now) / 1000);
}
