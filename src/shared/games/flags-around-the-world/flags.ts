/**
 * The national flags of 만국기 (Flags Around the World).
 *
 * Design: design/games/flags-around-the-world.md. A flag is known by the two
 * letters of its country (ISO 3166-1). `flags.json` lists them: the 193
 * member states of the United Nations and, after them (since 2026-12-03, when
 * a player asked for more), 42 countries and territories that are not
 * members and have a flag of their own. One that flies another's flag has
 * none here (the French and Dutch territories, Saint Helena, Svalbard), nor
 * has Antarctica or an organization. Their pictures are
 * one sheet (`public/flags-v1.png`, drawn by `tools/flag-sprite.mjs` in the
 * order of the list), a cell a flag, so a flag's place in the list is its
 * place on the sheet. A second sheet has the same flags four times as large
 * each way (`public/flags-big-v1.webp`, same order): the flag on show is
 * drawn from it, since the small picture made four times as large is a
 * picture of blocks, and a player wrote that the flags came out broken.
 * The show's own pictures are not used.
 *
 * Some flags cannot be told apart at this size (`twins`: two pairs, and the
 * eight British territories whose flag is a blue ensign with a badge): a
 * round never has two flags of one group in it.
 */
import flagsJson from "./flags.json";

/** Every flag there is, by the letters of its country, in the order of the sheet. */
export const FLAG_IDS: readonly string[] = flagsJson.ids;

/** How large a flag is on the sheet, in pixels: every one four by three, whatever the flag's own proportions. */
export const FLAG_CELL: readonly [width: number, height: number] = [flagsJson.cell[0], flagsJson.cell[1]];

/** Where the sheet is served from. */
export const FLAG_SHEET: string = flagsJson.sheet;

/** How large a flag is on the large sheet, in pixels. */
export const FLAG_BIG_CELL: readonly [width: number, height: number] = [flagsJson.big.cell[0], flagsJson.big.cell[1]];

/** Where the large sheet is served from. */
export const FLAG_BIG_SHEET: string = flagsJson.big.sheet;

/** The groups of flags that look the same: two flags each, or more. */
export const FLAG_TWINS: readonly (readonly string[])[] = flagsJson.twins;

const PLACE = new Map(FLAG_IDS.map((id, at) => [id, at]));

/** Whether there is a flag `id`. */
export const isFlag = (id: unknown): id is string => typeof id === "string" && PLACE.has(id);

/** Where the flag `id` is on the sheet: the left and top of its cell, in pixels; `null` for a flag there is not. */
export function flagSpot(id: string): [x: number, y: number] | null {
  return spotOn(id, FLAG_CELL);
}

/** Where the flag `id` is on the large sheet: the left and top of its cell, in pixels; `null` for a flag there is not. */
export function flagBigSpot(id: string): [x: number, y: number] | null {
  return spotOn(id, FLAG_BIG_CELL);
}

/** The left and top of the flag `id` on a sheet whose cells are `cell` large: both sheets are laid out alike. */
function spotOn(id: string, cell: readonly [number, number]): [x: number, y: number] | null {
  const at = PLACE.get(id);
  if (at === undefined) return null;
  return [(at % flagsJson.columns) * cell[0], Math.floor(at / flagsJson.columns) * cell[1]];
}

/** The flags that look the same as `id`: none for most. */
export function twinsOf(id: string): string[] {
  return FLAG_TWINS.filter((group) => group.includes(id)).flatMap((group) => group.filter((each) => each !== id));
}
