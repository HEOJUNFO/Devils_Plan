/**
 * Every game's rules sheet in every language, for the pages a search engine
 * reads (`src/shared/site/pages.ts`). Only the build takes this
 * (`vite.config.ts`): a page of the game takes one game's sheet in one
 * language (`games/index.ts`).
 *
 * A game's sheet says how its picture is turned to someone with a mouse or to
 * someone with a finger (`touch.ts`). Where the build runs there is neither,
 * and the sentence for a mouse and keys is the one written.
 */
import type { GameId } from "../shared/games";
import type { Lang } from "../shared/lang";
import { SHEETS as RUSSIAN_ROULETTE } from "./game/words";
import { SHEETS as AUCTION_BINGO } from "./games/auction-bingo/words";
import { SHEETS as WALL_GO_2 } from "./games/wall-go-2/words";
import { SHEETS as GRADATION } from "./games/gradation/words";
import { SHEETS as EQUATION_TRAFFIC_LIGHT } from "./games/equation-traffic-light/words";
import { SHEETS as HIT_STAY } from "./games/hit-stay/words";
import { SHEETS as FLAGS_AROUND_THE_WORLD } from "./games/flags-around-the-world/words";
import { SHEETS as HIDDEN_WORD } from "./games/hidden-word/words";
import { SHEETS as TOWER_OF_EQUATIONS } from "./games/tower-of-equations/words";
import { SHEETS as POINT_GOMOKU } from "./games/point-gomoku/words";
import { SHEETS as CARD_JANGGI } from "./games/card-janggi/words";
import { SHEETS as COLOR_LINK } from "./games/color-link/words";
import { SHEETS as DIVINE_TEST } from "./games/divine-test/words";
import { SHEETS as LOOP_FENCE } from "./games/loop-fence/words";
import { SHEETS as SECRET_CODE } from "./games/secret-code/words";
import { SHEETS as SYMMETRICAL_PUZZLE } from "./games/symmetrical-puzzle/words";
import { SHEETS as SPOT_THE_DIFFERENCE } from "./games/spot-the-difference/words";
import { SHEETS as COUNT_CUBES } from "./games/count-cubes/words";
import { SHEETS as COUNT_RECTANGLES } from "./games/count-rectangles/words";
import { SHEETS as LAY_THE_GRASS } from "./games/lay-the-grass/words";
import { SHEETS as MEMORY_POKER } from "./games/memory-poker/words";
import { SHEETS as MYSTERY_STOCK_MARKET } from "./games/mystery-stock-market/words";
import { SHEETS as GEM_BLACK_MARKET } from "./games/gem-black-market/words";
import { SHEETS as PIGGY_BANK } from "./games/piggy-bank/words";
import { SHEETS as UNDER_THIRTEEN } from "./games/under-thirteen/words";
import type { RulesSheet } from "./sheet";

/** The sheets, by game and by language. A game added to `games.json` without one here does not compile. */
export const SITE_SHEETS: Record<GameId, Record<Lang, RulesSheet>> = {
  "russian-roulette": RUSSIAN_ROULETTE,
  "count-rectangles": COUNT_RECTANGLES,
  "lay-the-grass": LAY_THE_GRASS,
  "count-cubes": COUNT_CUBES,
  "memory-poker": MEMORY_POKER,
  "under-thirteen": UNDER_THIRTEEN,
  "mystery-stock-market": MYSTERY_STOCK_MARKET,
  "piggy-bank": PIGGY_BANK,
  "gem-black-market": GEM_BLACK_MARKET,
  "auction-bingo": AUCTION_BINGO,
  "wall-go-2": WALL_GO_2,
  gradation: GRADATION,
  "equation-traffic-light": EQUATION_TRAFFIC_LIGHT,
  "hit-stay": HIT_STAY,
  "flags-around-the-world": FLAGS_AROUND_THE_WORLD,
  "hidden-word": HIDDEN_WORD,
  "tower-of-equations": TOWER_OF_EQUATIONS,
  "point-gomoku": POINT_GOMOKU,
  "color-link": COLOR_LINK,
  "card-janggi": CARD_JANGGI,
  "divine-test": DIVINE_TEST,
  "loop-fence": LOOP_FENCE,
  "secret-code": SECRET_CODE,
  "symmetrical-puzzle": SYMMETRICAL_PUZZLE,
  "spot-the-difference": SPOT_THE_DIFFERENCE,
};
