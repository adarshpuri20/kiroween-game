// Wrap effect (characters-feel-world task 8.16, R4): a short glow on both portal ends and a scale-in at the entry
// when an actor wraps. Pure: no Three.js, no DOM, no clock. Renderer only: it reads positions and never touches the sim.
// Woody (or a monster) simply appears on the other side: the positions are snapped by `interpolatedXY`
// (jump over WRAP_JUMP_M) and `stepMotion`; this module only decides how bright the two discs are and how big
// the actor is for the first fraction of a second. Reduce_Motion: no events, idle glow, scale 1.

export type XY = { x: number; y: number };

/** A per-tick position jump above this is a wrap (or a reset), never a move. Same as SNAP_JUMP_M and MAX_STEP_M. */
export const WRAP_JUMP_M = 20;

/** Steady glow alpha of a portal end (task 8.15). */
export const PORTAL_GLOW_ALPHA = 0.18;
/** Clarity checklist limit for the glow alpha. portalGlow's level 1 (the full flash) maps to exactly this alpha. */
export const PORTAL_GLOW_MAX_ALPHA = 0.35;
/** portalGlow level of the steady glow: 0.18 / 0.35. */
export const PORTAL_IDLE_LEVEL = PORTAL_GLOW_ALPHA / PORTAL_GLOW_MAX_ALPHA;
/** Seconds for the flash to fall from level 1 to the idle level. */
export const GLOW_FALL_S = 0.35;
/** The entering actor grows from this scale to 1 over SCALE_IN_S seconds. */
export const SCALE_IN_FROM = 0.6;
export const SCALE_IN_S = 0.15;

/** Slots of the actors the effect follows: Woody, then four monsters. */
export const FX_SLOTS = 5;

/** Slots (indices into the arrays) whose position jumped over WRAP_JUMP_M between two ticks of the same epoch. */
export function detectWraps(prevXY: readonly XY[], curXY: readonly XY[], sameEpoch: boolean): number[] {
  const out: number[] = [];
  if (!sameEpoch) return out;
  const n = Math.min(prevXY.length, curXY.length);
  for (let i = 0; i < n; i++) {
    const a = prevXY[i]!;
    const b = curXY[i]!;
    if (Math.hypot(b.x - a.x, b.y - a.y) > WRAP_JUMP_M) out.push(i);
  }
  return out;
}

/** Movement vector for facing: zero across a wrap (the long jump says nothing about where the actor looks). */
export function headingDelta(before: XY, after: XY): XY {
  const d = { x: after.x - before.x, y: after.y - before.y };
  return Math.hypot(d.x, d.y) > WRAP_JUMP_M ? { x: 0, y: 0 } : d;
}

/**
 * Glow level of a portal end `ageSec` after a wrap: 1 at the event, falling linearly to PORTAL_IDLE_LEVEL over
 * GLOW_FALL_S. Before the event, after the fall and under Reduce_Motion it is PORTAL_IDLE_LEVEL.
 */
export function portalGlow(ageSec: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(ageSec) || ageSec < 0 || ageSec >= GLOW_FALL_S) return PORTAL_IDLE_LEVEL;
  return 1 - (1 - PORTAL_IDLE_LEVEL) * (ageSec / GLOW_FALL_S);
}

/** Disc alpha for a glow level: level x 0.35, so the idle level gives 0.18 and the flash peak gives 0.35, never more. */
export function glowAlpha(level: number): number {
  return Math.min(PORTAL_GLOW_MAX_ALPHA, Math.max(0, level * PORTAL_GLOW_MAX_ALPHA));
}

/** Actor scale `ageSec` after the wrap: SCALE_IN_FROM at the event, 1 after SCALE_IN_S. Always 1 under Reduce_Motion. */
export function wrapScaleIn(ageSec: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(ageSec) || ageSec < 0 || ageSec >= SCALE_IN_S) return 1;
  return SCALE_IN_FROM + (1 - SCALE_IN_FROM) * (ageSec / SCALE_IN_S);
}

/** Index of the end nearest to `p`, or -1 when there are none. Ties go to the lower index. */
export function nearestEnd(ends: readonly XY[], p: XY): number {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < ends.length; i++) {
    const d = Math.hypot(ends[i]!.x - p.x, ends[i]!.y - p.y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

export type WrapEvent = {
  /** Sim tick of the wrap, and its time in seconds (tick / tickRate). */
  tick: number;
  startT: number;
  /** Portal end indices the actor left and entered. */
  exit: number;
  entry: number;
};

export type PortalFx = {
  /** Portal ends in the Local_Plane, in the order of `data.portalEnds`. */
  ends: readonly XY[];
  /** Latest wrap of each actor slot, or null. */
  events: (WrapEvent | null)[];
};

export function createPortalFx(ends: readonly XY[], slots = FX_SLOTS): PortalFx {
  return { ends, events: Array.from({ length: slots }, () => null) };
}

/**
 * Records a wrap event for every slot in `wrapped` (from `detectWraps`). `tick` is the sim tick of the current state,
 * `rate` the tick rate. The same tick is never recorded twice, so redraws of one tick keep one event.
 * Under Reduce_Motion nothing is recorded and old events are dropped.
 */
export function recordWraps(
  fx: PortalFx, wrapped: readonly number[], prevXY: readonly XY[], curXY: readonly XY[],
  tick: number, rate: number, reduceMotion: boolean,
): void {
  if (reduceMotion) { fx.events.fill(null); return; }
  for (const slot of wrapped) {
    if (fx.events[slot]?.tick === tick) continue;
    const exit = nearestEnd(fx.ends, prevXY[slot]!);
    const entry = nearestEnd(fx.ends, curXY[slot]!);
    if (exit < 0 || entry < 0) continue;
    fx.events[slot] = { tick, startT: tick / rate, exit, entry };
  }
}

/** Glow level of portal end `end` at render time `tSec`: the strongest flash of any actor's wrap there. */
export function endGlowLevel(fx: PortalFx, end: number, tSec: number, reduceMotion: boolean): number {
  let level = PORTAL_IDLE_LEVEL;
  for (const e of fx.events) {
    if (e && (e.exit === end || e.entry === end)) level = Math.max(level, portalGlow(tSec - e.startT, reduceMotion));
  }
  return level;
}

/** Scale-in factor of the actor in `slot` at render time `tSec` (1 with no recent wrap). */
export function slotScale(fx: PortalFx, slot: number, tSec: number, reduceMotion: boolean): number {
  const e = fx.events[slot];
  return e ? wrapScaleIn(tSec - e.startT, reduceMotion) : 1;
}
