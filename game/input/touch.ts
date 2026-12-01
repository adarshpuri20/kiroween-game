// Edge: swipe input for touch screens. A swipe is turned into the same `dir` InputEvent an arrow key makes, so the
// game rules do not know which device moved Woody. The finger does not have to lift: after each turn the swipe starts
// again from where the finger is, so one long drag can steer round several corners.
import type { Dir, InputEvent } from "../sim/events";
import type { Screen } from "../sim/state";

/** CSS px the finger must travel along one axis before a swipe counts. */
export const SWIPE_MIN_PX = 24;

export type PointerLike = {
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
  preventDefault(): void;
};

export type PointerTarget = {
  addEventListener(type: string, listener: (e: never) => void, options?: { passive?: boolean }): void;
  removeEventListener(type: string, listener: (e: never) => void): void;
};

export type TouchOptions = {
  target: PointerTarget;
  getScreen: () => Screen;
};

export type TouchInput = {
  /** Returns queued events in arrival order and empties the queue. */
  drain(): InputEvent[];
  dispose(): void;
};

/**
 * The direction of a movement (dx right, dy down, CSS px), or null while it is shorter than `min` along its longer
 * axis. Screen up is `up`, like the arrow key. Pure.
 */
export function swipeDir(dx: number, dy: number, min: number = SWIPE_MIN_PX): Dir | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < min) return null;
  if (ax > ay) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/** Swipes steer only while a round is counting down or playing, the same Screens the arrow keys steer in. */
function steers(screen: Screen): boolean {
  return screen === "countdown" || screen === "playing";
}

export function createTouch(opts: TouchOptions): TouchInput {
  const queue: InputEvent[] = [];
  /** The one finger being followed: its id and where the current swipe started. */
  let active: { id: number; x: number; y: number; last: Dir | null } | null = null;

  const isTouch = (e: PointerLike): boolean => e.pointerType === "touch" || e.pointerType === "pen";

  const onDown = (e: PointerLike): void => {
    if (!isTouch(e) || active !== null) return;
    active = { id: e.pointerId, x: e.clientX, y: e.clientY, last: null };
  };
  const onMove = (e: PointerLike): void => {
    if (active === null || e.pointerId !== active.id) return;
    if (!steers(opts.getScreen())) return;
    e.preventDefault();
    const dir = swipeDir(e.clientX - active.x, e.clientY - active.y);
    if (dir === null) return;
    if (dir !== active.last) queue.push({ type: "dir", dir });
    active = { id: active.id, x: e.clientX, y: e.clientY, last: dir };
  };
  const onEnd = (e: PointerLike): void => {
    if (active !== null && e.pointerId === active.id) active = null;
  };

  const listeners: [string, (e: PointerLike) => void][] = [
    ["pointerdown", onDown],
    ["pointermove", onMove],
    ["pointerup", onEnd],
    ["pointercancel", onEnd],
  ];
  for (const [type, fn] of listeners) {
    opts.target.addEventListener(type, fn as (e: never) => void, { passive: false });
  }

  return {
    drain() {
      return queue.splice(0, queue.length);
    },
    dispose() {
      for (const [type, fn] of listeners) opts.target.removeEventListener(type, fn as (e: never) => void);
      queue.length = 0;
      active = null;
    },
  };
}
