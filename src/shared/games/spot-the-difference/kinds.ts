/**
 * The things a picture of 달라진 그림 찾기 is put together from, each drawn
 * here as rows of letters (`INKS` in `picture.ts` says which colour a letter
 * is). The show's pictures are its own and are not used: these are drawn for
 * this game (design/games/spot-the-difference.md).
 *
 * A letter `A`, `B` or `C` is a part of the thing that can have any of the
 * colours a difference may change (`TINTS`), `a`, `b`, `c` the same colour
 * in shade. A `part` is something the thing has or has not (a hat, a flag),
 * which a difference may add or take away.
 */

/** A block of rows laid over a thing with its top left at (`x`, `y`). */
export interface Stamp {
  x: number;
  y: number;
  rows: readonly string[];
}

/** One kind of thing. */
export interface Kind {
  /** The thing, row by row from the top; every row as long as the first. A `.` is nothing. */
  rows: readonly string[];
  /** Circles of one pixel's width drawn under the rows: centre, radius, letter. */
  rings?: readonly (readonly [number, number, number, string])[];
  /** Lines drawn under the rows, after the circles: from, to, letter. */
  lines?: readonly (readonly [number, number, number, number, string])[];
  /** What the thing may have or not have: each a list of stamps laid over it. */
  parts?: readonly (readonly Stamp[])[];
  /** How many of `A`, `B`, `C` it uses. */
  tints: number;
  /** Whether it looks different seen from the other side. */
  flips?: boolean;
  /** `false` for a thing drawn without a dark line around it. */
  outline?: boolean;
}

const blank = (width: number, rows: number): string[] => Array.from({ length: rows }, () => ".".repeat(width));
const times = (row: string, count: number): string[] => Array.from({ length: count }, () => row);

