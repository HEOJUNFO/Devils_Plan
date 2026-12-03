import { describe, expect, it } from "vitest";
import { GAME_IDS, isGameId } from "../../../src/shared/games";
import meetConfig from "../../../src/shared/meet-config.json";
import { isValidRoomCode } from "../../../src/shared/lobby";
import { dayNamed, holdsMeet, meetCode, meetDoor, meetNear, type MeetConfig, type MeetRoom } from "../../../src/shared/meet";
import roomConfig from "../../../src/shared/room-config.json";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Nine in the evening in Korea, for an hour, a game for each day of the week from Monday. */
const CONFIG: MeetConfig = {
  on: true,
  utcOffsetMinutes: 540,
  times: [{ hour: 21, minute: 0 }],
  lengthMinutes: 60,
  games: ["under-thirteen", "count-rectangles", "memory-poker", "count-cubes", "lay-the-grass", "mystery-stock-market", "russian-roulette"],
};

/** Monday 16 November 2026, 21:00 in Korea. */
const MONDAY_NINE = Date.UTC(2026, 10, 16, 12, 0);

describe("meetNear", () => {
  it("is today's, earlier in the day", () => {
    const meet = meetNear(MONDAY_NINE - 5 * HOUR, CONFIG);

    expect(meet).toEqual({ start: MONDAY_NINE, end: MONDAY_NINE + HOUR, game: "under-thirteen", on: false });
  });

  it("is on from its minute to the end of its length", () => {
    expect(meetNear(MONDAY_NINE, CONFIG)?.on).toBe(true);
    expect(meetNear(MONDAY_NINE + HOUR - 1, CONFIG)).toMatchObject({ start: MONDAY_NINE, on: true });
  });

  it("is tomorrow's once today's is over, with tomorrow's game", () => {
    const meet = meetNear(MONDAY_NINE + HOUR, CONFIG);

    expect(meet).toEqual({ start: MONDAY_NINE + 24 * HOUR, end: MONDAY_NINE + 25 * HOUR, game: "count-rectangles", on: false });
  });

  it("goes by the day where the meeting is held, not by the day in UTC", () => {
    // Tuesday 01:00 in Korea is still Monday in UTC: the meeting ahead is Tuesday's
    const meet = meetNear(Date.UTC(2026, 10, 16, 16, 0), CONFIG);

    expect(meet).toMatchObject({ start: MONDAY_NINE + 24 * HOUR, game: "count-rectangles" });
  });

  it("gives Sunday the last game and Monday the first again", () => {
    expect(meetNear(MONDAY_NINE + 6 * 24 * HOUR - HOUR, CONFIG)?.game).toBe("russian-roulette");
    expect(meetNear(MONDAY_NINE + 7 * 24 * HOUR - HOUR, CONFIG)?.game).toBe("under-thirteen");
  });

  it("goes round a list that is longer than a week a day at a time, every game in its turn", () => {
    // eleven games: the game of a day comes round again eleven days later, whatever day of the week that is
    const eleven: MeetConfig = { ...CONFIG, games: GAME_IDS.slice(0, 11) };
    const games = Array.from({ length: 22 }, (_, day) => meetNear(MONDAY_NINE + day * 24 * HOUR - HOUR, eleven)?.game);

    expect(new Set(games.slice(0, 11)).size).toBe(11);
    expect(games.slice(11)).toEqual(games.slice(0, 11));
    for (let day = 1; day < 11; day++) expect(GAME_IDS.indexOf(games[day]!)).toBe((GAME_IDS.indexOf(games[0]!) + day) % 11);
  });

  it("is nothing when meetings are off, and when there is no game for them", () => {
    expect(meetNear(MONDAY_NINE, { ...CONFIG, on: false })).toBeNull();
    expect(meetNear(MONDAY_NINE, { ...CONFIG, games: [] })).toBeNull();
  });
});

describe("meetNear, on a day of several meetings", () => {
  /** Half past noon and nine in the evening, written the later first. */
  const TWICE: MeetConfig = { ...CONFIG, times: [{ hour: 21, minute: 0 }, { hour: 12, minute: 30 }] };
  const MONDAY_NOON = MONDAY_NINE - 8.5 * HOUR;

  it("is the earliest that is not over, whatever order they are written in", () => {
    expect(meetNear(MONDAY_NOON - HOUR, TWICE)).toMatchObject({ start: MONDAY_NOON, on: false });
    expect(meetNear(MONDAY_NOON + HOUR, TWICE)).toMatchObject({ start: MONDAY_NINE, on: false });
  });

  it("gives the day's second meeting the next day's game", () => {
    expect(meetNear(MONDAY_NOON, TWICE)?.game).toBe("under-thirteen");
    expect(meetNear(MONDAY_NINE, TWICE)?.game).toBe("count-rectangles");
  });

  it("is still on past midnight where the last one runs over it", () => {
    const late: MeetConfig = { ...CONFIG, times: [{ hour: 23, minute: 30 }] };
    const start = MONDAY_NINE + 2.5 * HOUR;

    // Tuesday 00:15 in Korea: Monday's meeting, with Monday's game
    expect(meetNear(start + 45 * MINUTE, late)).toEqual({ start, end: start + HOUR, game: "under-thirteen", on: true });
  });

  it("is nothing when no time is set", () => {
    expect(meetNear(MONDAY_NINE, { ...CONFIG, times: [] })).toBeNull();
  });
});

