/**
 * What the show says of 달라진 그림 찾기 (design/games/spot-the-difference.md):
 * its dealer's explanation in the sixth episode, and the scores of the one
 * game played there. The tests hold the game's numbers to these.
 */

/** The original picture for three minutes, the altered one ten seconds after it is gone, two minutes to mark. */
export const SHOW_LOOK_SECONDS = 180;
export const SHOW_GAP_SECONDS = 10;
export const SHOW_MARK_SECONDS = 120;
/** In the further round the picture was shown for two minutes. */
export const SHOW_TIEBREAK_LOOK_SECONDS = 120;
/**
 * How much of the show's time a room gives: the user halved every game's
 * time on 2026-11-26 and cut every timer to seven tenths on 2026-12-02. The
 * pause between the pictures is not a time to do something in and is kept.
 */
export const TIME_SHARE = 0.5 * 0.7;
/** Five differences, five marks at most, a point for each difference marked, three rounds. */
export const DIFFERENCES = 5;
export const MARKS = 5;
export const ROUNDS = 3;

/**
 * The show's game: four players and the points of each after its three
 * rounds, in the order they were read out. The first survived; the last was
 * sent home; the two level on nine played a further round.
 */
export const SHOW_TOTALS = [10, 9, 9, 8];

/** That further round: three and four, the four surviving. Its points were not added to the nine. */
export const SHOW_TIEBREAK = [3, 4];
