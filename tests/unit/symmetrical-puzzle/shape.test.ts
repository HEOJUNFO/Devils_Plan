import { describe, expect, it } from "vitest";
import configJson from "../../../src/shared/games/symmetrical-puzzle/config.json";
import levelsJson from "../../../src/shared/games/symmetrical-puzzle/puzzle-levels.json";
import { answerOf, isValidConfig, piecesOf, type SymConfig } from "../../../src/shared/games/symmetrical-puzzle/rules";
import setsJson from "../../../src/shared/games/symmetrical-puzzle/sets.json";
import { boxOf, faultOf, fits, isOneShape, isSymmetric, nameOf, overlaps, pieceOf, placed, rowsOf, startOf, turned, type Cell } from "../../../src/shared/games/symmetrical-puzzle/shape";
import { answersOf } from "../../../src/shared/games/symmetrical-puzzle/solve";

const piece = (...rows: string[]): Cell[] => pieceOf(rows) as Cell[];
const L = piece("#.", "#.", "##");
const J = piece(".#", ".#", "##");
const S = piece(".##", "##.");
const Z = piece("##.", ".##");
const BOARD = { width: 12, height: 12 };

/** The same shape whichever way it is turned. */
const shapeOf = (cells: readonly Cell[]): string => [0, 1, 2, 3].map((turn) => nameOf(turned(cells, turn))).sort()[0];

describe("a piece", () => {
  it("is read from its rows, and is no piece where the rows are not one", () => {
    expect(L).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
    expect(rowsOf(L)).toEqual(["#.", "#.", "##"]);
    expect(pieceOf([])).toBeNull();
    expect(pieceOf(["#.", "#"])).toBeNull();
    expect(pieceOf(["#x"])).toBeNull();
    expect(pieceOf([".."])).toBeNull();
    // two squares that touch at a corner only do not hang together
    expect(pieceOf(["#.", ".#"])).toBeNull();
    // an empty row or column round it is not what is stored
    expect(pieceOf(["#.", "#."])).toBeNull();
    expect(pieceOf("##")).toBeNull();
  });

  it("is turned a quarter at a time, and is itself again after four", () => {
    expect(rowsOf(turned(L, 1))).toEqual(["###", "#.."]);
    expect(rowsOf(turned(L, 2))).toEqual(["##", ".#", ".#"]);
    expect(rowsOf(turned(L, 3))).toEqual(["..#", "###"]);
    expect(turned(L, 4)).toEqual(turned(L, 0));
    expect(boxOf(turned(L, 1))).toEqual([3, 2]);
  });

  it("is never flipped: no turn of one is its mirror image", () => {
    expect([0, 1, 2, 3].map((turn) => nameOf(turned(L, turn)))).not.toContain(nameOf(J));
    expect([0, 1, 2, 3].map((turn) => nameOf(turned(S, turn)))).not.toContain(nameOf(Z));
  });

  it("lies on the board where all of it is, turned 0 to 3", () => {
    expect(placed(L, { x: 3, y: 4, turn: 0 })).toEqual([
      [3, 4],
      [3, 5],
      [3, 6],
      [4, 6],
    ]);
    expect(fits(BOARD, L, { x: 10, y: 9, turn: 0 })).toBe(true);
    expect(fits(BOARD, L, { x: 11, y: 9, turn: 0 })).toBe(false);
    expect(fits(BOARD, L, { x: 10, y: 10, turn: 0 })).toBe(false);
    expect(fits(BOARD, L, { x: -1, y: 0, turn: 0 })).toBe(false);
    expect(fits(BOARD, L, { x: 0, y: 0, turn: 4 })).toBe(false);
    expect(fits(BOARD, L, { x: 0.5, y: 0, turn: 0 })).toBe(false);
  });
});

describe("a line of symmetry", () => {
  it("is upright, level or diagonal", () => {
    expect(isSymmetric(piece("###", ".#."))).toBe(true);
    expect(isSymmetric(piece("#.", "##", "#."))).toBe(true);
    expect(isSymmetric(piece("#.", "##"))).toBe(true);
    expect(isSymmetric(piece(".#", "##"))).toBe(true);
    expect(isSymmetric(piece("#..", "#..", "###"))).toBe(true);
  });

  it("is not a half turn: a shape that only looks the same turned round has none", () => {
    expect(isSymmetric(S)).toBe(false);
    expect(isSymmetric(Z)).toBe(false);
    expect(isSymmetric(L)).toBe(false);
    expect(isSymmetric([])).toBe(false);
  });
});