export const KINDS = {
  sun: {
    tints: 0,
    outline: false,
    rows: [
      "......l......",
      ".l....l....l.",
      "..l.......l..",
      "....lllll....",
      "...lllllll...",
      "...lllllll...",
      "ll.lllllll.ll",
      "...lllllll...",
      "...lllllll...",
      "....lllll....",
      "..l.......l..",
      ".l....l....l.",
      "......l......",
    ],
  },
  cloud: {
    tints: 0,
    outline: false,
    rows: [
      "........wwww..........",
      "......wwwwwww..www....",
      "....wwwwwwwwwwwwwww...",
      "..wwwwwwwwwwwwwwwwww..",
      ".wwwwwwwwwwwwwwwwwwww.",
      "wwwwwwwwwwwwwwwwwwwwww",
      "vwwwwwwwwwwwwwwwwwwwwv",
      ".vvvwwwwwwwwwwwwvvvv..",
      "....vvvvvvvvvvvv......",
    ],
  },
  bird: {
    tints: 0,
    rows: ["gw.......wg", ".ww.....ww.", "..www.www..", "....www....", ".....w....."],
  },
  balloon: {
    tints: 1,
    rows: [
      "..AAAAA..",
      ".AAAAAAA.",
      "AAwAAAAAA",
      "AwwAAAAAA",
      "AAAAAAAAa",
      "AAAAAAAAa",
      "AAAAAAAaa",
      ".AAAAAaa.",
      "..AAaaa..",
      "...aaa...",
      "....a....",
      "....g....",
      ".....g...",
      "....g....",
      "...g.....",
      "....g....",
    ],
  },
  grownup: {
    tints: 3,
    parts: [[{ x: 0, y: 0, rows: ["..CCCCCC..", ".CCCCCCCC.", "cccccccccc"] }]],
    rows: [
      "...hhhh...",
      "..hhhhhh..",
      "..hsssss..",
      "..ssssss..",
      "..sHssHs..",
      "..ssssss..",
      "...ssss...",
      "....ss....",
      ".AAAAAAAA.",
      "AAAAAAAAAA",
      "AAAAAAAAAA",
      "AaAAAAAAaA",
      "saAAAAAAas",
      "s.AAAAAA.s",
      "..AAAAAA..",
      "..BBBBBB..",
      "..BBBBBB..",
      "..BBbBBB..",
      "..BB..BB..",
      "..BB..BB..",
      "..BB..BB..",
      ".HHH..HHH.",
    ],
  },
  walker: {
    tints: 2,
    parts: [[{ x: 2, y: 7, rows: ["BBBBBB", "....BB", "....bB"] }]],
    rows: [
      "...HHHH...",
      "..HHHHHH..",
      ".HHssssHH.",
      ".HssssssH.",
      ".HsHssHsH.",
      ".HssssssH.",
      ".HHssssHH.",
      ".H..ss..H.",
      "..AAAAAA..",
      ".AAAAAAAA.",
      "sAAAAAAAAs",
      "sAAAAAAAAs",
      "s.AAAAAA.s",
      "..AAAAAA..",
      ".AAAAAAAA.",
      ".AAAAAAAA.",
      "AAAAAAAAAA",
      "AAaAAAAaAA",
      "...ss.ss..",
      "...ss.ss..",
      "...ss.ss..",
      "..HHH.HHH.",
    ],
  },
  kid: {
    tints: 3,
    flips: true,
    parts: [[{ x: 0, y: 0, rows: ["..CCCC..", ".CCCCCC.", ".ccccccc"] }]],
    rows: [
      "..hhhh..",
      ".hhhhhh.",
      ".hssssh.",
      ".sHssHs.",
      ".ssssss.",
      "..ssss..",
      ".AAAAAA.",
      "sAAAAAAs",
      "sAAAAAAs",
      "..AAAA..",
      "..BBBB..",
      "..BBBB..",
      "..s..s..",
      "..s..s..",
      ".HH..HH.",
    ],
  },
  dog: {
    tints: 1,
    flips: true,
    rows: [
      "............hh..",
      "...........yyyy.",
      "y..........yyHyy",
      "yy.........yyyyH",
      ".yyyyyyyyyyAAyy.",
      ".yyyyyyyyyyyy...",
      ".yyyyyyyyyyyy...",
      ".yyyyyyyyyyyy...",
      ".yy.yy...yy.yy..",
      ".yy.yy...yy.yy..",
      ".YY.YY...YY.YY..",
    ],
  },
  cat: {
    tints: 1,
    flips: true,
    rows: [
      ".g...g.......",
      ".gg.gg.......",
      ".ggggg.....g.",
      ".gkgkg.....g.",
      ".ggggg....gg.",
      "..AAA.....g..",
      ".ggggggggggg.",
      ".gggggggggg..",
      ".gggggggggg..",
      ".gg.gg.gg.gg.",
      ".GG.GG.GG.GG.",
    ],
  },
  ball: {
    tints: 2,
    rows: ["..AAwBB..", ".AAAwBBB.", "AAAAwBBBB", "AAAAwBBBB", "wwwwwwwww", "BBBBwAAAA", "BBBBwAAAA", ".BBBwAAA.", "..BBwAA.."],
  },
  boat: {
    tints: 2,
    flips: true,
    parts: [[{ x: 7, y: 0, rows: ["rrr", ".rr"] }]],
    rows: [
      "..........k...........",
      "..........kA..........",
      "..........kAA.........",
      "..........kAAA........",
      "..........kAAAA.......",
      "......w...kAAAAA......",
      ".....ww...kAAAAAA.....",
      "....www...kAAAAAAA....",
      "...wwww...kAAaAAAAA...",
      "..wwwww...kAAAaAAAAA..",
      ".wwwwww...kAAAAaAAAAA.",
      "..........k...........",
      "BBBBBBBBBBBBBBBBBBBBBB",
      ".BBBBBBBBBBBBBBBBBBBB.",
      ".bBBBBBBBBBBBBBBBBBBb.",
      "..bbbbbbbbbbbbbbbbbb..",
    ],
  },
  buoy: {
    tints: 1,
    rows: ["...k...", "..lll..", "..AAA..", ".AAAAA.", ".wwwww.", ".AAAAA.", ".wwwww.", "AAAAAAA", "aaaaaaa"],
  },
  fish: {
    tints: 1,
    flips: true,
    rows: ["...AAAA....a", ".AAAAAAA..aa", "AAkAAAAAAaa.", "AAAAAAAAAAa.", ".AAAAAAA..aa", "...aaaa....a"],
  },
  palm: {
    tints: 0,
    flips: true,
    parts: [
      [
        { x: 6, y: 7, rows: ["hh", "hh"] },
        { x: 11, y: 7, rows: ["hh", "hh"] },
      ],
    ],
    rows: [
      "....nnn.....nnn.....",
      "..nnnnnn...nnnnnn...",
      ".nnNnnnnn.nnnnnNnn..",
      "nnN..nnnnnnnn..Nnn..",
      "nN....nnnnnn....Nn..",
      "n....nnnnnnnn....n..",
      "....nnnNyyNnnn......",
      "...nnnN.yy.Nnnn.....",
      "..nnN...yy...Nnn....",
      "..nN....yY....Nn....",
      "..n.....yY.....n....",
      "........yY..........",
      ".........yY.........",
      ".........yY.........",
      ".........yY.........",
      "..........yY........",
      "..........yY........",
      "..........yY........",
      "..........yyY.......",
      ".........yyyY.......",
    ],
  },
  parasol: {
    tints: 2,
    rows: [
      ".........AAAA.........",
      "......BBBAAAABBB......",
      "....AABBBAAAABBBAA....",
      "..AAAABBBAAAABBBAAAA..",
      ".BAAAABBBAAAABBBAAAAB.",
      "BBAAAABBBAAAABBBAAAABB",
      "bbaaaabbbaaaabbbaaaabb",
      ...times("..........gg..........", 12),
    ],
  },
  towel: {
    tints: 2,
    rows: [
      "AAAAAAAAAAAAAAAAAAAA",
      "BBBBBBBBBBBBBBBBBBBB",
      "AAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAA",
      "BBBBBBBBBBBBBBBBBBBB",
      "AAAAAAAAAAAAAAAAAAAA",
    ],
  },
  bucket: {
    tints: 1,
    rows: ["..ggggg..", ".g.....g.", "AAAAAAAAA", "AAAAAAAAa", ".AAAAAAa.", ".AAAAAAa.", ".AAAAAAa.", "..AAAAa..", "..AAAAa.."],
  },
  castle: {
    tints: 1,
    parts: [[{ x: 8, y: 0, rows: ["kAAA", "kAAA", "k...", "k..."] }]],
    rows: [
      ...blank(17, 4),
      "......e.e.e......",
      "......eeeee......",
      "......eeEee......",
      "e.e.e.eeeee.e.e.e",
      "eeeee.eeEee.eeeee",
      "eeEeeeeeeeeeeeEee",
      "eeeeeeeeEeeeeeeee",
      "eeeeeeeEEEeeeeeee",
      "EeeeeeeEEEeeeeeeE",
    ],
  },
  crab: {
    tints: 1,
    rows: ["A.A.......A.A", "AAA.......AAA", ".A.........A.", "..A.AAAAA.A..", "...AAkAkAA...", "..AAAAAAAAA..", ".A.aAAAAAa.A.", "A..a.....a..A"],
  },
  starfish: {
    tints: 1,
    rows: [
      ".....A.....",
      ".....A.....",
      "....AAA....",
      "AAAAAAAAAAA",
      ".AAAAaAAAA.",
      "..AAAAAAA..",
      "..AAAAAAA..",
      ".AAAA.AAAA.",
      ".AA.....AA.",
      "A.........A",
    ],
  },
  cooler: {
    tints: 1,
    rows: [
      "....gggggg....",
      "....g....g....",
      "wwwwwwwwwwwwww",
      "wwwwwwwwwwwwww",
      "AAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAa",
      "AAAAAAAAAAAAAa",
      "AAAAAAAAAAAAAa",
      "AAAAAAAAAAAAAa",
      "aaaaaaaaaaaaaa",
    ],
  },
  surfboard: {
    tints: 2,
    rows: ["...A...", "..AAA..", "..AAA..", ".AAAAA.", ".AABAA.", ".AABAA.", ...times("AAABAAA", 11), ".AABAA.", ".AABAA.", ".AAAAA.", "..AAA..", "..AAA.."],
  },
  tree: {
    tints: 0,
    parts: [
      [
        { x: 4, y: 5, rows: ["rr", "rr"] },
        { x: 12, y: 3, rows: ["rr", "rr"] },
        { x: 8, y: 9, rows: ["rr", "rr"] },
        { x: 15, y: 8, rows: ["rr", "rr"] },
      ],
    ],
    rows: [
      "......nnnnnnnn......",
      "....nnnnnnnnnnnn....",
      "...nnnnnnnnnnnnnn...",
      "..nnnnnNnnnnnnnnnn..",
      ".nnnnnnnnnnnnNnnnnn.",
      ".nnnnnnnnnnnnnnnnnn.",
      "nnnnNnnnnnnnnnnnnnnn",
      "nnnnnnnnnnnnnnnNnnnn",
      "nnnnnnnnnNnnnnnnnnnn",
      "nnnnnnnnnnnnnnnnnnnN",
      ".nnNnnnnnnnnnnnnnNN.",
      ".nnnnnnnnnnnnnnNNNN.",
      "..nnnnnnnnnnNNNNNN..",
      "...NNnnnnNNNNNNNN...",
      "....NNNNNNNNNNNN....",
      "......NNNYYNNN......",
      ...times(".........YY.........", 4),
      "........YYYY........",
    ],
  },
  pine: {
    tints: 0,
    rows: [
      "......NN......",
      ".....NNNN.....",
      "....NNnNNN....",
      "...NNnnNNNN...",
      "....NNnNNN....",
      "...NNnnNNNN...",
      "..NNnnnNNNNN..",
      ".NNnnnnNNNNNN.",
      "...NNnnNNNN...",
      "..NNnnnNNNNN..",
      ".NNnnnnNNNNNN.",
      "NNnnnnnNNNNNNN",
      ...times("......YY......", 3),
    ],
  },
  bench: {
    tints: 1,
    rows: [
      "AAAAAAAAAAAAAAAAAAAA",
      "aaaaaaaaaaaaaaaaaaaa",
      ".G................G.",
      "AAAAAAAAAAAAAAAAAAAA",
      "aaaaaaaaaaaaaaaaaaaa",
      ".G................G.",
      "AAAAAAAAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAAAAAAAA",
      ".GG..............GG.",
      ".GG..............GG.",
    ],
  },
  lamp: {
    tints: 0,
    parts: [[{ x: 2, y: 1, rows: ["lll", "lll", "lll"] }]],
    rows: ["..GGG..", ".GvvvG.", ".GvvvG.", ".GvvvG.", "..GGG..", ...times("...G...", 16), "..GGG..", ".GGGGG."],
  },
  kite: {
    tints: 2,
    parts: [[{ x: 4, y: 11, rows: [".g..", "..g.", ".g..", "g...", ".g..", "..g.", ".g.."] }]],
    rows: [
      ".....A.....",
      "....AAB....",
      "...AAABB...",
      "..AAAABBB..",
      ".AAAAABBBB.",
      "AAAAAABBBBB",
      ".BBBBBAAAA.",
      "..BBBBAAA..",
      "...BBBAA...",
      "....BBA....",
      ".....B.....",
      ...blank(11, 7),
    ],
  },
  bike: {
    tints: 1,
    flips: true,
    rings: [
      [4, 9, 4, "k"],
      [18, 9, 4, "k"],
    ],
    lines: [
      [10, 9, 8, 3, "A"],
      [8, 3, 16, 3, "A"],
      [16, 3, 10, 9, "A"],
      [10, 9, 4, 9, "A"],
      [8, 3, 4, 9, "A"],
      [16, 3, 18, 9, "A"],
      [16, 3, 16, 1, "G"],
      [15, 1, 18, 1, "G"],
      [6, 2, 9, 2, "h"],
    ],
    rows: blank(23, 14),
  },
  flower: {
    tints: 1,
    rows: ["..A.A..", ".AAAAA.", "..AlA..", ".AAAAA.", "..A.A..", "...n...", ".n.n...", "..nn.n.", "...nn..", "...n..."],
  },
  butterfly: {
    tints: 1,
    rows: ["AA.....AA", "AAA.k.AAA", "AAAAkAAAA", ".AAAkAAA.", "AAAAkAAAA", "AAA.k.AAA", ".A.....A."],
  },
  mushroom: {
    tints: 1,
    rows: ["...AAA...", ".AAwAAAA.", "AAAAAwAAA", "AwAAAAAAA", "AAAAAAAwA", "...www...", "...www...", "...www...", "..wwwww.."],
  },
  tent: {
    tints: 1,
    rows: [
      "...........AA...........",
      "..........AAAA..........",
      ".........AAAAAA.........",
      "........AAAGGAAA........",
      ".......AAAAGGAAAA.......",
      "......AAAAGGGGAAAA......",
      ".....AAAAAGGGGAAAAA.....",
      "....AAAAAGGGGGGAAAAA....",
      "...AAAAAAGGGGGGAAAAAA...",
      "..AAAAAAGGGGGGGGAAAAAA..",
      ".AAAAAAAGGGGGGGGAAAAAAA.",
      "aaaaaaaGGGGGGGGGGaaaaaaa",
    ],
  },
  house: {
    tints: 2,
    parts: [[{ x: 18, y: 1, rows: ["GG", "GG", "GG", "GG", "GG", "GG"] }]],
    rows: [
      "............BB............",
      "...........BBBB...........",
      "..........BBBBBB..........",
      ".........BBBBBBBB.........",
      "........BBBBBBBBBB........",
      ".......BBBBBBBBBBBB.......",
      "......BBBBBBBBBBBBBB......",
      ".....BBBBBBBBBBBBBBBB.....",
      "....BBBBBBBBBBBBBBBBBB....",
      "...BBBBBBBBBBBBBBBBBBBB...",
      "..BBBBBBBBBBBBBBBBBBBBBB..",
      ".bbbbbbbbbbbbbbbbbbbbbbbb.",
      "..AAAAAAAAAAAAAAAAAAAAAA..",
      "..AAAAAAAAAAAAAAAAAAAAAA..",
      "..AAkkkkkkAAAAAAkkkkkkAA..",
      "..AAkqqqqkAAAAAAkqqqqkAA..",
      "..AAkqqqqkAAAAAAkqqqqkAA..",
      "..AAkqqqqkAAAAAAkqqqqkAA..",
      "..AAkkkkkkAAAAAAkkkkkkAA..",
      "..AAAAAAAAAAAAAAAAAAAAAA..",
      "..AAAAAAAAAyyyyAAAAAAAAA..",
      "..AAAAAAAAAyyyyAAAAAAAAA..",
      "..AAAAAAAAAyyYyAAAAAAAAA..",
      "..AAAAAAAAAyyyyAAAAAAAAA..",
      "..aaaaaaaaayyyyaaaaaaaaa..",
    ],
  },
  shop: {
    tints: 2,
    parts: [[{ x: 6, y: 0, rows: ["kkkkkkkkkkkkkkkkkk", "kBBBBBBBBBBBBBBBBk", "kBBwwBwwwBBwwBwBBk", "kBBBBBBBBBBBBBBBBk", "kkkkkkkkkkkkkkkkkk"] }]],
    rows: [
      ...blank(30, 5),
      "vvvvvvvvvvvvvvvvvvvvvvvvvvvvvv",
      "vvvvvvvvvvvvvvvvvvvvvvvvvvvvvv",
      "AAAwwwAAAwwwAAAwwwAAAwwwAAAwww",
      "AAAwwwAAAwwwAAAwwwAAAwwwAAAwww",
      "AAAwwwAAAwwwAAAwwwAAAwwwAAAwww",
      "aaavvvaaavvvaaavvvaaavvvaaavvv",
      "vvvvvvvvvvvvvvvvvvvvvvvvvvvvvv",
      "vvkkkkkkkkkkkkkkkvvvkkkkkkkvvv",
      "vvkqqqqqqqqqqqqqkvvvkyyyyykvvv",
      "vvkqqqqqqqqqqqqqkvvvkyyyyykvvv",
      "vvkqqqqqqqqqqqqqkvvvkyyqqykvvv",
      "vvkqqqqqqqqqqqqqkvvvkyyqqykvvv",
      "vvkqqqqqqqqqqqqqkvvvkyyyyykvvv",
      "vvkkkkkkkkkkkkkkkvvvkyyyyYkvvv",
      "vvvvvvvvvvvvvvvvvvvvkyyyyykvvv",
      "ggggggggggggggggggggkyyyyykggg",
    ],
  },
  car: {
    tints: 1,
    flips: true,
    rows: [
      "......AAAAAAAAAAAA........",
      ".....AqqqqqAqqqqqqA.......",
      "....AqqqqqqAqqqqqqqA......",
      "...AAqqqqqqAqqqqqqqAA.....",
      ".AAAAAAAAAAAAAAAAAAAAAAAA.",
      "AAAAAAAAAAAAAAAAAAAAAAAAlA",
      "AAAAAAAAAAAAAAAAAAAAAAAAAA",
      "aaaakkkkaaaaaaaaaakkkkaaaa",
      "...kkGGkk........kkGGkk...",
      "...kkGGkk........kkGGkk...",
      "....kkkk..........kkkk....",
    ],
  },
  mailbox: {
    tints: 1,
    rows: [".AAAAAA.", "AAAAAAAA", "AAkkkkAA", "AAAAAAAA", "AAwwwwAA", "AAAAAAAA", "AAAAAAAa", "aaaaaaaa", ...times("...GG...", 4), "..GGGG.."],
  },
  crate: {
    tints: 1,
    rows: [
      "..AA..AA..AA..",
      ".AAAAAAAAAAAA.",
      ".AaAAAaAAAaAA.",
      "yyyyyyyyyyyyyy",
      "yYYYYYYYYYYYYy",
      "yyyyyyyyyyyyyy",
      "yYYYYYYYYYYYYy",
      "yyyyyyyyyyyyyy",
    ],
  },
  pot: {
    tints: 1,
    rows: ["...AAA...", "..AAlAA..", "...AAA...", "....n....", ".nn.n.nn.", "..nnnnn..", "....n....", "LLLLLLLLL", "LLLLLLLLL", ".LLLLLLL.", ".LLLLLLL.", "..LLLLL.."],
  },
  cone: {
    tints: 1,
    rows: ["...A...", "...A...", "..AAA..", "..www..", "..AAA..", ".AAAAA.", ".wwwww.", ".AAAAA.", "AAAAAAA"],
  },
  hydrant: {
    tints: 1,
    rows: ["..AAAA..", ".AAAAAA.", "..AAAA..", "AAAAAAAA", "AAAkkAAA", "..AAAA..", "..AAAA..", "..AAAa..", "..AAAa..", ".AAAAAA.", ".aaaaaa."],
  },
} as const satisfies Record<string, Kind>;

/** The name of a kind of thing. */
export type KindId = keyof typeof KINDS;

/** Every kind, by name. */
export const KIND_IDS = Object.keys(KINDS) as KindId[];

/** The kind named `id`. */
export const kindOf = (id: KindId): Kind => KINDS[id];

/** Whether `value` names a kind. */
export const isKind = (value: unknown): value is KindId => typeof value === "string" && Object.prototype.hasOwnProperty.call(KINDS, value);
