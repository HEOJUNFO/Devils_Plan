/**
 * The words of 대칭 퍼즐 (Symmetrical Puzzle), in each language (`lang.ts`):
 * its rules as the page shows them before a game, and everything its screen
 * says.
 *
 * The screen is 480 by 270 pixels and its lines are placed by the pixel: a
 * sentence changed here is looked at on the screen it is drawn on. The
 * English name and terms are the ones the English captions of the show's
 * release give: "Symmetrical Puzzle", "puzzle pieces", "a single shape",
 * "symmetrical", "mirror images", "flipped", "buzzer", and the colours blue,
 * red and green (episode 10; design/games/symmetrical-puzzle.md). The Korean
 * ones are the show's: 조각, 대칭, 버저.
 */
import type { SymEnd } from "../../../shared/games/symmetrical-puzzle/rules";
import type { ShapeFault } from "../../../shared/games/symmetrical-puzzle/shape";
import { enTime, koTime } from "../../../shared/lang";
import { words } from "../../lang";
import type { HelpLine, RulesSheet } from "../../sheet";
import { byInput, keyed } from "../../touch";

/** The numbers of the room's rules the sheet over the screen is written with. */
export interface HelpNumbers {
  /** Seconds the players have. */
  seconds: number;
  /** Seconds the buzzer is locked after a wrong answer. */
  lockSeconds: number;
}

/** A line of the bar with the clock after it. */
const timed = (line: string, clock: string): string => (clock === "" ? line : `${line} · ${clock}`);

