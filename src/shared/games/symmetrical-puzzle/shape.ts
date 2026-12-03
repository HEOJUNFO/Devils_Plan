/**
 * The shapes of 대칭 퍼즐 (Symmetrical Puzzle): pieces made of squares, where
 * they lie on a board, and what is wrong with the shape they make together.
 *
 * Design: design/games/symmetrical-puzzle.md. The show's pieces are polygons
 * on a table; here a piece is squares of a grid, turned a quarter at a time
 * and never flipped, so that "one shape with a line of symmetry" is something
 * a room can say exactly. Everything here is a pure function.
 */

/** A square of a board: how far across, how far down. */
export type Cell = readonly [x: number, y: number];

/** A piece as it is stored and sent: rows of text, a "#" for each of its squares. */
export type PieceRows = readonly string[];

/**
 * Where a piece lies: how many quarters it is turned clockwise (0 to 3), and
 * the square of the board that the top left of the turned piece's box is on.
 */
export interface Placement {
  x: number;
  y: number;
  turn: number;
}

/** A board, by how many squares it is across and down. */
export interface BoardSize {
  width: number;
  height: number;
}

const isWhole = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);

/** `cells` moved so that the leftmost is in column 0 and the topmost in row 0. */
export function settled(cells: readonly Cell[]): Cell[] {
  const left = Math.min(...cells.map((cell) => cell[0]));
  const top = Math.min(...cells.map((cell) => cell[1]));
  return cells.map(([x, y]) => [x - left, y - top] as const);
}

/** A name for a set of squares that two sets share exactly when they are the same squares, wherever on the board they lie. */
export function nameOf(cells: readonly Cell[]): string {
  return settled(cells)
    .map(([x, y]) => y * 64 + x)
    .sort((a, b) => a - b)
    .join(",");
}

/** Whether `cells` hang together by their sides as one shape. None is no shape. */
export function isOneShape(cells: readonly Cell[]): boolean {
  if (cells.length === 0) return false;
  const all = new Set(cells.map(([x, y]) => `${x},${y}`));
  const seen = new Set<string>([`${cells[0][0]},${cells[0][1]}`]);
  const todo: Cell[] = [cells[0]];
  while (todo.length > 0) {
    const [x, y] = todo.pop() as Cell;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const name = `${x + dx},${y + dy}`;
      if (!all.has(name) || seen.has(name)) continue;
      seen.add(name);
      todo.push([x + dx, y + dy]);
    }
  }
  return seen.size === all.size;
}

/** The four lines a shape of squares can be its own mirror image across: upright, level, and the two diagonals. */
const MIRRORS: readonly ((cell: Cell) => Cell)[] = [([x, y]) => [-x, y], ([x, y]) => [x, -y], ([x, y]) => [y, x], ([x, y]) => [-y, -x]];

/** Whether `cells` have a line of symmetry: the shape is its own mirror image across some line. */
export function isSymmetric(cells: readonly Cell[]): boolean {
  if (cells.length === 0) return false;
  const name = nameOf(cells);
  return MIRRORS.some((mirror) => nameOf(cells.map(mirror)) === name);
}

