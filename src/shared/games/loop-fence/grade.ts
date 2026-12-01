/**
 * How hard a puzzle of 울타리 치기 is to reason out, for the levels a room
 * chooses between (design/games/loop-fence.md, "난이도").
 *
 * The room never asks this: it is for the tool that makes the puzzles
 * (`tools/loop-fence-puzzles.ts`), which keeps for a level only what grades
 * as that level, and for the tests that hold the stored puzzles to it.
 *
 * A puzzle is solved here as a person would without guessing. The plain
 * steps are taken for as long as there are any:
 * - a square that has its number takes no more fence, and one that needs
 *   all the sides it has left gets them;
 * - a dot with two pieces of fence takes no more, one with a single piece
 *   and one side left gets it, and one with nothing and one side left gets
 *   none;
 * - a side that would close the fence while some of it lies elsewhere, or a
 *   number is not met yet, gets none.
 * Where they run out, one side is looked a step ahead: were it fence (or
 * not), the plain steps would come to something impossible, so it is the
 * other. That is one "look", and the nearest one is taken each time: the
 * one whose plain steps come to the impossible soonest. The grade is how
 * many looks the puzzle takes, how far the farthest of them had to see, and
 * whether that came to the fence at all: where no single look helps, a
 * person has to reason two steps ahead, or guess.
 */
import { endsOf, sidesAround, sidesOf, type Puzzle } from "./fence";

/** What is known of a side while a puzzle is reasoned out. */
const OPEN = 0;
const ON = 1;
const OFF = 2;

/** How a puzzle graded. */
export interface Grade {
  /** Whether the plain steps and single looks ahead came to the fence. */
  solved: boolean;
  /** How many times a side had to be looked a step ahead. */
  looks: number;
  /** Of the look that had to see farthest: how many sides the plain steps settled before they came to something impossible. The hardest step of the puzzle. */
  deepest: number;
  /** The fence it came to, whether it runs along each side; `null` where it came to none. */
  fence: boolean[] | null;
}

/** The parts of a board the steps go over: of each side its two dots, of each dot its sides, of each square with a number its four sides, and of each side the squares with a number it is a side of (their places in `squares`). */
interface Board {
  puzzle: Puzzle;
  sides: number;
  ends: [number, number][];
  dots: number[][];
  squares: { clue: number; sides: number[] }[];
  squaresAt: number[][];
}

function boardOf(puzzle: Puzzle): Board {
  const sides = sidesOf(puzzle);
  const ends = Array.from({ length: sides }, (_, side) => endsOf(puzzle, side));
  const dots: number[][] = Array.from({ length: (puzzle.width + 1) * (puzzle.height + 1) }, () => []);
  ends.forEach(([a, b], side) => {
    dots[a].push(side);
    dots[b].push(side);
  });
  const squares: Board["squares"] = [];
  const squaresAt: number[][] = Array.from({ length: sides }, () => []);
  puzzle.clues.forEach((clue, cell) => {
    if (clue === null) return;
    for (const side of sidesAround(puzzle, cell)) squaresAt[side].push(squares.length);
    squares.push({ clue, sides: sidesAround(puzzle, cell) });
  });
  return { puzzle, sides, ends, dots, squares, squaresAt };
}

/**
 * Takes the plain steps on `marks` for as long as there are any. `marks` is
 * changed. Returns how many sides that settled, and whether it came to
 * something impossible. With `within` it gives up, as if nothing impossible
 * were there, once that many sides are settled: a look that has to see so
 * far is not the nearest.
 *
 * `changed` is the one side that differs from marks the steps had all been
 * taken on; without it every square and dot is gone over. A square or a dot
 * has a step to take only when one of its sides has changed since it was
 * last gone over, so only those are: in the order they would be were all of
 * them gone over, which leaves what is settled, and in what order, the same.
 */
