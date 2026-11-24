// Gait_Viewer is dev-only (task 15.8.1, Requirements 38.28, 38.29): a production build contains none of it.
// The test runs the same build as `npm run build` (game/vite.config.ts, production mode) with `write: false`, so the
// output stays in memory and `dist/` is not touched, and scans every emitted file for the viewer's marker strings.
// **Validates: Requirements 38.28, 38.29**
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { build } from "vite";
import { GAIT_VIEWER_MARKER, GAIT_VIEWER_TITLE } from "../../../../game/render3d/gait-viewer/controls";
import { LOOK_MARKER } from "../../../../game/render3d/dev-look";
import { CALM_MARKER } from "../../../../game/dev/dev-aids";
import { SIM_PROBE_MARKER } from "../../../../game/dev/sim-probe";

const ROOT = resolve(__dirname, "../../../..");
/** Strings that exist only in the viewer, and the module path of its dynamic import. */
const MARKERS = [
  GAIT_VIEWER_MARKER, GAIT_VIEWER_TITLE, "gait-viewer/", "Keys: 1 / 2 / 3 speed", LOOK_MARKER, "dev-look",
  // Task 6.4: the sim probe and the calm switch (criteria 2.19, 2.20).
  SIM_PROBE_MARKER, CALM_MARKER, "debug=calm", "dev-aids", "sim-probe",
];

type Output = { fileName: string; type: string; code?: string; source?: string | Uint8Array };

describe("production exclusion of the Gait_Viewer", () => {
  it("the markers really are in the viewer source (so the scan below can fail)", () => {
    const src = readFileSync(resolve(ROOT, "game/render3d/gait-viewer/controls.ts"), "utf8");
    expect(src).toContain(`"${GAIT_VIEWER_MARKER}"`);
    expect(src).toContain(`"${GAIT_VIEWER_TITLE}"`);
    expect(readFileSync(resolve(ROOT, "game/main.ts"), "utf8")).toContain("render3d/gait-viewer/viewer");
  });

  it("task 15.10: the `?look=old` module is reached only from DEV branches, and the old values live only in dev-look.ts", () => {
    expect(readFileSync(resolve(ROOT, "game/render3d/dev-look.ts"), "utf8")).toContain(`"${LOOK_MARKER}"`);
    // gl-renderer.ts: the one dynamic import sits in the `import.meta.env.DEV` block that registers the frame-check target.
    const gl = readFileSync(resolve(ROOT, "game/render3d/gl-renderer.ts"), "utf8");
    const at = gl.indexOf('import("./dev-look")');
    expect(at).toBeGreaterThan(-1);
    expect(gl.slice(gl.lastIndexOf("import.meta.env.DEV", at), at)).not.toContain("\n  }");
    // The slot calls in production modules are gated too.
    for (const f of ["game/render3d/characters/tier-boost.ts", "game/render3d/characters/faces/face-quads.ts"]) {
      const src = readFileSync(resolve(ROOT, f), "utf8");
      expect(src.match(/devLookSlot\./g)?.length, f).toBe(src.match(/import\.meta\.env\.DEV\) devLookSlot\./g)?.length);
    }
    // Only dev code imports dev-look.ts.
    for (const f of ["game/render3d/characters/tier-boost.ts", "game/render3d/characters/rig.ts", "game/render3d/characters/toon.ts", "game/main.ts"]) {
      expect(readFileSync(resolve(ROOT, f), "utf8"), f).not.toContain("dev-look\"");
    }
  });

  it("task 6.4: the dev aids are in their sources, and main.ts reaches them only inside an `import.meta.env.DEV` block", () => {
    expect(readFileSync(resolve(ROOT, "game/dev/sim-probe.ts"), "utf8")).toContain(`"${SIM_PROBE_MARKER}"`);
    expect(readFileSync(resolve(ROOT, "game/dev/dev-aids.ts"), "utf8")).toContain(`"${CALM_MARKER}"`);
    expect(readFileSync(resolve(ROOT, "game/dev/dev-aids.ts"), "utf8")).toContain("debug=calm");
    const main = readFileSync(resolve(ROOT, "game/main.ts"), "utf8");
    const at = main.indexOf('import("./dev/dev-aids")');
    expect(at).toBeGreaterThan(-1);
    expect(main.slice(main.lastIndexOf("import.meta.env.DEV", at), at)).not.toContain("\n  }");
    expect(main).not.toContain("calm"); // the switch name lives only in the dev module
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
