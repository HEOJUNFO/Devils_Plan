/**
 * The rules of 달라진 그림 찾기 (Spot the Difference), the show's second
 * exile match.
 *
 * Design: design/games/spot-the-difference.md. A round shows a picture for
 * three minutes. It disappears, and ten seconds later an altered picture
 * appears that differs from it in five places. Everyone has two minutes to
 * mark those places with an X, five marks at most, and earns a point for
 * each difference marked. After three rounds the most points win. Players
 * level at the top play further rounds among themselves, with two minutes
 * to look, until one is ahead (the show did so for the two at the bottom,
 * where its game was decided).
 *
 * The pictures are made by the room for every round (`scene.ts`). The
 * altered one is not sent while the original is shown, and where the two
 * differ not before the round is scored.
 *
 * Everything here is a pure function of what it is given. A state is plain
 * JSON; it holds what has not been shown yet, so only {@link viewFor} of it
 * is ever sent.
 */
import { randomSource, seedFrom } from "../../game/rng";
import { PICTURE_H, PICTURE_W, THEMES, type Box, type Scene, type ThemeId } from "./picture";
import { CHANGES, makeScene, type Change } from "./scene";

/** The numbers of the game. The times to look, to wait and to mark, the five differences, the five marks and the three rounds are the show's; the rest is filled in for a room (the design says so). */
export interface SpotConfig {
  /** Seconds the original picture is shown, in the game's own rounds and in a further round. */
  lookSeconds: number;
  tiebreakLookSeconds: number;
  /** Seconds between the original picture and the altered one. */
  gapSeconds: number;
  /** Seconds to mark the differences. */
  markSeconds: number;
  /** How many places the two pictures differ in, and how many marks a player has. */
  differences: number;
  marks: number;
  /** How many rounds a game has. */
  rounds: number;
  /** Seconds the differences are on show after a round. */
  revealSeconds: number;
  /** How many further rounds players level at the top play at most; after them they share the place. */
  tiebreaks: number;
  /** About how many things the picture of each round has, and of a further round. */
  things: number[];
  tiebreakThings: number;
  /** How many pixels beside a difference a mark may be and still be on it. */
  reach: number;
  /** How far apart two things of a picture stand at least, in pixels. */
  gap: number;
  /** How many pixels a difference changes at least. */
  minChanged: number;
  /** How often each way of differing is taken, against the others. */
  changes: Record<Change, number>;
  minPlayers: number;
  maxPlayers: number;
}

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);

/** Whether a game can be played with `config`. */
export function isValidConfig(config: SpotConfig): boolean {
  const counts = [config.differences, config.marks, config.rounds, config.minPlayers, config.maxPlayers, config.tiebreakThings, config.minChanged];
  if (!counts.every((each) => isWhole(each) && each >= 1)) return false;
  if (!(config.lookSeconds > 0) || !(config.tiebreakLookSeconds > 0) || !(config.markSeconds > 0) || !(config.gapSeconds >= 0) || !(config.revealSeconds > 0)) return false;
  if (!isWhole(config.tiebreaks) || config.tiebreaks < 0 || !isWhole(config.reach) || config.reach < 0 || !isWhole(config.gap) || config.gap < 1) return false;
  if (!Array.isArray(config.things) || config.things.length !== config.rounds) return false;
  // a picture has things enough to change some and leave more as they were
  if (![...config.things, config.tiebreakThings].every((each) => isWhole(each) && each >= config.differences * 3)) return false;
  if (typeof config.changes !== "object" || config.changes === null) return false;
  if (!CHANGES.every((how) => typeof config.changes[how] === "number" && config.changes[how] >= 0) || !CHANGES.some((how) => config.changes[how] > 0)) return false;
  return config.minPlayers >= 2 && config.maxPlayers >= config.minPlayers;
}

/** Where a game stands: the original picture is shown, the pause after it, the altered picture is out to be marked, the differences are on show, or the game is over. */
export type SpotPhase = "look" | "wait" | "mark" | "reveal" | "ended";

