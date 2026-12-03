// One name everywhere (play-feel Requirement 0): the game is "Woody's Haunted Run" on the game page, the start
// panel and the README.
// **Validates: Requirements 0.1, 0.2, 0.5**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const NAME = "Woody's Haunted Run";
const OLD = /maze[ -]chase/i;

describe("game name", () => {
  it("game/index.html: tab title and start heading", () => {
    const html = readFileSync("game/index.html", "utf8");
    expect(html).toContain(`<title>${NAME}</title>`);
    expect(html).toContain(`<h1 id="panel-title">${NAME}</h1>`);
    expect(html).not.toMatch(OLD);
  });

  it("shell model start title", () => {
    const src = readFileSync("game/ui/shell-model.ts", "utf8");
    expect(src).toContain(`const START_TITLE = "${NAME}";`);
    expect(src).not.toMatch(OLD);
  });

  it("README heading and text", () => {
    const readme = readFileSync("README.md", "utf8");
    expect(readme.split("\n")[0]).toBe(`# ${NAME} (Kiroween 2026)`);
    expect(readme).not.toMatch(OLD);
  });
});
