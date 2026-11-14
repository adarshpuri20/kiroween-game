// @vitest-environment happy-dom
// monster-agents task 9.3: bubbles driven from Game_State through a renderer's anchors.
// **Validates: Requirements 13.1, 13.4, 13.11, 18.14**
import { describe, expect, it } from "vitest";
import { createBubbleLayer } from "../../../game/agents/bubble-layer";
import { createBubbleWiring } from "../../../game/agents/bubble-wiring";
import { DEFAULT_CONFIG } from "../../../game/config";
import type { Renderer } from "../../../game/render/renderer";
import { applyBeatPlans, type BeatPlans } from "../../../game/sim/apply-plans";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { buildSnapshot } from "../../../game/sim/snapshot";
import { PERSONALITY_OF, type MonsterPlan } from "../../../planner/monster-types";
import { planMonster } from "../../../planner/plan-monster";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
const index = buildMazeIndex(maze);
const sim: SimContext = { maze, index, config: DEFAULT_CONFIG };

function fakeRenderer(): Renderer {
  return {
    size: { width: 800, height: 600 }, dpr: 1, draw() {}, resize() {},
    monsterAnchors: (s) => s.monsters.map((_, i) => ({ x: 200 + i * 100, y: 300 })),
  };
}

/** A playing state whose monster `i` has a fresh Intent (a Plan_Change). */
function withIntent(s: GameState, text: string, seq: number): GameState {
  return { ...s, monsters: s.monsters.map((m, i) => (i === 0 ? { ...m, intent: text, intentSeq: seq } : m)) };
}

describe("bubble wiring", () => {
  const playing: GameState = { ...createRound(sim, 0), screen: "playing" };

  it("shows a bubble after a Plan_Change and hides it when the Screen stops playing", () => {
    const layer = createBubbleLayer(document);
    const wiring = createBubbleWiring(layer, () => false);
    const r = fakeRenderer();
    wiring.frame(r, playing, playing, 0);
    expect(layer.bubbles.every((b) => b.hidden)).toBe(true);
    const next = withIntent({ ...playing, tick: 1 }, "following the scent", 1);
    wiring.frame(r, playing, next, 0);
    expect(layer.bubbles[0]!.hidden).toBe(false);
    expect(layer.bubbles[0]!.textContent).toBe("following the scent");
    wiring.frame(r, next, { ...next, tick: 2, screen: "paused" }, 0);
    expect(layer.bubbles.every((b) => b.hidden)).toBe(true);
  });

  it("clear() hides every bubble", () => {
    const layer = createBubbleLayer(document);
    const wiring = createBubbleWiring(layer, () => false);
    wiring.frame(fakeRenderer(), playing, withIntent({ ...playing, tick: 1 }, "x", 1), 0);
    wiring.clear();
    expect(layer.bubbles.every((b) => b.hidden)).toBe(true);
  });

  it("passes Reduce_Motion to the layer and tolerates a renderer without anchors", () => {
    const layer = createBubbleLayer(document);
    let on = true;
    const wiring = createBubbleWiring(layer, () => on);
    const bare = { size: { width: 800, height: 600 }, dpr: 1, draw() {}, resize() {} } as unknown as Renderer;
    wiring.frame(bare, playing, playing, 0);
    expect(layer.bubbles.every((b) => b.style.transition === "none")).toBe(true);
    on = false;
    wiring.frame(bare, playing, playing, 0);
    expect(layer.bubbles.every((b) => b.style.transition === "")).toBe(true);
  });

  it("shows the same text for a server plan and a local plan", () => {
    const released: GameState = {
      ...playing,
      monsters: playing.monsters.map((m, i) => (i === 0 ? { ...m, released: true } : m)),
    };
    // Local: a beat mismatch makes every released monster plan off-beat.
    const local = applyBeatPlans(released, sim, { beatIndex: 99, resetEpoch: 0, plans: [null, null, null, null] });
    // Server: the same planner call, sent through JSON as the MCP server would, then accepted for this Beat.
    const world = buildSnapshot(released, sim);
    const m0 = released.monsters[0]!;
    const self = world.monsters.find((m) => m.name === m0.name)!;
    const r = planMonster(PERSONALITY_OF[m0.name], index, { ...self, pos: m0.pos }, world);
    expect(r.ok).toBe(true);
    const wire = JSON.parse(JSON.stringify(r.ok ? r.value : null)) as MonsterPlan;
    const plans: BeatPlans = {
      beatIndex: released.beat.index, resetEpoch: released.resetEpoch, plans: [wire, null, null, null],
    };
    const server = applyBeatPlans(released, sim, plans);
    expect(server.monsters[0]!.intentSeq).toBe(1);
    expect(server.monsters[0]!.intent).not.toBe("");
    expect(server.monsters[0]!.intent).toBe(local.monsters[0]!.intent);

    const text = (s: GameState): string | null => {
      const layer = createBubbleLayer(document);
      createBubbleWiring(layer, () => false).frame(fakeRenderer(), released, { ...s, tick: 1 }, 0);
      return layer.bubbles[0]!.hidden ? null : layer.bubbles[0]!.textContent;
    };
    expect(text(server)).toBe(server.monsters[0]!.intent);
    expect(text(server)).toBe(text(local));
  });
});
