// characters-feel-world task 10.2: the ID frame classes the head quads as their Actor (design F3 face class pass).
// **Validates: Requirements 32.12**
import { afterAll, describe, expect, it } from "vitest";
import { ACTOR_CLASSES, CLASS_ID } from "../../../../game/render3d/frame-check/classes";
import { ID_FACE_FRAGMENT, ID_FACE_VERTEX, idFaceMaterial } from "../../../../game/render3d/frame-check/id-faces";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

describe("ID face material", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const h = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(h));

  it("shares the real atlas, push and edge uniforms and writes the class of each Actor by instance", () => {
    const real = h.faces.material;
    const m = idFaceMaterial(real);
    expect(m.uniforms.uAtlas).toBe(real.uniforms.uAtlas);
    expect(m.uniforms.uPush).toBe(real.uniforms.uPush);
    expect(m.uniforms.uEdge).toBe(real.uniforms.uEdge);
    expect(m.uniforms.uIds!.value).toEqual(ACTOR_CLASSES.map((c) => CLASS_ID[c] / 255));
    expect(ID_FACE_VERTEX).toContain("uIds[gl_InstanceID]");
    expect(ID_FACE_FRAGMENT).toContain("if (uEdge <= 0.0) discard;");
    m.dispose();
  });
});