function settle(board: Board, marks: Uint8Array, within = Infinity, changed = -1): { ok: boolean; settled: number } {
  let settled = 0;
  const squareDue = new Uint8Array(board.squares.length).fill(changed < 0 ? 1 : 0);
  const dotDue = new Uint8Array(board.dots.length).fill(changed < 0 ? 1 : 0);
  const touch = (side: number): void => {
    for (const square of board.squaresAt[side]) squareDue[square] = 1;
    dotDue[board.ends[side][0]] = 1;
    dotDue[board.ends[side][1]] = 1;
  };
  if (changed >= 0) touch(changed);
  /** Whether a piece of fence has been drawn since the fence was last looked at as it lies: only then can a side have come to close it. */
  let drawn = changed < 0 || marks[changed] === ON;
  const count = (sides: readonly number[], what: number): number => {
    let n = 0;
    for (const side of sides) if (marks[side] === what) n += 1;
    return n;
  };
  const give = (sides: readonly number[], what: number): void => {
    for (const side of sides) {
      if (marks[side] !== OPEN) continue;
      marks[side] = what;
      settled += 1;
      touch(side);
      if (what === ON) drawn = true;
    }
  };
  const group = new Int32Array(board.dots.length);
  /** Of each dot: how many pieces of fence end at it, as of the last time the fence was looked at as it lies. */
  const pieces = new Uint8Array(board.dots.length);
  const find = (dot: number): number => {
    while (group[dot] !== dot) {
      group[dot] = group[group[dot]];
      dot = group[dot];
    }
    return dot;
  };

  for (;;) {
    if (settled >= within) return { ok: true, settled };
    const before = settled;
    for (let at = 0; at < board.squares.length; at++) {
      if (squareDue[at] === 0) continue;
      squareDue[at] = 0;
      const square = board.squares[at];
      const on = count(square.sides, ON);
      const open = count(square.sides, OPEN);
      if (on > square.clue || on + open < square.clue) return { ok: false, settled };
      if (open === 0) continue;
      if (on === square.clue) give(square.sides, OFF);
      else if (on + open === square.clue) give(square.sides, ON);
    }
    for (let dot = 0; dot < board.dots.length; dot++) {
      if (dotDue[dot] === 0) continue;
      dotDue[dot] = 0;
      const sides = board.dots[dot];
      const on = count(sides, ON);
      const open = count(sides, OPEN);
      if (on > 2 || (on === 1 && open === 0)) return { ok: false, settled };
      if (open === 0) continue;
      if (on === 2 || (on === 0 && open === 1)) give(sides, OFF);
      else if (on === 1 && open === 1) give(sides, ON);
    }
    if (settled !== before) continue;
    // nothing more to take: with no side left open and no fence closed, there is none
    if (!drawn) return { ok: marks.includes(OPEN), settled };
    drawn = false;

    // the fence as it lies: its pieces, and whether one of them has closed
    for (let dot = 0; dot < group.length; dot++) group[dot] = dot;
    pieces.fill(0);
    let fence = 0;
    let closed = false;
    for (let side = 0; side < board.sides; side++) {
      if (marks[side] !== ON) continue;
      fence += 1;
      pieces[board.ends[side][0]] += 1;
      pieces[board.ends[side][1]] += 1;
      const a = find(board.ends[side][0]);
      const b = find(board.ends[side][1]);
      if (a === b) closed = true;
      else group[a] = b;
    }
    const met = (plus: number): boolean => board.squares.every((square) => count(square.sides, ON) + (plus >= 0 && square.sides.includes(plus) ? 1 : 0) === square.clue);
    /** How many pieces of fence the closed loop, or the piece `dot` is on, has. */
    const pieceOf = (dot: number): number => {
      const root = find(dot);
      let n = 0;
      for (let side = 0; side < board.sides; side++) if (marks[side] === ON && find(board.ends[side][0]) === root) n += 1;
      return n;
    };
    if (closed) {
      // a closed fence is all of it: no dot has one piece, nothing lies elsewhere, every number is met, and no side is left to draw
      if (pieces.includes(1) || pieceOf(board.ends[marks.indexOf(ON)][0]) !== fence || !met(-1)) return { ok: false, settled };
      for (let side = 0; side < board.sides; side++) {
        if (marks[side] !== OPEN) continue;
        marks[side] = OFF;
        settled += 1;
      }
      return { ok: true, settled };
    }
    for (let side = 0; side < board.sides; side++) {
      if (marks[side] !== OPEN) continue;
      const [a, b] = board.ends[side];
      if (pieces[a] !== 1 || pieces[b] !== 1 || find(a) !== find(b)) continue;
      // this side would close the fence: only where that is all of it and every number is then met
      if (pieceOf(a) === fence && met(side)) continue;
      marks[side] = OFF;
      settled += 1;
      touch(side);
    }
    if (settled === before) return { ok: marks.includes(OPEN), settled };
  }
}

/** How `puzzle` grades. A puzzle with no fence, or more than one, does not come to one here and is not solved. */
export function gradeOf(puzzle: Puzzle): Grade {
  const board = boardOf(puzzle);
  const marks = new Uint8Array(board.sides);
  const first = settle(board, marks);
  const grade: Grade = { solved: false, looks: 0, deepest: 0, fence: null };
  if (!first.ok) return grade;
  while (marks.includes(OPEN)) {
    let best: { side: number; to: number; reach: number } | null = null;
    for (let side = 0; side < board.sides; side++) {
      if (marks[side] !== OPEN) continue;
      for (const tried of [ON, OFF]) {
        const trial = marks.slice();
        trial[side] = tried;
        // (only a look nearer than the nearest found so far is of use)
        const came = settle(board, trial, best === null ? Infinity : best.reach, side);
        if (!came.ok && (best === null || came.settled < best.reach)) best = { side, to: tried === ON ? OFF : ON, reach: came.settled };
      }
    }
    if (best === null) return grade;
    marks[best.side] = best.to;
    grade.looks += 1;
    grade.deepest = Math.max(grade.deepest, best.reach);
    if (!settle(board, marks, Infinity, best.side).ok) return grade;
  }
  grade.solved = true;
  grade.fence = Array.from(marks, (mark) => mark === ON);
  return grade;
}
