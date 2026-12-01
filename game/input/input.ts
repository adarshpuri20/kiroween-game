// Edge: every player input source behind one queue: the keyboard always, swipes when a touch target is given.
import type { InputEvent } from "../sim/events";
import type { Screen } from "../sim/state";
import { createKeyboard, type KeyTarget } from "./keyboard";
import { createTouch, type PointerTarget } from "./touch";

export type PlayerInput = {
  /** Keyboard events, then swipe events, each in arrival order; empties both queues. */
  drain(): InputEvent[];
  dispose(): void;
};

export function createPlayerInput(opts: {
  keyTarget: KeyTarget;
  touchTarget?: PointerTarget | undefined;
  getScreen: () => Screen;
}): PlayerInput {
  const keyboard = createKeyboard({ target: opts.keyTarget, getScreen: opts.getScreen });
  const touch = opts.touchTarget ? createTouch({ target: opts.touchTarget, getScreen: opts.getScreen }) : null;
  return {
    drain: () => (touch ? keyboard.drain().concat(touch.drain()) : keyboard.drain()),
    dispose: () => { keyboard.dispose(); touch?.dispose(); },
  };
}
