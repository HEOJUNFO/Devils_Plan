/**
 * Every answer a puzzle of 대칭 퍼즐 has: the shapes its pieces can be put
 * together into that have a line of symmetry.
 *
 * Not used while a game is played: the room checks the shape a player has
 * made (`faultOf` in `shape.ts`) and never looks for one. The tool that
 * makes the puzzles (`tools/symmetrical-puzzles.ts`) counts answers with
 * this, to keep a puzzle that has as many as its level asks for, and the
 * tests count them again.
 */
import { boxOf, nameOf, placed, turned, type BoardSize, type Cell, type Placement } from "./shape";

/** One answer: where each piece lies, the first piece unturned, the whole in the top left corner of its box. */
export type Answer = Placement[];

/** The same shape whichever way round it lies: the least of the names of its four turns. */
function shapeName(cells: readonly Cell[]): string {
  return [0, 1, 2, 3].map((turn) => nameOf(turned(cells, turn))).sort()[0];
}

/** The orders of `count` pieces that begin with the first. */
function ordersFrom(count: number): number[][] {
  const out: number[][] = [];
  const go = (done: number[], left: number[]): void => {
    if (left.length === 0) return void out.push([0, ...done]);
    left.forEach((piece, at) => go([...done, piece], [...left.slice(0, at), ...left.slice(at + 1)]));
  };
  go(
    [],
    Array.from({ length: count - 1 }, (_, at) => at + 1),
  );
  return out;
}

/**
 * The answers of a puzzle whose pieces are `pieces`, as far as `limit` of
 * them: every way to lay the pieces side by side, none on another, as one
 * shape with a line of symmetry that fits on `board`. Two ways that make the
 * same shape, or the same shape turned, are one answer.
 *
 * The first piece lies where it is and unturned (the whole may be turned,
 * which makes no other shape). Each of the others is laid touching what is
 * laid already, in every order: a piece that touches only the third is
 * reached when the third is laid before it.
 */
export function answersOf(pieces: readonly (readonly Cell[])[], board: BoardSize, limit = 20): Answer[] {
  const found = new Map<string, Answer>();
  const most = Math.max(board.width, board.height);
  const least = Math.min(board.width, board.height);
  // each piece every way it can be turned, one that looks the same turned counted once
  const ways = pieces.map((cells) => {
    const seen = new Set<string>();
    return [0, 1, 2, 3].flatMap((turn) => {
      const shape = turned(cells, turn);
      const name = nameOf(shape);
      if (seen.has(name)) return [];
      seen.add(name);
      const [width, height] = boxOf(shape);
      return [{ turn, shape, width, height }];
    });
  });
  /** A square as one number, for squares this far from the first piece and no farther. */
  const numberOf = (x: number, y: number): number => (x + 64) * 256 + (y + 64);
  const lay = (order: readonly number[], nth: number, cells: readonly Cell[], taken: ReadonlySet<number>, at: readonly Placement[]): void => {
    if (found.size >= limit) return;
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of cells) {
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
    if (nth === order.length) {
      const [width, height] = [right - left + 1, bottom - top + 1];
      if (Math.min(width, height) > least || Math.max(width, height) > most) return;
      // (the same as `isSymmetric`, without naming the shape four times over: this is asked of every way the pieces go together)
      const every = (mirror: (x: number, y: number) => number): boolean => cells.every(([x, y]) => taken.has(mirror(x, y)));
      const square = width === height;
      const symmetric =
        every((x, y) => numberOf(left + right - x, y)) ||
        every((x, y) => numberOf(x, top + bottom - y)) ||
        (square && every((x, y) => numberOf(left + (y - top), top + (x - left)))) ||
        (square && every((x, y) => numberOf(right - (y - top), bottom - (x - left))));
      if (!symmetric) return;
      const name = shapeName(cells);
      if (found.has(name)) return;
      found.set(
        name,
        at.map((each) => ({ x: each.x - left, y: each.y - top, turn: each.turn })),
      );
      return;
    }
    const piece = order[nth];
    for (const way of ways[piece]) {
      for (let x = left - way.width; x <= right + 1; x++) {
        for (let y = top - way.height; y <= bottom + 1; y++) {
          // on no square that is taken, and beside one: the whole is one shape only if each piece touches another
          let free = true;
          let beside = false;
          for (const [sx, sy] of way.shape) {
            const [cx, cy] = [sx + x, sy + y];
            if (taken.has(numberOf(cx, cy))) {
              free = false;
              break;
            }
            beside ||= taken.has(numberOf(cx + 1, cy)) || taken.has(numberOf(cx - 1, cy)) || taken.has(numberOf(cx, cy + 1)) || taken.has(numberOf(cx, cy - 1));
          }
          if (!free || !beside) continue;
          const here = way.shape.map(([sx, sy]) => [sx + x, sy + y] as const);
          const next = [...at];
          next[piece] = { x, y, turn: way.turn };
          const both = new Set(taken);
          for (const [cx, cy] of here) both.add(numberOf(cx, cy));
          lay(order, nth + 1, cells.concat(here), both, next);
          if (found.size >= limit) return;
        }
      }
    }
  };
  const origin: Placement = { x: 0, y: 0, turn: 0 };
  const first = placed(pieces[0], origin);
  for (const order of ordersFrom(pieces.length)) lay(order, 1, first, new Set(first.map(([x, y]) => numberOf(x, y))), [origin]);
  return [...found.values()];
}