const ko = {
  sheet: {
    title: "대칭 퍼즐: 규칙",
    brief: {
      goal: "조각을 모아 선대칭인 모양 하나를 만드는 퍼즐 셋을 먼저 완성하면 승리.",
      play: "조각은 돌릴 수 있지만 뒤집을 수 없습니다. 파랑, 빨강, 초록 퍼즐을 모두 맞춰야 합니다.",
      end: "셋을 다 맞추면 버저. 맞으면 통과. 한 사람만 남거나 시간(초급 10분, 중급 15분, 고급 25분)이 지나면 끝납니다.",
    },
    parts: [
      "두 명부터 여섯 명까지 같은 퍼즐 셋을 각자 자기 판에서 풉니다. 퍼즐은 파랑, 빨강, 초록 세 가지이고 퍼즐마다 조각이 두세 개 있습니다. 조각은 네모 칸 네 개에서 여섯 개로 된 모양입니다.",
      [
        "한 퍼즐의 조각을 모두 붙여 하나의 모양을 만듭니다. 조각끼리는 칸의 변이 맞닿아야 하고, 겹치면 안 됩니다.",
        "완성한 모양은 선대칭이어야 합니다. 대칭축 하나를 두고 접으면 양쪽이 정확히 겹쳐야 합니다. 대칭축은 세로, 가로, 대각선 가운데 어느 것이든 됩니다.",
        "조각은 90도씩 돌릴 수 있지만 뒤집을 수는 없습니다.",
        "세 퍼즐을 모두 완성했으면 버저를 눌러 확인받습니다. 셋이 다 맞으면 통과합니다.",
      ],
      "방송에서는 유배지의 세 사람이 같은 퍼즐을 동시에 풀었고, 끝까지 완성하지 못한 한 사람이 탈락했습니다. 이 사이트에서는 먼저 통과한 순서대로 순위가 정해집니다. 방송의 조각은 각도가 제각각인 다각형이었고 화면에만 나왔습니다. 이 사이트의 조각은 네모 칸으로 된 모양이고, 퍼즐은 방송의 것이 아니라 도구로 새로 만든 것입니다. 난이도, 제한 시간, 틀렸을 때 어떻게 되는지도 방송에 나오지 않아 채웠습니다.",
      [
        "아직 풀고 있는 사람이 한 명만 남으면 판이 끝납니다 (두 명이면 한 사람이 통과하는 순간). 제한 시간(초급 10분, 중급 15분, 고급 25분)이 지나도 끝나며, 통과하지 못한 사람은 통과한 사람 다음 순위를 함께 받습니다.",
        "틀린 채로 버저를 누르면 15초 동안 버저를 다시 누를 수 없습니다. 어느 색 퍼즐이 틀렸는지와, 조각이 겹쳤는지, 떨어져 있는지, 대칭이 아닌지를 알려 줍니다.",
        "반 바퀴 돌려야 같아지는 모양(점대칭)은 선대칭이 아닙니다. 모양이 판의 어디에 있든, 어느 쪽을 향하든 상관없습니다.",
        "다른 사람의 판은 보이지 않습니다. 조각을 옮긴 횟수와 틀린 횟수만 보이고, 판이 끝나면 퍼즐마다 정답 하나가 나옵니다.",
        "난이도는 방장이 대기실에서 초급, 중급, 고급 가운데 고릅니다. 초급은 세 퍼즐 모두 조각이 두 개입니다. 중급은 파랑이 두 조각, 빨강과 초록이 세 조각입니다. 고급은 모두 세 조각이고 조각이 더 큽니다. 방송에서처럼 파랑이 가장 쉽고 초록이 가장 어렵습니다.",
        "퍼즐 묶음은 난이도마다 예순 개이고, 그 방이 아직 하지 않은 묶음 가운데 하나가 무작위로 나옵니다. 초록 퍼즐은 답이 되는 모양이 하나뿐이고, 다른 퍼즐은 여럿일 수 있습니다. 선대칭이기만 하면 어느 모양이든 맞습니다.",
        "판이 진행 중일 때 들어온 사람과 관전하는 사람도 기다리는 동안 같은 퍼즐을 맞춰 보고 버저로 확인할 수 있습니다. 순위와 기록에는 들지 않고, 다른 사람에게는 보이지 않으며, 틀려도 버저가 잠기지 않습니다. 맞춘 것은 그 화면에만 있어 페이지를 새로 고치면 지워집니다.",
      ],
    ],
  } as RulesSheet,
  notSent: "연결이 끊겨 보내지 못했습니다. 다시 해 주세요",
  /** Why the room refused what was asked, or the screen did before asking, for the bar. */
  refused: {
    "bad-piece": "그런 조각은 없습니다",
    "off-board": "판 밖으로는 놓을 수 없습니다",
    "no-change": "바뀐 것이 없습니다",
    locked: "버저는 잠시 뒤에 다시 누를 수 있습니다",
    untouched: "먼저 조각을 옮겨 모양을 만드세요",
    "already-passed": "이미 통과했습니다",
    "not-playing": "이 판의 플레이어가 아닙니다",
    "bad-action": "그렇게는 할 수 없습니다",
    "game-over": "이 판은 끝났습니다",
    "not-seated": "관전 중에는 참여할 수 없습니다",
    "no-game": "진행 중인 판이 없습니다",
    "not-host": "방장만 새 판을 시작할 수 있습니다",
    "too-few": "두 명 이상이어야 합니다",
    "too-many": "여섯 명까지 할 수 있습니다",
    "already-playing": "이미 판이 진행 중입니다",
    "bots-not-allowed": "이 서버에서는 봇을 쓸 수 없습니다",
    "too-fast": "너무 빨리 눌렀습니다. 잠시 뒤에 다시 해 주세요",
    "not-kept": "서버가 지금 받지 못했습니다. 잠시 뒤에 다시 해 주세요",
  } as Record<string, string>,
  refusedOther: "지금은 할 수 없습니다",
  /** The three puzzles, by their colours, as the tabs and the bar name them. */
  colour: ["파랑", "빨강", "초록"],
  /** What was wrong with one puzzle's shape when the buzzer was pressed: beside the board, 98 pixels. */
  fault: {
    overlap: "조각이 겹침",
    apart: "조각이 떨어짐",
    "not-symmetric": "선대칭이 아님",
  } as Record<ShapeFault, string>,
  /** Beside the board, over a puzzle that was right at a wrong buzzer. */
  right: "이 퍼즐은 맞음",
  /** The bar, after a wrong buzzer: which of the three were wrong. */
  wrongOnes: (colours: string[]) => `틀렸습니다: ${colours.join(", ")}`,
  /** How a game ended, as the bar and the log say it. */
  ended: {
    played: "순위가 정해져 끝",
    time: "시간이 다 되어 끝",
    left: "사람이 모자라 끝",
    abandoned: "이어갈 사람이 없어 끝",
  } as Record<SymEnd, string>,
  /** The column's heading, with the clock beside it. */
  heading: "대칭 퍼즐",
  /** In the list, beside a player: how far they are. */
  status: {
    at: (moves: number, wrong: number) => (wrong > 0 ? `옮김 ${moves} · 오답 ${wrong}` : `옮김 ${moves}`),
    passed: (time: string) => `통과 ${time}`,
    failed: "실패",
    left: "나감",
  },
  /** Left of the board: 98 pixels. */
  side: {
    wrong: (wrong: number) => `오답 ${wrong}번`,
    drag: byInput("끌기: 옮기기", "끌기: 옮기기"),
    turn: byInput("클릭: 돌리기", "누르기: 돌리기"),
    answer: "정답의 한 예",
  },
  /** Said in the bar for a moment. */
  say: {
    passedOther: (who: string, place: number) => `${who}: ${place}번째로 통과`,
    wrongOther: (who: string) => `${who}: 버저를 눌렀지만 틀렸습니다`,
    leftOther: (who: string) => `${who}: 나갔습니다`,
    resetAgain: "한 번 더 누르면 이 퍼즐의 조각을 처음 자리로 돌립니다",
  },
  /** Over the board while the game stands still; `seconds` until it is given up, where that is known. */
  waitingBack: (seconds: number | null) => (seconds === null ? "돌아오길 기다리는 중" : `돌아오길 기다리는 중 · ${seconds}초`),
  /** The line at the top of the bar, 468 pixels. */
  standing: {
    offline: "연결이 끊겼습니다. 다시 연결하는 중",
    over: "판이 끝났습니다",
    paused: "판이 멈춰 있습니다",
    play: (clock: string) => timed("퍼즐마다 조각을 붙여 선대칭 모양을 만드세요 · 셋 다 되면 버저", clock),
    locked: (seconds: number, clock: string) => timed(`버저는 ${seconds}초 뒤에 다시 누를 수 있습니다`, clock),
    passed: (place: number, clock: string) => timed(`${place}번째로 통과했습니다 · 다른 사람을 기다리는 중`, clock),
    watching: (clock: string) => timed("관전 중 · 같은 퍼즐을 맞춰 볼 수 있습니다 · 순위에는 들지 않습니다", clock),
    watchedRight: (clock: string) => timed("맞았습니다! 관전 중에 푼 것이라 순위에는 들지 않습니다", clock),
  },
  /** Under the standing line: what the keys do. */
  keys: {
    idle: "H: 규칙 · M: 음소거 · T: 채팅",
    play: "1·2·3: 퍼즐 · N: 다음 조각 · 방향키: 옮기기 · Space: 돌리기 · Enter: 버저",
  },
  /** The buttons of the bar and beside the board. */
  button: {
    again: keyed("Enter", "새 판"),
    lobby: keyed("Esc", "대기실로"),
    buzz: keyed("Enter", "버저"),
    locked: (seconds: number) => `버저 · ${seconds}초`,
    reset: "처음 자리로",
    resetAgain: "한 번 더: 되돌림",
  },
  /** The log, a line of the column, 168 pixels; `who` is cut to fit. */
  log: {
    passed: (who: string, place: number, time: string) => `${who}: 통과 · ${place}위 · ${time}`,
    wrong: (who: string) => `${who}: 오답`,
    left: (who: string) => `${who}: 나감`,
  },
  /** The results: the verdict in large letters 86 pixels wide at most, the lines beside it 280. */
  result: {
    passed: "통과",
    failed: "실패",
    over: "종료",
    place: (place: number, time: string) => `${place}위 · ${time}에 통과`,
    notPassed: (moves: number, wrong: number) => `옮긴 횟수 ${moves} · 오답 ${wrong}번`,
    watchedRight: "관전하며 풀었습니다 · 순위에는 들지 않습니다",
    first: (who: string) => `1위 ${who}`,
    nobody: "통과한 사람 없음",
    hostNext: "같은 사람들과 한 판 더 하거나 대기실로",
    waitHost: "방장을 기다리는 중 · 「한 판 더」로 알리기",
    waitHostOut: "방장이 새 판을 시작하기를 기다리는 중",
    sending: "보내는 중",
  },
  help: (n: HelpNumbers): HelpLine[] => [
    { text: "대칭 퍼즐: 규칙", tone: "title" },
    { text: "한 퍼즐의 조각을 모두 붙여 하나의 모양을 만듭니다." },
    { text: "모양은 선대칭: 축 하나로 접으면 양쪽이 정확히 겹칩니다.", tone: "mark" },
    { text: "대칭축은 세로, 가로, 대각선 어느 것이든 됩니다." },
    { text: "조각은 돌릴 수 있지만 뒤집을 수 없습니다. 겹쳐도 안 됩니다.", tone: "mark" },
    { text: "" },
    { text: "파랑, 빨강, 초록 셋을 모두 맞추면 버저." },
    { text: `맞으면 통과, 틀리면 ${n.lockSeconds}초 동안 버저가 잠깁니다.` },
    { text: `제한 시간 ${koTime(n.seconds)}. 한 사람만 남거나 시간이 다 되면 끝납니다.` },
    { text: "먼저 통과한 순서대로 순위가 정해집니다." },
    { text: "조각은 네모 칸 모양이고, 퍼즐은 방송의 것이 아닙니다.", tone: "dim" },
    { text: "다른 사람은 옮긴 횟수와 틀린 횟수만 보입니다.", tone: "dim" },
    { text: "" },
    { text: byInput("조각을 끌어 옮기고, 클릭해 돌립니다 · 왼쪽 색 단추로 퍼즐 바꾸기", "조각을 끌어 옮기고, 눌러 돌립니다 · 왼쪽 색 단추로 퍼즐 바꾸기") },
    { text: byInput("1·2·3: 퍼즐 · N: 조각 · 방향키: 옮기기 · Space: 돌리기 · Enter: 버저", "버저와 「처음 자리로」는 판 왼쪽에 있습니다") },
    { text: byInput("H 또는 Esc: 닫기 · M: 음소거 · T: 채팅", "아무 곳이나 누르면 닫힙니다"), tone: "title" },
  ],
};

