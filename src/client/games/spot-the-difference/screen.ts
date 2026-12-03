/**
 * The screen of 달라진 그림 찾기: a round's original picture to memorize,
 * nothing for ten seconds, then the altered picture to mark with an X where
 * it differs, then where it did.
 *
 * Design: design/games/spot-the-difference.md. The room decides everything;
 * this screen shows what it sends and asks it to take a mark, to take one
 * away, and to hear that a player has looked enough or marked enough. The
 * room sends a picture as the things in it (`picture.ts`), only while it may
 * be seen, and this screen paints it as the room would: so neither the
 * altered picture nor where it differs is here before its time. Everything
 * can be done with the pointer; the keys are another way to the same.
 *
 * A mark is shown the moment it is made and sent to the room one after
 * another, each when the one before has been answered: a room that is slow
 * to answer does not hold the next mark back. What was right is said twice,
 * by colour and by the box a difference has.
 */
import { PALETTE, PICTURE_H, PICTURE_W, paint, type Scene } from "../../../shared/games/spot-the-difference/picture";
import { isOn, type Mark, type SpotEvent } from "../../../shared/games/spot-the-difference/rules";
import { hits, type Box, type Press, type Reach } from "../../../shared/frame";
import type { ServerMessage } from "../../../shared/protocol";
import type { VoiceMark } from "../../../shared/voice";
import { spotWaits } from "../../../shared/waits";
import { BAR_Y, H, PANEL_X, Pen, SCENE_W, VOICE_MARK_W, W, drawSpeech, drawVoiceMark, speechLines, speechSeconds } from "../../game/draw";
import { C } from "../../game/palette";
import { pixelFont } from "../../game/pixel-font";
import { AGAIN_REACH, LOBBY_REACH, RESULTS_PRESS_HOLD, watchPointer } from "../../game/pointer";
import { isMuted, setMuted, sfx, startAudio } from "../../game/sound";
import { HOVERS, TOUCH } from "../../touch";
import { WORDS as PAGE } from "../../words";
import { LOG_PITCH, PANEL_WIDTH, entryAt, isCrowded, panelLayout } from "../panel";
import { WORDS } from "./words";

/** What the room sends about a game of 달라진 그림 찾기. */
export type SpotMessage = Extract<ServerMessage, { type: "game"; game: "spot-the-difference" }>;

/** What the screen asks of whoever owns the connection. */
export interface SpotHandlers {
  /** The player marked a place, took a mark away, or said they have looked or marked enough. Returns whether it could be sent. */
  act(action: unknown): boolean;
  /** The host asked for the next game. */
  again(): boolean;
  /** Someone who is not the host would play one more; whether the room has that word of them now (`GameHandlers`). */
  wantAgain(): boolean;
  /** Whether the room's 탈락전 has put this browser's player out (`GameHandlers`). */
  out(): boolean;
  /** The game is over and the player wants the waiting room back. */
  lobby(): void;
  /** How the player in lobby slot `slot` stands in the room's voice chat. */
  voice(slot: number): VoiceMark;
  /** The rules sheet covers the whole screen, or has been put away. */
  covered(covered: boolean): void;
  /** The game has more players than the column lists one to a row, or no longer has. */
  crowded(crowded: boolean): void;
}

/** The game screen. */
export interface SpotScreen {
  update(message: SpotMessage): void;
  refused(reason: string): void;
  lost(): void;
  setHost(host: boolean): void;
  say(slot: number, text: string): void;
  press(code: string): void;
  /** What this player came out of the game with, once it is over (`GameScreen.verdict`). */
  verdict(): string | null;
  /** Whether the game waits on this player by the room's last word (`GameScreen.waits`, `src/shared/waits.ts`). */
  waits(): boolean;
  destroy(): void;
}

/** What is sent to the room. */
type Asked = { type: "ready" } | { type: "mark"; x: number; y: number } | { type: "unmark"; mark: number } | { type: "done" };

/** One step of the screen's clock, in seconds. */
const STEP = 1 / 60;
/** The picture, under the page's own buttons, which lie over the top left of the scene. */
const PIC_X = 8;
const PIC_Y = 36;
const PIC_RECT: Box = [PIC_X, PIC_Y, PICTURE_W, PICTURE_H];
/** The line over the picture, right of the page's buttons. */
const TOP_Y = 16;
/** How far the keys move the place they are at, in pixels of the picture: less than the smallest thing is wide. */
const KEY_STEP = 4;
/** How near a mark a press has to be to take it away, in pixels of the picture: under a mouse, and under a finger. */
const GRAB = TOUCH ? 7 : 4;
/** How long each of the two pictures is on show in turn once a round is scored, in seconds. */
const TURN_SECONDS = 1.6;
/** The widest a name is drawn in the list of players and in a line of the log, in pixels. */
const NAME_WIDTH = 86;
const LOG_NAME = 80;
/** With this many seconds or fewer left, the clock turns red, and a player the game is waiting on hears each of them ticked. */
const HURRY_FROM = 10;
/** Seconds the results are on show before Enter starts another game: the host may have been pressing Enter to say they are done. */
const RESULTS_HOLD = 1.5;
/** How wide the lines of the results may be, beside the verdict and before the buttons. */
const RESULT_WIDTH = 280;
/** The colour of a difference that was found, and of the mark that found it. */
const RIGHT = "#2fae78";

