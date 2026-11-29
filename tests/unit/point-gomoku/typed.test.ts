import { describe, expect, it } from "vitest";
import { eraseDigit, typeDigit } from "../../../src/client/games/point-gomoku/typed";

/**
 * A bet written with the number keys (design/games/point-gomoku.md, "화면").
 *
 * A player wrote that they typed 1, 3, 1, 1 for thirteen, one and one, and
 * the three spots had one, three and one on them: each key had been a whole
 * bet and moved on to the next spot. The keys now write a number of more
 * than one digit on the spot they are at, and the spot is left with an arrow.
 */
describe("typeDigit", () => {
  it("replaces what stands on the spot with the first digit typed there", () => {
    expect(typeDigit({ bet: 4, typing: false }, 8, 20, 1)).toEqual({ bet: 8, typing: true });
  });

  it("writes a second digit after the first: 1 and 3 are thirteen", () => {
    const one = typeDigit({ bet: 1, typing: false }, 1, 20, 1);
    expect(one).toEqual({ bet: 1, typing: true });
    expect(typeDigit({ bet: 1, typing: true }, 3, 20, 1)).toEqual({ bet: 13, typing: true });
  });

  it("refuses a digit that makes more than the player can put on the spot, and keeps what is there", () => {
    // eleven at most: 1 then 3 would be thirteen
    expect(typeDigit({ bet: 1, typing: true }, 3, 11, 1)).toBe("bets-over");
    expect(typeDigit({ bet: 1, typing: true }, 1, 11, 1)).toEqual({ bet: 11, typing: true });
    expect(typeDigit({ bet: 2, typing: false }, 9, 8, 1)).toBe("bets-over");
  });

  it("refuses a first digit under the least bet", () => {
    expect(typeDigit({ bet: 3, typing: false }, 0, 20, 1)).toBe("bet-too-low");
  });

  it("writes a nought after a digit: 1 and 0 are ten", () => {
    expect(typeDigit({ bet: 1, typing: true }, 0, 20, 1)).toEqual({ bet: 10, typing: true });
  });
});

describe("eraseDigit", () => {
  it("takes the last digit of a number being typed", () => {
    expect(eraseDigit({ bet: 13, typing: true }, 1)).toEqual({ bet: 1, typing: true });
  });

  it("leaves the least bet where one digit was, and the next digit starts again", () => {
    expect(eraseDigit({ bet: 8, typing: true }, 1)).toEqual({ bet: 1, typing: false });
  });

  it("puts a bet that was not typed back to the least", () => {
    expect(eraseDigit({ bet: 12, typing: false }, 1)).toEqual({ bet: 1, typing: false });
  });
});
