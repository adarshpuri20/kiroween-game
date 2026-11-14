import { describe, expect, it } from "vitest";
import { readPresetText } from "../../maze/preset-io";

describe("readPresetText", () => {
  it("reports a missing file as a Preset_Error naming the path", () => {
    const path = "tests/maze/does-not-exist/nothing.json";
    const r = readPresetText(path);
    expect(r).toEqual({ ok: false, error: { kind: "preset", cause: "missing", detail: path } });
  });

  it("reports a directory as unreadable", () => {
    const r = readPresetText("tests/maze");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe("preset");
      expect(r.error.cause).toBe("unreadable");
      expect(r.error.detail).toBe("tests/maze");
    }
  });

  it("reads an existing file as text", () => {
    const r = readPresetText("package.json");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toContain("\"scripts\"");
  });
});
