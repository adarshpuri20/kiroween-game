// Gait_Viewer is dev-only (task 15.8.1, Requirements 38.28, 38.29): a production build contains none of it.
// The test runs the same build as `npm run build` (game/vite.config.ts, production mode) with `write: false`, so the
// output stays in memory and `dist/` is not touched, and scans every emitted file for the viewer's marker strings.
// **Validates: Requirements 38.28, 38.29**
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { build } from "vite";
import { GAIT_VIEWER_MARKER, GAIT_VIEWER_TITLE } from "../../../../game/render3d/gait-viewer/controls";

const ROOT = resolve(__dirname, "../../../..");
/** Strings that exist only in the viewer, and the module path of its dynamic import. */
const MARKERS = [GAIT_VIEWER_MARKER, GAIT_VIEWER_TITLE, "gait-viewer/", "Keys: 1 / 2 / 3 speed"];

type Output = { fileName: string; type: string; code?: string; source?: string | Uint8Array };

describe("production exclusion of the Gait_Viewer", () => {
  it("the markers really are in the viewer source (so the scan below can fail)", () => {
    const src = readFileSync(resolve(ROOT, "game/render3d/gait-viewer/controls.ts"), "utf8");
    expect(src).toContain(`"${GAIT_VIEWER_MARKER}"`);
    expect(src).toContain(`"${GAIT_VIEWER_TITLE}"`);
    expect(readFileSync(resolve(ROOT, "game/main.ts"), "utf8")).toContain("render3d/gait-viewer/viewer");
  });

  it("main.ts reaches the viewer only inside an `import.meta.env.DEV` branch", () => {
    const main = readFileSync(resolve(ROOT, "game/main.ts"), "utf8");
    const uses = main.split("\n").filter((l) => l.includes("gait-viewer"));
    expect(uses.length).toBe(1);
    const at = main.indexOf(uses[0]!);
    const gate = main.lastIndexOf("import.meta.env.DEV", at);
    expect(gate).toBeGreaterThan(-1);
    expect(main.slice(gate, at)).not.toContain("}"); // the import sits in the gated statement itself
  });

  it("the production bundle contains no viewer marker string or module name", async () => {
    // Vitest sets NODE_ENV=test, which would leave `import.meta.env.DEV` true; `npm run build` runs as production.
    const savedEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    let result: Awaited<ReturnType<typeof build>>;
    try {
      result = await build({
        configFile: resolve(ROOT, "game/vite.config.ts"),
        mode: "production",
        logLevel: "silent",
        build: { write: false, emptyOutDir: false, copyPublicDir: false, reportCompressedSize: false },
      });
    } finally {
      if (savedEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = savedEnv;
    }
    const outputs = (Array.isArray(result) ? result : [result]).flatMap(
      (r) => ("output" in r ? (r.output as Output[]) : []),
    );
    expect(outputs.length).toBeGreaterThan(3);
    // Control: this is a real production build, so the existing dev-only frame-check hook is gone too.
    expect(outputs.filter((o) => /(^|\/)(hook|viewer)-[\w-]+\.js$/.test(o.fileName)).map((o) => o.fileName)).toEqual([]);
    const hits: string[] = [];
    for (const o of outputs) {
      const text = o.type === "chunk" ? (o.code ?? "") : typeof o.source === "string" ? o.source : Buffer.from(o.source ?? "").toString("latin1");
      for (const m of MARKERS) if (text.includes(m)) hits.push(`${o.fileName}: ${m}`);
    }
    expect(hits, `files: ${outputs.map((o) => o.fileName).join(", ")}`).toEqual([]);
  }, 300_000);
});