describe("meetNear, on days with times of their own", () => {
  /** Monday has a meeting every hour from nine to eleven in the morning, half an hour each. */
  const OPENING: MeetConfig = {
    ...CONFIG,
    spans: [{ from: "2026-11-16", to: "2026-11-16", lengthMinutes: 30, times: [{ hour: 9, minute: 0 }, { hour: 10, minute: 0 }, { hour: 11, minute: 0 }] }],
  };
  const MONDAY_MORNING = MONDAY_NINE - 12 * HOUR;

  it("goes by those times and their length on those days", () => {
    expect(meetNear(MONDAY_MORNING + 10 * MINUTE, OPENING)).toEqual({ start: MONDAY_MORNING, end: MONDAY_MORNING + 30 * MINUTE, game: "under-thirteen", on: true });
    expect(meetNear(MONDAY_MORNING + 30 * MINUTE, OPENING)).toMatchObject({ start: MONDAY_MORNING + HOUR, game: "count-rectangles", on: false });
  });

  it("holds no everyday meeting on those days", () => {
    // Monday noon: the morning's three are over and the evening one is not held, so the next is Tuesday's
    expect(meetNear(MONDAY_MORNING + 3 * HOUR, OPENING)).toMatchObject({ start: MONDAY_NINE + 24 * HOUR, game: "count-rectangles" });
  });

  it("goes by the everyday times before and after them", () => {
    expect(meetNear(MONDAY_NINE - 24 * HOUR - HOUR, OPENING)).toMatchObject({ start: MONDAY_NINE - 24 * HOUR, game: "russian-roulette" });
    expect(meetNear(MONDAY_NINE + 23 * HOUR, OPENING)?.start).toBe(MONDAY_NINE + 24 * HOUR);
  });

  it("passes over a span whose days cannot be read", () => {
    const unread: MeetConfig = { ...CONFIG, spans: [{ from: "16 Nov", to: "2026-11-16", lengthMinutes: 30, times: [{ hour: 9, minute: 0 }] }] };

    expect(meetNear(MONDAY_NINE - 5 * HOUR, unread)?.start).toBe(MONDAY_NINE);
  });
});

describe("dayNamed", () => {
  it("counts a day from the epoch", () => {
    expect(dayNamed("1970-01-02")).toBe(1);
    expect(dayNamed("2026-11-16")).toBe(Date.UTC(2026, 10, 16) / (24 * HOUR));
  });

  it("is nothing for what is not a day", () => {
    expect(dayNamed("2026-02-31")).toBeNull();
    expect(dayNamed("2026-1-5")).toBeNull();
    expect(dayNamed("")).toBeNull();
  });
});

describe("the meetings as they are set", () => {
  const timeIsOne = (time: { hour: number; minute: number }): boolean =>
    Number.isInteger(time.hour) && time.hour >= 0 && time.hour < 24 && Number.isInteger(time.minute) && time.minute >= 0 && time.minute < 60;

  it("go round every game there is, each once", () => {
    expect(meetConfig.games.every(isGameId)).toBe(true);
    expect([...meetConfig.games].sort()).toEqual([...GAME_IDS].sort());
  });

  it("kept the game of every meeting through 8 December when the later games joined them, and gave those the days after it", () => {
    // Set on 2026-11-25, a Wednesday, again on the 26th and again on the 27th. Through Tuesday 8 December each
    // day's meeting is for the game it was for before; the games added on the 27th follow, and then the list goes round.
    // 대칭 퍼즐, added on 3 December, has the day after them (the 14th), and every day up to it keeps its game.
    // 달라진 그림 찾기, added later that day, has the day after that (the 15th).
    const game = (month: number, date: number): string | undefined => meetNear(Date.UTC(2026, month - 1, date, 12, 0), meetConfig)?.game;

    expect([24, 25, 26, 27].map((date) => game(11, date))).toEqual(["count-rectangles", "memory-poker", "count-cubes", "lay-the-grass"]);
    expect([28, 29, 30].map((date) => game(11, date))).toEqual(["piggy-bank", "gem-black-market", "auction-bingo"]);
    expect([1, 2, 3, 4].map((date) => game(12, date))).toEqual(["wall-go-2", "gradation", "equation-traffic-light", "hit-stay"]);
    expect([5, 6, 7, 8].map((date) => game(12, date))).toEqual(["flags-around-the-world", "hidden-word", "tower-of-equations", "point-gomoku"]);
    expect([9, 10, 11, 12].map((date) => game(12, date))).toEqual(["color-link", "card-janggi", "divine-test", "loop-fence"]);
    expect([13, 14, 15, 16, 17, 18, 19, 20].map((date) => game(12, date))).toEqual(["secret-code", "symmetrical-puzzle", "spot-the-difference", "mystery-stock-market", "russian-roulette", "under-thirteen", "count-rectangles", "memory-poker"]);
  });

  it("are held at a time of day, every day", () => {
    expect(meetConfig.times.length).toBeGreaterThan(0);
    expect(meetConfig.times.every(timeIsOne)).toBe(true);
    expect(meetConfig.lengthMinutes).toBeGreaterThan(0);
  });

  it("have days of their own that are days, in order, with times and a length", () => {
    for (const span of meetConfig.spans) {
      const [from, to] = [dayNamed(span.from), dayNamed(span.to)];
      expect(from).not.toBeNull();
      expect(to).not.toBeNull();
      expect(to as number).toBeGreaterThanOrEqual(from as number);
      expect(span.times.length).toBeGreaterThan(0);
      expect(span.times.every(timeIsOne)).toBe(true);
      expect(span.lengthMinutes).toBeGreaterThan(0);
    }
  });

  it("put no meeting on top of the one before it", () => {
    for (const each of [{ times: meetConfig.times, lengthMinutes: meetConfig.lengthMinutes }, ...meetConfig.spans]) {
      const starts = each.times.map((time) => time.hour * 60 + time.minute).sort((a, b) => a - b);
      for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(each.lengthMinutes);
    }
  });
});

