/**
 * The screen of 대칭 퍼즐: the three puzzles everyone has, one of them on the
 * board at a time, the player's own pieces on it, the buzzer, and how far
 * the others are.
 *
 * Design: design/games/symmetrical-puzzle.md. The room decides everything;
 * this screen shows what it sends and asks it to lay a piece somewhere, to
 * put a puzzle's pieces back where they began, or to check the three shapes.
 * Nobody else's pieces are sent, so nothing hidden is here to be drawn: of
 * the others the screen has how often they moved a piece and how often they
 * were wrong. An answer to each puzzle comes with the game that is over.
 *
 * A piece lies on the screen where it is put as soon as it is put, by the
 * same function the room lays it by (`layOn` of `rules.ts`), and the pieces
 * the room sends are taken again once it has answered everything asked. A
 * piece that is dragged is sent where it is let go, not on the way; one
 * turned or moved by the keys is sent a moment after the last press, so
 * that three turns are one thing asked. Everything can be done with the
 * pointer; the keys are another way to the same.
 *
 * Whether a shape has a line of symmetry is not said while the pieces are
 * moved: that is the puzzle, and the buzzer is what checks it. Squares two
 * pieces lie on are marked, as pieces on a table could not lie so.
 *
 * Someone watching (they came in while the game was on, or sit the room's
 * games out) has no pieces in the room, and is given some here to try the
 * same puzzles with while the others play: the screen alone keeps them,
 * checks them at the buzzer by the function the room checks by (`faultsOf`),
 * and tells the room nothing. They are in no standing, no place and no
 * record, nobody else sees them, and they are gone when the page is loaded
 * again.
 */
import { faultsOf, layOn, type SymAction, type SymEvent } from "../../../shared/games/symmetrical-puzzle/rules";
import { boxOf, overlaps, pieceOf, placed, startOf, turned, type BoardSize, type Cell, type Placement, type ShapeFault } from "../../../shared/games/symmetrical-puzzle/shape";
import { hits, type Box, type Press, type Reach } from "../../../shared/frame";
import { GAMES } from "../../../shared/games";
import type { ServerMessage } from "../../../shared/protocol";
import type { VoiceMark } from "../../../shared/voice";
import { symWaits } from "../../../shared/waits";
import { BAR_Y, H, PANEL_X, Pen, SCENE_W, VOICE_MARK_W, W, drawSpeech, drawVoiceMark, speechLines, speechSeconds } from "../../game/draw";
import { C } from "../../game/palette";
import { pixelFont } from "../../game/pixel-font";
import { AGAIN_REACH, LOBBY_REACH, RESULTS_PRESS_HOLD, watchPointer } from "../../game/pointer";
import { isMuted, setMuted, sfx, startAudio } from "../../game/sound";
import { lang } from "../../lang";
import { TOUCH } from "../../touch";
import { WORDS as PAGE } from "../../words";
import { LOG_PITCH, PANEL_WIDTH, entryAt, isCrowded, panelLayout } from "../panel";
import { WORDS } from "./words";

/** What the room sends about a game of 대칭 퍼즐. */
export type SymMessage = Extract<ServerMessage, { type: "game"; game: "symmetrical-puzzle" }>;

/** What the screen asks of whoever owns the connection. */
export interface SymHandlers {
  /** The player laid a piece, put pieces back or pressed the buzzer. Returns whether it could be sent. */
  act(action: unknown): boolean;
  /** The host asked for the next game. */
  again(): boolean;
  /** Someone who is not the host would play one more; whether the room has that word of them now (`GameHandlers`). */
  wantAgain(): boolean;
  /** Whether the room's 탈락전 has put this browser's player out (`GameHandlers`). */
  out(): boolean;
  /** The game is over and the player wants the waiting room back. */
  lobby(): void;
  /** How the player in lobby slot `slot` stands in the room's voice chat. */
  voice(slot: number): VoiceMark;
  /** The rules sheet covers the whole screen, or has been put away. */
  covered(covered: boolean): void;
  /** The game has more players than the column lists one to a row, or no longer has. */
  crowded(crowded: boolean): void;
}

/** The game screen. */
export interface SymScreen {
  update(message: SymMessage): void;
  refused(reason: string): void;
  lost(): void;
  setHost(host: boolean): void;
  say(slot: number, text: string): void;
  press(code: string): void;
  /** What this player came out of the game with, once it is over (`GameScreen.verdict`). */
  verdict(): string | null;
  /** Whether the game waits on this player by the room's last word (`GameScreen.waits`, `src/shared/waits.ts`). */
  waits(): boolean;
  destroy(): void;
}

/** One step of the screen's clock, in seconds. */
const STEP = 1 / 60;
/** The board: its top left corner, and how many pixels it may be across and down. It stands to the right of the page's own buttons, which lie over the top left of the scene. */
const BOARD_X = 114;
const BOARD_Y = 34;
const BOARD_SPAN = 182;
/** How far from a piece a finger still takes hold of it, in pixels. */
const FINGER_REACH = 6;
/** Left of the board: the three puzzles to choose between, what a press does, what was wrong, and the two buttons. */
const SIDE_X = 6;
const TAB_Y = 36;
const TAB_PITCH = 21;
const TAB_W = 98;
const TAB_H = 18;
/** How much farther than its edge a tab takes a finger: to the left and the right, and half the gap to the tab above and below. */
const TAB_REACH: Reach = [4, 1, 4, 2];
const HINT_Y = 102;
const FAULT_Y = 132;
const BUZZ_RECT: Box = [6, 150, 98, 30];
const RESET_RECT: Box = [6, 186, 98, 18];
/** Under the two buttons: the level the game is played at, in the words the waiting room chose it by. */
const LEVEL_Y = 207;
/** Seconds a first press on "pieces back" waits for the second. */
const RESET_WAIT = 3;
/** Seconds after the last turn of a piece, or the last key that moved it, before the room is told where it lies. */
const TURN_WAIT = 0.35;
const KEY_WAIT = 0.5;
/** The ground the board lies on, its lines, the edge of a piece, and the edge of the piece the pointer is over. */
const FIELD = "#20243a";
const GRID = "#2b3050";
const EDGE = "#10121c";
const OVER = "#e6dfc8";
/** The three puzzles' colours, as the show's were: blue, red, green. A puzzle's pieces are shades of its colour, to be told apart. */
const SHADES: readonly (readonly string[])[] = [
  ["#5b9bea", "#2f6fc4", "#a5cdf7"],
  ["#e06666", "#b03a3a", "#f4a6a6"],
  ["#62c475", "#2f8f47", "#aee6b7"],
];
/** The widest a name is drawn in the list of players, and the least of it a line of the log keeps, in pixels. */
const NAME_WIDTH = 76;
const LOG_NAME = 24;
/** With this many seconds or fewer left, the clock turns red, and a player still at their puzzles hears each of them ticked. */
const HURRY_FROM = 10;
/** Seconds the results are on show before Enter starts another game: the host may have been pressing Enter for the buzzer. */
const RESULTS_HOLD = 1.5;
/** How wide the lines of the results may be, beside the verdict and before the buttons. */
const RESULT_WIDTH = 280;

