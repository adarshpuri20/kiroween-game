// @vitest-environment happy-dom
// visual-gothic-tracking task 11.2: the Colour_Grade is a pass inside the WebGL canvas, so HTML and 2D-canvas
// HUD elements are never graded. Checked on the DOM structure of game/index.html.
// **Validates: Requirements 9.4**
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function loadStage(): HTMLElement {
  // Vitest runs from the repo root; happy-dom makes import.meta.url a non-file URL.
  const html = readFileSync(resolve(process.cwd(), "game/index.html"), "utf8");
  const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";
  document.body.innerHTML = body.replace(/<script[\s\S]*?<\/script>/g, "");
  const stage = document.querySelector(".stage");
  if (!(stage instanceof HTMLElement)) throw new Error("no .stage");
  return stage;
}

describe("HUD is not graded", () => {
  it("keeps the HUD canvas, panel, badge, attribution and live region outside any WebGL canvas", () => {
    const stage = loadStage();
    // main.ts mounts the WebGL canvas (#gl3d) as a sibling before #game.
    const gl = document.createElement("canvas");
    gl.id = "gl3d";
    stage.insertBefore(gl, document.getElementById("game"));
    expect(gl.children.length).toBe(0);
    for (const id of ["game", "bubble-layer", "panel", "agents-badge", "attribution", "live-region"]) {
      const el = document.getElementById(id);
      expect(el, id).not.toBeNull();
      expect(gl.contains(el), id).toBe(false);
      expect(el!.parentElement, id).toBe(stage);
    }
    expect(stage.firstElementChild).toBe(gl);
    expect(document.getElementById("game")).toBeInstanceOf(HTMLCanvasElement);
  });
});