/** The buttons of the bar. */
const MAIN_RECT: Box = [364, 238, 112, 28];
const AGAIN_RECT: Box = [386, 225, 90, 15];
const LOBBY_RECT: Box = [386, 250, 90, 15];

const inRect = (p: { x: number; y: number }, r: Box): boolean => p.x >= r[0] && p.x < r[0] + r[2] && p.y >= r[1] && p.y < r[1] + r[3];

/** A clock that has `ms` left, as minutes and seconds. */
function clockOf(ms: number): string {
  const all = Math.ceil(ms / 1000);
  return `${Math.floor(all / 60)}:${`${all % 60}`.padStart(2, "0")}`;
}

/** The colours of a picture, as the four bytes of a pixel each. */
const INK_BYTES: readonly (readonly [number, number, number])[] = PALETTE.map((colour) =>
  colour.startsWith("#") && colour.length === 7 ? [parseInt(colour.slice(1, 3), 16), parseInt(colour.slice(3, 5), 16), parseInt(colour.slice(5, 7), 16)] : [0, 0, 0],
);

/** Makes `canvas` the game screen. Nothing is drawn until the first {@link SpotScreen.update}. */
export function createSpotScreen(canvas: HTMLCanvasElement, handlers: SpotHandlers): SpotScreen {
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("no 2D drawing in this browser");
  const ctx: CanvasRenderingContext2D = context;
  const pen = new Pen(ctx);

  /** The pictures painted so far, by which picture of which round of which game each is: a picture is painted once. */
  const painted = new Map<string, HTMLCanvasElement>();

  let latest: SpotMessage | null = null;
  /** When the latest message arrived, by the browser's own clock in ms: the room's clocks are counted from here in real time. */
  let receivedAt = 0;
  /** Seconds since the screen was made; drives what moves on it. */
  let time = 0;
  /** How many of the game's events have been shown. */
  let seen = 0;
  /** The last second of the player's own time that was ticked aloud. */
  let ticked = -1;
  /** Something has been sent and the room has not answered yet. */
  let pending = false;
  /** What is still to be sent, in order, once the room has answered what was sent before. */
  let queue: Asked[] = [];
  /** This player's marks as the screen shows them: the room's, with what is sent or waiting to be sent done to them. */
  let marks: Mark[] = [];
  /** The player has said they are done (or have looked enough), and the room has not said so yet. */
  let said = false;
  /** The host has asked for the next game and the room has not answered yet. */
  let starting = false;
  /** The connection to the room is down; the next thing the room sends says it is back. */
  let offline = false;
  let host = false;
  let help = false;
  let note = "";
  let noteT = 0;
  /** Where on the picture the keys are. */
  let cursor: Mark = [Math.floor(PICTURE_W / 2), Math.floor(PICTURE_H / 2)];
  /** Whether the keys have moved over the picture in this round: the place they are at is marked from then. */
  let keyed = false;
  /** `time` when the game on show was first seen to be over. */
  let endedAt = 0;
  /** `time` when the round on show was first seen scored: the two pictures take turns from then. */
  let scoredAt = 0;
  /** By player: a chat line beside their name. */
  const speech = new Map<number, { lines: string[]; t: number }>();

  /** The keys pressed since the last step, in the order they were pressed. */
  const keys: string[] = [];
  const clicks: Press[] = [];
  const mouse = { x: -1, y: -1 };
  let stopped = false;

  // ---- What the latest message means ---------------------------------------------------------------
  const nickOf = (player: number): string => latest?.players.find((each) => each.id === player)?.nick ?? "";
  /** How long a clock that had `ms` to run when the message came has left, in ms. */
  function left(ms: number | null): number | null {
    if (ms === null || latest === null) return null;
    return latest.frozen ? ms : Math.max(0, ms - (performance.now() - receivedAt));
  }
  const me = (): number | null => latest?.view.you ?? null;
  /** Whether the round on show is one this player looks and marks in. */
  function playing(): boolean {
    const mine = me();
    return latest !== null && mine !== null && latest.view.playing.includes(mine);
  }
  /** Whether this player is looking at the original and has not said they have looked enough. */
  function looking(): boolean {
    if (latest === null || latest.frozen || !playing()) return false;
    return latest.view.phase === "look" && !latest.view.ready.includes(me() as number) && !said;
  }
  /** Whether this player is marking: the altered picture is out, the round is theirs, and they have not said they are done. */
  function marking(): boolean {
    if (latest === null || latest.frozen) return false;
    const view = latest.view;
    return view.phase === "mark" && view.mine !== null && !view.mine.done && !said;
  }

  function say(text: string): void {
    note = text;
    noteT = 2.5;
  }

  function deny(text: string): void {
    say(text);
    sfx.deny();
  }

  /** Shows one thing that happened: a sound, and a word in the bar. What this player did themselves was heard when they did it. */
  function show(event: SpotEvent): void {
    const mine = me();
    if (event.type === "round") {
      if (event.round > 1) sfx.swap();
    } else if (event.type === "ready" || event.type === "done") {
      if (event.player !== mine) sfx.chip();
    } else if (event.type === "scored") {
      sfx.pick();
    } else if (event.type === "tied") {
      say(mine !== null && event.players.includes(mine) ? WORDS.say.tied : WORDS.say.tiedWatch);
    } else if (event.type === "ended") {
      const own = latest?.view.places?.find((each) => each.player === mine);
      if (own !== undefined && own.place === 1) sfx.win();
      else sfx.turn();
    }
  }

  /** Asks the room for the next game, once: a press made again before the room answers is the same press. */
  function askAgain(): void {
    if (starting) return;
    starting = handlers.again();
    if (!starting) say(WORDS.notSent);
  }

  /** The marks as the room has them, and nothing waiting to be sent. */
  function settle(): void {
    queue = [];
    marks = (latest?.view.mine?.marks ?? []).map((each) => [each[0], each[1]] as Mark);
    said = false;
  }

  /** Sends what is next of what waits to be sent, where the room has answered what was sent before. */
  function pump(): void {
    if (pending || queue.length === 0) return;
    pending = handlers.act(queue[0]);
    if (pending) {
      queue.shift();
      return;
    }
    // the connection is down: what was not sent is not on the picture
    settle();
    say(WORDS.notSent);
  }

  function ask(action: Asked): void {
    queue.push(action);
    pump();
  }

  function update(message: SpotMessage): void {
    // the next game has begun: what was asked for is here
    if (message.view.phase !== "ended") starting = false;
    const fresh = latest === null || latest.startedAt !== message.startedAt;
    if (fresh) {
      // a game met part-way is shown as it stands; only what happens from here on is played out
      seen = message.view.events;
      speech.clear();
      painted.clear();
      if (latest !== null) sfx.turn();
    }
    if (message.view.phase === "ended" && (fresh || latest?.view.phase !== "ended")) endedAt = time;
    const moved = latest === null || latest.view.phase !== message.view.phase || latest.view.round !== message.view.round;
    if ((fresh || moved) && message.view.phase === "reveal") scoredAt = time;
    const waited = marking();
    // the room marks the game it sends in answer to what this page asked; a game that has gone on waits for nothing
    if (message.answer === true || fresh || moved) pending = false;
    latest = message;
    receivedAt = performance.now();
    offline = false;
    handlers.crowded(isCrowded(message.players.length));
    if (fresh || moved) {
      // another step: what was marked for the last is put away
      settle();
      cursor = [Math.floor(PICTURE_W / 2), Math.floor(PICTURE_H / 2)];
      keyed = false;
    } else if (!pending && queue.length === 0) {
      // everything asked has been answered: the room's word is the picture's
      settle();
    }
    pump();
    // the altered picture is out for this player
    if (!waited && marking() && !fresh && moved) {
      say(WORDS.say.out);
      sfx.turn();
    }
  }

  // ---- Input -----------------------------------------------------------------------------------------
  /** Marks the place (`x`, `y`) of the picture, or takes away the mark that is there. */
  function toggle(x: number, y: number, grab: number): void {
    if (latest === null) return;
    let near = -1;
    let nearest = grab + 1;
    marks.forEach((mark, at) => {
      const far = Math.max(Math.abs(mark[0] - x), Math.abs(mark[1] - y));
      if (far < nearest) [near, nearest] = [at, far];
    });
    if (near >= 0) {
      marks = marks.filter((_, at) => at !== near);
      ask({ type: "unmark", mark: near });
      sfx.back();
      return;
    }
    if (marks.length >= latest.rules.marks) return deny(WORDS.say.full(latest.rules.marks));
    marks = [...marks, [x, y]];
    ask({ type: "mark", x, y });
    sfx.move();
  }

  /** Says that this player has looked enough, or marked what they mean to. */
  function finish(): void {
    if (looking()) {
      said = true;
      ask({ type: "ready" });
      sfx.pick();
    } else if (marking()) {
      said = true;
      ask({ type: "done" });
      sfx.pick();
    }
  }

  function stepInput(): void {
    if (latest === null) return;
    const pressed = (...codes: string[]): boolean => codes.some((code) => keys.includes(code));
    const clicked = (rect: Box, finger?: Reach): boolean => clicks.some((p) => hits(p, rect, finger));
    if (pressed("KeyM")) setMuted(!isMuted());
    const was = help;
    if (pressed("KeyH")) help = !help;
    if (help && (pressed("Escape", "Enter") || clicks.length > 0)) help = false;
    // the page's own buttons lie over the frame: they give way while the sheet is up
    if (help !== was) handlers.covered(help);
    // (results that were under the sheet are up from now: their buttons wait as they do when a game ends in sight)
    if (was && !help && latest.view.phase === "ended") endedAt = time;
    if (help || was) return;

    const view = latest.view;
    if (view.phase === "ended") {
      // (the two buttons take no press in the first moment the results are up: `RESULTS_PRESS_HOLD`)
      const pressable = time - endedAt >= RESULTS_PRESS_HOLD;
      if (pressed("Escape") || (pressable && clicked(LOBBY_RECT, LOBBY_REACH))) {
        handlers.lobby();
      } else if ((pressed("Enter", "NumpadEnter", "KeyR") && time - endedAt >= RESULTS_HOLD) || (host && pressable && clicked(AGAIN_RECT, AGAIN_REACH))) {
        if (host) askAgain();
        // (someone who is not the host says with the same key that they would play one more: the tab beside the log shows it)
        else if (!handlers.wantAgain()) say(WORDS.refused["not-host"]);
      }
      return;
    }
    if (looking()) {
      if (pressed("Enter", "NumpadEnter") || clicked(MAIN_RECT)) finish();
      return;
    }
    if (!marking()) return;
    for (const code of keys) {
      if (code === "ArrowLeft") cursor = [Math.max(0, cursor[0] - KEY_STEP), cursor[1]];
      else if (code === "ArrowRight") cursor = [Math.min(PICTURE_W - 1, cursor[0] + KEY_STEP), cursor[1]];
      else if (code === "ArrowUp") cursor = [cursor[0], Math.max(0, cursor[1] - KEY_STEP)];
      else if (code === "ArrowDown") cursor = [cursor[0], Math.min(PICTURE_H - 1, cursor[1] + KEY_STEP)];
      else if (code === "Space") {
        keyed = true;
        toggle(cursor[0], cursor[1], KEY_STEP - 1);
      } else if (code === "Enter" || code === "NumpadEnter") finish();
      if (code.startsWith("Arrow")) keyed = true;
      if (!marking()) return;
    }
    for (const p of clicks) {
      if (!marking()) return;
      if (hits(p, MAIN_RECT)) finish();
      else if (inRect(p, PIC_RECT)) toggle(Math.min(PICTURE_W - 1, Math.floor(p.x - PIC_X)), Math.min(PICTURE_H - 1, Math.floor(p.y - PIC_Y)), GRAB);
    }
  }

  // ---- One step of the screen's clock ---------------------------------------------------------------
  function step(): void {
    const dt = STEP;
    time += dt;
    if (noteT > 0) noteT -= dt;
    for (const [player, line] of speech) {
      line.t -= dt;
      if (line.t <= 0) speech.delete(player);
    }
    if (latest !== null) {
      const view = latest.view;
      const fresh = Math.min(view.events - seen, view.history.length);
      seen = view.events;
      for (const event of fresh > 0 ? view.history.slice(-fresh) : []) show(event);
      // my own time is nearly up: a tick a second
      const mine = marking() ? left(latest.clock.turn) : null;
      const second = mine === null ? null : Math.ceil(mine / 1000);
      if (second === null || second > HURRY_FROM) ticked = -1;
      else if (second !== ticked) {
        ticked = second;
        if (second > 0) sfx.move();
      }
    }
    stepInput();
    keys.length = 0;
    clicks.length = 0;
  }

  // ---- Drawing ---------------------------------------------------------------------------------------
  function plate(words: string, y: number, colour: string): void {
    const width = Math.min(SCENE_W - 4, Math.max(120, pen.width(words) + 16));
    const x = Math.round(SCENE_W / 2 - width / 2);
    pen.px(x, y, width, 17, C.ink);
    pen.txt(pen.fit(words, width - 8), x + Math.round(width / 2), y + 2, colour, "center");
  }

  function button(rect: Box, label: string, lit: boolean, live: boolean): void {
    const [x, y, w, h] = rect;
    pen.px(x, y, w, h, lit ? C.amberD : C.steelDD);
    pen.px(x + 1, y + 1, w - 2, h - 2, lit ? "#3a2a12" : live && inRect(mouse, rect) ? C.btnH : C.btn);
    if (label !== "") pen.txt(pen.fit(label, w - 4), x + Math.round(w / 2), y + Math.round((h - 13) / 2), lit ? C.amber : live ? C.bone : C.dim, "center");
  }

  /** A line round the box at (`x`, `y`), `thick` wide, outside it. */
  function ring(x: number, y: number, w: number, h: number, thick: number, colour: string): void {
    pen.px(x - thick, y - thick, w + 2 * thick, thick, colour);
    pen.px(x - thick, y + h, w + 2 * thick, thick, colour);
    pen.px(x - thick, y, thick, h, colour);
    pen.px(x + w, y, thick, h, colour);
  }

  /** An X whose middle is the pixel (`x`, `y`) of the screen: dark under, `colour` over, so that it is seen on any ground. */
  function cross(x: number, y: number, colour: string): void {
    for (let i = -4; i <= 4; i++) {
      pen.px(x + i - 1, y + i, 3, 1, C.ink);
      pen.px(x + i - 1, y - i, 3, 1, C.ink);
    }
    pen.px(x - 4, y - 5, 1, 1, C.ink);
    pen.px(x + 4, y - 5, 1, 1, C.ink);
    pen.px(x - 4, y + 5, 1, 1, C.ink);
    pen.px(x + 4, y + 5, 1, 1, C.ink);
    for (let i = -4; i <= 4; i++) {
      pen.px(x + i, y + i, 1, 1, colour);
      pen.px(x + i, y - i, 1, 1, colour);
    }
  }

  /** A tick on a small plate whose top left is (`x`, `y`): a difference this player found. */
  function tick(x: number, y: number): void {
    pen.px(x, y, 9, 9, C.ink);
    pen.px(x + 1, y + 1, 7, 7, RIGHT);
    for (const [dx, dy] of [[2, 4], [3, 5], [4, 4], [5, 3], [6, 2]] as const) pen.px(x + dx, y + dy, 1, 2, C.ink);
  }

  /** `scene` painted, once: `which` says which picture of the round on show it is. */
  function pictureOf(scene: Scene, which: "original" | "altered"): HTMLCanvasElement | null {
    if (latest === null) return null;
    const key = `${latest.view.round}:${which}`;
    const had = painted.get(key);
    if (had !== undefined) return had;
    const sheet = document.createElement("canvas");
    sheet.width = PICTURE_W;
    sheet.height = PICTURE_H;
    const to = sheet.getContext("2d");
    if (to === null) return null;
    const inks = paint(scene);
    const image = to.createImageData(PICTURE_W, PICTURE_H);
    for (let at = 0; at < inks.length; at++) {
      const [r, g, b] = INK_BYTES[inks[at]] ?? [0, 0, 0];
      image.data[at * 4] = r;
      image.data[at * 4 + 1] = g;
      image.data[at * 4 + 2] = b;
      image.data[at * 4 + 3] = 255;
    }
    to.putImageData(image, 0, 0);
    // (a game has few rounds: the pictures of those before are let go)
    if (painted.size >= 4) painted.clear();
    painted.set(key, sheet);
    return sheet;
  }

  /** The picture's place with no picture in it, and what is said there. */
  function drawHidden(lines: readonly [string, string][]): void {
    pen.px(PIC_X, PIC_Y, PICTURE_W, PICTURE_H, C.wallD);
    // a covered picture: a few lines across it, as a cloth has folds
    for (let y = 12; y < PICTURE_H; y += 24) pen.px(PIC_X, PIC_Y + y, PICTURE_W, 1, C.wall);
    const top = PIC_Y + Math.round(PICTURE_H / 2) - lines.length * 8;
    lines.forEach(([words, colour], at) => pen.txt(pen.fit(words, PICTURE_W - 8), PIC_X + Math.round(PICTURE_W / 2), top + at * 16, colour, "center"));
  }

  function drawScene(): void {
    if (latest === null) return;
    const view = latest.view;
    const rules = latest.rules;
    const mine = me();
    pen.px(0, 0, SCENE_W, BAR_Y, C.night);
    ring(PIC_X, PIC_Y, PICTURE_W, PICTURE_H, 1, C.steelDD);
    const top = (words: string, colour: string): void => pen.txt(pen.fit(words, SCENE_W - 140), SCENE_W - 6, TOP_Y, colour, "right");
    const ms = left(latest.clock.turn);
    const seconds = ms === null ? 0 : Math.ceil(ms / 1000);
    const scored = view.spots !== null && view.original !== null && view.altered !== null;
    ctx.imageSmoothingEnabled = false;

    if (scored) {
      // the two pictures in turn, the differences boxed on both, and this player's marks right or wrong
      const first = Math.floor((time - scoredAt) / TURN_SECONDS) % 2 === 0;
      const scene = first ? (view.altered as Scene) : (view.original as Scene);
      const sheet = pictureOf(scene, first ? "altered" : "original");
      if (sheet !== null) ctx.drawImage(sheet, PIC_X, PIC_Y);
      const own = view.results?.find((each) => each.player === mine);
      (view.spots ?? []).forEach((spot) => {
        const found = own !== undefined && own.marks.some((mark) => isOn(mark, spot, rules.reach));
        const [x, y] = [PIC_X + spot[0], PIC_Y + spot[1]];
        ring(x, y, spot[2], spot[3], 2, C.ink);
        ring(x, y, spot[2], spot[3], 1, found ? RIGHT : C.amber);
        // one that was found has a tick at its corner too: the mark that found it is not drawn, it would lie over what changed
        if (found) tick(x + spot[2] - 2, y - 7);
      });
      own?.marks.forEach((mark, at) => {
        if (!own.hits[at]) cross(PIC_X + mark[0], PIC_Y + mark[1], C.crim);
      });
      // which of the two it is, over the picture and not on it: a difference may be in any corner
      top(first ? WORDS.tag.altered : WORDS.tag.original, first ? C.amber : C.bone);
    } else if (view.phase === "look" && view.original !== null) {
      const sheet = pictureOf(view.original, "original");
      if (sheet !== null) ctx.drawImage(sheet, PIC_X, PIC_Y);
      top(WORDS.top.look, C.bone);
    } else if (view.phase === "mark" && view.altered !== null) {
      const sheet = pictureOf(view.altered, "altered");
      if (sheet !== null) ctx.drawImage(sheet, PIC_X, PIC_Y);
      const live = marking();
      // where a press would mark, under a mouse; where the keys are, once they have moved
      if (live && HOVERS && !TOUCH && inRect(mouse, PIC_RECT) && marks.length < rules.marks) cross(Math.floor(mouse.x), Math.floor(mouse.y), C.boneD);
      for (const mark of marks) cross(PIC_X + mark[0], PIC_Y + mark[1], C.amber);
      if (live && keyed && Math.floor(time * 3) % 2 === 0) {
        const [x, y] = [PIC_X + cursor[0], PIC_Y + cursor[1]];
        for (const [dx, dy, w, h] of [[-8, 0, 5, 1], [4, 0, 5, 1], [0, -8, 1, 5], [0, 4, 1, 5]] as const) {
          pen.px(x + dx - 1, y + dy - 1, w + 2, h + 2, C.ink);
          pen.px(x + dx, y + dy, w, h, C.bone);
        }
      }
      if (view.mine !== null) top(WORDS.top.marks(marks.length, rules.marks), marks.length === rules.marks ? C.teal : C.amber);
    } else if (view.phase === "wait") {
      drawHidden([
        [WORDS.hidden.wait, C.boneD],
        [WORDS.hidden.waitMore(seconds), C.amber],
      ]);
      top(WORDS.top.wait(seconds), C.amber);
    } else {
      drawHidden([]);
    }
    // a further round is watched by those who are not level at the top
    if (!scored && view.you !== null && !playing() && view.tiebreak > 0 && view.phase !== "ended") plate(WORDS.hidden.watching, PIC_Y + PICTURE_H - 22, C.boneD);
    if (latest.frozen && view.phase !== "ended") {
      // the game's own clock stands still; this one runs, and ends the game at nought
      const stand = latest.clock.stand === null ? null : Math.max(0, latest.clock.stand - (performance.now() - receivedAt));
      plate(WORDS.waitingBack(stand === null ? null : Math.ceil(stand / 1000)), 96, C.boneD);
    }
  }

  /** The words for where the game stands, and their colour. */
  function standing(): [string, string] {
    if (latest === null) return ["", C.boneD];
    const view = latest.view;
    if (noteT > 0) return [note, C.amber];
    if (offline) return [WORDS.standing.offline, C.crim];
    if (view.phase === "ended") return [WORDS.standing.over, C.amber];
    if (latest.frozen) return [WORDS.standing.paused, C.boneD];
    const ms = left(latest.clock.turn);
    const clock = ms === null ? "" : clockOf(ms);
    if (view.phase === "look") {
      if (!playing()) return [WORDS.standing.lookOther(clock), C.bone];
      return looking() ? [WORDS.standing.look(clock), C.amber] : [WORDS.standing.looked(clock), C.bone];
    }
    if (view.phase === "wait") return [WORDS.standing.wait, C.bone];
    if (view.phase === "reveal") {
      const own = view.results?.find((each) => each.player === view.you);
      return own !== undefined ? [WORDS.standing.revealOwn(own.points, clock), C.teal] : [WORDS.standing.reveal(clock), C.bone];
    }
    if (view.mine === null) return [WORDS.standing.markOther(clock), C.bone];
    if (!marking()) return [WORDS.standing.marked(clock), C.bone];
    const more = latest.rules.marks - marks.length;
    return more > 0 ? [WORDS.standing.mark(more, clock), C.amber] : [WORDS.standing.markReady(clock), C.teal];
  }

  function drawPanel(): void {
    if (latest === null) return;
    const view = latest.view;
    const x = PANEL_X;
    const mine = me();
    pen.px(SCENE_W, 0, W - SCENE_W, BAR_Y, C.night);
    pen.px(SCENE_W, 0, 1, BAR_Y, C.steelDD);
    pen.txt(WORDS.heading(view.round, latest.rules.rounds, view.tiebreak), x, 3, C.bone);
    const turn = left(latest.clock.turn);
    if (turn !== null) pen.txt(clockOf(turn), W - 5, 3, (view.phase === "mark" || view.phase === "look") && Math.ceil(turn / 1000) <= HURRY_FROM ? C.crim : C.boneD, "right");
    // while the game is played the players stand by their points, the most first; at its end, by their places
    const totalOf = (player: number): number => view.totals.find((each) => each.player === player)?.total ?? 0;
    const order = view.places !== null ? view.places.map((each) => each.player) : [...view.players].sort((a, b) => totalOf(b) - totalOf(a) || a - b);
    const layout = panelLayout(order.length);
    if (!layout.crowded) pen.px(x, 16, PANEL_WIDTH, 1, C.steelDD);
    const acting = view.phase === "look" || view.phase === "mark";
    order.forEach((player, at) => {
      const { dx, y } = entryAt(layout, at);
      const ex = x + dx;
      let right = ex + layout.entryWidth - 1;
      const info = latest!.players.find((one) => one.id === player);
      const gone = info !== undefined && (info.left || !info.connected);
      const place = view.places?.find((each) => each.player === player)?.place;
      const result = view.phase === "reveal" && view.tiebreak === 0 ? view.results?.find((each) => each.player === player) : undefined;
      const done = view.ready.includes(player);
      // who the game waits for: whoever marks; while the original is shown, whoever has not said they have looked enough
      if (acting && view.playing.includes(player) && !done && !(info?.left ?? false)) pen.px(ex - 3, y + 2, 2, 9, view.phase === "mark" ? C.amber : C.steel);
      const points = result !== undefined && !layout.crowded ? WORDS.gained(totalOf(player), result.points) : WORDS.points(totalOf(player));
      const words = place !== undefined && !layout.crowded ? `${WORDS.result.verdict(true, place)} ${points}` : points;
      pen.txt(words, right, y, place === 1 ? C.brass : acting && done ? C.teal : C.boneD, "right");
      right -= pen.width(words) + 4;
      const voice = info === undefined || info.bot || info.left ? "out" : handlers.voice(player);
      const room = right - ex - (voice !== "out" ? VOICE_MARK_W + 2 : 0);
      const name = pen.fit(info?.nick ?? "", Math.min(NAME_WIDTH, room));
      pen.txt(name, ex, y, gone ? C.dim : mine === player ? C.amber : C.bone);
      if (voice !== "out") drawVoiceMark(pen, ex + pen.width(name) + 2, y, voice, time);
    });
    pen.px(x, 86, PANEL_WIDTH, 1, C.steelDD);
    // the log: the latest of what was done
    const lines: [string, string][] = [];
    const short = (player: number): string => pen.fit(nickOf(player), LOG_NAME);
    for (const event of view.history) {
      if (event.type === "round") lines.push([WORDS.log.round(event.round, event.tiebreak), C.amber]);
      else if (event.type === "ready") lines.push([WORDS.log.ready(short(event.player)), C.boneD]);
      else if (event.type === "done") lines.push([WORDS.log.done(short(event.player)), C.boneD]);
      else if (event.type === "scored") for (const each of event.points) lines.push([WORDS.log.scored(short(each.player), each.points), C.bone]);
      else if (event.type === "tied") lines.push([WORDS.log.tied, C.teal]);
      else lines.push([WORDS.ended[event.reason], C.amber]);
    }
    const from = Math.max(0, lines.length - layout.logRows);
    for (let i = from; i < lines.length; i++) pen.txt(pen.fit(lines[i][0], PANEL_WIDTH), x, layout.logTop + (i - from) * LOG_PITCH, lines[i][1]);
    // a chat line beside its speaker's name, over the edge of the scene
    for (const [player, line] of speech) {
      const at = order.indexOf(player);
      if (at >= 0) drawSpeech(pen, { label: { x: SCENE_W, y: entryAt(layout, at).y, align: "left" } }, line.lines);
    }
  }

  /** What this player came out of the game with, in the word the results lead with; `null` while it is being played, for someone who watched, and for a game cut short. */
  function verdict(): string | null {
    const mine = me();
    if (latest === null || latest.view.places === null || mine === null) return null;
    const own = latest.view.places.find((each) => each.player === mine);
    return own === undefined ? null : WORDS.result.verdict(true, own.place);
  }

  function drawResults(): void {
    if (latest === null) return;
    const view = latest.view;
    const mine = me();
    const places = view.places ?? [];
    const own = mine === null ? undefined : places.find((each) => each.player === mine);
    pen.txt(WORDS.result.verdict(own !== undefined, own?.place ?? null), 10, 234, own !== undefined && own.place === 1 ? C.teal : C.bone, "left", 24);
    const totalOf = (player: number): number => view.totals.find((each) => each.player === player)?.total ?? 0;
    const named = places.map((each) => WORDS.result.place(each.place, pen.fit(nickOf(each.player), 60), totalOf(each.player))).join(" · ");
    pen.txt(pen.fit(named, RESULT_WIDTH), 96, 226, C.bone);
    const how = view.ended === null ? "" : view.ended === "played" ? WORDS.result.how(latest.rules.rounds, view.tiebreak) : WORDS.ended[view.ended];
    pen.txt(pen.fit(how, RESULT_WIDTH), 96, 240, C.boneD);
    if (noteT > 0) pen.txt(pen.fit(note, RESULT_WIDTH), 96, 254, C.amber);
    else pen.txt(starting ? WORDS.standing.sending : host ? WORDS.result.hostNext : handlers.out() ? WORDS.result.waitHostOut : WORDS.result.waitHost, 96, 254, C.boneD);
    // (dim while they take no press yet: `RESULTS_PRESS_HOLD`)
    const pressable = time - endedAt >= RESULTS_PRESS_HOLD;
    if (host) button(AGAIN_RECT, WORDS.button.again, !starting && pressable, !starting && pressable);
    button(LOBBY_RECT, WORDS.button.lobby, false, pressable);
  }

  function drawBar(): void {
    if (latest === null) return;
    pen.px(0, BAR_Y, W, H - BAR_Y, C.bar);
    pen.px(0, BAR_Y, W, 1, C.steelDD);
    const view = latest.view;
    if (view.phase === "ended") {
      drawResults();
      return;
    }
    const [words, colour] = standing();
    pen.txt(pen.fit(words, W - 12), 6, 225, colour);
    // which keys open the rules and mute the sound; under a finger, where the menu that does is
    const idle = TOUCH ? PAGE.menu.hint : WORDS.keys.idle;
    if (view.you === null) {
      // someone watching is told what the game is, over the keys
      pen.txt(pen.fit(WORDS.sheet.brief.goal, W - 12), 6, 240, C.boneD);
      pen.txt(idle, 6, 254, C.dim);
      return;
    }
    if (looking()) {
      button(MAIN_RECT, WORDS.button.ready, false, true);
      pen.txt(pen.fit(TOUCH ? PAGE.menu.hint : WORDS.keys.look, MAIN_RECT[0] - 12), 6, 246, C.dim);
      return;
    }
    if (marking()) {
      button(MAIN_RECT, WORDS.button.done, marks.length === latest.rules.marks, true);
      pen.txt(pen.fit(TOUCH ? PAGE.menu.hint : WORDS.keys.mark, MAIN_RECT[0] - 12), 6, 246, C.dim);
      return;
    }
    pen.txt(pen.fit(idle, W - 12), 6, 246, C.dim);
  }

  function drawHelp(): void {
    if (latest === null) return;
    const lines = WORDS.help(latest.rules);
    pen.clear(C.night);
    pen.px(8, 8, W - 16, H - 16, C.steelDD);
    pen.px(9, 9, W - 18, H - 18, C.bar);
    lines.forEach((line, i) => {
      if (line.text !== "") pen.txt(line.text, 22, 20 + i * 15, line.tone === "title" ? C.amber : line.tone === "dim" ? C.boneD : C.bone);
    });
  }

  function draw(): void {
    pen.clear(C.night);
    if (latest === null) return;
    if (help) {
      drawHelp();
      return;
    }
    drawScene();
    drawPanel();
    drawBar();
  }

  // ---- The screen, the loop and the listeners ---------------------------------------------------------
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (canvas.hidden) return;
    // a key typed into a text box (the chat) is not for the game, and neither is one pressed on a button
    // the player has gone to with the keyboard: that key is the button's
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLButtonElement) return;
    startAudio();
    if (!event.repeat || event.code.startsWith("Arrow")) keys.push(event.code);
    if (event.code === "Space" || event.code.startsWith("Arrow")) event.preventDefault();
  };
  const unwatch = watchPointer(canvas, W, H, {
    move(p): void {
      mouse.x = p.x;
      mouse.y = p.y;
    },
    down(p): void {
      startAudio();
      mouse.x = p.x;
      mouse.y = p.y;
      clicks.push(p);
    },
    // a pointer that has left the screen, or a finger that has lifted, is over none of its buttons
    gone(): void {
      mouse.x = -1;
      mouse.y = -1;
    },
  });
  addEventListener("keydown", onKeyDown);

  let last = performance.now() / 1000;
  let owed = 0;
  function loop(): void {
    if (stopped) return;
    const now = performance.now() / 1000;
    // a stalled tab never fast-forwards the screen
    owed += Math.min(now - last, 0.25);
    last = now;
    let stepped = false;
    while (owed >= STEP) {
      step();
      owed -= STEP;
      stepped = true;
    }
    // nothing on the screen moves between two steps: a display faster than the screen's clock is not drawn the same picture twice
    if (stepped) draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  // the pixel font comes with the page: draw again once it is in
  void pixelFont();

  return {
    update,
    verdict,
    // a game that stands still waits on no one
    waits: (): boolean => latest !== null && !latest.frozen && spotWaits(latest.view),
    refused(reason: string): void {
      starting = false;
      pending = false;
      // what the room did not take is not on the picture
      settle();
      say(WORDS.refused[reason] ?? WORDS.refusedOther);
      sfx.deny();
    },
    lost(): void {
      starting = false;
      // whether what was sent reached the room is not known: the game the room sends on coming back will say
      pending = false;
      queue = [];
      offline = true;
    },
    setHost(value: boolean): void {
      host = value;
    },
    say(slot: number, text: string): void {
      if (latest === null) return;
      // someone watching has no place to speak from: their line is in the chat alone
      const player = latest.players.find((each) => each.id === slot && !each.bot && !each.left);
      if (player === undefined) return;
      speech.set(slot, { lines: speechLines(pen, text), t: speechSeconds(text) });
    },
    press(code: string): void {
      keys.push(code);
    },
    destroy(): void {
      stopped = true;
      removeEventListener("keydown", onKeyDown);
      unwatch();
    },
  };
}
