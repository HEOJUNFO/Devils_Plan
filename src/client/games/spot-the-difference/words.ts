/**
 * The words of 달라진 그림 찾기 (Spot the Difference), in each language
 * (`lang.ts`): its rules as the page shows them before a game, and
 * everything its screen says.
 *
 * The screen is 480 by 270 pixels and its lines are placed by the pixel: a
 * sentence changed here is looked at on the screen it is drawn on. The
 * English terms are those of the English captions of the show's release:
 * Spot the Difference, the original image, the altered image, differences,
 * "mark them with an X", "one point for each correct mark", tiebreaker
 * round. The Korean ones are the show's own captions (원본 그림, 달라진 그림,
 * 달라진 부분, 엑스 표시): design/games/spot-the-difference.md.
 */
import type { SpotEnd } from "../../../shared/games/spot-the-difference/rules";
import { enTime, englishOrdinal, koTime } from "../../../shared/lang";
import { words } from "../../lang";
import type { HelpLine, RulesSheet } from "../../sheet";
import { byInput, keyed } from "../../touch";

/** The numbers of the room's rules the sheet over the screen is written with. */
export interface HelpNumbers {
  lookSeconds: number;
  tiebreakLookSeconds: number;
  gapSeconds: number;
  markSeconds: number;
  differences: number;
  marks: number;
  rounds: number;
  tiebreaks: number;
}

/** A line of the bar with the step's clock after it. */
const timed = (line: string, clock: string): string => (clock === "" ? line : `${line} · ${clock}`);

