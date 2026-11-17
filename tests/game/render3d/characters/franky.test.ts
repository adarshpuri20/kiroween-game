// characters-feel-world task 1.7: Franky redesign — wider shoulders and neck bolts.
// Validates: Requirements 1.1, 1.5
import { describe, expect, it } from "vitest";
import { FRANKY_SET } from "../../../../game/render3d/characters/franky";

describe("Franky active form: wider shoulders and neck bolts", () => {
  const active = FRANKY_SET.active;

  it("contains a boltLeft part", () => {
    const bolt = active.find((p) => p.name === "boltLeft");
    expect(bolt).toBeDefined();
  });

  it("contains a boltTipLeft part with bloom: true", () => {
    const tip = active.find((p) => p.name === "boltTipLeft");
    expect(tip).toBeDefined();
    expect(tip!.bloom).toBe(true);
  });

  it("contains a boltRight part", () => {
    const bolt = active.find((p) => p.name === "boltRight");
    expect(bolt).toBeDefined();
  });

  it("contains a boltTipRight part with bloom: true", () => {
    const tip = active.find((p) => p.name === "boltTipRight");
    expect(tip).toBeDefined();
    expect(tip!.bloom).toBe(true);
  });

  it("armLeft has wider x position (−5.0) and larger diameter (1.6)", () => {
    const arm = active.find((p) => p.name === "armLeft");
    expect(arm).toBeDefined();
    expect(arm!.pos[0]).toBe(-5.0);
    expect(arm!.size[0]).toBe(1.6);
  });

  it("armRight has wider x position (5.0) and larger diameter (1.6)", () => {
    const arm = active.find((p) => p.name === "armRight");
    expect(arm).toBeDefined();
    expect(arm!.pos[0]).toBe(5.0);
    expect(arm!.size[0]).toBe(1.6);
  });
});

describe("Franky frightened form: no bolt bloom parts", () => {
  const frightened = FRANKY_SET.frightened;

  it("does NOT contain a boltTipLeft part", () => {
    const tip = frightened.find((p) => p.name === "boltTipLeft");
    expect(tip).toBeUndefined();
  });

  it("does NOT contain a boltTipRight part", () => {
    const tip = frightened.find((p) => p.name === "boltTipRight");
    expect(tip).toBeUndefined();
  });

  it("frightened arms have narrower x position (±3.6)", () => {
    const armLeft = frightened.find((p) => p.name === "armLeft");
    const armRight = frightened.find((p) => p.name === "armRight");
    expect(armLeft).toBeDefined();
    expect(armRight).toBeDefined();
    expect(armLeft!.pos[0]).toBe(-3.6);
    expect(armRight!.pos[0]).toBe(3.6);
  });

  it("frightened form has no bloom parts", () => {
    const bloom = frightened.filter((p) => p.bloom);
    expect(bloom).toHaveLength(0);
  });
});
