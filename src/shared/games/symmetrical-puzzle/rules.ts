/**
 * The rules of 대칭 퍼즐 (Symmetrical Puzzle), the fifth match of the show's
 * place of exile.
 *
 * Design: design/games/symmetrical-puzzle.md. Everyone has the same three
 * puzzles, each a few pieces, and puts the pieces of each together into one
 * shape with a line of symmetry; a piece may be turned and never flipped.
 * Whoever thinks all three are done presses the buzzer and has them checked.
 * Three that are right pass; the game goes on for the others, and the one
 * who has not passed when all the others have is last. That much is the
 * show's. Its pieces are polygons seen on screen only: here a piece is
 * squares of a grid (`shape.ts`), and the puzzles are made by a tool. What a
 * wrong buzzer costs, how long there is and how hard the puzzles are are
 * filled in for a room, which chooses between levels.
 *
 * Everything here is a pure function of what it is given. A state is plain
 * JSON. Where a player's pieces lie is theirs alone until the game is over:
 * {@link viewFor} gives each player their own, and of the others only how
 * far they are.
 */
import { faultOf, fits, pieceOf, startOf, type BoardSize, type Cell, type PieceRows, type Placement, type ShapeFault } from "./shape";

/** One puzzle the game comes with: its pieces, and one way they make a shape with a line of symmetry (x, y, turn of each piece). */
export interface StoredPuzzle {
  pieces: PieceRows[];
  answer: number[][];
}

/** Three puzzles played together, as the show's three colours were, and the level that draws them. */
export interface StoredSet {
  level: string;
  puzzles: StoredPuzzle[];
}

/** How hard a room asks its puzzles to be. Not in the show, which had one set. */
export interface SymLevel {
  /** The name the room asks for it by: a variant of the game (`games.json`). */
  id: string;
  /** Seconds the players have. */
  seconds: number;
}

/** The numbers of the game. The brief says which are the show's and which are filled in for a room. */
export interface SymConfig {
  /** The board each puzzle is laid on. */
  board: BoardSize;
  /** How many puzzles a set has: the show's three colours. */
  puzzles: number;
  /** The levels a room chooses between, the one a room that does not choose is given first. */
  levels: SymLevel[];
  /** Seconds a player cannot press the buzzer again after shapes that were wrong. */
  lockSeconds: number;
  minPlayers: number;
  maxPlayers: number;
  /** The sets a game is drawn from. */
  sets: StoredSet[];
}

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);

/** The pieces of a stored puzzle, as squares. */
export const piecesOf = (stored: Pick<StoredPuzzle, "pieces">): Cell[][] => stored.pieces.map((rows) => pieceOf(rows) as Cell[]);

/** The answer stored with a puzzle, as placements. */
export const answerOf = (stored: Pick<StoredPuzzle, "answer">): Placement[] => stored.answer.map(([x, y, turn]) => ({ x, y, turn }));

/**
 * Whether a game can be played with `config`: every set has the game's
 * number of puzzles, every puzzle pieces that are pieces, an answer that is
 * one (on the board, one shape, a line of symmetry), and a start that is
 * not. How many answers a puzzle has is for the tests to say.
 */
export function isValidConfig(config: SymConfig): boolean {
  if (!(config.lockSeconds >= 0) || !isWhole(config.maxPlayers) || config.maxPlayers < 2) return false;
  if (!isWhole(config.minPlayers) || config.minPlayers < 1 || config.minPlayers > config.maxPlayers) return false;
  if (!isWhole(config.puzzles) || config.puzzles < 1) return false;
  if (!isWhole(config.board?.width) || !isWhole(config.board?.height) || config.board.width < 2 || config.board.height < 2) return false;
  if (!Array.isArray(config.sets) || config.sets.length === 0) return false;
  if (!Array.isArray(config.levels) || config.levels.length === 0 || new Set(config.levels.map((level) => level.id)).size !== config.levels.length) return false;
  if (!config.levels.every((level) => level.seconds > 0 && config.sets.some((stored) => stored.level === level.id))) return false;
  return config.sets.every(
    (stored) =>
      Array.isArray(stored.puzzles) &&
      stored.puzzles.length === config.puzzles &&
      stored.puzzles.every((puzzle) => {
        if (!Array.isArray(puzzle.pieces) || puzzle.pieces.length < 2 || !Array.isArray(puzzle.answer) || puzzle.answer.length !== puzzle.pieces.length) return false;
        const pieces = puzzle.pieces.map((rows) => pieceOf(rows));
        if (pieces.some((piece) => piece === null)) return false;
        if (!puzzle.answer.every((each) => Array.isArray(each) && each.length === 3 && each.every(isWhole))) return false;
        const cells = pieces as Cell[][];
        const answer = answerOf(puzzle);
        if (!cells.every((piece, at) => fits(config.board, piece, answer[at]))) return false;
        const start = startOf(config.board, cells);
        if (!cells.every((piece, at) => fits(config.board, piece, start[at]))) return false;
        return faultOf(cells, answer) === null && faultOf(cells, start) === "apart";
      }),
  );
}