const ko = {
  sheet: {
    title: "달라진 그림 찾기: 규칙",
    brief: {
      goal: "원본 그림을 외운 뒤, 달라진 그림에서 달라진 부분 5개를 찾아 X로 표시하는 기억력 게임.",
      play: "원본 그림이 63초 동안 나왔다 사라지고, 10초 뒤 달라진 그림이 나옵니다. 42초 안에 X를 5개까지 칩니다.",
      end: "맞힌 부분 하나에 1점. 3라운드의 점수 합이 가장 높으면 승리.",
    },
    parts: [
      "2명부터 8명까지 함께 합니다. 라운드마다 원본 그림이 63초 동안 화면에 나옵니다. 두 그림을 나란히 볼 수 없으니 원본을 외워 두어야 합니다. 모두 「다 봤음」을 누르면 63초를 기다리지 않고 그림을 가립니다.",
      "원본 그림이 사라지고 10초 뒤, 달라진 그림이 나옵니다. 달라진 부분은 모두 5개입니다. 42초 안에 찾아 그 위에 X를 칩니다.",
      [
        "X는 5개까지만 칠 수 있습니다. 덜 쳐도 됩니다.",
        "X의 한가운데가 달라진 부분 위에 있어야 맞힌 것입니다. 맞힌 부분 하나에 1점이고, 한 부분에 X를 여러 개 쳐도 1점입니다.",
        "틀린 X로 점수가 깎이지는 않습니다.",
        "친 X를 다시 누르면 지워집니다. 「표시 끝」을 누른 뒤에는 바꿀 수 없습니다.",
        "모두 「표시 끝」을 누르면 42초를 기다리지 않고 달라진 부분을 공개합니다. 누르지 않아도 시간이 다 되면 그때까지 친 X로 채점합니다.",
      ],
      "달라진 부분은 색이 바뀐 것이 가장 많고, 무언가가 생기거나 없어진 것, 다른 것으로 바뀐 것, 좌우가 뒤집힌 것, 작은 부분이 생기거나 없어진 것도 있습니다.",
      "3라운드를 하고 점수 합이 가장 높은 사람이 1위입니다. 뒤 라운드일수록 그림 속 물건이 많습니다. 1위가 여럿이면 그 사람들끼리 연장 라운드를 하고 (원본은 42초, 3번까지), 그래도 같으면 공동 1위입니다. 그 아래의 동점은 같은 순위가 됩니다.",
      "그림은 판마다 새로 그려집니다. 바닷가, 공원, 거리의 세 가지 배경이 한 판에 한 번씩 나옵니다.",
    ],
  } as RulesSheet,
  notSent: "연결이 끊겨 보내지 못했습니다. 다시 해 주세요",
  /** Why the room refused what was asked, for the bar. */
  refused: {
    "not-looking": "지금은 원본 그림을 보는 때가 아닙니다",
    "not-marking": "지금은 X를 치는 때가 아닙니다",
    "not-playing": "이번 라운드는 표시하는 사람이 아닙니다",
    "already-ready": "이미 다 봤다고 알렸습니다",
    "already-done": "이번 라운드는 표시를 끝냈습니다",
    "no-marks-left": "X는 다섯 개까지만 칠 수 있습니다",
    "off-picture": "그림 밖에는 표시할 수 없습니다",
    "no-such-mark": "지울 X가 없습니다",
    "bad-action": "그렇게는 할 수 없습니다",
    "game-over": "이 판은 끝났습니다",
    "not-seated": "관전 중에는 참여할 수 없습니다",
    "no-game": "진행 중인 판이 없습니다",
    "not-host": "방장만 새 판을 시작할 수 있습니다",
    "too-few": "두 명 이상이어야 합니다",
    "too-many": "사람이 너무 많습니다",
    "already-playing": "이미 판이 진행 중입니다",
    "bots-not-allowed": "이 서버에서는 봇을 쓸 수 없습니다",
    "too-fast": "너무 빨리 눌렀습니다. 잠시 뒤에 다시 해 주세요",
    "not-kept": "서버가 지금 받지 못했습니다. 잠시 뒤에 다시 해 주세요",
  } as Record<string, string>,
  refusedOther: "지금은 할 수 없습니다",
  /** How a game ended, as the bar and the log say it. */
  ended: {
    played: "모든 라운드 끝",
    left: "사람이 모자라 끝",
    abandoned: "이어갈 사람이 없어 끝",
  } as Record<SpotEnd, string>,
  /** The column's heading, with the clock beside it. */
  heading: (round: number, rounds: number, tiebreak: number) => (tiebreak > 0 ? `연장 ${tiebreak}` : `${round}/${rounds} 라운드`),
  /** In the list, beside a player: their points, and what the round last scored added. */
  points: (total: number) => `${total}점`,
  gained: (total: number, round: number) => `${total}점 +${round}`,
  /** Over the picture, at the right, 164 pixels. */
  top: {
    look: "원본 그림",
    wait: (seconds: number) => `곧 달라진 그림 · ${seconds}`,
    marks: (made: number, of: number) => `X ${made}/${of}`,
  },
  /** Where the picture is while it is hidden, 280 pixels. */
  hidden: {
    wait: "원본을 가렸습니다",
    waitMore: (seconds: number) => `${seconds}초 뒤 달라진 그림이 나옵니다`,
    watching: "연장 라운드를 지켜보는 중",
  },
  /** Over the picture while its differences are on show: which of the two it is. */
  tag: {
    original: "원본 그림",
    altered: "달라진 그림",
  },
  /** Said in the bar for a moment. */
  say: {
    full: (count: number) => `X는 ${count}개까지만 칠 수 있습니다`,
    out: "달라진 그림이 나왔습니다 · 달라진 부분에 X를 치세요",
    tied: "1위가 여럿입니다 · 연장 라운드",
    tiedWatch: "1위가 여럿이라 연장 라운드를 합니다",
  },
  /** Over the scene while the game stands still; `seconds` until it is given up, where that is known. */
  waitingBack: (seconds: number | null) => (seconds === null ? "돌아오길 기다리는 중" : `돌아오길 기다리는 중 · ${seconds}초`),
  /** The line at the top of the bar, 468 pixels. */
  standing: {
    offline: "연결이 끊겼습니다. 다시 연결하는 중",
    over: "판이 끝났습니다",
    paused: "판이 멈춰 있습니다",
    sending: "보내는 중",
    look: (clock: string) => timed("원본 그림을 외워 두세요 · 곧 다섯 부분이 달라집니다", clock),
    looked: (clock: string) => timed("다 봤다고 알렸습니다 · 다른 사람을 기다리는 중", clock),
    lookOther: (clock: string) => timed("원본 그림을 보는 중", clock),
    wait: "곧 달라진 그림이 나옵니다",
    mark: (left: number, clock: string) => timed(`달라진 부분에 X를 치세요 · ${left}개 남았습니다`, clock),
    markReady: (clock: string) => timed(byInput("다 쳤으면 Enter로 표시 끝 · X를 다시 누르면 지워집니다", "다 쳤으면 「표시 끝」 · X를 다시 누르면 지워집니다"), clock),
    marked: (clock: string) => timed("표시를 끝냈습니다 · 다른 사람을 기다리는 중", clock),
    markOther: (clock: string) => timed("달라진 부분을 찾는 중", clock),
    reveal: (clock: string) => timed("네모가 달라진 부분입니다 · 두 그림이 번갈아 나옵니다", clock),
    revealOwn: (points: number, clock: string) => timed(`이번 라운드 ${points}점 · 네모가 달라진 부분 · 두 그림이 번갈아 나옵니다`, clock),
  },
  /** Under the standing line: what the keys do. */
  keys: {
    idle: "H: 규칙 · M: 음소거 · T: 채팅",
    look: "Enter 다 봤음 · H: 규칙",
    mark: "방향키 · Space X 치기/지우기",
  },
  /** The buttons of the bar. */
  button: {
    ready: keyed("Enter", "다 봤음"),
    done: keyed("Enter", "표시 끝"),
    again: keyed("Enter", "새 판"),
    lobby: keyed("Esc", "대기실로"),
  },
  /** The log, a line of the column, 168 pixels; `who` is cut to fit. */
  log: {
    round: (round: number, tiebreak: number): string => (tiebreak > 0 ? `연장 ${tiebreak} 시작` : `${round}라운드 시작`),
    ready: (who: string) => `${who}: 다 봤음`,
    done: (who: string) => `${who}: 표시 끝`,
    scored: (who: string, points: number) => `${who} ${points}점`,
    tied: "1위 동점 · 연장",
  },
  /** The results: the verdict in large letters 86 pixels wide at most, the lines beside it 280. */
  result: {
    verdict: (seated: boolean, place: number | null): string => (!seated || place === null ? "종료" : `${place}위`),
    place: (place: number, who: string, total: number) => `${place}위 ${who} ${total}점`,
    how: (rounds: number, tiebreaks: number) => (tiebreaks > 0 ? `${rounds}라운드와 연장 ${tiebreaks}번` : `${rounds}라운드의 점수 합`),
    hostNext: "같은 사람과 한 판 더 하거나 대기실로",
    waitHost: "방장을 기다리는 중 · 「한 판 더」로 알리기",
    waitHostOut: "방장이 새 판을 시작하기를 기다리는 중",
  },
  help: (n: HelpNumbers): HelpLine[] => [
    { text: "달라진 그림 찾기: 규칙", tone: "title" },
    { text: `원본 그림이 ${koTime(n.lookSeconds)} 동안 나옵니다. 외워 두세요.` },
    { text: `사라지고 ${n.gapSeconds}초 뒤 달라진 그림이 나옵니다. 달라진 부분은 ${n.differences}개.` },
    { text: `${koTime(n.markSeconds)} 안에 달라진 부분 위에 X를 치세요. X는 ${n.marks}개까지.` },
    { text: "" },
    { text: "맞힌 부분 하나에 1점. 틀린 X로 깎이지 않습니다." },
    { text: "X의 한가운데가 달라진 부분 위에 있어야 합니다.", tone: "dim" },
    { text: "X를 다시 누르면 지워집니다. 「표시 끝」 뒤에는 못 바꿉니다.", tone: "dim" },
    { text: "모두 다 봤으면, 모두 표시를 끝냈으면 바로 넘어갑니다.", tone: "dim" },
    { text: "" },
    { text: `${n.rounds}라운드의 점수 합이 가장 높으면 1위.` },
    { text: `1위가 여럿이면 연장 라운드 (원본 ${koTime(n.tiebreakLookSeconds)}, ${n.tiebreaks}번까지).`, tone: "dim" },
    { text: "" },
    { text: "색이 바뀐 부분이 가장 많습니다. 그림은 판마다 새로 그려집니다.", tone: "dim" },
    { text: byInput("H 또는 Esc: 닫기 · M: 음소거 · T: 채팅", "아무 곳이나 누르면 닫힙니다"), tone: "title" },
  ],
};