/** Why a game is over: played to its end, too few of its players left, or nobody left to go on with it. */
export type SpotEnd = "played" | "left" | "abandoned";

/** A mark: where on the picture the middle of the X is. */
export type Mark = [number, number];

/** What a player marked in a round, which of the marks were on a difference, and how many differences they found. */
export interface RoundResult {
  player: number;
  marks: Mark[];
  hits: boolean[];
  points: number;
}

/** Something that happened, as everyone is told it. */
export type SpotEvent =
  /** A round began; `tiebreak` is 0 in the game's own rounds, and counts the further ones from 1. */
  | { type: "round"; round: number; tiebreak: number }
  /** A player has looked enough at the original picture. */
  | { type: "ready"; player: number }
  /** A player has marked what they mean to. */
  | { type: "done"; player: number }
  | { type: "scored"; round: number; tiebreak: number; points: { player: number; points: number }[] }
  /** These players are level at the top and play on. */
  | { type: "tied"; players: number[] }
  | { type: "ended"; reason: SpotEnd };

/** How many of the latest events a state keeps. */
export const HISTORY_KEPT = 24;
/** How many of the room's unguessable numbers a state keeps, for the pictures it makes: four a round. */
const SPARE_KEPT = 64;
/** How often a pair of pictures is asked for before the game gives up: chance leaves too few things to change about once in thousands. */
const SCENE_TRIES = 200;

/** One game, as the room stores it. It holds a picture not yet shown and where the pictures differ: send only {@link viewFor} of it. */
export interface SpotState {
  version: 1;
  /** The players, by the number each is known by, in the order of their numbers. */
  players: number[];
  /** Those of them who have left the room. */
  gone: number[];
  /** Which round is being played, from 1; the further rounds of those level at the top are counted on. */
  round: number;
  /** 0 in the game's own rounds; which further round this is, from 1. */
  tiebreak: number;
  phase: SpotPhase;
  /** Who marks in this round: everyone, or in a further round those who are level. */
  playing: number[];
  /** The round's two pictures. The altered one is not sent while the original is shown. */
  original: Scene;
  altered: Scene;
  /** The part of the picture each difference is in. Not sent until the round is scored. */
  spots: Box[];
  /** Who has looked enough at the original picture. */
  ready: number[];
  /** What has been marked in the round being played. Each is its player's alone until the round is scored. */
  marks: { player: number; at: Mark[]; done: boolean }[];
  /** The round last scored. */
  results: RoundResult[];
  /** Each player's points in the game's own rounds. */
  scores: { player: number; rounds: number[] }[];
  /** The grounds this game's pictures have had: the next has another while there is one. */
  used: ThemeId[];
  /** Those who fell behind in a further round, group by group in the order they did. */
  dropped: number[][];
  /** When the last thing was done, in ms since the epoch. */
  at: number;
  /** When the step being played is over, in ms since the epoch; `null` once the game is over. */
  until: number | null;
  /** Numbers nobody could have guessed, for the pictures the room makes. Never sent. */
  spare: number[];
  /** The state of the game's own random sequence. */
  rng: number;
  /** The latest things that happened, and how many have happened in all. */
  history: SpotEvent[];
  events: number;
  /** Why the game is over; `null` while it is played. */
  ended: SpotEnd | null;
}

/** What a player can ask: I have looked enough, mark here, take that mark away, I have marked what I mean to. */
export type SpotAction = { type: "ready" } | { type: "mark"; x: number; y: number } | { type: "unmark"; mark: number } | { type: "done" };

/** Why something asked was refused. */
export type SpotRefusal =
  /** No original picture is shown now. */
  | "not-looking"
  /** No altered picture is out to be marked now. */
  | "not-marking"
  /** The player is not one of those who mark in this round. */
  | "not-playing"
  /** The player has said so before. */
  | "already-ready"
  /** The player has marked what they meant to: the marks stay as they are. */
  | "already-done"
  /** The player has as many marks as a round allows. */
  | "no-marks-left"
  /** A place that is not on the picture. */
  | "off-picture"
  /** A mark the player has not made. */
  | "no-such-mark"
  /** Not something a player can ask. */
  | "bad-action"
  /** The game is over. */
  | "game-over";

