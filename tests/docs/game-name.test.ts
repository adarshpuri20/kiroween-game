// One name everywhere (play-feel-review Requirement 1): the game is "Woody's Haunted Run" in the
// living documents, `woodys-haunted-run` is the package and container name, and no living
// document still carries the old names.
// **Validates: Requirements 1.1, 1.2, 1.5**
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NAME = "Woody's Haunted Run";
const SLUG = "woodys-haunted-run";
// Old product and package names (play-feel-review Requirement 1.5). The genre word "maze-chase"
// on its own is not one of these and stays allowed.
const OLD_NAMES = ["Woody's maze-chase", "Woody's Maze Chase", "woodys-maze-chase"];
const OLD = /maze[ -]chase/i;

/**
 * The Living documents: the README, docs/KIRO.md, docs/demo-script.md, deploy/mcp-space/README.md,
 * every file in .kiro/steering/, and the requirements, design, tasks and bugfix files of every
 * spec. The play-feel-review spec itself is excluded: it defines this rename and quotes the old
 * names while doing so.
 */
function livingDocs(): { path: string; text: string }[] {
  const docs: { path: string; text: string }[] = [];
  const read = (path: string) => docs.push({ path, text: readFileSync(path, "utf8") });

  for (const root of [
    "README.md",
    "docs/KIRO.md",
    "docs/demo-script.md",
    "deploy/mcp-space/README.md",
  ]) {
    if (existsSync(root)) read(root);
  }
  for (const file of readdirSync(".kiro/steering")) {
    if (file.endsWith(".md")) read(join(".kiro/steering", file));
  }
  for (const spec of readdirSync(".kiro/specs")) {
    if (spec === "play-feel-review") continue;
    for (const file of ["requirements.md", "design.md", "tasks.md", "bugfix.md"]) {
      const path = join(".kiro/specs", spec, file);
      if (existsSync(path)) read(path);
    }
  }
  return docs;
}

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

  it(".devcontainer and package.json use the woodys-haunted-run slug", () => {
    const devcontainer = JSON.parse(readFileSync(".devcontainer/devcontainer.json", "utf8"));
    expect(devcontainer.name).toBe(SLUG);
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(pkg.name).toBe(SLUG);
  });

  it("no Living document contains an old name", () => {
    for (const { path, text } of livingDocs()) {
      for (const old of OLD_NAMES) {
        expect(text, `${path} still contains "${old}"`).not.toContain(old);
      }
    }
  });
});
