import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const README = "README.md";
const KIRO = "docs/KIRO.md";
const PENDING = new Set<string>();

function relativeLinks(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const targets = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1] ?? "");
  return targets
    .filter((t) => !/^[a-z][a-z0-9+.-]*:/i.test(t) && !t.startsWith("#"))
    .map((t) => t.split("#")[0] ?? "")
    .filter((t) => t !== "");
}

describe("README", () => {
  const text = readFileSync(README, "utf8");

  it("has at most 80 lines", () => {
    expect(text.trimEnd().split("\n").length).toBeLessThanOrEqual(80);
  });

  it("resolves every relative link", () => {
    const missing = relativeLinks(README)
      .filter((t) => !PENDING.has(t))
      .filter((t) => !existsSync(resolve(dirname(README), t)));
    expect(missing).toEqual([]);
  });

  it("links the screenshot and the Kiro write-up", () => {
    const links = relativeLinks(README);
    expect(links).toContain("docs/images/landscape-play.png");
    expect(links).toContain("docs/KIRO.md");
  });

  it("names both team members, the MIT line and the OSM credit", () => {
    expect(text).toContain("Adarsh Puri");
    expect(text).toContain("Yanmiao Du");
    expect(text).toContain("MIT, © 2026 Adarsh Puri and Yanmiao Du");
    expect(text).toContain("© OpenStreetMap contributors");
  });

  it("states the Frankenstein category and the live URL", () => {
    expect(text).toContain("Category: Frankenstein");
    expect(text).toContain("https://adarshpuri20.github.io/kiroween-game/");
  });

  it("tells the five stitched parts", () => {
    for (const part of ["OpenStreetMap", "MCP server", "60 Hz", "Three.js", "WebAudio", "Kiro is wired to the same MCP server"]) {
      expect(text).toContain(part);
    }
  });

  it("leads with the monster agents, not the street maze", () => {
    const pitch = text.split("\n")[2] ?? "";
    expect(pitch.indexOf("MCP server")).toBeGreaterThan(-1);
    expect(pitch.indexOf("monster")).toBeLessThan(pitch.indexOf("streets"));
  });
});

describe("docs/KIRO.md", () => {
  const text = readFileSync(KIRO, "utf8");
  const links = relativeLinks(KIRO).map((t) => t.replace(/\/$/, ""));
  const linked = (target: string): boolean => links.includes(target);
  const names = (dir: string, onlyDirs: boolean): string[] =>
    readdirSync(dir, { withFileTypes: true })
      .filter((e) => (onlyDirs ? e.isDirectory() : e.isFile()))
      .map((e) => e.name);

  it("resolves every relative link", () => {
    const missing = relativeLinks(KIRO)
      .filter((t) => !existsSync(resolve(dirname(KIRO), t)));
    expect(missing).toEqual([]);
  });

  it("links every spec folder under .kiro/specs", () => {
    const specs = names(".kiro/specs", true);
    expect(specs.length).toBeGreaterThanOrEqual(16);
    for (const s of specs) expect(linked(`../.kiro/specs/${s}`), s).toBe(true);
  });

  it("links every hook and every steering file", () => {
    for (const h of names(".kiro/hooks", false)) expect(linked(`../.kiro/hooks/${h}`), h).toBe(true);
    for (const s of names(".kiro/steering", false)) expect(linked(`../.kiro/steering/${s}`), s).toBe(true);
  });

  it("links the agent, the MCP server and the Kiro MCP settings", () => {
    expect(linked("../.kiro/agents/playtest-reviewer.json")).toBe(true);
    expect(linked("../mcp-server")).toBe(true);
    expect(linked("../.kiro/settings/mcp.json")).toBe(true);
    expect(text).toContain("monster-agents");
    for (const tool of ["list_monsters", "describe_maze", "plan_move"]) expect(text).toContain(tool);
  });

  it("states the property-test file count correctly", () => {
    const count = (dir: string): number =>
      readdirSync(dir, { withFileTypes: true }).reduce(
        (n, e) => n + (e.isDirectory() ? count(`${dir}/${e.name}`) : e.name.endsWith(".prop.test.ts") ? 1 : 0),
        0,
      );
    expect(text).toContain(`There are ${count("tests")} \`*.prop.test.ts\` files`);
  });

  it("tells the five stitched parts", () => {
    for (const part of ["OpenStreetMap", "MCP server", "60 Hz", "Three.js", "WebAudio", "Kiro is wired to the same MCP server"]) {
      expect(text).toContain(part);
    }
    expect(text).toContain("Adarsh Puri");
    expect(text).toContain("Yanmiao Du");
  });
});