export type SpotResult = { ok: true; state: SpotState } | { ok: false; reason: SpotRefusal };

/** Why a game was not started. */
export type SpotStartRefusal = "bad-config" | "too-few" | "too-many" | "bad-players";

/** A game as one player sees it. */
export interface SpotView {
  phase: SpotPhase;
  /** The number of the player this is for; `null` for someone watching. */
  you: number | null;
  players: number[];
  round: number;
  tiebreak: number;
  playing: number[];
  /** The original picture, while it is shown and again once the round is scored; `null` between. */
  original: Scene | null;
  /** The altered picture, from the moment it is out; `null` before. */
  altered: Scene | null;
  /** Where the two differ, once the round is scored; `null` before. */
  spots: Box[] | null;
  /** Who has looked enough (while the original is shown), or marked what they mean to (while the altered one is out). */
  ready: number[];
  /** How many marks each of those who mark has made in the round being played. */
  marked: { player: number; marks: number }[];
  /** This player's marks in the round being played, and whether they have said they are done; `null` for someone who does not mark in it. */
  mine: { marks: Mark[]; done: boolean } | null;
  /** What everyone marked in the round last scored, once it is; `null` before. */
  results: RoundResult[] | null;
  /** Each player's points in the game's own rounds, and their sum. */
  totals: { player: number; rounds: number[]; total: number }[];
  /** How the game ended for each player, once it was played to its end. */
  places: { player: number; place: number }[] | null;
  history: SpotEvent[];
  events: number;
  ended: SpotEnd | null;
}

const copyOf = (scene: Scene): Scene => ({ theme: scene.theme, things: scene.things.map((thing) => ({ ...thing, tints: [...thing.tints] })) });

function clone(state: SpotState): SpotState {
  return {
    ...state,
    gone: [...state.gone],
    playing: [...state.playing],
    spots: state.spots.map((spot) => [...spot] as Box),
    ready: [...state.ready],
    marks: state.marks.map((each) => ({ player: each.player, at: each.at.map((mark) => [...mark] as Mark), done: each.done })),
    scores: state.scores.map((each) => ({ player: each.player, rounds: [...each.rounds] })),
    used: [...state.used],
    dropped: state.dropped.map((each) => [...each]),
    spare: [...state.spare],
    history: [...state.history],
  };
}

/** Records something that happened, at `now`. `state` is changed. */
function tell(state: SpotState, event: SpotEvent, now?: number): void {
  if (now !== undefined) state.at = now;
  state.history.push(event);
  if (state.history.length > HISTORY_KEPT) state.history.splice(0, state.history.length - HISTORY_KEPT);
  state.events += 1;
}

/**
 * Numbers in [0, 1) for what the room makes: by a number nobody could have
 * guessed while one is left (`chanceOf` in `rng.ts` says why not from the
 * game's own sequence), then from that sequence. `state` is changed as they
 * are drawn.
 */
function drawer(state: SpotState): () => number {
  return () => {
    const word = state.spare.shift();
    if (word !== undefined) return (word >>> 0) / 4294967296;
    const source = randomSource(state.rng);
    const value = source.next();
    state.rng = source.state;
    return value;
  };
}

/**
 * Numbers in [0, 1) for one round's pictures, as many as are asked for, out
 * of four of the numbers {@link drawer} gives. A picture takes hundreds of
 * numbers and the room gives a game 256 that nobody could have guessed: four
 * of them, as the state of a sequence of its own (xoshiro128**), are as hard
 * to guess as all the numbers drawn from it. `state` is changed.
 */
function roundDrawer(state: SpotState): () => number {
  const draw = drawer(state);
  const word = (): number => Math.floor(draw() * 4294967296) >>> 0;
  let [a, b, c, d] = [word(), word(), word(), word()];
  // (a sequence of nothing but zeros stays there)
  if ((a | b | c | d) === 0) d = 1;
  const turned = (value: number, by: number): number => ((value << by) | (value >>> (32 - by))) >>> 0;
  return () => {
    const out = Math.imul(turned(Math.imul(b, 5) >>> 0, 7), 9) >>> 0;
    const shifted = (b << 9) >>> 0;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= shifted;
    d = turned(d >>> 0, 11);
    [a, b, c] = [a >>> 0, b >>> 0, c >>> 0];
    return out / 4294967296;
  };
}

