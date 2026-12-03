/**
 * How the room makes the two pictures of a round of 달라진 그림 찾기: things
 * are stood on a ground where they belong (a boat on the sea, a bench on the
 * grass), no two touching, and then as many of them as the round has
 * differences are changed: a colour, something a thing has, which way it
 * faces, what it is, or whether it is there at all.
 *
 * The show's pictures are drawn by hand and are its own; these are made anew
 * for every round, so that nobody has seen one before
 * (design/games/spot-the-difference.md).
 *
 * Everything here is a pure function of what it is given.
 */
import { kindOf, type KindId } from "./kinds";
import { PICTURE_H, PICTURE_W, TINTS, boxOf, sizeOf, spriteOf, tintsApart, type Box, type Scene, type ThemeId, type Thing } from "./picture";

/** A way two pictures can differ in one thing. */
export type Change = "tint" | "part" | "flip" | "gone" | "new" | "kind";

/** Every way, in the order a table of them is read. */
export const CHANGES: readonly Change[] = ["tint", "part", "flip", "gone", "new", "kind"];

/** The numbers a pair of pictures is made by. */
export interface SceneRules {
  /** How many things differ. */
  differences: number;
  /** How many pixels a difference changes at least. */
  minChanged: number;
  /** How far apart two differences are at least, in pixels. */
  apart: number;
  /** How far apart two things stand at least, in pixels. */
  gap: number;
  /** How often each way of differing is taken, against the others. */
  changes: Record<Change, number>;
}

/** A strip of a ground and what stands on it. */
interface Zone {
  /** Between which columns a thing stands, and between which rows its foot is. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** How many of a picture's things stand here, against the other strips. */
  share: number;
  /** Which kinds, and how often each against the others. */
  kinds: Partial<Record<KindId, number>>;
}

const SKY = { sun: 1, cloud: 3, bird: 3 } as const;

const ZONES: Record<ThemeId, readonly Zone[]> = {
  beach: [
    { x0: 2, x1: 286, y0: 14, y1: 54, share: 4, kinds: { ...SKY, balloon: 1, kite: 2 } },
    { x0: 2, x1: 286, y0: 80, y1: 100, share: 4, kinds: { boat: 3, buoy: 2, fish: 2 } },
    {
      x0: 2,
      x1: 286,
      y0: 124,
      y1: 177,
      share: 12,
      kinds: { parasol: 3, towel: 2, bucket: 2, castle: 2, crab: 2, starfish: 2, cooler: 2, surfboard: 2, ball: 2, grownup: 3, walker: 2, kid: 3, dog: 1, palm: 1 },
    },
  ],
  park: [
    { x0: 2, x1: 286, y0: 14, y1: 50, share: 4, kinds: { ...SKY, balloon: 2, kite: 2 } },
    { x0: 2, x1: 286, y0: 86, y1: 102, share: 5, kinds: { tree: 4, pine: 3, lamp: 2, tent: 1 } },
    {
      x0: 2,
      x1: 286,
      y0: 116,
      y1: 177,
      share: 11,
      kinds: { bench: 2, bike: 2, flower: 3, mushroom: 2, ball: 1, grownup: 3, walker: 2, kid: 3, dog: 2, cat: 1, towel: 1, butterfly: 2 },
    },
  ],
  street: [
    { x0: 2, x1: 286, y0: 12, y1: 34, share: 3, kinds: { ...SKY, balloon: 1 } },
    { x0: 2, x1: 286, y0: 114, y1: 118, share: 5, kinds: { house: 4, shop: 3, tree: 1, lamp: 2 } },
    { x0: 2, x1: 286, y0: 124, y1: 129, share: 3, kinds: { mailbox: 2, crate: 2, pot: 3, cone: 1, hydrant: 2 } },
    { x0: 2, x1: 286, y0: 146, y1: 162, share: 3, kinds: { car: 3, bike: 2 } },
    { x0: 2, x1: 286, y0: 172, y1: 179, share: 5, kinds: { grownup: 3, walker: 2, kid: 2, dog: 2, cat: 1, cone: 1, hydrant: 1, pot: 1 } },
  ],
};

/** How many of one kind a picture has at most; three where nothing is said. */
const AT_MOST: Partial<Record<KindId, number>> = { sun: 1, tent: 1, palm: 2, shop: 2, house: 3 };
const MANY = 3;