/** Where the game stands. */
export type SymPhase = "play" | "ended";

/**
 * Why a game is over: all but one passed, the time ran out, too few are left
 * to go on with it, or nobody is.
 */
export type SymEnd = "played" | "time" | "left" | "abandoned";

/** One player's three puzzles as the room holds them. */
export interface Board {
  player: number;
  /** Where each piece of each puzzle lies. */
  laid: Placement[][];
  /** How many times a piece was moved or turned. */
  moves: number;
  /** How many times the buzzer was pressed with a shape that was wrong. */
  wrong: number;
  /** What was wrong with each puzzle's shape when the buzzer was last pressed (`null`: that one was right); `null` once a piece has been moved since, and before any buzzer. */
  faults: (ShapeFault | null)[] | null;
  /** Until when the buzzer cannot be pressed, in ms since the epoch; `null` when it can. */
  lockedUntil: number | null;
  /** How many ms after the start the three passed; `null` while they have not. */
  done: number | null;
  /** Whether the player has left the room. */
  left: boolean;
  /** When something was last done on the board, in ms since the epoch. */
  at: number;
}

/** Something that happened, as everyone is told it. No event says where a piece lies. */
export type SymEvent = { type: "passed"; player: number; place: number; ms: number } | { type: "wrong"; player: number } | { type: "left"; player: number } | { type: "ended"; reason: SymEnd };

/** How many of the latest events a state keeps. */
export const HISTORY_KEPT = 24;

/** One game, as the room stores it. */
export interface SymState {
  version: 1;
  /** The players, by the number each is known by, in the order of their numbers. */
  players: number[];
  phase: SymPhase;
  /** Which of the config's sets is played. */
  set: number;
  boards: Board[];
  /** Who has passed, in the order they did. */
  passed: number[];
  /** When the game began, in ms since the epoch. A clock that stood still moves it on. */
  startedAt: number;
  /** When the last thing was done, in ms since the epoch. */
  at: number;
  /** When the time is up, in ms since the epoch; `null` once the game is over. */
  until: number | null;
  history: SymEvent[];
  events: number;
  ended: SymEnd | null;
}

/** What a player can ask. */
export type SymAction =
  /** This piece of this puzzle lies there, turned so. */
  | { type: "place"; puzzle: number; piece: number; x: number; y: number; turn: number }
  /** The pieces of this puzzle go back where they began. */
  | { type: "reset"; puzzle: number }
  /** The buzzer: the three are done, check them. */
  | { type: "buzz" };

/** Why something asked was refused. */
export type SymRefusal =
  /** No such puzzle, or no such piece of it. */
  | "bad-piece"
  /** The piece would not lie wholly on the board. */
  | "off-board"
  /** The piece lies there already, or the pieces are where they began. */
  | "no-change"
  /** The buzzer was pressed with a wrong shape a moment ago. */
  | "locked"
  /** The player's three have passed. */
  | "already-passed"
  /** The player is not one of the game's. */
  | "not-playing"
  /** Not something a player can ask. */
  | "bad-action"
  /** The game is over. */
  | "game-over";

export type SymResult = { ok: true; state: SymState } | { ok: false; reason: SymRefusal };

/** Why a game was not started. */
export type SymStartRefusal = "bad-config" | "too-few" | "too-many" | "bad-players";

/** How far a player is, as everyone may see it. */
export interface Standing {
  player: number;
  /** How many times they have moved or turned a piece. */
  moves: number;
  /** How many times they pressed the buzzer with a wrong shape. */
  wrong: number;
  /** How many ms after the start they passed; `null` while they have not. */
  done: number | null;
  left: boolean;
}

/** A game as one player sees it. */
export interface SymView {
  phase: SymPhase;
  /** The number of the player this is for; `null` for someone watching. */
  you: number | null;
  players: number[];
  /** The level the game is played at ({@link SymLevel.id}). */
  level: string;
  board: BoardSize;
  /** The pieces of each puzzle, each as rows of text. */
  puzzles: PieceRows[][];
  /** Where this player has each piece of each puzzle; where they began, for someone watching. */
  laid: Placement[][];
  /** What was wrong with each of this player's shapes at their last buzzer, while no piece has been moved since. */
  faults: (ShapeFault | null)[] | null;
  standings: Standing[];
  passed: number[];
  /** How many ms the game has run, as of the state's last change. */
  elapsed: number;
  /** One answer to each puzzle, once the game is over. */
  answer: Placement[][] | null;
  /** How the game ended for each player, once it is played to its end. */
  places: { player: number; place: number }[] | null;
  history: SymEvent[];
  events: number;
  ended: SymEnd | null;
}