/** How long the original picture of the round `state` is in is shown, in ms. */
export const lookMs = (state: Pick<SpotState, "tiebreak">, config: Pick<SpotConfig, "lookSeconds" | "tiebreakLookSeconds">): number =>
  (state.tiebreak === 0 ? config.lookSeconds : config.tiebreakLookSeconds) * 1000;

/** What a pair of pictures is made by, of the game's numbers. */
export const sceneRules = (config: Pick<SpotConfig, "differences" | "minChanged" | "reach" | "gap" | "changes">) => ({
  differences: config.differences,
  minChanged: config.minChanged,
  // a mark is on one difference at most
  apart: config.reach * 2 + 2,
  gap: config.gap,
  changes: config.changes,
});

/**
 * Begins a round: its two pictures are made, on a ground no earlier round
 * of the game had while there is one, and the original is shown from now.
 * `state` is changed.
 */
function openRound(state: SpotState, now: number, config: SpotConfig): void {
  const random = roundDrawer(state);
  let fresh = THEMES.filter((theme) => !state.used.includes(theme));
  if (fresh.length === 0) {
    state.used = [];
    fresh = [...THEMES];
  }
  const theme = fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))];
  const things = state.tiebreak === 0 ? config.things[Math.min(state.round, config.things.length - 1)] : config.tiebreakThings;
  let made = makeScene(random, theme, things, sceneRules(config));
  for (let tries = 1; made === null && tries < SCENE_TRIES; tries++) made = makeScene(random, theme, things, sceneRules(config));
  if (made === null) throw new Error("no picture could be made");
  state.round += 1;
  state.phase = "look";
  // (a further round is for those level at the top, whom `advance` has named)
  if (state.tiebreak === 0) state.playing = [...state.players];
  state.original = made.original;
  state.altered = made.altered;
  state.spots = made.spots;
  state.ready = [];
  state.marks = state.playing.map((player) => ({ player, at: [], done: false }));
  state.results = [];
  state.used.push(theme);
  state.until = now + lookMs(state, config);
  tell(state, { type: "round", round: state.round, tiebreak: state.tiebreak }, now);
}

/** Starts a game for `players`. */
export function createGame(
  start: { players: readonly number[]; seed: number; now: number; chance?: readonly number[] },
  config: SpotConfig,
): { ok: true; state: SpotState } | { ok: false; reason: SpotStartRefusal } {
  if (!isValidConfig(config)) return { ok: false, reason: "bad-config" };
  if (!Array.isArray(start.players) || !start.players.every((player) => isWhole(player) && player >= 0)) return { ok: false, reason: "bad-players" };
  if (new Set(start.players).size !== start.players.length) return { ok: false, reason: "bad-players" };
  if (start.players.length < config.minPlayers) return { ok: false, reason: "too-few" };
  if (start.players.length > config.maxPlayers) return { ok: false, reason: "too-many" };
  const players = [...start.players].sort((a, b) => a - b);
  const state: SpotState = {
    version: 1,
    players,
    gone: [],
    round: 0,
    tiebreak: 0,
    phase: "look",
    playing: [...players],
    original: { theme: THEMES[0], things: [] },
    altered: { theme: THEMES[0], things: [] },
    spots: [],
    ready: [],
    marks: [],
    results: [],
    scores: players.map((player) => ({ player, rounds: [] })),
    used: [],
    dropped: [],
    at: start.now,
    until: null,
    spare: (start.chance ?? []).slice(0, SPARE_KEPT).map((word) => word >>> 0),
    rng: seedFrom(start.seed),
    history: [],
    events: 0,
    ended: null,
  };
  openRound(state, start.now, config);
  return { ok: true, state };
}

