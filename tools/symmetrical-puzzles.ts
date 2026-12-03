/**
 * Makes the puzzles 대칭 퍼즐 comes with: src/shared/games/symmetrical-puzzle/sets.json.
 *
 *   npx esbuild tools/symmetrical-puzzles.ts --bundle --platform=node --format=esm --outfile=<somewhere>/make.mjs
 *   node <somewhere>/make.mjs <seed> [the sets.json there is] > <somewhere>/sets.json
 *
 * and the file written is put in the place of the one read. The sets the
 * file has are kept, each where it is: a game stored in a room names its set
 * by its place in the file. Then every level is filled up to as many sets as
 * it asks for (`puzzle-levels.json`), with sets made here.
 *
 * A set is three puzzles, as the show's three colours were. A puzzle is
 * made from pieces: each grown by chance, a square beside one it has, to as
 * many squares as the level says; one that is its own mirror image, or more
 * than `LONGEST` squares long, is not taken, and neither are two of the same
 * shape in one puzzle. Every shape with a line of symmetry the pieces can
 * make is then counted (`solve.ts`), and the puzzle is kept where it has as
 * many as the level asks for. No puzzle is in the file twice. The same seed
 * and the same file make the same sets.
 *
 * Design: design/games/symmetrical-puzzle.md.
 */
import { readFileSync } from "node:fs";
import configJson from "../src/shared/games/symmetrical-puzzle/config.json";
import levelsJson from "../src/shared/games/symmetrical-puzzle/puzzle-levels.json";
import { boxOf, isSymmetric, nameOf, rowsOf, turned, type Cell } from "../src/shared/games/symmetrical-puzzle/shape";
import { answersOf } from "../src/shared/games/symmetrical-puzzle/solve";

/** What a level asks of one of its puzzles: how many pieces, of how many squares each (from, to), and how many answers (from, to). */
interface Making {
  pieces: number;
  cells: number[];
  answers: number[];
}
const levels: Record<string, { many: number; puzzles: Making[] }> = levelsJson;
const board = configJson.board;

/** The most squares a piece is long: the pieces of a puzzle lie apart round the edge of the board before anyone has moved them (`startOf`). */
const LONGEST = 5;

/** How many puzzles are made by chance for one that is kept, before the tool gives up. */
const GIVE_UP = 20000;

const seed = Number(process.argv[2]);
const file = process.argv[3];
if (!Number.isInteger(seed)) throw new Error("usage: <seed> [the sets.json there is]");

/** mulberry32: a small generator, so that a seed makes the same puzzles on any machine. */
let state = 0;
function random(): number {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (below: number): number => Math.floor(random() * below);

/** A piece of `many` squares by chance: each square beside one the piece has. */
function pieceByChance(many: number): Cell[] {
  const cells: Cell[] = [[0, 0]];
  while (cells.length < many) {
    const [x, y] = cells[pick(cells.length)];
    const [dx, dy] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ][pick(4)];
    if (!cells.some((cell) => cell[0] === x + dx && cell[1] === y + dy)) cells.push([x + dx, y + dy]);
  }
  return cells;
}

/** The same piece whichever way it is turned. */
const shapeOf = (cells: readonly Cell[]): string => [0, 1, 2, 3].map((turn) => nameOf(turned(cells, turn))).sort()[0];
/** The same puzzle whatever order its pieces are in. */
const puzzleName = (pieces: readonly (readonly Cell[])[]): string => pieces.map(shapeOf).sort().join("|");

interface Puzzle {
  pieces: string[][];
  answer: number[][];
}
interface PuzzleSet {
  level: string;
  puzzles: Puzzle[];
}

const made: PuzzleSet[] = file === undefined ? [] : (JSON.parse(readFileSync(file, "utf8")) as PuzzleSet[]);
const seen = new Set<string>();
for (const stored of made)
  for (const puzzle of stored.puzzles)
    seen.add(
      puzzleName(
        puzzle.pieces.map((rows) => {
          const cells: Cell[] = [];
          rows.forEach((row, y) => [...row].forEach((mark, x) => mark === "#" && cells.push([x, y])));
          return cells;
        }),
      ),
    );

/** A puzzle the file has not, that is what `making` asks for. */
function puzzleFor(making: Making): Puzzle {
  for (let tries = 0; ; tries++) {
    // (a level that asks for more puzzles of a kind than there are would be looked for without end)
    if (tries >= GIVE_UP) throw new Error(`no puzzle of ${JSON.stringify(making)} the file has not, in ${GIVE_UP} tries`);
    const pieces: Cell[][] = [];
    while (pieces.length < making.pieces) {
      const cells = pieceByChance(making.cells[0] + pick(making.cells[1] - making.cells[0] + 1));
      if (isSymmetric(cells) || Math.max(...boxOf(cells)) > LONGEST) continue;
      if (pieces.some((piece) => shapeOf(piece) === shapeOf(cells))) continue;
      pieces.push(cells);
    }
    const name = puzzleName(pieces);
    if (seen.has(name)) continue;
    const answers = answersOf(pieces, board, making.answers[1] + 1);
    if (answers.length < making.answers[0] || answers.length > making.answers[1]) continue;
    seen.add(name);
    return { pieces: pieces.map((cells) => rowsOf(cells)), answer: answers[0].map((each) => [each.x, each.y, each.turn]) };
  }
}

Object.keys(levels).forEach((id, nth) => {
  // (each level draws from a sequence of its own, so that filling one up does not change what another gets)
  state = (seed + nth * 0x9e3779b9) >>> 0;
  for (let there = made.filter((stored) => stored.level === id).length; there < levels[id].many; there++) {
    made.push({ level: id, puzzles: levels[id].puzzles.map(puzzleFor) });
    // (how far it is, for whoever waits on it)
    process.stderr.write(`${id} ${there + 1}/${levels[id].many}\n`);
  }
});
process.stdout.write(`[\n${made.map((stored) => `  ${JSON.stringify(stored)}`).join(",\n")}\n]\n`);
