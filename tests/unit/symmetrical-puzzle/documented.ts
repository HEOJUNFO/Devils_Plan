/**
 * 대칭 퍼즐 (Symmetrical Puzzle) as the show has it: the fifth match of the
 * place of exile, episode 10, 00:20:46 to 00:21:35 (the Korean and the
 * English subtitles; the wiki has the name and the result only, 2026-11-30).
 *
 * What the host says, in order:
 * - the pieces given are put together into one shape
 * - the finished shape has a line of symmetry: the two sides of one axis
 *   lie exactly on one another
 * - a piece may not be flipped over
 * - there are three puzzles of different colours, and whoever has done all
 *   three presses the buzzer
 * - the one who has not finished at the end is out
 *
 * Three played; two passed one after the other and the third was out. The
 * show does not say how long there is, what a wrong answer costs, or what
 * the pieces are: they are polygons seen on screen only.
 */

/** How many puzzles a player has to finish before the buzzer. */
export const SHOW_PUZZLES = 3;

/** How many passed of the three who played. */
export const SHOW_PLAYERS = 3;
export const SHOW_PASSED = 2;