const en: typeof ko = {
  sheet: {
    title: "Symmetrical Puzzle: rules",
    brief: {
      goal: "Be the first to finish three puzzles, each by combining its pieces into a single symmetrical shape.",
      play: "A piece may be turned but not flipped. The blue, the red and the green puzzle must all be right.",
      end: "Press the buzzer when all three are done. Three right shapes pass. It ends when one player is left, or when the time is up (10 minutes easy, 15 medium, 25 hard).",
    },
    parts: [
      "For two to six players, each solving the same three puzzles on a board of their own. The puzzles are blue, red and green, and each has two or three pieces. A piece is a shape made of four to six squares.",
      [
        "Combine all the pieces of a puzzle into a single shape. Pieces must touch along the sides of their squares, and may not overlap.",
        "The finished shape must be symmetrical: folded along one line, its two sides are exact mirror images of each other. The line may run up and down, across, or diagonally.",
        "A piece may be turned a quarter turn at a time, but it may not be flipped.",
        "Once you have completed all three puzzles, press the buzzer to have them checked. If all three are right, you pass.",
      ],
      "In the show the three players in the place of exile solved the same puzzles at the same time, and the one who never finished was eliminated. On this site players are ranked in the order they pass. The show's pieces were polygons with all kinds of angles, seen on screen only. Here a piece is a shape of squares, and the puzzles are not the show's: they were newly made with a tool. The show does not say how hard the puzzles were, how long there was, or what a wrong answer cost: those are filled in here too.",
      [
        "The game ends when only one player is still working (with two players, the moment one passes). It also ends when the time is up (10 minutes for easy puzzles, 15 for medium, 25 for hard); those who have not passed share the place after those who have.",
        "Pressing the buzzer with a wrong answer locks your buzzer for 15 seconds. You are told which colours are wrong, and whether pieces overlap, are apart, or make a shape that is not symmetrical.",
        "A shape that only looks the same after a half turn is not symmetrical. Where on the board the shape lies, and which way it faces, does not matter.",
        "You do not see anyone else's board, only how many times they have moved a piece and how often they were wrong. One answer to each puzzle is shown when the game is over.",
        "The host chooses in the waiting room how hard the puzzles are: easy, medium or hard. Easy: all three puzzles have two pieces. Medium: the blue one has two pieces, the red and the green three. Hard: all have three pieces, and the pieces are larger. As in the show, the blue puzzle is the easiest and the green the hardest.",
        "Each level has 60 sets of puzzles, and one the room has not played yet is drawn at random. A green puzzle has only one shape that is right; the others may have several. Any shape that is symmetrical is right.",
        "Someone who comes in while a game is on, or who is watching, can try the same puzzles while they wait and have them checked with the buzzer. It is not ranked and not counted in a record, nobody else sees it, and a wrong answer does not lock the buzzer. What is done is on that screen only: loading the page again clears it.",
      ],
    ],
  } as RulesSheet,
  notSent: "Not sent: the connection is down. Try again",
  refused: {
    "bad-piece": "There is no such piece",
    "off-board": "A piece cannot go off the board",
    "no-change": "Nothing changed",
    locked: "The buzzer is locked for a moment",
    untouched: "Move the pieces into shapes first",
    "already-passed": "You have passed already",
    "not-playing": "You are not a player of this game",
    "bad-action": "That cannot be done",
    "game-over": "This game is over",
    "not-seated": "You are watching, not playing",
    "no-game": "No game is being played",
    "not-host": "Only the host can start a new game",
    "too-few": "It takes two players or more",
    "too-many": "It takes six players at most",
    "already-playing": "A game is already being played",
    "bots-not-allowed": "This server has no bots",
    "too-fast": "Too fast. Try again in a moment",
    "not-kept": "The server could not take that now. Try again in a moment",
  },
  refusedOther: "That cannot be done now",
  colour: ["Blue", "Red", "Green"],
  fault: {
    overlap: "Pieces overlap",
    apart: "Pieces apart",
    "not-symmetric": "Not symmetrical",
  },
  right: "This one is right",
  wrongOnes: (colours) => `Wrong: ${colours.join(", ")}`,
  ended: {
    played: "Places decided",
    time: "Time is up",
    left: "Too few players left",
    abandoned: "Nobody left to play on",
  },
  heading: "Symmetrical Puzzle",
  status: {
    at: (moves, wrong) => (wrong > 0 ? `moves ${moves} · ×${wrong}` : `moves ${moves}`),
    passed: (time) => `passed ${time}`,
    failed: "failed",
    left: "left",
  },
  side: {
    wrong: (wrong) => `Wrong: ${wrong}`,
    drag: byInput("Drag: move", "Drag: move"),
    turn: byInput("Click: turn", "Tap: turn"),
    answer: "One answer",
  },
  say: {
    passedOther: (who, place) => `${who} passed, no. ${place}`,
    wrongOther: (who) => `${who} pressed the buzzer: wrong`,
    leftOther: (who) => `${who} left`,
    resetAgain: "Press once more to put this puzzle's pieces back",
  },
  waitingBack: (seconds) => (seconds === null ? "Waiting for a player to come back" : `Waiting for a player to come back · ${seconds}s`),
  standing: {
    offline: "Connection lost. Reconnecting",
    over: "The game is over",
    paused: "The game is paused",
    play: (clock) => timed("Make each puzzle a symmetrical shape · then buzz", clock),
    locked: (seconds, clock) => timed(`The buzzer can be pressed again in ${seconds} s`, clock),
    passed: (place, clock) => timed(`You passed, no. ${place} · waiting for the others`, clock),
    watching: (clock) => timed("Watching · you can try the same puzzles too · it is not ranked", clock),
    watchedRight: (clock) => timed("Right! You solved them while watching, so it is not ranked", clock),
  },
  keys: {
    idle: "H: rules · M: mute · T: chat",
    play: "1·2·3: puzzle · N: piece · Arrows: move · Space: turn · Enter: buzz",
  },
  button: {
    again: keyed("Enter", "Again"),
    lobby: keyed("Esc", "to room"),
    buzz: keyed("Enter", "Buzzer"),
    locked: (seconds) => `Buzzer · ${seconds} s`,
    reset: "Pieces back",
    resetAgain: "Again: back",
  },
  log: {
    passed: (who, place, time) => `${who}: passed · no. ${place} · ${time}`,
    wrong: (who) => `${who}: wrong`,
    left: (who) => `${who}: left`,
  },
  result: {
    passed: "PASS",
    failed: "FAIL",
    over: "OVER",
    place: (place, time) => `No. ${place} · passed in ${time}`,
    notPassed: (moves, wrong) => `Moves ${moves} · wrong ${wrong}`,
    watchedRight: "Solved while watching · not ranked",
    first: (who) => `First: ${who}`,
    nobody: "Nobody passed",
    hostNext: "Play again, or go back to the room",
    waitHost: "Waiting for the host · \"Again\" to ask",
    waitHostOut: "Waiting for the host to start a new game",
    sending: "Sending",
  },
  help: (n) => [
    { text: "Symmetrical Puzzle: rules", tone: "title" },
    { text: "Combine all the pieces of a puzzle into a single shape." },
    { text: "The shape is symmetrical: folded along one line, both sides match.", tone: "mark" },
    { text: "The line may run up and down, across, or diagonally." },
    { text: "A piece may be turned, not flipped. Pieces may not overlap.", tone: "mark" },
    { text: "" },
    { text: "Buzz when blue, red and green are all done." },
    { text: `Right: you pass. Wrong: no buzzer for ${n.lockSeconds} s.` },
    { text: `Time limit ${enTime(n.seconds)}. It ends when one is left or time is up.` },
    { text: "Players are ranked in the order they pass." },
    { text: "Pieces are shapes of squares; the puzzles are not the show's.", tone: "dim" },
    { text: "Of the others you see only moves made and wrong answers.", tone: "dim" },
    { text: "" },
    { text: byInput("Drag a piece to move it, click it to turn it · colours on the left", "Drag a piece to move it, tap it to turn it · colours on the left") },
    { text: byInput("1·2·3: puzzle · N: piece · Arrows: move · Space: turn · Enter: buzz", "The buzzer and Pieces back are left of the board") },
    { text: byInput("H or Esc: close · M: mute · T: chat", "Press anywhere to close"), tone: "title" },
  ],
};

/** The words of the screen, in the page's language. */
export const WORDS = words({ ko, en });

/** The rules of the game as the page shows them, in each language: for the pages a search engine reads. */
export const SHEETS = { ko: ko.sheet, en: en.sheet };