/** What a player sent, as an action; `null` for anything else. Whether it can be done is the game's to say. */
export function parseAction(raw: unknown): SpotAction | null {
  if (typeof raw !== "object" || raw === null) return null;
  const data = raw as Record<string, unknown>;
  if (data.type === "ready" || data.type === "done") return { type: data.type };
  if (data.type === "mark") return isWhole(data.x) && isWhole(data.y) ? { type: "mark", x: data.x, y: data.y } : null;
  if (data.type === "unmark") return isWhole(data.mark) ? { type: "unmark", mark: data.mark } : null;
  return null;
}

/**
 * Who the game waits for: while the original is shown, those of the round
 * who are in the room and have not said they have looked enough; while the
 * altered picture is out, those who have not said they are done.
 */
export function awaited(state: Pick<SpotState, "phase" | "playing" | "ready" | "marks" | "gone">): number[] {
  const here = state.playing.filter((player) => !state.gone.includes(player));
  if (state.phase === "look") return here.filter((player) => !state.ready.includes(player));
  if (state.phase === "mark") return here.filter((player) => state.marks.find((each) => each.player === player)?.done !== true);
  return [];
}

/** Each player's points in the game's own rounds, and their sum. */
export function totalsOf(state: Pick<SpotState, "scores">): { player: number; rounds: number[]; total: number }[] {
  return state.scores.map((each) => ({ player: each.player, rounds: [...each.rounds], total: each.rounds.reduce((sum, points) => sum + points, 0) }));
}

/** Whether a mark at `mark` is on the difference in `spot`, `reach` pixels beside it counted in. */
export function isOn(mark: Mark, spot: Box, reach: number): boolean {
  return mark[0] >= spot[0] - reach && mark[0] < spot[0] + spot[2] + reach && mark[1] >= spot[1] - reach && mark[1] < spot[1] + spot[3] + reach;
}

/** Which of `marks` are on a difference, and how many differences they find: two marks on one find it once. */
export function judged(marks: readonly Mark[], spots: readonly Box[], reach: number): { hits: boolean[]; points: number } {
  const hits = marks.map((mark) => spots.some((spot) => isOn(mark, spot, reach)));
  return { hits, points: spots.filter((spot) => marks.some((mark) => isOn(mark, spot, reach))).length };
}

/** Ends the game. `state` is changed. */
function finish(state: SpotState, reason: SpotEnd, now?: number): void {
  state.phase = "ended";
  state.until = null;
  state.ended = reason;
  tell(state, { type: "ended", reason }, now);
}

/** The original has been looked at: the pause before the altered picture. `state` is changed. */
function hide(state: SpotState, now: number, config: SpotConfig): void {
  state.phase = "wait";
  state.until = now + config.gapSeconds * 1000;
  state.at = now;
}

/** The time to mark is over, or everyone is done: the round is scored and its differences are shown. `state` is changed. */
function score(state: SpotState, now: number, config: SpotConfig): void {
  state.results = state.playing.map((player) => {
    const marks = (state.marks.find((each) => each.player === player)?.at ?? []).map((mark) => [...mark] as Mark);
    return { player, marks, ...judged(marks, state.spots, config.reach) };
  });
  if (state.tiebreak === 0) {
    for (const result of state.results) state.scores.find((each) => each.player === result.player)?.rounds.push(result.points);
  }
  state.phase = "reveal";
  state.until = now + config.revealSeconds * 1000;
  tell(state, { type: "scored", round: state.round, tiebreak: state.tiebreak, points: state.results.map(({ player, points }) => ({ player, points })) }, now);
}

