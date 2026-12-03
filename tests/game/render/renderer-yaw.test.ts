// The 2D fallback at a non-zero Grid_Yaw (kiro-review-fixes 5.2, Kiro's review P-9): the maze stays inside the canvas
// and a turned grid comes out axis-aligned.
// **Validates: play-feel Requirement 3.3**
import { describe, expect, it } from "vitest";
import { mazeExtent, RENDER_MARGIN } from "../../../game/render/extent";
import { fitTransform, toScreen } from "../../../game/render/layout";
import { gridYawDeg } from "../../../game/sim/grid-yaw";
import { buildStageMaze, resolveStage, STAGE_LIST, STAGE_REGISTRY } from "../../../game/stages";

function stageMaze(name: string) {
  const i = STAGE_LIST.findIndex((s) => s.displayName.startsWith(name));
  const r = resolveStage(STAGE_REGISTRY[i]!);
  if (!r.ok) throw new Error(r.error.message);
  const b = buildStageMaze(r.value.preset);
  if (!b.ok) throw new Error(b.error.message);
  return b.value;
}

describe("2D fallback at a turned yaw", () => {
  for (const name of ["Midtown Manhattan", "Eixample", "Soho"]) {
    it(`${name}: every corridor point lands inside the canvas margins`, () => {
      const maze = stageMaze(name);
      const yawDeg = gridYawDeg(maze);
      expect(yawDeg).not.toBe(0);
      for (const size of [{ width: 1920, height: 1080 }, { width: 400, height: 860 }]) {
        const fit = { ...fitTransform(mazeExtent(maze, yawDeg), size, RENDER_MARGIN), yawDeg };
        for (const c of maze.corridors) {
          for (const [x, y] of c.polyline) {
            const p = toScreen(fit, x, y);
            expect(p.x).toBeGreaterThanOrEqual(RENDER_MARGIN.side - 1e-6);
            expect(p.x).toBeLessThanOrEqual(size.width - RENDER_MARGIN.side + 1e-6);
            expect(p.y).toBeGreaterThanOrEqual(RENDER_MARGIN.top - 1e-6);
            expect(p.y).toBeLessThanOrEqual(size.height - RENDER_MARGIN.bottom + 1e-6);
          }
        }
      }
    });
  }

  it("Manhattan's main streets come out within 15 degrees of horizontal or vertical for most of their length", () => {
    const maze = stageMaze("Midtown Manhattan");
    const yawDeg = gridYawDeg(maze);
    const fit = { ...fitTransform(mazeExtent(maze, yawDeg), { width: 1920, height: 1080 }, RENDER_MARGIN), yawDeg };
    let near = 0;
    let total = 0;
    for (const c of maze.corridors) {
      for (let k = 1; k < c.polyline.length; k++) {
        const a = toScreen(fit, c.polyline[k - 1]![0], c.polyline[k - 1]![1]);
        const b = toScreen(fit, c.polyline[k]![0], c.polyline[k]![1]);
        const w = Math.hypot(b.x - a.x, b.y - a.y);
        if (!(w > 0)) continue;
        const deg = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) % 90;
        if (Math.min(deg, 90 - deg) <= 15) near += w;
        total += w;
      }
    }
    expect(near / total).toBeGreaterThanOrEqual(0.85);
  });
});
