// Edge: every player input source behind one queue: the keyboard always, swipes when a touch target is given.
import type { InputEvent } from "../sim/events";
import type { Screen } from "../sim/state";
import { createKeyboard, type KeyTarget } from "./keyboard";
import { createTouch, type PointerTarget } from "./touch";

export type PlayerInput = {
  /** Keyboard events, then swipe events, each in arrival order; empties both queues. */
  drain(): InputEvent[];
  /** Queues an event from a non-key source (an on-screen button), delivered at the next drain. */
  push(event: InputEvent): void;
  dispose(): void;
};

export function createPlayerInput(opts: {
  keyTarget: KeyTarget;
  touchTarget?: PointerTarget | undefined;
  getScreen: () => Screen;
}): PlayerInput {
  const keyboard = createKeyboard({ target: opts.keyTarget, getScreen: opts.getScreen });
  const touch = opts.touchTarget ? createTouch({ target: opts.touchTarget, getScreen: opts.getScreen }) : null;
  const pushed: InputEvent[] = [];
  return {
    drain: () => {
      const keys = touch ? keyboard.drain().concat(touch.drain()) : keyboard.drain();
      return pushed.splice(0, pushed.length).concat(keys);
    },
    push: (event) => { pushed.push(event); },
    dispose: () => { keyboard.dispose(); touch?.dispose(); pushed.length = 0; },
  };
}