describe("the room a meeting is held in", () => {
  const rooms = roomConfig;
  const meeting = { start: Date.UTC(2026, 10, 16, 0, 0), game: "under-thirteen" as const };
  /** A room of the meeting's game as the list has it, waiting with one player unless said otherwise. */
  const listed = (code: string, over: Partial<MeetRoom> = {}): MeetRoom => ({ code, game: "under-thirteen", playing: false, players: 1, maxPlayers: 16, ...over });

  it("has one code for everyone who comes to that meeting, and it is a room's code", () => {
    const code = meetCode(meeting, rooms);

    expect(meetCode({ ...meeting }, rooms)).toBe(code);
    expect(isValidRoomCode(code, rooms)).toBe(true);
  });

  it("has another code for the next meeting, and for a meeting of another game at the same hour", () => {
    const codes = new Set<string>();
    for (let hour = 0; hour < 24; hour++) {
      for (const game of GAME_IDS) codes.add(meetCode({ start: meeting.start + hour * 3_600_000, game }, rooms));
    }

    expect(codes.size).toBe(24 * GAME_IDS.length);
  });

  it("is made under the meeting's code by whoever comes first, when no room of its game is on the list", () => {
    expect(meetDoor(meeting, [], rooms)).toEqual({ kind: "make", code: meetCode(meeting, rooms) });
    // rooms of other games are not the meeting's
    expect(meetDoor(meeting, [listed("AAAAA", { game: "count-cubes" })], rooms)).toEqual({ kind: "make", code: meetCode(meeting, rooms) });
  });

  it("is a room of its game that is waiting for players, the list's first, with the others to fall back on", () => {
    const door = meetDoor(meeting, [listed("AAAAA", { players: 3 }), listed("BBBBB", { playing: true }), listed("CCCCC"), listed("DDDDD", { players: 16 })], rooms);

    expect(door).toEqual({ kind: "join", codes: ["AAAAA", "CCCCC"] });
  });

  it("is another room, under a code of its own, when the meeting's room is on the list and playing or full", () => {
    const code = meetCode(meeting, rooms);

    expect(meetDoor(meeting, [listed(code, { playing: true })], rooms)).toEqual({ kind: "make-another" });
    expect(meetDoor(meeting, [listed(code, { players: 16 })], rooms)).toEqual({ kind: "make-another" });
    // seen under another game, where the list given is of every game (the list of one game does not have it:
    // the room itself then turns the meeting's newcomer away, `holdsMeet`)
    expect(meetDoor(meeting, [listed(code, { game: "count-cubes" })], rooms)).toEqual({ kind: "make-another" });
    // while any room of the game waits, that is where a newcomer goes
    expect(meetDoor(meeting, [listed(code, { playing: true }), listed("CCCCC")], rooms)).toEqual({ kind: "join", codes: ["CCCCC"] });
  });

  it("stays the meeting's while it is on the list and of the meeting's game, and no longer", () => {
    expect(holdsMeet({ game: "under-thirteen", listed: true }, "under-thirteen")).toBe(true);
    // its host took it off the list, to play with those who are in it
    expect(holdsMeet({ game: "under-thirteen", listed: false }, "under-thirteen")).toBe(false);
    // or changed its game
    expect(holdsMeet({ game: "count-cubes", listed: true }, "under-thirteen")).toBe(false);
    // a room made by a newer server for a game this one has not heard of
    expect(holdsMeet({ game: "no-such-game", listed: true }, "under-thirteen")).toBe(false);
  });
});