function clone(state: SymState): SymState {
  return { ...state, boards: state.boards.map((board) => ({ ...board, laid: board.laid.map((puzzle) => puzzle.map((each) => ({ ...each }))) })), passed: [...state.passed], history: [...state.history] };
}

/** Records something that happened, at `now`. `state` is changed. */
function tell(state: SymState, event: SymEvent, now?: number): void {
  if (now !== undefined) state.at = now;
  state.history.push(event);
  if (state.history.length > HISTORY_KEPT) state.history.splice(0, state.history.length - HISTORY_KEPT);
  state.events += 1;
}

/** Ends the game. `state` is changed. */
function finish(state: SymState, reason: SymEnd, now?: number): void {
  state.phase = "ended";
  state.until = null;
  state.ended = reason;
  tell(state, { type: "ended", reason }, now);
}

/** The level a game is played at: its set's, and the first where the set names none the game has. */
export function levelIn(state: Pick<SymState, "set">, config: Pick<SymConfig, "sets" | "levels">): SymLevel {
  const id = config.sets[state.set].level;
  return config.levels.find((level) => level.id === id) ?? config.levels[0];
}

/** The players still at their puzzles: neither passed nor gone. */
export function awaited(state: Pick<SymState, "phase" | "boards">): number[] {
  return state.phase === "ended" ? [] : state.boards.filter((board) => board.done === null && !board.left).map((board) => board.player);
}

/** A race needs this many in the room to go on. */
const RACERS = 2;

/**
 * Ends the game where it has come to its end: with one player or none still
 * at their puzzles, once somebody has passed; and with fewer than two
 * players left in the room. `state` is changed.
 */
function closeIfOver(state: SymState, now?: number): void {
  if (state.phase === "ended") return;
  const here = state.boards.filter((board) => !board.left).length;
  const at = awaited(state).length;
  if (state.passed.length > 0 && at <= 1) return finish(state, "played", now);
  if (here < Math.min(RACERS, state.players.length)) finish(state, "left", now);
}

/**
 * The sets of `level` a room may be given next, by their places in
 * `config.sets`, where `past` are the sets its games so far were on, the
 * latest last: those of the level it has not had. Once it has had them all,
 * every one of the level but the latest, so that no set comes twice running.
 */
export function drawable(config: Pick<SymConfig, "sets">, level: string, past: readonly number[] = []): number[] {
  const all = config.sets.flatMap((stored, index) => (stored.level === level ? [index] : []));
  const fresh = all.filter((index) => !past.includes(index));
  if (fresh.length > 0) return fresh;
  const latest = past.at(-1);
  return all.length > 1 ? all.filter((index) => index !== latest) : all;
}

/** Where the pieces of every puzzle of a set lie before anyone has moved them. */
export function startOfSet(config: Pick<SymConfig, "board">, stored: StoredSet): Placement[][] {
  return stored.puzzles.map((puzzle) => startOf(config.board, piecesOf(puzzle)));
}

/**
 * Starts a game for `players` at `level`, on the set of that level `chance`
 * (a number in [0, 1)) draws from those the room has not had (`past`; see
 * {@link drawable}). With no level named, or one the game has not, it is the
 * first.
 */
export function createGame(start: { players: readonly number[]; now: number; chance: number; level?: string; past?: readonly number[] }, config: SymConfig): { ok: true; state: SymState } | { ok: false; reason: SymStartRefusal } {
  if (!isValidConfig(config)) return { ok: false, reason: "bad-config" };
  if (!Array.isArray(start.players) || !start.players.every((player) => isWhole(player) && player >= 0)) return { ok: false, reason: "bad-players" };
  if (new Set(start.players).size !== start.players.length) return { ok: false, reason: "bad-players" };
  if (start.players.length < config.minPlayers) return { ok: false, reason: "too-few" };
  if (start.players.length > config.maxPlayers) return { ok: false, reason: "too-many" };
  const players = [...start.players].sort((a, b) => a - b);
  const level = config.levels.find((each) => each.id === start.level) ?? config.levels[0];
  const drawn = drawable(config, level.id, start.past);
  const set = drawn[Math.min(drawn.length - 1, Math.max(0, Math.floor((Number.isFinite(start.chance) ? start.chance : 0) * drawn.length)))];
  return {
    ok: true,
    state: {
      version: 1,
      players,
      phase: "play",
      set,
      boards: players.map((player) => ({ player, laid: startOfSet(config, config.sets[set]), moves: 0, wrong: 0, faults: null, lockedUntil: null, done: null, left: false, at: start.now })),
      passed: [],
      startedAt: start.now,
      at: start.now,
      until: start.now + level.seconds * 1000,
      history: [],
      events: 0,
      ended: null,
    },
  };
}

