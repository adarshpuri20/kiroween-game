// Edge: keyboard listeners and the InputEvent queue the loop drains each frame.
import type { InputEvent } from "../sim/events";
import type { Screen } from "../sim/state";
import { mapKey } from "./key-map";

export type KeyLike = {
  code: string;
  repeat: boolean;
  target?: unknown;
  preventDefault(): void;
};

export type KeyTarget = {
  addEventListener(type: string, listener: (e: never) => void): void;
  removeEventListener(type: string, listener: (e: never) => void): void;
};

export type KeyboardOptions = {
  target: KeyTarget;
  getScreen: () => Screen;
  /** True while the Game (canvas or page, not a dialog) has keyboard focus. */
  hasFocus?: () => boolean;
};

export type Keyboard = {
  /** Returns queued events in arrival order and empties the queue. */
  drain(): InputEvent[];
  dispose(): void;
};

const GAME_KEYS: ReadonlySet<string> = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "Escape",
]);

function tagOf(target: unknown): string {
  const tag = (target as { tagName?: unknown } | null | undefined)?.tagName;
  return typeof tag === "string" ? tag.toUpperCase() : "";
}

/** Controls that need the key themselves (Space/Enter on buttons, arrows in lists). */
function controlNeedsKey(code: string, target: unknown): boolean {
  const tag = tagOf(target);
  if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return code !== "Escape";
  if (tag === "BUTTON" || tag === "A") return code === "Space";
  return false;
}

export function shouldPreventDefault(code: string, target: unknown): boolean {
  return GAME_KEYS.has(code) && !controlNeedsKey(code, target);
}

export function createKeyboard(opts: KeyboardOptions): Keyboard {
  const queue: InputEvent[] = [];
  const hasFocus = opts.hasFocus ?? (() => true);

  const onKeyDown = (e: KeyLike): void => {
    if (!hasFocus()) return;
    if (shouldPreventDefault(e.code, e.target)) e.preventDefault();
    const ev = mapKey(e.code, opts.getScreen(), e.repeat);
    if (ev !== null) queue.push(ev);
  };
  const onBlur = (): void => {
    queue.push({ type: "blur" });
  };

  opts.target.addEventListener("keydown", onKeyDown as (e: never) => void);
  opts.target.addEventListener("blur", onBlur as (e: never) => void);

  return {
    drain() {
      return queue.splice(0, queue.length);
    },
    dispose() {
      opts.target.removeEventListener("keydown", onKeyDown as (e: never) => void);
      opts.target.removeEventListener("blur", onBlur as (e: never) => void);
      queue.length = 0;
    },
  };
}
