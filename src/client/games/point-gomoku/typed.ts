/**
 * A bet of 포인트 오목 written with the number keys.
 *
 * Design: design/games/point-gomoku.md ("화면"). The keys write on the spot
 * they are at, a digit after a digit, as a number is written anywhere: 1 and
 * 3 are thirteen. They do not move on to the next spot by themselves (an
 * arrow or Tab does), because a key cannot know whether another digit of the
 * same number follows it.
 */

/** A spot's bet as the keys have it: the points on it, and whether its digits are being typed (the next digit goes after them). */
export interface TypedBet {
  bet: number;
  typing: boolean;
}

/** Why a digit was not written. The words are those of a bet the room refuses (`BetsRefusal`). */
export type TypingRefusal = "bet-too-low" | "bets-over";

/**
 * The spot's bet after `digit` is typed on it: the first digit typed on a
 * spot takes the place of what was there, a later one goes after it. `most`
 * is all the player could put on this spot, `least` the least a spot takes.
 * A digit that would make a bet outside the two is refused and nothing
 * changes.
 */
export function typeDigit(spot: TypedBet, digit: number, most: number, least: number): TypedBet | TypingRefusal {
  const bet = spot.typing ? spot.bet * 10 + digit : digit;
  if (bet < least) return "bet-too-low";
  if (bet > most) return "bets-over";
  return { bet, typing: true };
}

/** The spot's bet after the last digit typed is taken back: the number without it, or the least bet once none is left (and for a bet that was not typed). */
export function eraseDigit(spot: TypedBet, least: number): TypedBet {
  const rest = Math.floor(spot.bet / 10);
  return spot.typing && rest >= least ? { bet: rest, typing: true } : { bet: least, typing: false };
}