const en: typeof ko = {
  sheet: {
    title: "Spot the Difference: rules",
    brief: {
      goal: "A memory game: memorize the original image, then mark the five differences in the altered image with an X.",
      play: "The original image is shown for 63 seconds and disappears. Ten seconds later the altered image appears: you have 42 seconds and five marks.",
      end: "One point for each correct mark. The highest total over three rounds wins.",
    },
    parts: [
      "For 2 to 8 players. Each round, the original image is shown on the screen for 63 seconds. The two images are never shown side by side, so memorize it. When everyone has pressed Ready, the image is hidden without waiting for the 63 seconds.",
      "Ten seconds after the original image disappears, the altered image appears, with five differences. You have 42 seconds to find them and mark them with an X.",
      [
        "You can only mark five spots, or fewer.",
        "The center of the X must be on the difference. You score one point for each difference marked; several marks on one difference score one point.",
        "A wrong mark costs nothing.",
        "Press an X again to take it away. Once you press Done you cannot change your marks.",
        "When everyone has pressed Done, the differences are shown without waiting for the 42 seconds. If you do not press it, the marks you have made when your time is up are scored.",
      ],
      "Most differences are a changed color. Others are something that has appeared or disappeared, something replaced by another thing, something turned to face the other way, or a small part that has appeared or disappeared.",
      "There are three rounds, and the highest total wins. Later rounds have more things in the image. Players tied for first play tiebreaker rounds among themselves (the original image is shown for 42 seconds; three rounds at most); if they are still tied they share first place. Players tied below that share a place.",
      "The images are drawn anew for every game. There are three settings, a beach, a park and a street, each used once in a game.",
    ],
  } as RulesSheet,
  notSent: "Not sent: the connection is down. Try again",
  refused: {
    "not-looking": "No original image is being shown right now",
    "not-marking": "No image is out to be marked right now",
    "not-playing": "This round is not yours to mark in",
    "already-ready": "You have already said you are ready",
    "already-done": "You have finished marking this round",
    "no-marks-left": "You can only mark five spots",
    "off-picture": "That is not on the image",
    "no-such-mark": "There is no X to take away",
    "bad-action": "That cannot be done",
    "game-over": "This game is over",
    "not-seated": "You are watching, not playing",
    "no-game": "No game is being played",
    "not-host": "Only the host can start a new game",
    "too-few": "It takes two players or more",
    "too-many": "Too many players",
    "already-playing": "A game is already being played",
    "bots-not-allowed": "This server has no bots",
    "too-fast": "Too fast. Try again in a moment",
    "not-kept": "The server could not take that just now. Try again in a moment",
  } as Record<string, string>,
  refusedOther: "That cannot be done right now",
  ended: {
    played: "All rounds played",
    left: "Too few players left",
    abandoned: "Nobody left to go on",
  } as Record<SpotEnd, string>,
  heading: (round: number, rounds: number, tiebreak: number) => (tiebreak > 0 ? `Tiebreaker ${tiebreak}` : `Round ${round}/${rounds}`),
  points: (total: number) => `${total} pt`,
  gained: (total: number, round: number) => `${total} pt +${round}`,
  top: {
    look: "Original image",
    wait: (seconds: number) => `Altered image in ${seconds}`,
    marks: (made: number, of: number) => `X ${made}/${of}`,
  },
  hidden: {
    wait: "The original image is hidden",
    waitMore: (seconds: number) => `The altered image appears in ${seconds} s`,
    watching: "Watching the tiebreaker round",
  },
  tag: {
    original: "Original image",
    altered: "Altered image",
  },
  say: {
    full: (count: number) => `You can only mark ${count} spots`,
    out: "The altered image is out · mark the differences with an X",
    tied: "Tied for first · tiebreaker round",
    tiedWatch: "Tied for first: a tiebreaker round is played",
  },
  waitingBack: (seconds: number | null) => (seconds === null ? "Waiting for a player to come back" : `Waiting for a player to come back · ${seconds} s`),
  standing: {
    offline: "Connection lost. Reconnecting",
    over: "The game is over",
    paused: "The game is standing still",
    sending: "Sending",
    look: (clock: string) => timed("Memorize the original image · five spots will change", clock),
    looked: (clock: string) => timed("You are ready · waiting for the others", clock),
    lookOther: (clock: string) => timed("The players are memorizing the image", clock),
    wait: "The altered image is about to appear",
    mark: (left: number, clock: string) => timed(`Mark the differences with an X · ${left} left`, clock),
    markReady: (clock: string) => timed(byInput("Press Enter when you are done · press an X to take it away", "Press Done when you are done · tap an X to take it away"), clock),
    marked: (clock: string) => timed("Done · waiting for the others", clock),
    markOther: (clock: string) => timed("The players are marking the differences", clock),
    reveal: (clock: string) => timed("The boxes are the differences · the two images alternate", clock),
    revealOwn: (points: number, clock: string) => timed(`${points} pt this round · boxes mark the differences · the images alternate`, clock),
  },
  keys: {
    idle: "H: rules · M: mute · T: chat",
    look: "Enter: ready · H: rules",
    mark: "Arrows · Space marks or unmarks",
  },
  button: {
    ready: keyed("Enter", "Ready"),
    done: keyed("Enter", "Done"),
    again: keyed("Enter", "Again"),
    lobby: keyed("Esc", "to room"),
  },
  log: {
    round: (round: number, tiebreak: number): string => (tiebreak > 0 ? `Tiebreaker ${tiebreak} begins` : `Round ${round} begins`),
    ready: (who: string) => `${who}: ready`,
    done: (who: string) => `${who}: done`,
    scored: (who: string, points: number) => `${who}: ${points} pt`,
    tied: "Tie for first · tiebreaker",
  },
  result: {
    verdict: (seated: boolean, place: number | null): string => (!seated || place === null ? "Over" : englishOrdinal(place)),
    place: (place: number, who: string, total: number) => `${englishOrdinal(place)} ${who} ${total} pt`,
    how: (rounds: number, tiebreaks: number) => (tiebreaks > 0 ? `${rounds} rounds and ${tiebreaks} tiebreaker${tiebreaks === 1 ? "" : "s"}` : `Total over ${rounds} rounds`),
    hostNext: "Play again, or go back to the room",
    waitHost: "Waiting for the host · \"Again\" to ask",
    waitHostOut: "Waiting for the host to start a new game",
  },
  help: (n) => [
    { text: "Spot the Difference: rules", tone: "title" },
    { text: `The original image is shown for ${enTime(n.lookSeconds)}. Memorize it.` },
    { text: `${n.gapSeconds} s after it disappears, the altered image appears.` },
    { text: `It has ${n.differences} differences. You have ${enTime(n.markSeconds)} to mark them with an X.` },
    { text: "" },
    { text: `One point for each correct mark. You can only mark ${n.marks} spots.` },
    { text: "The center of the X must be on the difference.", tone: "dim" },
    { text: "A wrong mark costs nothing. Press an X to take it away.", tone: "dim" },
    { text: "Done is final. When all are ready, or done, the game moves on.", tone: "dim" },
    { text: "" },
    { text: `The highest total over ${n.rounds} rounds wins.` },
    { text: `Tied for first: tiebreaker rounds (${enTime(n.tiebreakLookSeconds)} to look, ${n.tiebreaks} at most).`, tone: "dim" },
    { text: "" },
    { text: "Most differences are a color. Images are new every game.", tone: "dim" },
    { text: byInput("H or Esc: close · M: mute · T: chat", "Tap anywhere to close"), tone: "title" },
  ],
};

/** The words of the page's language (`lang.ts`). */
export const WORDS = words({ ko, en });

/** The game's rules as the site's pages show them, in each language (`site-sheets.ts`). */
export const SHEETS = { ko: ko.sheet, en: en.sheet };