/** The squares of a piece stored as `rows`, or `null` where they are no piece: no square, rows of different lengths, something other than "#" and ".", or squares that do not hang together. */
export function pieceOf(rows: unknown): Cell[] | null {
  if (!Array.isArray(rows) || rows.length === 0 || !rows.every((row) => typeof row === "string" && /^[#.]+$/.test(row) && row.length === rows[0].length)) return null;
  const cells: Cell[] = [];
  (rows as string[]).forEach((row, y) => [...row].forEach((mark, x) => mark === "#" && cells.push([x, y])));
  if (cells.length === 0 || !isOneShape(cells)) return null;
  // (stored with no empty row or column round it, so that its box is what is written)
  const [width, height] = boxOf(cells);
  return width === rows[0].length && height === rows.length ? cells : null;
}

/** `cells` as rows of text. */
export function rowsOf(cells: readonly Cell[]): string[] {
  const at = settled(cells);
  const [width, height] = boxOf(at);
  return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => (at.some((cell) => cell[0] === x && cell[1] === y) ? "#" : ".")).join(""));
}

/** How many squares across and down the box round `cells` is. */
export function boxOf(cells: readonly Cell[]): [width: number, height: number] {
  return [Math.max(...cells.map((cell) => cell[0])) - Math.min(...cells.map((cell) => cell[0])) + 1, Math.max(...cells.map((cell) => cell[1])) - Math.min(...cells.map((cell) => cell[1])) + 1];
}

/** `cells` turned `turn` quarters clockwise, in the top left corner of their box. A piece is never flipped. */
export function turned(cells: readonly Cell[], turn: number): Cell[] {
  let out: Cell[] = settled(cells);
  for (let quarter = 0; quarter < (((turn % 4) + 4) % 4); quarter++) out = settled(out.map(([x, y]) => [-y, x] as const));
  return out;
}

/** The squares of the board a piece of `cells` lies on, placed so. */
export function placed(cells: readonly Cell[], at: Placement): Cell[] {
  return turned(cells, at.turn).map(([x, y]) => [x + at.x, y + at.y] as const);
}

/** Whether `at` is a way to lay a piece of `cells` wholly on `board`. */
export function fits(board: BoardSize, cells: readonly Cell[], at: Placement): boolean {
  if (!isWhole(at.x) || !isWhole(at.y) || !isWhole(at.turn) || at.turn < 0 || at.turn > 3) return false;
  return placed(cells, at).every(([x, y]) => x >= 0 && y >= 0 && x < board.width && y < board.height);
}

/**
 * What is wrong with a shape: two pieces lie on the same square, the pieces
 * do not hang together as one shape, or the shape has no line of symmetry.
 */
export type ShapeFault = "overlap" | "apart" | "not-symmetric";

/** What is wrong with the shape the `pieces` make, each placed as `at` says; `null` when it is one shape with a line of symmetry. */
export function faultOf(pieces: readonly (readonly Cell[])[], at: readonly Placement[]): ShapeFault | null {
  const all = pieces.flatMap((cells, piece) => placed(cells, at[piece]));
  if (new Set(all.map(([x, y]) => `${x},${y}`)).size !== all.length) return "overlap";
  if (!isOneShape(all)) return "apart";
  return isSymmetric(all) ? null : "not-symmetric";
}

/** The squares more than one of the `pieces` lie on. */
export function overlaps(pieces: readonly (readonly Cell[])[], at: readonly Placement[]): Cell[] {
  const count = new Map<string, number>();
  const all = pieces.flatMap((cells, piece) => placed(cells, at[piece]));
  for (const [x, y] of all) count.set(`${x},${y}`, (count.get(`${x},${y}`) ?? 0) + 1);
  return [...count]
    .filter(([, many]) => many > 1)
    .map(([name]) => {
      const [x, y] = name.split(",").map(Number);
      return [x, y] as const;
    });
}

/**
 * Where the pieces of a puzzle lie before anyone has moved them: apart from
 * one another round the edge of the board, the middle left free. Two lie at
 * the left and the right; of three, two in the top corners and one at the
 * bottom. A piece is taken to be five squares each way at most, and a board
 * twelve or more.
 */
export function startOf(board: BoardSize, pieces: readonly (readonly Cell[])[]): Placement[] {
  return pieces.map((cells, piece) => {
    const [width, height] = boxOf(cells);
    const middle = Math.floor((board.height - height) / 2);
    if (pieces.length <= 2) return { x: piece === 0 ? 0 : board.width - width, y: middle, turn: 0 };
    if (piece === 0) return { x: 0, y: 0, turn: 0 };
    if (piece === 1) return { x: board.width - width, y: 0, turn: 0 };
    return { x: Math.floor((board.width - width) / 2), y: board.height - height, turn: 0 };
  });
}
