/**
 * Makes the puzzles 울타리 치기 comes with: src/shared/games/loop-fence/puzzles.json.
 *
 *   npx esbuild tools/loop-fence-puzzles.ts --bundle --platform=node --format=esm --outfile=<somewhere>/make.mjs
 *   node <somewhere>/make.mjs <seed> src/shared/games/loop-fence/puzzles.json > <somewhere>/puzzles.json
 *
 * and the file written is put in the place of the one read. The puzzles the
 * file has are kept, each where it is: a game stored in a room names its
 * puzzle by its place in the file. Each is graded (`grade.ts`) and given the
 * level whose board it has and whose grade it has
 * (`puzzle-levels.json`), or none. Then every level is filled up to as many
 * puzzles as it asks for, with puzzles made here.
 *
 * A puzzle is made from a fence: squares are taken one after another from a
 * first one, each beside one already taken, for as long as what bounds them
 * is still one loop; that loop is the fence. Every square then has its
 * number, and numbers are taken away, by chance, for as long as the fence is
 * still the only one that meets what is left, until as many are left as the
 * level keeps. It is kept where it grades as the level does. The same seed
 * and the same file make the same puzzles.
 *
 * The first 48 puzzles of the file were made on 2026-11-27 by this tool as
 * it was then: seed 2026, seven squares by seven, 26 numbers kept, and not
 * graded.
 *
 * Design: design/games/loop-fence.md.
 */
import { readFileSync } from "node:fs";
import { across, cluesOf, isLoop, puzzleOf, sidesOf, upright, BLANK, type Puzzle } from "../src/shared/games/loop-fence/fence";
import { gradeOf, type Grade } from "../src/shared/games/loop-fence/grade";
import levelsJson from "../src/shared/games/loop-fence/puzzle-levels.json";
import { fencesOf } from "../src/shared/games/loop-fence/solve";

/** What a level asks of its puzzles: the board, how many numbers the tool leaves on it, the grade (from, to), and how many puzzles. */
interface Making {
  width: number;
  height: number;
  numbers: number;
  looks: number[];
  deepest: number[];
  many: number;
}
const levels: Record<string, Making> = levelsJson;

const seed = Number(process.argv[2]);
const file = process.argv[3];
if (!Number.isInteger(seed) || file === undefined) throw new Error("usage: <seed> <the puzzles.json there is>");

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
function shuffled<T>(items: T[]): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** The sides that bound the squares `inside`. */
function boundOf(board: Pick<Puzzle, "width" | "height">, inside: boolean[]): boolean[] {
  const { width, height } = board;
  const fence = Array.from({ length: sidesOf(board) }, () => false);
  const has = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height && inside[y * width + x];
  for (let y = 0; y <= height; y++) for (let x = 0; x < width; x++) fence[across(board, x, y)] = has(x, y - 1) !== has(x, y);
  for (let y = 0; y < height; y++) for (let x = 0; x <= width; x++) fence[upright(board, x, y)] = has(x - 1, y) !== has(x, y);
  return fence;
}

/** A fence by chance: one loop round between two and three fifths of the squares. */
function fenceByChance(board: Pick<Puzzle, "width" | "height">): boolean[] {
  const { width, height } = board;
  const inside = Array.from({ length: width * height }, () => false);
  inside[pick(width * height)] = true;
  const wanted = Math.floor(width * height * (0.4 + random() * 0.2));
  let size = 1;
  for (let tries = 0; size < wanted && tries < width * height * 40; tries++) {
    const cell = pick(width * height);
    if (inside[cell]) continue;
    const [x, y] = [cell % width, Math.floor(cell / width)];
    const beside = [x > 0 && inside[cell - 1], x < width - 1 && inside[cell + 1], y > 0 && inside[cell - width], y < height - 1 && inside[cell + width]].filter(Boolean).length;
    // (a square with one neighbour taken makes an arm; with more, a lump: arms are let in more often)
    if (beside === 0 || (beside > 1 && random() < 0.6)) continue;
    inside[cell] = true;
    if (isLoop(board, boundOf(board, inside))) size += 1;
    else inside[cell] = false;
  }
  return boundOf(board, inside);
}

const within = (value: number, [from, to]: number[]): boolean => value >= from && value <= to;
/** Whether a puzzle that graded so is one of the level's. */
const fits = (grade: Grade, level: Making): boolean => grade.solved && within(grade.looks, level.looks) && within(grade.deepest, level.deepest);

const made: { rows: string[]; fence: string; level?: string }[] = [];
const seen = new Set<string>();
for (const stored of JSON.parse(readFileSync(file, "utf8")) as { rows: string[]; fence: string }[]) {
  const puzzle = puzzleOf(stored.rows) as Puzzle;
  const grade = gradeOf(puzzle);
  const level = Object.keys(levels).find((id) => levels[id].width === puzzle.width && levels[id].height === puzzle.height && fits(grade, levels[id]));
  seen.add(stored.rows.join("/"));
  made.push({ rows: stored.rows, fence: stored.fence, ...(level === undefined ? {} : { level }) });
}

Object.keys(levels).forEach((id, nth) => {
  const level = levels[id];
  const board = { width: level.width, height: level.height };
  // (each level draws from a sequence of its own, so that filling one up does not change what another gets)
  state = (seed + nth * 0x9e3779b9) >>> 0;
  let there = made.filter((puzzle) => puzzle.level === id).length;
  while (there < level.many) {
    const fence = fenceByChance(board);
    const puzzle: Puzzle = { ...board, clues: cluesOf(board, fence) };
    for (const cell of shuffled(puzzle.clues.map((_, index) => index))) {
      if (puzzle.clues.filter((clue) => clue !== null).length <= level.numbers) break;
      const was = puzzle.clues[cell];
      puzzle.clues[cell] = null;
      if (fencesOf(puzzle, 2).length !== 1) puzzle.clues[cell] = was;
    }
    if (puzzle.clues.filter((clue) => clue !== null).length > level.numbers || !fits(gradeOf(puzzle), level)) continue;
    const rows = Array.from({ length: board.height }, (_, y) => puzzle.clues.slice(y * board.width, (y + 1) * board.width).map((clue) => (clue === null ? BLANK : String(clue))).join(""));
    if (seen.has(rows.join("/"))) continue;
    seen.add(rows.join("/"));
    made.push({ rows, fence: fence.map((on) => (on ? "1" : "0")).join(""), level: id });
    there += 1;
  }
});
process.stdout.write(`[\n${made.map((puzzle) => `  ${JSON.stringify(puzzle)}`).join(",\n")}\n]\n`);