/** The differences have been on show: the next round, a further round for those level at the top, or the end. `state` is changed. */
function advance(state: SpotState, now: number, config: SpotConfig): void {
  if (state.tiebreak === 0) {
    if (state.round < config.rounds) return openRound(state, now, config);
    const totals = totalsOf(state);
    const best = Math.max(...totals.map((each) => each.total));
    const level = totals.filter((each) => each.total === best).map((each) => each.player);
    if (level.length < 2 || config.tiebreaks < 1) return finish(state, "played", now);
    state.playing = level;
    state.tiebreak = 1;
    tell(state, { type: "tied", players: [...level] }, now);
    return openRound(state, now, config);
  }
  // a further round: whoever found the most stay level, the others have fallen behind
  const best = Math.max(...state.results.map((each) => each.points));
  const stay = state.results.filter((each) => each.points === best).map((each) => each.player);
  const behind = state.playing.filter((player) => !stay.includes(player));
  if (behind.length > 0) state.dropped.push(behind);
  state.playing = stay;
  if (stay.length < 2 || state.tiebreak >= config.tiebreaks) return finish(state, "played", now);
  state.tiebreak += 1;
  tell(state, { type: "tied", players: [...stay] }, now);
  openRound(state, now, config);
}

/** What comes of `player` doing `action` at `now`. `state` is not changed. */
export function applyAction(state: SpotState, player: number, action: SpotAction, now: number, config: SpotConfig): SpotResult {
  if (state.phase === "ended") return { ok: false, reason: "game-over" };
  if (action.type === "ready") {
    if (state.phase !== "look") return { ok: false, reason: "not-looking" };
    if (!state.playing.includes(player)) return { ok: false, reason: "not-playing" };
    if (state.ready.includes(player)) return { ok: false, reason: "already-ready" };
    const next = clone(state);
    next.ready.push(player);
    tell(next, { type: "ready", player }, now);
    if (awaited(next).length === 0) hide(next, now, config);
    return { ok: true, state: next };
  }
  if (state.phase !== "mark") return { ok: false, reason: "not-marking" };
  const own = state.marks.findIndex((each) => each.player === player);
  if (own < 0 || !state.playing.includes(player)) return { ok: false, reason: "not-playing" };
  if (state.marks[own].done) return { ok: false, reason: "already-done" };
  const next = clone(state);
  const mine = next.marks[own];
  if (action.type === "mark") {
    if (mine.at.length >= config.marks) return { ok: false, reason: "no-marks-left" };
    if (action.x < 0 || action.y < 0 || action.x >= PICTURE_W || action.y >= PICTURE_H) return { ok: false, reason: "off-picture" };
    mine.at.push([action.x, action.y]);
    next.at = now;
  } else if (action.type === "unmark") {
    if (action.mark < 0 || action.mark >= mine.at.length) return { ok: false, reason: "no-such-mark" };
    mine.at.splice(action.mark, 1);
    next.at = now;
  } else {
    mine.done = true;
    tell(next, { type: "done", player }, now);
    if (awaited(next).length === 0) score(next, now, config);
  }
  return { ok: true, state: next };
}

/**
 * The game brought in line with who is still in the room (`there`): it is
 * over where fewer than two of its players are, and a round waits for
 * nobody who has left. Returns `state` itself where nothing changes.
 */
export function closeIfLeft(state: SpotState, there: (player: number) => boolean, now: number, config: SpotConfig): SpotState {
  if (state.phase === "ended") return state;
  const gone = state.players.filter((player) => !there(player));
  if (gone.length === state.gone.length && gone.every((player) => state.gone.includes(player))) return state;
  const next = clone(state);
  next.gone = gone;
  if (next.players.length - gone.length < 2) finish(next, "left");
  else if (awaited(next).length === 0) {
    if (next.phase === "look") hide(next, now, config);
    else if (next.phase === "mark") score(next, now, config);
  }
  return next;
}

/** The moment the game next needs the clock, in ms since the epoch; `null` once it is over. */
export function deadline(state: SpotState): number | null {
  return state.phase === "ended" ? null : state.until;
}

/**
 * What the clock brings at `now`: the pause after the original picture, the
 * altered picture, the round's score, or what follows it. Returns `state`
 * itself when nothing is due.
 */
