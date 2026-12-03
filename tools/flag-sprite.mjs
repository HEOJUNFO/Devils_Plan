// Draws the sheet of national flags that 만국기 (Flags Around the World) shows.
//
//   node tools/flag-sprite.mjs <the "flags/4x3" folder of the flag-icons package>
//
// It reads the flags `src/shared/games/flags-around-the-world/flags.json`
// lists (the 193 member states of the United Nations and 42 other countries
// and territories with a flag of their own, by the two letters of each), makes each of them a small picture of a few colours, and lays them
// side by side in `public/flags-v1.png`, in the order of the list. The game's
// screen cuts a flag out of the sheet by its place in the list, so the two
// are written together: after the list changes, this is run again. A flag
// added to the list is added at its end: the flags before it keep their
// places, so a page opened before the new sheet was served still cuts the
// right flag out of it, and the sheet keeps its name.
//
// A second sheet, `public/flags-big-v1.webp`, has the same flags in the same
// order at the size the list's `big.cell` gives (four times the small one
// each way), with more colours: the flag on show is drawn from it. The small
// picture made four times as large was a picture of blocks, its emblems past
// telling, and a player wrote that the flags came out broken (2026-11-28).
//
// The pictures are those of flag-icons 7.6.0 (Panayiotis Lipiridis, MIT),
// four by three whatever a flag's own proportions are. The package is not a
// dependency of the project: it is fetched to a folder of its own with
// `npm pack flag-icons` when the sheet has to be drawn again.
// `assets/provenance.yaml` has the entry.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const LIST = new URL("../src/shared/games/flags-around-the-world/flags.json", import.meta.url);
const OUT = new URL("../public/flags-v1.png", import.meta.url);
const BIG_OUT = new URL("../public/flags-big-v1.webp", import.meta.url);
/** How many colours one flag is drawn with at most: few, so that a flag is flat areas with hard edges, as the rest of the game is drawn. */
const COLOURS = 12;
/** The same for a flag of the large sheet: an emblem has its own colours there. */
const BIG_COLOURS = 32;

const from = process.argv[2];
if (from === undefined) {
  console.error('usage: node tools/flag-sprite.mjs <the "flags/4x3" folder of flag-icons>');
  process.exit(2);
}

const { cell, big, columns, ids } = JSON.parse(readFileSync(LIST, "utf8"));
const rows = Math.ceil(ids.length / columns);

/** One sheet of every flag, each `width` by `height` and of `colours` colours at most, not yet written in any format. */
async function sheetOf([width, height], colours, density) {
  const pieces = [];
  for (const [at, id] of ids.entries()) {
    const svg = readFileSync(join(from, `${id}.svg`));
    // drawn large, brought down to the cell, then to a few colours without dithering
    const small = await sharp(svg, { density }).resize(width, height, { fit: "fill", kernel: "lanczos3" }).flatten({ background: "#ffffff" }).png().toBuffer();
    const flat = await sharp(small).png({ palette: true, colours, dither: 0 }).toBuffer();
    pieces.push({ input: flat, left: (at % columns) * width, top: Math.floor(at / columns) * height });
  }
  return sharp({ create: { width: columns * width, height: rows * height, channels: 3, background: "#000000" } }).composite(pieces);
}

const sheet = await (await sheetOf(cell, COLOURS, 144)).png({ compressionLevel: 9 }).toBuffer();
writeFileSync(OUT, sheet);
console.log(`${ids.length} flags of ${cell[0]} by ${cell[1]}, ${columns} to a row: ${sheet.length} bytes`);

// (WebP that loses nothing: a third smaller than the same picture as a PNG, and every browser the game runs in reads it)
const bigSheet = await (await sheetOf(big.cell, BIG_COLOURS, 288)).webp({ lossless: true, effort: 6 }).toBuffer();
writeFileSync(BIG_OUT, bigSheet);
console.log(`the same of ${big.cell[0]} by ${big.cell[1]}: ${bigSheet.length} bytes`);
