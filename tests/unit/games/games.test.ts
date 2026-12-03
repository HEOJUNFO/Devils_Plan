import { describe, expect, it } from "vitest";
import { isDeck } from "../../../src/shared/games/lay-the-grass/cards";
import grassHosting from "../../../src/shared/games/lay-the-grass/host-config.json";
import fenceConfig from "../../../src/shared/games/loop-fence/config.json";
import symConfig from "../../../src/shared/games/symmetrical-puzzle/config.json";
import towerHosting from "../../../src/shared/games/tower-of-equations/host-config.json";
import marketHosting from "../../../src/shared/games/mystery-stock-market/host-config.json";
import { isRulebook } from "../../../src/shared/games/mystery-stock-market/rulebook";
import { REVEAL_VARIANT } from "../../../src/shared/game/host";
import tableSizes from "../../../src/shared/game/table-sizes.json";
import { DEFAULT_GAME, GAMES, GAME_IDS, NEWEST_GAME_IDS, isGameId } from "../../../src/shared/games";
import { LANGS } from "../../../src/shared/lang";
import roomConfig from "../../../src/shared/room-config.json";

describe("the games a room can be made for", () => {
  it("offers at least one game, the first of which rooms without a game get", () => {
    expect(GAME_IDS.length).toBeGreaterThan(0);
    expect(GAME_IDS).toContain(DEFAULT_GAME);
  });

  it.each(GAME_IDS)("gives %s a name and a summary in every language, and a sensible range of players", (id) => {
    const game = GAMES[id];

    for (const lang of LANGS) {
      expect(game.title[lang].trim()).not.toBe("");
      expect(game.summary[lang].trim()).not.toBe("");
    }
    expect(Number.isInteger(game.minPlayers)).toBe(true);
    expect(Number.isInteger(game.maxPlayers)).toBe(true);
    expect(game.minPlayers).toBeGreaterThanOrEqual(1);
    expect(game.maxPlayers).toBeGreaterThanOrEqual(game.minPlayers);
  });

  it.each(GAME_IDS)("fits a full game of %s in a room", (id) => {
    expect(GAMES[id].maxPlayers).toBeLessThanOrEqual(roomConfig.maxPlayers);
  });

  it.each(GAME_IDS)("says of %s whether it is played in turns and how many make a team", (id) => {
    const game = GAMES[id];

    expect(typeof game.turns).toBe("boolean");
    expect(Number.isInteger(game.teamSize)).toBe(true);
    expect(game.teamSize).toBeGreaterThanOrEqual(0);
    // a team must fit in a game, with someone left to play against
    expect(game.teamSize).toBeLessThan(game.maxPlayers);
  });

  it.each(GAME_IDS)("says of %s in how many ways it can be played, each with an id of its own and a name in every language", (id) => {
    const variants = GAMES[id].variants;

    expect(Array.isArray(variants)).toBe(true);
    expect(new Set(variants.map((each) => each.id)).size).toBe(variants.length);
    for (const variant of variants) {
      expect(variant.id).toMatch(/^[a-z][a-z-]*$/);
      for (const lang of LANGS) expect(variant.title[lang].trim()).not.toBe("");
    }
    // one way only is no choice: such a game has none
    expect(variants.length).not.toBe(1);
  });

  it("lets a room of 미스터리 거래소 be played by rules drawn for each game, which it starts with, or by the show's, with everyone's holdings told at the end or not", () => {
    // what a room is made with tells nothing at the end: a game is told only where its host asked for that
    expect(GAMES["mystery-stock-market"].variants.map((each) => each.id)).toEqual(["fresh", "show", "fresh-told", "show-told"]);
  });

  it("has a way of playing 미스터리 거래소 in the host's settings for every way a room can ask for, each by rules there are, and tells holdings only in the two that say so", () => {
    const ways: Record<string, { rulebook: string; told?: boolean }> = marketHosting.ways;

    for (const variant of GAMES["mystery-stock-market"].variants) {
      expect(Object.hasOwn(ways, variant.id), variant.id).toBe(true);
      expect(isRulebook(ways[variant.id]?.rulebook), variant.id).toBe(true);
      expect(ways[variant.id]?.told === true, variant.id).toBe(variant.id.endsWith("-told"));
    }
  });

  it("lets a room of 잔디 깔기 be played with cards drawn for each game, which it starts with, or with the show's, over one park or three", () => {
    // what a room is made with is a game's first way: a game somebody has played is not known to them beforehand,
    // and one park, as the document's game is
    expect(GAMES["lay-the-grass"].variants.map((each) => each.id)).toEqual(["fresh", "show", "fresh-three", "show-three"]);
    expect(GAMES["lay-the-grass"].variants.map((each) => each.title.ko)).toEqual(["판마다 새 카드", "방송의 카드", "새 카드 · 공원 3곳", "방송의 카드 · 공원 3곳"]);
  });

  it("has a way of playing 잔디 깔기 in the host's settings for every way a room can ask for, each on cards there are", () => {
    for (const variant of GAMES["lay-the-grass"].variants) {
      expect(Object.hasOwn(grassHosting.ways, variant.id), variant.id).toBe(true);
      expect(isDeck(grassHosting.ways[variant.id as keyof typeof grassHosting.ways].deck), variant.id).toBe(true);
    }
  });

  it("lets a room of 러시안 룰렛 keep the hidden moves hidden when the game is over, which it starts with, or tell them then", () => {
    expect(GAMES["russian-roulette"].variants.map((each) => each.id)).toEqual(["kept", REVEAL_VARIANT]);
  });

  it("offers a choice of ways in the two games whose hidden part the show gives away, of length in the two games the show gives none, of what is told at the end of the first, of the time to talk in 경매 빙고, of whether the game of two follows in 벽바둑Ⅱ, of the first towers of 수식의 탑, and of how hard the puzzles of 울타리 치기 and 대칭 퍼즐 are", () => {
    expect(GAME_IDS.filter((id) => GAMES[id].variants.length > 0)).toEqual(["russian-roulette", "lay-the-grass", "count-cubes", "memory-poker", "mystery-stock-market", "auction-bingo", "wall-go-2", "tower-of-equations", "point-gomoku", "color-link", "card-janggi", "loop-fence", "symmetrical-puzzle"]);
  });

  it("lets a room of 울타리 치기 choose how hard its puzzle is, the easiest first, and has a level in the game's numbers for each", () => {
    // (a player asked for levels on 2026-12-01: design/games/loop-fence.md)
    expect(GAMES["loop-fence"].variants.map((each) => each.id)).toEqual(fenceConfig.levels.map((level) => level.id));
    expect(GAMES["loop-fence"].variants.map((each) => each.title.ko)).toEqual(["난이도 초급", "난이도 중급", "난이도 고급"]);
    expect(GAMES["loop-fence"].variants.map((each) => each.title.en)).toEqual(["Easy puzzle", "Medium puzzle", "Hard puzzle"]);
  });

  it("lets a room of 대칭 퍼즐 choose how hard its puzzles are, the easiest first, and has a level in the game's numbers for each", () => {
    // (the player who asked for the game on 2026-12-03 asked for levels with it: design/games/symmetrical-puzzle.md)
    expect(GAMES["symmetrical-puzzle"].variants.map((each) => each.id)).toEqual(symConfig.levels.map((level) => level.id));
    expect(GAMES["symmetrical-puzzle"].variants.map((each) => each.title.ko)).toEqual(["난이도 초급", "난이도 중급", "난이도 고급"]);
    expect(GAMES["symmetrical-puzzle"].variants.map((each) => each.title.en)).toEqual(["Easy puzzles", "Medium puzzles", "Hard puzzles"]);
    expect([GAMES["symmetrical-puzzle"].minPlayers, GAMES["symmetrical-puzzle"].maxPlayers]).toEqual([symConfig.minPlayers, symConfig.maxPlayers]);
  });

  it("lets a room of 수식의 탑 begin with towers dealt anew, which it starts with, or with the show's own, and has a way of playing in the host's settings for each", () => {
    expect(GAMES["tower-of-equations"].variants.map((each) => each.id)).toEqual(["fresh", "show"]);
    expect(GAMES["tower-of-equations"].variants.map((each) => each.title.ko)).toEqual(["판마다 새 배치", "방송의 배치"]);
    expect(GAMES["tower-of-equations"].variants.map((each) => (towerHosting.ways as Record<string, { show: boolean }>)[each.id]?.show)).toEqual([false, true]);
  });

  it("lets a room of 경매 빙고 give a round's two steps as long as its host says, starting with the shortest", () => {
    expect(GAMES["auction-bingo"].variants.map((each) => each.id)).toEqual(["quick", "talk", "show"]);
    expect(GAMES["auction-bingo"].variants.map((each) => each.title.ko)).toEqual(["선택·입찰 16초", "선택 42초 · 입찰 63초", "방송의 15분 · 20분"]);
  });

  it("lets a room of 포인트 오목, of 컬러 링크 and of 카드 장기 give a turn as long as its host says, starting with the time each has by itself and ending with the show's", () => {
    for (const id of ["point-gomoku", "color-link", "card-janggi"] as const) expect(GAMES[id].variants.map((each) => each.id), id).toEqual(["quick", "long", "show"]);
    expect(GAMES["point-gomoku"].variants.map((each) => each.title.ko)).toEqual(["선택·베팅 31초", "선택·베팅 1분", "방송의 90초"]);
    expect(GAMES["color-link"].variants.map((each) => each.title.ko)).toEqual(["차례 1분 3초", "차례 2분", "방송의 3분"]);
    expect(GAMES["card-janggi"].variants.map((each) => each.title.ko)).toEqual(["한 수 31초", "한 수 1분", "방송의 90초"]);
  });

  it("lets a room of 큐브 세기 give its problem as long as its host says, starting with the minute and three quarters it has by itself", () => {
    expect(GAMES["count-cubes"].variants.map((each) => each.id)).toEqual(["time-five", "time-three", "time-ten"]);
    expect(GAMES["count-cubes"].variants.map((each) => each.title.ko)).toEqual(["제한 1분 45초", "제한 1분 3초", "제한 3분 30초"]);
  });

  it("lets a room of 기억 포커 be as many rounds as its host says, starting with the five it always was", () => {
    expect(GAMES["memory-poker"].variants.map((each) => each.id)).toEqual(["rounds-five", "rounds-three", "rounds-seven"]);
    expect(GAMES["memory-poker"].variants.map((each) => each.title.ko)).toEqual(["5라운드", "3라운드", "7라운드"]);
  });

  it("names each game in Korean as the show does, and in English as its English release does", () => {
    // CLAUDE.md, Project Rules: a game is shown under the name the show gives it, also where the show made the name up for it
    expect(GAME_IDS.map((id) => GAMES[id].title.ko)).toEqual(["러시안 룰렛", "네모 세기", "잔디 깔기", "큐브 세기", "기억 포커", "무거운 13", "미스터리 거래소", "돼지 저금통", "보석 암시장", "경매 빙고", "벽바둑Ⅱ", "그라데이션", "수식 신호등", "HIT, STAY", "만국기", "히든 워드", "수식의 탑", "포인트 오목", "컬러 링크", "카드 장기", "신의 시험", "울타리 치기", "비밀 코드", "대칭 퍼즐", "달라진 그림 찾기"]);
    expect(GAME_IDS.map((id) => GAMES[id].title.en)).toEqual(["Russian Roulette", "Count the Rectangles", "Lay the Grass", "Count the Cubes", "Memory Poker", "Heavy 13", "Mystery Stock Market", "Piggy Bank", "Gem Black Market", "Auction Bingo", "Wall Go II", "Gradation", "Equation Traffic Light", "Hit, Stay", "Flags Around the World", "Hidden Word", "Tower of Equations", "Point Gomoku", "Color Link", "Card Janggi", "The Divine Test", "Loop Fence Puzzle", "Secret Code", "Symmetrical Puzzle", "Spot the Difference"]);
  });

  it("shows a list of games with the newest at the top: the game added last is first, and every game is in it once", () => {
    // the user's words: "게임목록새로만든게위로가게해줘"
    expect(NEWEST_GAME_IDS).toEqual([...GAME_IDS].reverse());
    expect(NEWEST_GAME_IDS[0]).toBe("spot-the-difference");
    expect(NEWEST_GAME_IDS.at(-1)).toBe(DEFAULT_GAME);
    expect(NEWEST_GAME_IDS.map((id) => GAMES[id].title.ko).slice(0, 4)).toEqual(["달라진 그림 찾기", "대칭 퍼즐", "비밀 코드", "울타리 치기"]);
  });

  it("keeps the order the games were added in where a game's place is counted on", () => {
    // a meeting's room code is made from a game's place in this order (`src/shared/meet.ts`): a new game goes at its end
    expect(GAME_IDS[0]).toBe(DEFAULT_GAME);
    expect(GAME_IDS.at(-1)).toBe("spot-the-difference");
  });

  it("lets one player alone start the two counting games and 울타리 치기, and no other game", () => {
    // the user, on 2026-11-11: solo play where a game can be played alone; 잔디 깔기 cannot ("이걸어케혼자해"), nor 러시안 룰렛
    // 울타리 치기 since 2026-11-29, after a player asked for it (.claude/rules/bots.md)
    const alone = GAME_IDS.filter((id) => GAMES[id].minPlayers === 1).sort();

    expect(alone).toEqual(["count-cubes", "count-rectangles", "loop-fence"]);
    expect(GAMES["lay-the-grass"].minPlayers).toBe(2);
  });

  it("says of the first game what its tables say", () => {
    const sizes = Object.keys(tableSizes).map(Number);

    expect(GAMES["russian-roulette"].minPlayers).toBe(Math.min(...sizes));
    expect(GAMES["russian-roulette"].maxPlayers).toBe(Math.max(...sizes));
  });
});

describe("isGameId", () => {
  it("knows every game on the list", () => {
    for (const id of GAME_IDS) expect(isGameId(id)).toBe(true);
  });

  it.each([["a made-up name", "tiddlywinks"], ["a name every object has", "toString"], ["a number", 1], ["nothing", undefined]])(
    "does not take %s for a game",
    (_what, value) => {
      expect(isGameId(value)).toBe(false);
    },
  );
});