export function applyTimeout(state: SpotState, now: number, config: SpotConfig): SpotState {
  if (state.phase === "ended" || state.until === null || now < state.until) return state;
  const next = clone(state);
  if (state.phase === "look") hide(next, now, config);
  else if (state.phase === "wait") {
    next.phase = "mark";
    next.until = now + config.markSeconds * 1000;
    next.at = now;
    // (nobody of the round is in the room: there is no one to give the time to)
    if (awaited(next).length === 0) score(next, now, config);
  } else if (state.phase === "mark") score(next, now, config);
  else advance(next, now, config);
  return next;
}

/** The game given up where it stands: nobody is left to go on with it. */
export function abandon(state: SpotState): SpotState {
  if (state.phase === "ended") return state;
  const next = clone(state);
  finish(next, "abandoned");
  return next;
}

/** The game with its clock moved on by `by` ms: it stood still that long. */
export function shiftClock(state: SpotState, by: number): SpotState {
  if (state.phase === "ended" || by === 0) return state;
  return { ...state, at: state.at + by, until: state.until === null ? null : state.until + by };
}

/**
 * How a game played to its end came out. Without a further round: by points,
 * players level sharing a place. With one: those still level at its end
 * first, then those who fell behind in a further round, the later the
 * higher, then everyone else by points. `null` while the game is played, and
 * for a game cut short.
 */
export function placesOf(state: Pick<SpotState, "phase" | "ended" | "players" | "scores" | "tiebreak" | "playing" | "dropped">): { player: number; place: number }[] | null {
  if (state.phase !== "ended" || state.ended !== "played") return null;
  const totals = totalsOf(state);
  const groups: number[][] = [];
  if (state.tiebreak > 0) {
    groups.push([...state.playing]);
    for (let at = state.dropped.length - 1; at >= 0; at--) groups.push([...state.dropped[at]]);
  }
  const placed = new Set(groups.flat());
  const rest = totals.filter((each) => !placed.has(each.player)).sort((a, b) => b.total - a.total || a.player - b.player);
  // everyone else: one group for each number of points, the most first
  let points: number | null = null;
  for (const each of rest) {
    if (each.total === points) groups[groups.length - 1].push(each.player);
    else groups.push([each.player]);
    points = each.total;
  }
  const places: { player: number; place: number }[] = [];
  let before = 0;
  for (const group of groups) {
    for (const player of [...group].sort((a, b) => a - b)) places.push({ player, place: before + 1 });
    before += group.length;
  }
  return places;
}

/**
 * The game as `player` sees it (`null`: someone watching). The altered
 * picture is nobody's while the original is shown, where they differ
 * nobody's before the round is scored, and a player's marks are theirs
 * alone until then.
 */
export function viewFor(state: SpotState, player: number | null): SpotView {
  const seated = player !== null && state.players.includes(player);
  const marks = seated && state.playing.includes(player as number) && state.phase !== "ended";
  const scored = (state.phase === "reveal" || state.phase === "ended") && state.results.length > 0;
  const out = state.phase === "mark" || state.phase === "reveal" || state.phase === "ended";
  const own = state.marks.find((each) => each.player === player);
  return {
    phase: state.phase,
    you: seated ? player : null,
    players: [...state.players],
    round: state.round,
    tiebreak: state.tiebreak,
    playing: [...state.playing],
    original: state.phase === "look" || scored ? copyOf(state.original) : null,
    altered: out ? copyOf(state.altered) : null,
    spots: scored ? state.spots.map((spot) => [...spot] as Box) : null,
    ready: state.phase === "look" ? [...state.ready] : state.phase === "mark" ? state.marks.filter((each) => each.done).map((each) => each.player) : [],
    marked: state.phase === "mark" ? state.marks.map((each) => ({ player: each.player, marks: each.at.length })) : [],
    mine: marks ? { marks: state.phase === "mark" ? (own?.at ?? []).map((mark) => [...mark] as Mark) : [], done: state.phase === "mark" && own?.done === true } : null,
    results: scored ? state.results.map((each) => ({ player: each.player, marks: each.marks.map((mark) => [...mark] as Mark), hits: [...each.hits], points: each.points })) : null,
    totals: totalsOf(state),
    places: placesOf(state),
    history: state.history.map((event) => ({ ...event })),
    events: state.events,
    ended: state.ended,
  };
}