/** Two pictures and where they differ. */
export interface Made {
  original: Scene;
  altered: Scene;
  /** The part of the picture each difference is in. */
  spots: Box[];
  /** How each differs, in the order of `spots`. Nothing of the game needs it: it is here for whoever looks at what was made. */
  ways: Change[];
}

const whole = (random: () => number, below: number): number => Math.min(below - 1, Math.floor(random() * below));

/** One of `weights` by chance, each as likely as its number is large; `null` where none has a number above 0. */
function drawn<Key extends string>(random: () => number, weights: readonly (readonly [Key, number])[]): Key | null {
  const sum = weights.reduce((all, [, weight]) => all + Math.max(0, weight), 0);
  if (!(sum > 0)) return null;
  let at = random() * sum;
  for (const [key, weight] of weights) {
    if (weight <= 0) continue;
    at -= weight;
    if (at < 0) return key;
  }
  return weights[weights.length - 1][0];
}

/** How far apart two parts of a picture are: 0 where they touch or overlap. */
export function between(a: Box, b: Box): number {
  const across = Math.max(a[0] - (b[0] + b[2]), b[0] - (a[0] + a[2]), 0);
  const down = Math.max(a[1] - (b[1] + b[3]), b[1] - (a[1] + a[3]), 0);
  return Math.max(across, down);
}

/** The smallest part of a picture that both `a` and `b` are in. */
function around(a: Box, b: Box): Box {
  const left = Math.min(a[0], b[0]);
  const top = Math.min(a[1], b[1]);
  return [left, top, Math.max(a[0] + a[2], b[0] + b[2]) - left, Math.max(a[1] + a[3], b[1] + b[3]) - top];
}

/** A thing of `kind` as chance has it, not yet anywhere: its colours all different where there are enough. */
function dressed(random: () => number, kind: KindId): Thing {
  const made = kindOf(kind);
  const tints: number[] = [];
  for (let slot = 0; slot < made.tints; slot++) {
    let tint = whole(random, TINTS.length);
    for (let tries = 0; tries < 8 && tints.includes(tint); tries++) tint = whole(random, TINTS.length);
    tints.push(tint);
  }
  const parts = whole(random, 1 << (made.parts?.length ?? 0));
  return { kind, x: 0, y: 0, tints, parts, flip: made.flips === true && random() < 0.5 };
}

/** How many pixels of a thing are drawn. */
const drawnOf = (thing: Thing): number => spriteOf(thing).px.reduce((count, ink) => count + (ink !== 0 ? 1 : 0), 0);

/** How many pixels differ between two things of one kind in one place. */
function changedOf(before: Thing, after: Thing): number {
  const a = spriteOf(before).px;
  const b = spriteOf(after).px;
  let count = 0;
  for (let at = 0; at < a.length; at++) if (a[at] !== b[at]) count += 1;
  return count;
}

/**
 * Two pictures on the ground `theme` with about `count` things, differing in
 * as many of them as `rules` says. `random` gives numbers in [0, 1). `null`
 * where chance left too few things to change: the caller asks again.
 */