describe("docs/demo-script.md", () => {
  const SCRIPT = "docs/demo-script.md";
  const text = readFileSync(SCRIPT, "utf8");
  const rows = [...text.matchAll(/^\| (\d) \| ([^|]+) \| (\d+:\d{2})–(\d+:\d{2}) \| (\d+) \|$/gm)].map((m) => ({
    n: Number(m[1]),
    name: (m[2] ?? "").trim(),
    start: m[3] ?? "",
    end: m[4] ?? "",
    length: Number(m[5]),
  }));
  const secs = (t: string): number => {
    const [m, s] = t.split(":").map(Number);
    return (m ?? 0) * 60 + (s ?? 0);
  };

  it("has the eight segments with the designed lengths", () => {
    expect(rows.map((r) => r.length)).toEqual([10, 20, 35, 20, 30, 20, 20, 10]);
  });

  it("sums to 165 seconds and the time ranges match the lengths and are contiguous", () => {
    expect(rows.reduce((n, r) => n + r.length, 0)).toBe(165);
    let at = 0;
    for (const r of rows) {
      expect(secs(r.start), r.name).toBe(at);
      expect(secs(r.end) - secs(r.start), r.name).toBe(r.length);
      at = secs(r.end);
    }
    expect(at).toBe(165);
  });

  it("shows the working game in the first 10 seconds", () => {
    const first = text.split("### 1.")[1]?.split("### 2.")[0] ?? "";
    expect(rows[0]?.length).toBe(10);
    expect(first).toMatch(/live game|npm run dev/);
    expect(first).toMatch(/Woody/);
    expect(first).toMatch(/Wolfy|Drac/);
  });

  it("gives every segment on-screen action and a voice-over line", () => {
    for (let n = 1; n <= 8; n++) {
      const section = text.split(`### ${n}.`)[1]?.split(/\n### \d\./)[0] ?? "";
      expect(section, `segment ${n}`).toContain("**On screen:**");
      expect(section, `segment ${n}`).toContain("**Voice-over:**");
    }
  });

  it("tells the five stitched parts, names the team and category, and shows the badge", () => {
    for (const part of ["OpenStreetMap", "MCP server", "sixty-hertz", "Three.js", "WebAudio", "Kiro is wired to the same MCP server"]) {
      expect(text).toContain(part);
    }
    expect(text).toContain("Agents: MCP");
    expect(text).toContain("/health");
    expect(text).toContain("Adarsh Puri and Yanmiao Du");
    expect(text).toContain("Category: Frankenstein");
    expect(text).toContain("© OpenStreetMap contributors");
  });

  it("says sound is off by default, turned on with the toggle, and no music", () => {
    expect(text).toMatch(/off by default/);
    expect(text).toMatch(/on-screen/i);
    expect(text).toMatch(/No music/);
  });

  it("names one spec, one hook and the steering files, and every path exists", () => {
    const paths = [...text.matchAll(/`(\.kiro\/[^`\s]+)`/g)].map((m) => m[1] ?? "").map((p) => p.replace(/\/$/, ""));
    for (const p of [
      ".kiro/specs/characters-feel-world/requirements.md",
      ".kiro/hooks/shell-guard.json",
      ".kiro/steering",
      ".kiro/settings/mcp.json",
    ]) expect(paths).toContain(p);
    expect(paths.filter((p) => !existsSync(p))).toEqual([]);
    for (const f of readdirSync(".kiro/steering")) expect(text).toContain(f);
  });

  it("states YouTube and lists the host settings as open questions", () => {
    expect(text).toContain("published on YouTube");
    const open = text.split("## Open questions for Forest")[1] ?? "";
    expect(open).toMatch(/visibility/i);
    expect(open).toMatch(/title/i);
    expect(open).toMatch(/description/i);
  });

  it("has a recording checklist with resolution, browser and clutter", () => {
    const list = text.split("## Recording checklist")[1] ?? "";
    expect(list).toMatch(/1920×1080/);
    expect(list).toMatch(/Browser/);
    expect(list).toMatch(/clutter/i);
  });

  it("resolves every relative link", () => {
    const missing = relativeLinks(SCRIPT).filter((t) => !existsSync(resolve(dirname(SCRIPT), t)));
    expect(missing).toEqual([]);
  });
});

describe("LICENSE", () => {
  it("is MIT with both authors", () => {
    const text = readFileSync("LICENSE", "utf8");
    expect(text).toContain("MIT License");
    expect(text).toContain("Copyright (c) 2026 Adarsh Puri and Yanmiao Du");
  });
});