/** What a player sent, as an action; `null` for anything else. Whether it can be done is the game's to say. */
export function parseAction(raw: unknown): SymAction | null {
  if (typeof raw !== "object" || raw === null) return null;
  const data = raw as Record<string, unknown>;
  if (data.type === "place") {
    const { puzzle, piece, x, y, turn } = data;
    return isWhole(puzzle) && isWhole(piece) && isWhole(x) && isWhole(y) && isWhole(turn) ? { type: "place", puzzle, piece, x, y, turn } : null;
  }
  if (data.type === "reset") return isWhole(data.puzzle) ? { type: "reset", puzzle: data.puzzle } : null;
  if (data.type === "buzz") return { type: "buzz" };
  return null;
}

/**
 * Where a player's pieces lie after `action` (a piece laid, or a puzzle's
 * pieces put back), or why it cannot be done. `laid` is not changed. The
 * screen lays a piece by this before the room has answered, so that the two
 * never differ. `puzzles`: the pieces of each puzzle, as squares.
 */
export function layOn(board: BoardSize, puzzles: readonly (readonly (readonly Cell[])[])[], laid: readonly (readonly Placement[])[], action: SymAction): { ok: true; laid: Placement[][] } | { ok: false; reason: SymRefusal } {
  if (action.type === "buzz") return { ok: false, reason: "bad-action" };
  const pieces = puzzles[action.puzzle];
  if (pieces === undefined) return { ok: false, reason: "bad-piece" };
  const next = laid.map((puzzle) => puzzle.map((each) => ({ ...each })));
  if (action.type === "reset") {
    const start = startOf(board, pieces);
    if (start.every((each, piece) => same(each, next[action.puzzle][piece]))) return { ok: false, reason: "no-change" };
    next[action.puzzle] = start;
    return { ok: true, laid: next };
  }
  const cells = pieces[action.piece];
  if (cells === undefined) return { ok: false, reason: "bad-piece" };
  const to: Placement = { x: action.x, y: action.y, turn: action.turn };
  if (!fits(board, cells, to)) return { ok: false, reason: "off-board" };
  if (same(to, next[action.puzzle][action.piece])) return { ok: false, reason: "no-change" };
  next[action.puzzle][action.piece] = to;
  return { ok: true, laid: next };
}

const same = (a: Placement, b: Placement | undefined): boolean => b !== undefined && a.x === b.x && a.y === b.y && a.turn === b.turn;

/** What is wrong with each puzzle's shape as the pieces lie: `null` for one that is right. */
export function faultsOf(puzzles: readonly (readonly (readonly Cell[])[])[], laid: readonly (readonly Placement[])[]): (ShapeFault | null)[] {
  return puzzles.map((pieces, puzzle) => faultOf(pieces, laid[puzzle]));
}

/** What comes of `player` doing `action` at `now`. `state` is not changed. */
export function applyAction(state: SymState, player: number, action: SymAction, now: number, config: SymConfig): SymResult {
  if (state.phase === "ended") return { ok: false, reason: "game-over" };
  const mine = state.boards.find((board) => board.player === player);
  if (mine === undefined || mine.left) return { ok: false, reason: "not-playing" };
  if (mine.done !== null) return { ok: false, reason: "already-passed" };
  const puzzles = config.sets[state.set].puzzles.map(piecesOf);
  if (action.type === "buzz") {
    if (mine.lockedUntil !== null && now < mine.lockedUntil) return { ok: false, reason: "locked" };
    const next = clone(state);
    const board = next.boards.find((each) => each.player === player) as Board;
    board.at = now;
    board.lockedUntil = null;
    const faults = faultsOf(puzzles, board.laid);
    if (faults.every((fault) => fault === null)) {
      board.faults = null;
      board.done = Math.max(0, now - next.startedAt);
      next.passed.push(player);
      tell(next, { type: "passed", player, place: next.passed.length, ms: board.done }, now);
      closeIfOver(next, now);
    } else {
      board.faults = faults;
      board.wrong += 1;
      board.lockedUntil = now + config.lockSeconds * 1000;
      tell(next, { type: "wrong", player }, now);
    }
    return { ok: true, state: next };
  }
  const result = layOn(config.board, puzzles, mine.laid, action);
  if (!result.ok) return result;
  const next = clone(state);
  const board = next.boards.find((each) => each.player === player) as Board;
  board.laid = result.laid;
  board.moves += 1;
  board.faults = null;
  board.at = now;
  next.at = now;
  return { ok: true, state: next };
}