export function makeScene(random: () => number, theme: ThemeId, count: number, rules: SceneRules): Made | null {
  const zones = ZONES[theme];
  const shares = zones.reduce((sum, zone) => sum + zone.share, 0);
  const things: { thing: Thing; zone: number }[] = [];
  const free = (box: Box, but = -1): boolean =>
    box[0] >= 0 && box[1] >= 0 && box[0] + box[2] <= PICTURE_W && box[1] + box[3] <= PICTURE_H && things.every((each, at) => at === but || between(box, boxOf(each.thing)) >= rules.gap);
  const had = (kind: KindId): number => things.filter((each) => each.thing.kind === kind).length;

  zones.forEach((zone, at) => {
    const wanted = Math.max(1, Math.round((count * zone.share) / shares));
    let stood = 0;
    for (let tries = 0; stood < wanted && tries < wanted * 30; tries++) {
      const kinds = (Object.entries(zone.kinds) as [KindId, number][]).filter(([kind]) => had(kind) < (AT_MOST[kind] ?? MANY));
      const kind = drawn(random, kinds);
      if (kind === null) break;
      const thing = dressed(random, kind);
      const { w, h } = sizeOf(kind);
      if (zone.x1 - zone.x0 < w) continue;
      thing.x = zone.x0 + whole(random, zone.x1 - zone.x0 - w + 1);
      thing.y = zone.y0 + whole(random, zone.y1 - zone.y0 + 1) - h;
      if (!free(boxOf(thing))) continue;
      things.push({ thing, zone: at });
      stood += 1;
    }
  });

  // which things differ, and how
  const order = things.map((_, at) => at);
  for (let at = order.length - 1; at > 0; at--) {
    const other = whole(random, at + 1);
    [order[at], order[other]] = [order[other], order[at]];
  }
  const changed = new Map<number, { how: Change; after: Thing | null; spot: Box }>();
  const clear = (spot: Box): boolean => [...changed.values()].every((each) => between(each.spot, spot) >= rules.apart);
  /** `how` done to the thing at `at`, where it can be done to it and be seen; `null` otherwise. */
  const done = (at: number, how: Change): { how: Change; after: Thing | null; spot: Box } | null => {
    const before = things[at].thing;
    const made = kindOf(before.kind);
    const own = boxOf(before);
    if (!clear(own)) return null;
    if (how === "gone" || how === "new") return drawnOf(before) >= rules.minChanged ? { how, after: null, spot: own } : null;
    let after: Thing;
    if (how === "tint") {
      if (made.tints === 0) return null;
      const slot = whole(random, made.tints);
      const to = TINTS.map((_, tint) => tint).filter((tint) => tintsApart(before.tints[slot], tint) && !before.tints.includes(tint));
      if (to.length === 0) return null;
      after = { ...before, tints: before.tints.map((tint, each) => (each === slot ? to[whole(random, to.length)] : tint)) };
    } else if (how === "part") {
      if ((made.parts?.length ?? 0) === 0) return null;
      after = { ...before, tints: [...before.tints], parts: before.parts ^ (1 << whole(random, made.parts?.length ?? 1)) };
    } else if (how === "flip") {
      if (made.flips !== true) return null;
      after = { ...before, tints: [...before.tints], flip: !before.flip };
    } else {
      const others = (Object.entries(ZONES[theme][things[at].zone].kinds) as [KindId, number][]).filter(([kind]) => kind !== before.kind && had(kind) < (AT_MOST[kind] ?? MANY));
      const kind = drawn(random, others);
      if (kind === null) return null;
      after = dressed(random, kind);
      const size = sizeOf(kind);
      // on the same spot of ground: its foot where the other's was, its middle over the other's
      after.x = own[0] + Math.round((own[2] - size.w) / 2);
      after.y = own[1] + own[3] - size.h;
      const spot = around(own, boxOf(after));
      return free(boxOf(after), at) && clear(spot) ? { how, after, spot } : null;
    }
    return changedOf(before, after) >= rules.minChanged ? { how, after, spot: own } : null;
  };
  // a way to differ is drawn first, then the first thing it can be done to: so the ways come as often as the game's numbers say
  const ways = CHANGES.map((how) => [how, rules.changes[how]] as [Change, number]);
  while (changed.size < rules.differences) {
    const how = drawn(random, ways);
    if (how === null) break;
    let found = false;
    for (const at of order) {
      if (changed.has(at)) continue;
      const change = done(at, how);
      if (change === null) continue;
      changed.set(at, change);
      found = true;
      break;
    }
    // (nothing left that this can be done to: it is not drawn again)
    if (!found) (ways.find(([each]) => each === how) as [Change, number])[1] = 0;
  }
  if (changed.size < rules.differences) return null;

  // the ones whose foot is higher up are behind
  const drawnOrder = things.map((_, at) => at).sort((a, b) => boxOf(things[a].thing)[1] + boxOf(things[a].thing)[3] - (boxOf(things[b].thing)[1] + boxOf(things[b].thing)[3]) || a - b);
  const original: Thing[] = [];
  const altered: Thing[] = [];
  for (const at of drawnOrder) {
    const change = changed.get(at);
    const before = things[at].thing;
    if (change === undefined) {
      original.push(before);
      altered.push({ ...before, tints: [...before.tints] });
    } else if (change.how === "gone") original.push(before);
    else if (change.how === "new") altered.push(before);
    else {
      original.push(before);
      altered.push(change.after as Thing);
    }
  }
  const differences = [...changed.values()];
  return { original: { theme, things: original }, altered: { theme, things: altered }, spots: differences.map((each) => [...each.spot] as Box), ways: differences.map((each) => each.how) };
}