describe("the shape pieces make together", () => {
  it("is right when it is one shape with a line of symmetry", () => {
    expect(
      faultOf(
        [L, J],
        [
          { x: 2, y: 0, turn: 0 },
          { x: 0, y: 0, turn: 0 },
        ],
      ),
    ).toBeNull();
    expect(
      faultOf(
        [S, Z],
        [
          { x: 0, y: 0, turn: 0 },
          { x: 3, y: 0, turn: 0 },
        ],
      ),
    ).toBeNull();
  });

  it("is wrong where two pieces lie on one square", () => {
    const at = [
      { x: 0, y: 0, turn: 0 },
      { x: 0, y: 0, turn: 0 },
    ];
    expect(faultOf([L, J], at)).toBe("overlap");
    // both have their foot in the bottom row
    expect(overlaps([L, J], at)).toEqual([
      [0, 2],
      [1, 2],
    ]);
  });

  it("is wrong where the pieces do not hang together, and a corner is not a side", () => {
    expect(
      faultOf(
        [L, J],
        [
          { x: 0, y: 0, turn: 0 },
          { x: 6, y: 0, turn: 0 },
        ],
      ),
    ).toBe("apart");
    // L's foot at (1, 2), J's top at (2, 3): they meet at a corner only
    expect(
      faultOf(
        [L, J],
        [
          { x: 0, y: 0, turn: 0 },
          { x: 1, y: 3, turn: 0 },
        ],
      ),
    ).toBe("apart");
    expect(isOneShape([])).toBe(false);
  });

  it("is wrong where it is one shape with no line of symmetry", () => {
    expect(
      faultOf(
        [L, J],
        [
          { x: 0, y: 1, turn: 0 },
          { x: 1, y: 0, turn: 0 },
        ],
      ),
    ).toBe("not-symmetric");
  });
});

describe("where the pieces begin", () => {
  it("is apart from one another, on the board, unturned", () => {
    for (const pieces of [
      [L, J],
      [L, J, S],
    ]) {
      const start = startOf(BOARD, pieces);
      expect(start.every((each, at) => each.turn === 0 && fits(BOARD, pieces[at], each))).toBe(true);
      expect(faultOf(pieces, start)).toBe("apart");
      expect(overlaps(pieces, start)).toEqual([]);
    }
  });
});

describe("the answers of a puzzle", () => {
  it("are every shape with a line of symmetry the pieces make, each once", () => {
    const answers = answersOf([L, J], BOARD);
    expect(answers.length).toBeGreaterThan(1);
    expect(answers.every((answer) => faultOf([L, J], answer) === null)).toBe(true);
    const shapes = answers.map((answer) => shapeOf([L, J].flatMap((cells, at) => placed(cells, answer[at]))));
    expect(new Set(shapes).size).toBe(answers.length);
    // (the first piece lies unturned)
    expect(answers.every((answer) => answer[0].turn === 0)).toBe(true);
  });

  it("are none for pieces that make no such shape, and no more than asked for", () => {
    expect(answersOf([L, J], BOARD, 1)).toHaveLength(1);
    // (an L and a Z go together into no shape with a line of symmetry)
    expect(answersOf([L, Z], BOARD)).toEqual([]);
  });

  it("reach a piece that touches only the last one laid", () => {
    // (found only when the third piece is laid before the second)
    const [first, second, third] = [piece("#", "#", "#"), piece("##"), piece("###", "#..")];
    const answers = answersOf([first, second, third], BOARD, 5000);
    expect(answers.some((answer) => !touches(placed(first, answer[0]), placed(second, answer[1])))).toBe(true);
    expect(answers.every((answer) => faultOf([first, second, third], answer) === null)).toBe(true);
  });
});

/** Whether two sets of squares have a side in common. */
function touches(a: readonly Cell[], b: readonly Cell[]): boolean {
  return a.some(([x, y]) => b.some(([bx, by]) => Math.abs(x - bx) + Math.abs(y - by) === 1));
}

describe("the puzzles the game comes with", () => {
  const config: SymConfig = { ...configJson, sets: setsJson };
  const levels: Record<string, { many: number; puzzles: { pieces: number; cells: number[]; answers: number[] }[] }> = levelsJson;

  it("can be played: every piece is a piece, every answer one, every start none", () => {
    expect(isValidConfig(config)).toBe(true);
  });

  it("are as many sets a level as the tool was asked for, each of the pieces its level says", () => {
    for (const level of config.levels) {
      const sets = config.sets.filter((stored) => stored.level === level.id);
      expect(sets).toHaveLength(levels[level.id].many);
      for (const stored of sets) {
        stored.puzzles.forEach((puzzle, nth) => {
          const asked = levels[level.id].puzzles[nth];
          const pieces = piecesOf(puzzle);
          expect(pieces).toHaveLength(asked.pieces);
          expect(pieces.every((cells) => cells.length >= asked.cells[0] && cells.length <= asked.cells[1])).toBe(true);
        });
      }
    }
  });

  it("have no piece that is its own mirror image, no two of a shape in a puzzle, and no puzzle twice", () => {
    const names = config.sets.flatMap((stored) =>
      stored.puzzles.map((puzzle) => {
        const pieces = piecesOf(puzzle);
        expect(pieces.some((cells) => isSymmetric(cells))).toBe(false);
        expect(new Set(pieces.map(shapeOf)).size).toBe(pieces.length);
        return pieces.map(shapeOf).sort().join("|");
      }),
    );
    expect(new Set(names).size).toBe(names.length);
  });

  it("have as many answers as their level asks for (one set in twenty counted again)", () => {
    config.sets.forEach((stored, at) => {
      if (at % 20 !== 7) return;
      stored.puzzles.forEach((puzzle, nth) => {
        const asked = levels[stored.level].puzzles[nth].answers;
        const count = answersOf(piecesOf(puzzle), config.board, asked[1] + 1).length;
        expect(count).toBeGreaterThanOrEqual(asked[0]);
        expect(count).toBeLessThanOrEqual(asked[1]);
        expect(faultOf(piecesOf(puzzle), answerOf(puzzle))).toBeNull();
      });
    });
  });
});