/**
 * The game with whoever is not `there` gone from it: their pieces stay as
 * they lie and can pass no more. It is over where that leaves fewer than two
 * in the room, or one still at their puzzles after somebody passed. Returns
 * `state` itself where nobody new is gone.
 */
export function closeIfLeft(state: SymState, there: (player: number) => boolean): SymState {
  if (state.phase === "ended" || state.boards.every((board) => board.left || there(board.player))) return state;
  const next = clone(state);
  for (const board of next.boards) {
    if (board.left || there(board.player)) continue;
    board.left = true;
    tell(next, { type: "left", player: board.player });
  }
  closeIfOver(next);
  return next;
}

/** The moment the game next needs the clock, in ms since the epoch; `null` once it is over. */
export function deadline(state: SymState): number | null {
  return state.phase === "ended" ? null : state.until;
}

/** What the clock brings at `now`: the time is up. Returns `state` itself when it is not. */
export function applyTimeout(state: SymState, now: number): SymState {
  if (state.phase === "ended" || state.until === null || now < state.until) return state;
  const next = clone(state);
  finish(next, "time", now);
  return next;
}

/** The game given up where it stands: nobody is left to go on with it. */
export function abandon(state: SymState): SymState {
  if (state.phase === "ended") return state;
  const next = clone(state);
  finish(next, "abandoned");
  return next;
}

/** The game with its clock moved on by `by` ms: it stood still that long. */
export function shiftClock(state: SymState, by: number): SymState {
  if (state.phase === "ended" || by === 0) return state;
  return {
    ...state,
    startedAt: state.startedAt + by,
    at: state.at + by,
    until: state.until === null ? null : state.until + by,
    boards: state.boards.map((board) => ({ ...board, at: board.at + by, lockedUntil: board.lockedUntil === null ? null : board.lockedUntil + by })),
  };
}

/**
 * How a game played to its end came out: those who passed in the order they
 * did, and everyone else together after them. `null` while it is played,
 * and for a game cut short.
 */
export function placesOf(state: Pick<SymState, "phase" | "ended" | "players" | "passed">): { player: number; place: number }[] | null {
  if (state.phase !== "ended" || (state.ended !== "played" && state.ended !== "time")) return null;
  const rest = state.passed.length + 1;
  return state.players
    .map((player) => ({ player, place: state.passed.includes(player) ? state.passed.indexOf(player) + 1 : rest }))
    .sort((a, b) => a.place - b.place || a.player - b.player);
}

/** How long `player` still cannot press the buzzer at `now`, in ms; 0 when they can. */
export function lockLeft(state: Pick<SymState, "boards">, player: number | null, now: number): number {
  const until = state.boards.find((board) => board.player === player)?.lockedUntil ?? null;
  return until === null ? 0 : Math.max(0, until - now);
}

/** The game as `player` sees it (`null`: someone watching): where their own pieces lie, how far everyone is, and an answer to each puzzle once it is over. */
export function viewFor(state: SymState, player: number | null, config: Pick<SymConfig, "sets" | "levels" | "board">): SymView {
  const mine = player === null ? undefined : state.boards.find((board) => board.player === player);
  const stored = config.sets[state.set];
  return {
    phase: state.phase,
    you: mine === undefined ? null : mine.player,
    players: [...state.players],
    level: levelIn(state, config).id,
    board: { width: config.board.width, height: config.board.height },
    puzzles: stored.puzzles.map((puzzle) => puzzle.pieces.map((rows) => [...rows])),
    laid: (mine === undefined ? startOfSet(config, stored) : mine.laid).map((puzzle) => puzzle.map((each) => ({ ...each }))),
    faults: mine === undefined || mine.faults === null ? null : [...mine.faults],
    standings: state.boards.map((board) => ({ player: board.player, moves: board.moves, wrong: board.wrong, done: board.done, left: board.left })),
    passed: [...state.passed],
    elapsed: Math.max(0, state.at - state.startedAt),
    answer: state.phase === "ended" ? stored.puzzles.map(answerOf) : null,
    places: placesOf(state),
    history: state.history.map((event) => ({ ...event })),
    events: state.events,
    ended: state.ended,
  };
}