/** The buttons of the results. */
const AGAIN_RECT: Box = [386, 225, 90, 15];
const LOBBY_RECT: Box = [386, 250, 90, 15];

const inRect = (p: { x: number; y: number }, r: Box): boolean => p.x >= r[0] && p.x < r[0] + r[2] && p.y >= r[1] && p.y < r[1] + r[3];
const tabRect = (puzzle: number): Box => [SIDE_X, TAB_Y + puzzle * TAB_PITCH, TAB_W, TAB_H];
const sameAt = (a: Placement, b: Placement | undefined): boolean => b !== undefined && a.x === b.x && a.y === b.y && a.turn === b.turn;

/** `ms` as minutes and seconds, a part of a second counted as a whole one. */
function clockOf(ms: number): string {
  const all = Math.ceil(ms / 1000);
  return `${Math.floor(all / 60)}:${`${all % 60}`.padStart(2, "0")}`;
}

/** Makes `canvas` the game screen. Nothing is drawn until the first {@link SymScreen.update}. */
export function createSymScreen(canvas: HTMLCanvasElement, handlers: SymHandlers): SymScreen {
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("no 2D drawing in this browser");
  const ctx: CanvasRenderingContext2D = context;
  const pen = new Pen(ctx);

  let latest: SymMessage | null = null;
  /** When the latest message arrived, by the browser's own clock in ms: the room's clocks are counted from here in real time. */
  let receivedAt = 0;
  /** Seconds since the screen was made; drives what moves on it. */
  let time = 0;
  /** How many of the game's events have been shown. */
  let seen = 0;
  /** The last second of the player's own time that was ticked aloud. */
  let ticked = -1;
  /** The pieces of each puzzle, as squares. */
  let pieces: Cell[][][] = [];
  /** Where the player's pieces lie as the screen has them: the room's, with what was asked since laid on it. */
  let laid: Placement[][] = [];
  /** How many things asked the room has not answered yet. */
  let flying = 0;
  /** The puzzle on the board. */
  let tab = 0;
  /** By puzzle: its pieces from the one drawn first to the one drawn over the others. */
  let order: number[][] = [];
  /** By puzzle: the piece the keys move. */
  let chosen: number[] = [];
  /** Whether the keys have been used to move a piece: only then is the chosen one marked. */
  let keyed = false;
  /** A piece held by the pointer: where it would lie if let go, which of its squares is held, and whether it has been moved since it was taken. */
  let drag: { puzzle: number; piece: number; index: number; at: Placement; moved: boolean } | null = null;
  /** A piece turned or moved by the keys that the room has not been told of yet, and the `time` at which it is. */
  let owed: { puzzle: number; piece: number; at: Placement; due: number } | null = null;
  /** Of someone watching, whose pieces are the screen's alone: whether the buzzer found the three right, how often it found them wrong, and what it found wrong last. */
  let solved = false;
  let tries = 0;
  let ownFaults: (ShapeFault | null)[] | null = null;
  /** The host has asked for the next game and the room has not answered yet. */
  let starting = false;
  /** The connection to the room is down; the next thing the room sends says it is back. */
  let offline = false;
  let host = false;
  let help = false;
  let note = "";
  let noteT = 0;
  /** `time` until which a second press on "pieces back" puts them back. */
  let resetUntil = 0;
  /** `time` when the game on show was first seen to be over. */
  let endedAt = 0;
  /** By player: a chat line beside their name. */
  const speech = new Map<number, { lines: string[]; t: number }>();

  /**
   * What was pressed since the last step, in the order it was: a key's
   * code, `Click:` and which of `clicks` it is, `Drag:` and the square a
   * pointer held down came over, or `Up` where it was let go.
   */
  const keys: string[] = [];
  const clicks: Press[] = [];
  const mouse = { x: -1, y: -1 };
  let down = false;
  let overCell = "";
  let stopped = false;

  // ---- What the latest message means ---------------------------------------------------------------
  const nickOf = (player: number): string => latest?.players.find((each) => each.id === player)?.nick ?? "";
  /** How long a clock that had `ms` to run when the message came has left, in ms. */
  function left(ms: number | null): number | null {
    if (ms === null || latest === null) return null;
    return latest.frozen ? ms : Math.max(0, ms - (performance.now() - receivedAt));
  }
  const me = (): number | null => latest?.view.you ?? null;
  const board = (): BoardSize => latest?.view.board ?? { width: 1, height: 1 };
  const standingOf = (player: number | null) => latest?.view.standings.find((each) => each.player === player);
  /** Whether this player is still at their puzzles: the game is played, and theirs have not passed. Someone watching is at the pieces the screen keeps for them until the buzzer finds them right. */
  const playing = (): boolean =>
    latest !== null && !latest.frozen && latest.view.phase === "play" && (latest.view.you === null ? !solved : standingOf(latest.view.you)?.done === null);
  /** How many whole seconds the buzzer is still locked; 0 when it can be pressed. */
  const locked = (): number => Math.ceil((left(latest?.clock.lock ?? 0) ?? 0) / 1000);
  /** Where `piece` of `puzzle` lies on the screen: where the pointer holds it, where the keys have put it, or where it is laid. */
  function lies(puzzle: number, piece: number): Placement {
    if (drag !== null && drag.puzzle === puzzle && drag.piece === piece) return drag.at;
    if (owed !== null && owed.puzzle === puzzle && owed.piece === piece) return owed.at;
    return laid[puzzle]?.[piece] ?? { x: 0, y: 0, turn: 0 };
  }
  /** Where every piece of `puzzle` lies on the screen. */
  const lying = (puzzle: number): Placement[] => (pieces[puzzle] ?? []).map((_, piece) => lies(puzzle, piece));
  /** Whether no piece has been moved from where it began. */
  const untouched = (): boolean => pieces.every((puzzle, at) => startOf(board(), puzzle).every((each, piece) => sameAt(each, lies(at, piece))));
  /** What the last buzzer found wrong with each puzzle, while the pieces lie as they did then. */
  function faults(): (ShapeFault | null)[] | null {
    if (latest === null || latest.view.phase === "ended") return null;
    if (latest.view.you === null) return ownFaults;
    return flying > 0 || owed !== null || drag?.moved === true ? null : latest.view.faults;
  }

  // ---- Where things are -------------------------------------------------------------------------------
  const pitch = (): number => Math.floor(BOARD_SPAN / Math.max(board().width, board().height));
  /** The square of the board a press at (`x`, `y`) is on; `null` off the board. */
  function cellAt(x: number, y: number): Cell | null {
    const [cx, cy] = [Math.floor((x - BOARD_X) / pitch()), Math.floor((y - BOARD_Y) / pitch())];
    return cx >= 0 && cy >= 0 && cx < board().width && cy < board().height ? [cx, cy] : null;
  }
  /** The piece of the puzzle on the board that lies on `cell`, the one drawn over the others first, and which of its squares that is. */
  function pieceOn(cell: Cell | null): { piece: number; index: number } | null {
    if (cell === null) return null;
    const stack = order[tab] ?? [];
    for (let nth = stack.length - 1; nth >= 0; nth--) {
      const piece = stack[nth];
      const index = placed(pieces[tab][piece], lies(tab, piece)).findIndex(([x, y]) => x === cell[0] && y === cell[1]);
      if (index >= 0) return { piece, index };
    }
    return null;
  }
  /** The piece a press at (`x`, `y`) takes hold of: the one under it, or for a finger one a little way off. */
  function pieceAt(x: number, y: number, finger: boolean): { piece: number; index: number; cell: Cell } | null {
    const around: [number, number][] = finger ? [[0, 0], [-FINGER_REACH, 0], [FINGER_REACH, 0], [0, -FINGER_REACH], [0, FINGER_REACH]] : [[0, 0]];
    for (const [dx, dy] of around) {
      const cell = cellAt(x + dx, y + dy);
      const found = pieceOn(cell);
      if (found !== null && cell !== null) return { ...found, cell };
    }
    return null;
  }
  /** `at` moved the least that brings all of the piece on the board. */
  function onBoard(cells: readonly Cell[], at: Placement): Placement {
    const [width, height] = boxOf(turned(cells, at.turn));
    return { x: Math.min(Math.max(at.x, 0), board().width - width), y: Math.min(Math.max(at.y, 0), board().height - height), turn: at.turn };
  }
  /** Where a piece lying `at` lies after a quarter turn about its square `index`, which stays where it is unless the edge of the board is in the way. */
  function turnedAbout(cells: readonly Cell[], at: Placement, index: number): Placement {
    const turn = (at.turn + 1) % 4;
    const [x, y] = placed(cells, at)[index];
    const [tx, ty] = turned(cells, turn)[index];
    return onBoard(cells, { x: x - tx, y: y - ty, turn });
  }
  /** The square of a piece nearest its middle: what the keys turn it about. */
  function middleOf(cells: readonly Cell[]): number {
    const [mx, my] = [cells.reduce((sum, cell) => sum + cell[0], 0) / cells.length, cells.reduce((sum, cell) => sum + cell[1], 0) / cells.length];
    let best = 0;
    cells.forEach(([x, y], index) => {
      if ((x - mx) ** 2 + (y - my) ** 2 < (cells[best][0] - mx) ** 2 + (cells[best][1] - my) ** 2) best = index;
    });
    return best;
  }

  function say(text: string): void {
    note = text;
    noteT = 2.5;
  }

  function deny(text: string): void {
    say(text);
    sfx.deny();
  }

  /** The line that says which of the three were wrong. */
  const wrongLine = (found: readonly (ShapeFault | null)[]): string => WORDS.wrongOnes(found.flatMap((fault, puzzle) => (fault === null ? [] : [WORDS.colour[puzzle] ?? `${puzzle + 1}`])));

  /** Shows one thing that happened: a sound, and a word in the bar. */
  function show(event: SymEvent): void {
    const mine = me();
    if (event.type === "passed") {
      if (event.player === mine) sfx.win();
      else {
        say(WORDS.say.passedOther(pen.fit(nickOf(event.player), 120), event.place));
        sfx.alarm();
      }
    } else if (event.type === "wrong") {
      if (event.player === mine) {
        const found = latest?.view.faults ?? null;
        deny(found === null ? WORDS.refused.locked : wrongLine(found));
        noteT = 4;
      } else say(WORDS.say.wrongOther(pen.fit(nickOf(event.player), 120)));
    } else if (event.type === "left") {
      say(WORDS.say.leftOther(pen.fit(nickOf(event.player), 120)));
      sfx.back();
    } else if (event.type === "ended") {
      sfx.turn();
    }
  }

  /** Asks the room for the next game, once: a press made again before the room answers is the same press. */
  function askAgain(): void {
    if (starting) return;
    starting = handlers.again();
    if (!starting) say(WORDS.notSent);
  }

  const copyOf = (all: readonly (readonly Placement[])[]): Placement[][] => all.map((puzzle) => puzzle.map((each) => ({ ...each })));

  function update(message: SymMessage): void {
    // the next game has begun: what was asked for is here
    if (message.view.phase !== "ended") starting = false;
    const fresh = latest === null || latest.startedAt !== message.startedAt;
    if (fresh) {
      // a game met part-way is shown as it stands; only what happens from here on is played out
      seen = message.view.events;
      speech.clear();
      pieces = message.view.puzzles.map((puzzle) => puzzle.map((rows) => pieceOf(rows) ?? [[0, 0]]));
      order = pieces.map((puzzle) => puzzle.map((_, piece) => piece));
      chosen = pieces.map(() => 0);
      tab = 0;
      keyed = false;
      drag = null;
      owed = null;
      resetUntil = 0;
      flying = 0;
      solved = false;
      tries = 0;
      ownFaults = null;
      if (latest !== null) sfx.turn();
    }
    if (message.view.phase === "ended" && (fresh || latest?.view.phase !== "ended")) endedAt = time;
    // the room marks the game it sends in answer to what this page asked
    if (message.answer === true) flying = Math.max(0, flying - 1);
    // a game that is over, or three that have passed, take nothing more: whatever was still on its way is not waited for
    if (message.view.phase === "ended" || message.view.standings.find((each) => each.player === message.view.you)?.done != null) {
      flying = 0;
      drag = null;
      owed = null;
    }
    latest = message;
    receivedAt = performance.now();
    offline = false;
    // the room's pieces are the pieces, once it has answered everything asked of it
    if (message.view.you !== null) {
      if (flying === 0) laid = copyOf(message.view.laid);
    } else if (fresh || laid.length !== message.view.laid.length) {
      // someone watching has no pieces in the room: the ones they move are kept here, for as long as the game is
      laid = copyOf(message.view.laid);
    }
    handlers.crowded(isCrowded(message.players.length));
  }

  // ---- Input -----------------------------------------------------------------------------------------
  /**
   * Does `action` on the pieces of someone watching, which the screen alone
   * keeps: the room is not asked. The buzzer checks the shapes as the room
   * would, and locks nothing where they are wrong. Returns whether it was done.
   */
  function askAlone(action: SymAction): boolean {
    if (action.type === "buzz") {
      const found = faultsOf(pieces, laid);
      if (found.every((fault) => fault === null)) {
        solved = true;
        ownFaults = null;
        noteT = 0;
        sfx.win();
      } else {
        tries += 1;
        ownFaults = found;
        deny(wrongLine(found));
        noteT = 4;
      }
      return true;
    }
    const result = layOn(board(), pieces, laid, action);
    if (!result.ok) {
      if (result.reason !== "no-change") deny(WORDS.refused[result.reason] ?? WORDS.refusedOther);
      return false;
    }
    laid = result.laid;
    ownFaults = null;
    return true;
  }

  /** Asks the room for `action`, the pieces on the screen laid so at once. Returns whether it was asked. */
  function ask(action: SymAction): boolean {
    if (latest === null) return false;
    if (latest.view.you === null) return askAlone(action);
    const result = action.type === "buzz" ? null : layOn(board(), pieces, laid, action);
    if (result !== null && !result.ok) {
      // (a piece let go where it was taken up is nothing asked)
      if (result.reason !== "no-change") deny(WORDS.refused[result.reason] ?? WORDS.refusedOther);
      return false;
    }
    if (!handlers.act(action)) {
      say(WORDS.notSent);
      return false;
    }
    if (result !== null) laid = result.laid;
    flying += 1;
    return true;
  }

  /** Tells the room where the piece the keys last turned or moved lies now. */
  function settle(): void {
    if (owed === null) return;
    const { puzzle, piece, at } = owed;
    owed = null;
    ask({ type: "place", puzzle, piece, ...at });
  }

  /** `piece` of the puzzle on the board is drawn over the others from now. */
  function raise(piece: number): void {
    order[tab] = [...(order[tab] ?? []).filter((each) => each !== piece), piece];
    chosen[tab] = piece;
  }

  /** The piece lies `at` on the screen from now, and the room is told after `wait` seconds without another such thing. */
  function owe(piece: number, at: Placement, wait: number): void {
    if (owed !== null && (owed.puzzle !== tab || owed.piece !== piece)) settle();
    owed = { puzzle: tab, piece, at, due: time + wait };
    raise(piece);
  }

  /** Shows `puzzle` on the board. */
  function choose(puzzle: number): void {
    if (puzzle === tab || puzzle < 0 || puzzle >= pieces.length) return;
    settle();
    drag = null;
    tab = puzzle;
    resetUntil = 0;
    sfx.move();
  }

  /** The buzzer. One pressed with no piece moved, or while it is locked, is not sent: the room would count it. */
  function buzz(): void {
    if (locked() > 0) return deny(WORDS.refused.locked);
    settle();
    if (untouched()) return deny(WORDS.refused.untouched);
    ask({ type: "buzz" });
  }

  /** Puts the pieces of the puzzle on the board back where they began, at the second press. */
  function reset(): void {
    settle();
    if (startOf(board(), pieces[tab] ?? []).every((each, piece) => sameAt(each, lies(tab, piece)))) return;
    if (time < resetUntil) {
      resetUntil = 0;
      if (ask({ type: "reset", puzzle: tab })) sfx.back();
      return;
    }
    resetUntil = time + RESET_WAIT;
    say(WORDS.say.resetAgain);
  }

  /** A press at `p` on the board: the piece under it is held from now. */
  function take(p: Press): void {
    const found = pieceAt(p.x, p.y, p.touch);
    if (found === null) return;
    if (owed !== null && (owed.puzzle !== tab || owed.piece !== found.piece)) settle();
    drag = { puzzle: tab, piece: found.piece, index: found.index, at: lies(tab, found.piece), moved: false };
    raise(found.piece);
    sfx.pick();
  }

  /** The pointer that holds a piece has come over the square (`cx`, `cy`): the square of the piece it holds goes there, as far as the board lets it. */
  function pull(cx: number, cy: number): void {
    if (drag === null || drag.puzzle !== tab) return;
    const cells = pieces[tab][drag.piece];
    const [hx, hy] = turned(cells, drag.at.turn)[drag.index];
    const at = onBoard(cells, { x: cx - hx, y: cy - hy, turn: drag.at.turn });
    if (sameAt(at, drag.at)) return;
    drag = { ...drag, at, moved: true };
  }

  /** The pointer has let go: a piece that was moved lies where it is, and one that was not is turned a quarter. */
  function release(): void {
    if (drag === null) return;
    const { puzzle, piece, index, at, moved } = drag;
    drag = null;
    if (puzzle !== tab) return;
    if (moved) {
      // (what the keys owed of this piece is part of where it lies now)
      owed = null;
      if (ask({ type: "place", puzzle, piece, ...at })) sfx.move();
      return;
    }
    owe(piece, turnedAbout(pieces[tab][piece], at, index), TURN_WAIT);
    sfx.move();
  }

  function stepInput(): void {
    if (latest === null) return;
    const pressed = (...codes: string[]): boolean => codes.some((code) => keys.includes(code));
    const clicked = (rect: Box, finger?: Reach): boolean => clicks.some((p) => hits(p, rect, finger));
    if (pressed("KeyM")) setMuted(!isMuted());
    const was = help;
    if (pressed("KeyH")) help = !help;
    if (help && (pressed("Escape", "Enter") || clicks.length > 0)) help = false;
    // the page's own buttons lie over the frame: they give way while the sheet is up
    if (help !== was) handlers.covered(help);
    // (results that were under the sheet are up from now: their buttons wait as they do when a game ends in sight)
    if (was && !help && latest.view.phase === "ended") endedAt = time;
    if (help || was) {
      drag = null;
      return;
    }

    // which puzzle is on the board can be chosen whenever there is a game to look at
    for (let puzzle = 0; puzzle < pieces.length; puzzle++) {
      if (pressed(`Digit${puzzle + 1}`, `Numpad${puzzle + 1}`) || clicked(tabRect(puzzle), TAB_REACH)) choose(puzzle);
    }

    const view = latest.view;
    if (view.phase === "ended") {
      // (the two buttons take no press in the first moment the results are up: `RESULTS_PRESS_HOLD`)
      const pressable = time - endedAt >= RESULTS_PRESS_HOLD;
      if (pressed("Escape") || (pressable && clicked(LOBBY_RECT, LOBBY_REACH))) {
        handlers.lobby();
      } else if ((pressed("Enter", "NumpadEnter", "KeyR") && time - endedAt >= RESULTS_HOLD) || (host && pressable && clicked(AGAIN_RECT, AGAIN_REACH))) {
        if (host) askAgain();
        // (someone who is not the host says with the same key that they would play one more: the tab beside the log shows it)
        else if (!handlers.wantAgain()) say(WORDS.refused["not-host"]);
      }
      return;
    }
    if (!playing()) {
      drag = null;
      return;
    }

    for (const code of keys) {
      if (code.startsWith("Click:")) {
        const p = clicks[Number(code.slice(6))];
        if (p === undefined) continue;
        keyed = false;
        if (hits(p, BUZZ_RECT)) buzz();
        else if (hits(p, RESET_RECT)) reset();
        else take(p);
        continue;
      }
      if (code.startsWith("Drag:")) {
        const [cx, cy] = code.slice(5).split(",").map(Number);
        pull(cx, cy);
        continue;
      }
      if (code === "Up") {
        release();
        continue;
      }
      const many = pieces[tab]?.length ?? 0;
      if (many === 0) continue;
      const piece = Math.min(chosen[tab] ?? 0, many - 1);
      const cells = pieces[tab][piece];
      const at = lies(tab, piece);
      const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (code in step) {
        const to = onBoard(cells, { x: at.x + step[code][0], y: at.y + step[code][1], turn: at.turn });
        if (!sameAt(to, at)) owe(piece, to, KEY_WAIT);
      } else if (code === "Space") {
        owe(piece, turnedAbout(cells, at, middleOf(cells)), KEY_WAIT);
        sfx.move();
      } else if (code === "KeyN") {
        settle();
        chosen[tab] = (piece + 1) % many;
        raise(chosen[tab]);
        sfx.pick();
      } else if (code === "Enter" || code === "NumpadEnter") buzz();
      else if (code === "Backspace" || code === "Delete") reset();
      else continue;
      keyed = true;
    }
  }

  // ---- One step of the screen's clock ---------------------------------------------------------------
  function step(): void {
    const dt = STEP;
    time += dt;
    if (noteT > 0) noteT -= dt;
    for (const [player, line] of speech) {
      line.t -= dt;
      if (line.t <= 0) speech.delete(player);
    }
    if (latest !== null) {
      const view = latest.view;
      const fresh = Math.min(view.events - seen, view.history.length);
      seen = view.events;
      for (const event of fresh > 0 ? view.history.slice(-fresh) : []) show(event);
      // the time is nearly up: a tick a second
      const mine = playing() ? left(latest.clock.turn) : null;
      const second = mine === null ? null : Math.ceil(mine / 1000);
      if (second === null || second > HURRY_FROM) ticked = -1;
      else if (second !== ticked) {
        ticked = second;
        if (second > 0) sfx.move();
      }
    }
    stepInput();
    // a piece the keys have left alone for a moment: the room is told where it lies
    if (owed !== null && time >= owed.due) settle();
    keys.length = 0;
    clicks.length = 0;
  }

  // ---- Drawing ---------------------------------------------------------------------------------------
  function plate(words: string, y: number, colour: string): void {
    const width = Math.min(SCENE_W - 4, Math.max(120, pen.width(words) + 16));
    const x = Math.round(SCENE_W / 2 - width / 2);
    pen.px(x, y, width, 17, C.ink);
    pen.txt(pen.fit(words, width - 8), x + Math.round(width / 2), y + 2, colour, "center");
  }

  function button(rect: Box, label: string, lit: boolean, on: boolean): void {
    const [x, y, w, h] = rect;
    pen.px(x, y, w, h, lit ? C.amberD : C.steelDD);
    pen.px(x + 1, y + 1, w - 2, h - 2, lit ? "#3a2a12" : on && inRect(mouse, rect) ? C.btnH : C.btn);
    if (label !== "") pen.txt(pen.fit(label, w - 4), x + Math.round(w / 2), y + Math.round((h - 13) / 2), lit ? C.amber : on ? C.bone : C.dim, "center");
  }

  /** One piece of `cells` on the board, `dx` and `dy` pixels off, in `colour`, its edge in `edge`. */
  function drawPiece(cells: readonly Cell[], colour: string, edge: string, dx = 0, dy = 0): void {
    const p = pitch();
    const has = (x: number, y: number): boolean => cells.some((cell) => cell[0] === x && cell[1] === y);
    for (const [x, y] of cells) {
      const [px, py] = [BOARD_X + dx + x * p, BOARD_Y + dy + y * p];
      pen.px(px, py, p + 1, p + 1, colour);
    }
    for (const [x, y] of cells) {
      const [px, py] = [BOARD_X + dx + x * p, BOARD_Y + dy + y * p];
      if (!has(x, y - 1)) pen.px(px, py, p + 1, 1, edge);
      if (!has(x, y + 1)) pen.px(px, py + p, p + 1, 1, edge);
      if (!has(x - 1, y)) pen.px(px, py, 1, p + 1, edge);
      if (!has(x + 1, y)) pen.px(px + p, py, 1, p + 1, edge);
    }
  }

  function drawBoard(): void {
    if (latest === null) return;
    const on = board();
    const p = pitch();
    const view = latest.view;
    pen.px(BOARD_X, BOARD_Y, on.width * p + 1, on.height * p + 1, FIELD);
    for (let x = 0; x <= on.width; x++) pen.px(BOARD_X + x * p, BOARD_Y, 1, on.height * p + 1, GRID);
    for (let y = 0; y <= on.height; y++) pen.px(BOARD_X, BOARD_Y + y * p, on.width * p + 1, 1, GRID);
    const shades = SHADES[tab % SHADES.length];
    const mine = pieces[tab] ?? [];
    if (view.answer !== null) {
      // the game is over: one answer to the puzzle, in the middle of the board
      const answer = view.answer[tab] ?? [];
      const all = mine.flatMap((cells, piece) => (answer[piece] === undefined ? [] : placed(cells, answer[piece])));
      if (all.length === 0) return;
      const [width, height] = boxOf(all);
      const [ox, oy] = [Math.floor((on.width - width) / 2) - Math.min(...all.map((cell) => cell[0])), Math.floor((on.height - height) / 2) - Math.min(...all.map((cell) => cell[1]))];
      mine.forEach((cells, piece) => {
        if (answer[piece] !== undefined) drawPiece(placed(cells, { ...answer[piece], x: answer[piece].x + ox, y: answer[piece].y + oy }), shades[piece % shades.length], EDGE);
      });
      return;
    }
    const at = lying(tab);
    const held = drag !== null && drag.puzzle === tab ? drag.piece : null;
    const over = playing() && !keyed && !TOUCH && held === null && mouse.x >= 0 ? (pieceOn(cellAt(mouse.x, mouse.y))?.piece ?? null) : null;
    for (const piece of order[tab] ?? []) {
      const marked = piece === held || (keyed && playing() && piece === chosen[tab]);
      drawPiece(placed(mine[piece], at[piece]), shades[piece % shades.length], marked ? C.amber : piece === over ? OVER : EDGE);
    }
    // squares two pieces lie on: pieces on a table could not
    for (const [x, y] of overlaps(mine, at)) {
      pen.px(BOARD_X + x * p + 3, BOARD_Y + y * p + 3, p - 5, p - 5, C.crim);
      pen.px(BOARD_X + x * p + 5, BOARD_Y + y * p + 5, p - 9, p - 9, C.ink);
    }
  }

  /** Left of the board: the three puzzles, what a press does, what the buzzer found, the two buttons, and under them the game's level. */
  function drawSide(): void {
    if (latest === null) return;
    const view = latest.view;
    const level = GAMES["symmetrical-puzzle"].variants.find((each) => each.id === view.level);
    if (level !== undefined) pen.txt(pen.fit(level.title[lang], 98), SIDE_X, LEVEL_Y, C.dim);
    const found = faults();
    pieces.forEach((_, puzzle) => {
      const [x, y, w, h] = tabRect(puzzle);
      const on = puzzle === tab;
      pen.px(x, y, w, h, on ? C.amberD : C.steelDD);
      pen.px(x + 1, y + 1, w - 2, h - 2, on ? "#3a2a12" : inRect(mouse, [x, y, w, h]) ? C.btnH : C.btn);
      pen.px(x + 4, y + 4, 10, 10, SHADES[puzzle % SHADES.length][0]);
      pen.px(x + 4, y + 4, 10, 1, EDGE);
      pen.px(x + 4, y + 13, 10, 1, EDGE);
      pen.px(x + 4, y + 4, 1, 10, EDGE);
      pen.px(x + 13, y + 4, 1, 10, EDGE);
      // what the last buzzer made of it, at the end of the tab: a tick, or a cross
      if (found !== null) {
        const [mx, my] = [x + w - 15, y + 5];
        if (found[puzzle] === null) {
          for (let i = 0; i < 3; i++) pen.px(mx + i, my + 4 + i, 2, 1, C.teal);
          for (let i = 0; i < 6; i++) pen.px(mx + 3 + i, my + 6 - i, 2, 1, C.teal);
        } else {
          for (let i = 0; i < 8; i++) {
            pen.px(mx + i, my + i, 2, 1, C.crim);
            pen.px(mx + 7 - i, my + i, 2, 1, C.crim);
          }
        }
      }
      pen.txt(pen.fit(`${TOUCH ? "" : `${puzzle + 1} `}${WORDS.colour[puzzle] ?? ""}`, w - 24 - (found === null ? 0 : 16)), x + 18, y + 2, on ? C.amber : C.bone);
    });
    if (view.answer !== null) {
      pen.txt(pen.fit(WORDS.side.answer, 98), SIDE_X, HINT_Y, C.teal);
      return;
    }
    // (someone watching has the same beside the pieces the screen keeps for them)
    const wrong = view.you === null ? tries : (standingOf(view.you)?.wrong ?? 0);
    if (found !== null) pen.txt(pen.fit(found[tab] === null ? WORDS.right : WORDS.fault[found[tab] as ShapeFault], 98), SIDE_X, FAULT_Y, found[tab] === null ? C.teal : C.crim);
    else if (wrong > 0) pen.txt(pen.fit(WORDS.side.wrong(wrong), 98), SIDE_X, FAULT_Y, C.boneD);
    if (!playing()) return;
    pen.txt(pen.fit(WORDS.side.drag, 98), SIDE_X, HINT_Y, C.dim);
    pen.txt(pen.fit(WORDS.side.turn, 98), SIDE_X, HINT_Y + 14, C.dim);
    const wait = locked();
    button(BUZZ_RECT, wait > 0 ? WORDS.button.locked(wait) : WORDS.button.buzz, wait === 0 && !untouched(), wait === 0);
    button(RESET_RECT, time < resetUntil ? WORDS.button.resetAgain : WORDS.button.reset, false, !startOf(board(), pieces[tab] ?? []).every((each, piece) => sameAt(each, lies(tab, piece))));
  }

  function drawScene(): void {
    if (latest === null) return;
    const view = latest.view;
    pen.px(0, 0, SCENE_W, BAR_Y, C.night);
    drawSide();
    drawBoard();
    if (latest.frozen && view.phase !== "ended") {
      // the game's own clock stands still; this one runs, and ends the game at nought
      const stand = latest.clock.stand === null ? null : Math.max(0, latest.clock.stand - (performance.now() - receivedAt));
      plate(WORDS.waitingBack(stand === null ? null : Math.ceil(stand / 1000)), 96, C.boneD);
    }
  }

  /** The words for where the game stands, and their colour. */
  function standing(): [string, string] {
    if (latest === null) return ["", C.boneD];
    const view = latest.view;
    if (noteT > 0) return [note, C.amber];
    if (offline) return [WORDS.standing.offline, C.crim];
    if (view.phase === "ended") return [WORDS.standing.over, C.amber];
    if (latest.frozen) return [WORDS.standing.paused, C.boneD];
    const ms = left(latest.clock.turn);
    const clock = ms === null ? "" : clockOf(ms);
    if (view.you === null) return solved ? [WORDS.standing.watchedRight(clock), C.teal] : [WORDS.standing.watching(clock), C.bone];
    const mine = standingOf(view.you);
    if (mine?.done != null) return [WORDS.standing.passed(view.passed.indexOf(view.you) + 1, clock), C.teal];
    if (locked() > 0) return [WORDS.standing.locked(locked(), clock), C.crim];
    return [WORDS.standing.play(clock), C.amber];
  }

  /** The players in the order they are listed: by their places once the game is played to its end; before that those who passed first, then by their numbers. */
  function listed(): number[] {
    if (latest === null) return [];
    const view = latest.view;
    if (view.places !== null) return view.places.map((each) => each.player);
    return [...view.passed, ...view.players.filter((player) => !view.passed.includes(player))];
  }

  function drawPanel(): void {
    if (latest === null) return;
    const view = latest.view;
    const x = PANEL_X;
    const mine = me();
    pen.px(SCENE_W, 0, W - SCENE_W, BAR_Y, C.night);
    pen.px(SCENE_W, 0, 1, BAR_Y, C.steelDD);
    pen.txt(WORDS.heading, x, 3, C.bone);
    const turn = left(latest.clock.turn);
    if (turn !== null) pen.txt(clockOf(turn), W - 5, 3, Math.ceil(turn / 1000) <= HURRY_FROM ? C.crim : C.boneD, "right");
    const players = listed();
    const layout = panelLayout(players.length);
    if (!layout.crowded) pen.px(x, 16, PANEL_WIDTH, 1, C.steelDD);
    players.forEach((player, at) => {
      const { dx, y } = entryAt(layout, at);
      const ex = x + dx;
      let right = ex + layout.entryWidth - 1;
      const info = latest!.players.find((one) => one.id === player);
      const gone = info !== undefined && (info.left || !info.connected);
      const stands = standingOf(player);
      const status = stands === undefined ? "" : stands.done !== null ? WORDS.status.passed(clockOf(stands.done)) : stands.left ? WORDS.status.left : view.places !== null ? WORDS.status.failed : WORDS.status.at(stands.moves, stands.wrong);
      // who is still at their puzzles
      if (view.phase === "play" && stands !== undefined && stands.done === null && !stands.left) pen.px(ex - 3, y + 2, 2, 9, C.amber);
      pen.txt(status, right, y, stands?.done != null ? C.teal : stands?.left === true || view.places !== null ? C.dim : C.boneD, "right");
      right -= pen.width(status) + 4;
      const voice = info === undefined || info.bot || info.left ? "out" : handlers.voice(player);
      const room = right - ex - (voice !== "out" ? VOICE_MARK_W + 2 : 0);
      const name = pen.fit(info?.nick ?? "", Math.min(NAME_WIDTH, room));
      pen.txt(name, ex, y, gone ? C.dim : mine === player ? C.amber : C.bone);
      if (voice !== "out") drawVoiceMark(pen, ex + pen.width(name) + 2, y, voice, time);
    });
    pen.px(x, 86, PANEL_WIDTH, 1, C.steelDD);
    // the log: the latest of what happened
    const rows: [string, string][] = [];
    /** A line that names `player`, the name cut so that the rest of the line is there to be read. */
    const named = (player: number, line: (who: string) => string): string => line(pen.fit(nickOf(player), Math.max(LOG_NAME, PANEL_WIDTH - pen.width(line("")))));
    for (const event of view.history) {
      if (event.type === "passed") rows.push([named(event.player, (who) => WORDS.log.passed(who, event.place, clockOf(event.ms))), C.teal]);
      else if (event.type === "wrong") rows.push([named(event.player, (who) => WORDS.log.wrong(who)), C.boneD]);
      else if (event.type === "left") rows.push([named(event.player, (who) => WORDS.log.left(who)), C.boneD]);
      else rows.push([WORDS.ended[event.reason], C.amber]);
    }
    const from = Math.max(0, rows.length - layout.logRows);
    for (let i = from; i < rows.length; i++) pen.txt(pen.fit(rows[i][0], PANEL_WIDTH), x, layout.logTop + (i - from) * LOG_PITCH, rows[i][1]);
    // a chat line beside its speaker's name, over the edge of the scene
    for (const [player, line] of speech) {
      const at = players.indexOf(player);
      if (at >= 0) drawSpeech(pen, { label: { x: SCENE_W, y: entryAt(layout, at).y, align: "left" } }, line.lines);
    }
  }

  /** What this player came out of the game with, in the word the results lead with: passed or failed; `null` while it is played, for someone who watched, and for a game cut short. */
  function verdict(): string | null {
    const mine = me();
    if (latest === null || latest.view.places === null || mine === null) return null;
    return standingOf(mine)?.done != null ? WORDS.result.passed : WORDS.result.failed;
  }

  function drawResults(): void {
    if (latest === null) return;
    const view = latest.view;
    const own = verdict();
    const mine = standingOf(me());
    pen.txt(own ?? WORDS.result.over, 10, 234, own === WORDS.result.passed ? C.teal : C.bone, "left", 24);
    const first = view.passed[0];
    const named = view.places === null ? WORDS.ended[view.ended ?? "abandoned"] : first === undefined ? WORDS.result.nobody : WORDS.result.first(pen.fit(nickOf(first), 120));
    pen.txt(pen.fit(named, RESULT_WIDTH), 96, 226, C.bone);
    const how = mine === undefined ? (solved ? WORDS.result.watchedRight : "") : mine.done !== null ? WORDS.result.place(view.passed.indexOf(mine.player) + 1, clockOf(mine.done)) : WORDS.result.notPassed(mine.moves, mine.wrong);
    pen.txt(pen.fit(how, RESULT_WIDTH), 96, 240, C.boneD);
    if (noteT > 0) pen.txt(pen.fit(note, RESULT_WIDTH), 96, 254, C.amber);
    else pen.txt(starting ? WORDS.result.sending : host ? WORDS.result.hostNext : handlers.out() ? WORDS.result.waitHostOut : WORDS.result.waitHost, 96, 254, C.boneD);
    // (dim while they take no press yet: `RESULTS_PRESS_HOLD`)
    const pressable = time - endedAt >= RESULTS_PRESS_HOLD;
    if (host) button(AGAIN_RECT, WORDS.button.again, !starting && pressable, !starting && pressable);
    button(LOBBY_RECT, WORDS.button.lobby, false, pressable);
  }

  function drawBar(): void {
    if (latest === null) return;
    pen.px(0, BAR_Y, W, H - BAR_Y, C.bar);
    pen.px(0, BAR_Y, W, 1, C.steelDD);
    const view = latest.view;
    if (view.phase === "ended") {
      drawResults();
      return;
    }
    const [words, colour] = standing();
    pen.txt(pen.fit(words, W - 12), 6, 225, colour);
    // which keys open the rules and mute the sound; under a finger, where the menu that does is
    const idle = TOUCH ? PAGE.menu.hint : WORDS.keys.idle;
    if (view.you === null && !solved && untouched()) {
      // someone watching who has moved nothing yet is told what the game is, over the keys
      pen.txt(pen.fit(WORDS.sheet.brief.goal, W - 12), 6, 240, C.boneD);
      pen.txt(idle, 6, 254, C.dim);
      return;
    }
    pen.txt(pen.fit(playing() && !TOUCH ? WORDS.keys.play : idle, W - 12), 6, 240, C.dim);
    if (playing() && !TOUCH) pen.txt(pen.fit(idle, W - 12), 6, 254, C.dim);
  }

  function drawHelp(): void {
    if (latest === null) return;
    const lines = WORDS.help(latest.rules);
    pen.clear(C.night);
    pen.px(8, 8, W - 16, H - 16, C.steelDD);
    pen.px(9, 9, W - 18, H - 18, C.bar);
    lines.forEach((line, i) => {
      if (line.text !== "") pen.txt(pen.fit(line.text, W - 44), 22, 20 + i * 15, line.tone === "title" ? C.amber : line.tone === "dim" ? C.boneD : line.tone === "mark" ? C.teal : C.bone);
    });
  }

  function draw(): void {
    pen.clear(C.night);
    if (latest === null) return;
    if (help) {
      drawHelp();
      return;
    }
    drawScene();
    drawPanel();
    drawBar();
  }

  // ---- The screen, the loop and the listeners ---------------------------------------------------------
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (canvas.hidden) return;
    // a key typed into a text box (the chat) is not for the game, and neither is one pressed on a button
    // the player has gone to with the keyboard: that key is the button's
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLButtonElement) return;
    startAudio();
    // an arrow held down goes on moving the piece
    if (event.code.startsWith("Arrow") || !event.repeat) keys.push(event.code);
    if (event.code === "Space" || event.code.startsWith("Arrow") || event.code === "Backspace") event.preventDefault();
  };
  /** Tells the step of the square a pointer held down has come over, once for each. */
  function dragTo(x: number, y: number): void {
    if (!down || latest === null) return;
    const p = pitch();
    // (a pointer past the edge of the board still pulls the piece toward it)
    const [cx, cy] = [Math.floor((x - BOARD_X) / p), Math.floor((y - BOARD_Y) / p)];
    if (`${cx},${cy}` === overCell) return;
    overCell = `${cx},${cy}`;
    keys.push(`Drag:${cx},${cy}`);
  }
  const unwatch = watchPointer(canvas, W, H, {
    move(p): void {
      mouse.x = p.x;
      mouse.y = p.y;
      dragTo(p.x, p.y);
    },
    down(p): void {
      startAudio();
      mouse.x = p.x;
      mouse.y = p.y;
      down = true;
      overCell = `${Math.floor((p.x - BOARD_X) / pitch())},${Math.floor((p.y - BOARD_Y) / pitch())}`;
      clicks.push(p);
      keys.push(`Click:${clicks.length - 1}`);
    },
    up(): void {
      if (down) keys.push("Up");
      down = false;
    },
    // a pointer that has left the screen, or a finger that has lifted, is over none of its buttons
    gone(): void {
      mouse.x = -1;
      mouse.y = -1;
      if (down) keys.push("Up");
      down = false;
    },
  });
  addEventListener("keydown", onKeyDown);

  let last = performance.now() / 1000;
  let behind = 0;
  function loop(): void {
    if (stopped) return;
    const now = performance.now() / 1000;
    // a stalled tab never fast-forwards the screen
    behind += Math.min(now - last, 0.25);
    last = now;
    let stepped = false;
    while (behind >= STEP) {
      step();
      behind -= STEP;
      stepped = true;
    }
    // nothing on the screen moves between two steps: a display faster than the screen's clock is not drawn the same picture twice
    if (stepped) draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  // the pixel font comes with the page: draw again once it is in
  void pixelFont();

  return {
    update,
    verdict,
    // a game that stands still waits on no one
    waits: (): boolean => latest !== null && !latest.frozen && symWaits(latest.view),
    refused(reason: string): void {
      starting = false;
      // what was refused is not on the room's board: the screen takes the room's again once nothing else is on its way
      flying = Math.max(0, flying - 1);
      // (the pieces of someone watching are not the room's, and stay)
      if (flying === 0 && latest !== null && latest.view.you !== null) laid = copyOf(latest.view.laid);
      say(WORDS.refused[reason] ?? WORDS.refusedOther);
      sfx.deny();
    },
    lost(): void {
      starting = false;
      // whether what was sent reached the room is not known: the game the room sends on coming back will say
      flying = 0;
      drag = null;
      owed = null;
      if (latest !== null && latest.view.you !== null) laid = copyOf(latest.view.laid);
      offline = true;
    },
    setHost(value: boolean): void {
      host = value;
    },
    say(slot: number, text: string): void {
      if (latest === null) return;
      // someone watching has no place to speak from: their line is in the chat alone
      const player = latest.players.find((each) => each.id === slot && !each.bot && !each.left);
      if (player === undefined) return;
      speech.set(slot, { lines: speechLines(pen, text), t: speechSeconds(text) });
    },
    press(code: string): void {
      keys.push(code);
    },
    destroy(): void {
      stopped = true;
      removeEventListener("keydown", onKeyDown);
      unwatch();
    },
  };
}
