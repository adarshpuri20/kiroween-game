// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { watchContext } from "../../../game/render3d/context-loss";

function setup() {
  const canvas = document.createElement("canvas");
  const onLost = vi.fn();
  const onRestored = vi.fn();
  const unsubscribe = watchContext(canvas, onLost, onRestored);
  return { canvas, onLost, onRestored, unsubscribe };
}

describe("watchContext", () => {
  it("calls preventDefault and the lost callback on webglcontextlost", () => {
    const { canvas, onLost, onRestored } = setup();
    const event = new Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(onRestored).not.toHaveBeenCalled();
  });

  it("calls the restored callback on webglcontextrestored", () => {
    const { canvas, onLost, onRestored } = setup();
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    expect(onRestored).toHaveBeenCalledTimes(1);
    expect(onLost).not.toHaveBeenCalled();
  });

  it("stops calling back after unsubscribe", () => {
    const { canvas, onLost, onRestored, unsubscribe } = setup();
    unsubscribe();
    const event = new Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(event);
    canvas.dispatchEvent(new Event("webglcontextrestored"));
    expect(event.defaultPrevented).toBe(false);
    expect(onLost).not.toHaveBeenCalled();
    expect(onRestored).not.toHaveBeenCalled();
  });
});
