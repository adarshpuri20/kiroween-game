// Static world: ground, streets, merged buildings, sky, stars, moon, lights and fog.
// Built once from SceneData. No GL context is needed.
import {
  BufferGeometry,
  Color,
  type DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  InstancedMesh,
  Mesh,
  Points,
  SphereGeometry,
  type Scene,
} from "three";
import { bakeEnvironment, createBakeField } from "./baked/bake-apply";
import { bakeDetail } from "./baked/bake-detail";
import { createTreeMesh } from "./city/tree-mesh";
import { buildSurroundings } from "./city/surroundings";
import { slabBoxOf } from "./scene-slab-box";
import { setWindowTable, type Materials } from "./materials";
import { deckGeometry, mergeRoofGeometry, mistGeometry, restoreDeckColours, roofGeometry, wallGeometry } from "./scene-geometry";
import { SHADOW_ONLY } from "./actor-silhouettes";
import { createLights } from "./lighting";
import { buildMoonSphere } from "./world/moon-sphere";
import { buildStarField } from "./world/star-field";
import { loadMoonArt } from "./world/moon-art";
import { FOG_COLOUR, NIGHT_BACKGROUND_COLOUR } from "./materials";
import { ribbonToGeometry } from "./mesh-parts";
import { AO, MAIN, OCCLUDER } from "./pipeline/layers";
import type { SceneData } from "./scene-data";

export const SKY_RADIUS = 450;
/** Fraction of full fog at the farthest maze corner (keeps the maze and actors readable). */
export const FOG_AT_FAR_CORNER = 0.55;

function named<T extends Mesh | Points>(o: T, name: string): T {
  o.name = name;
  return o;
}

function skyGeometry(): BufferGeometry {
  // Upper hemisphere only: no underside below the horizon.
  const g = new SphereGeometry(SKY_RADIUS, 16, 8, 0, 2 * Math.PI, 0, Math.PI / 2);
  const pos = g.getAttribute("position");
  const top = new Color("#0b0420");
  const horizon = new Color(FOG_COLOUR);
  const colours = new Float32Array(pos.count * 3);
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / SKY_RADIUS));
    c.copy(horizon).lerp(top, t);
    colours.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return g;
}

export type World = {
  group: Group;
  sky: Group;
  deck: Mesh;
  /** Present only when a city was loaded. */
  walls: Mesh | null;
  roofs: Mesh | null;
  /** Shadow-only twin of the coarse roofs (layer SHADOW_ONLY, never drawn in the main pass). */
  roofShadow: Mesh | null;
  roofsLow: Mesh | null;
  trees: InstancedMesh | null;
  /** The key light; the pipeline configures its shadow per tier. */
  moonlight: DirectionalLight;
};

/** Adds the static meshes and lights to `scene` and sets background and fog. */
export function buildWorld(scene: Scene, data: SceneData, m: Materials, seed = 0): World {
  scene.background = new Color(NIGHT_BACKGROUND_COLOUR);
  scene.fog = new Fog(FOG_COLOUR, 100, 1000);
  const e = data.extent;
  const cx = (e.minX + e.maxX) / 2;
  const cz = -(e.minY + e.maxY) / 2;

  const group = new Group();
  group.name = "world";
  scene.add(group);

  // The deck follows the neighbourhood outline; nothing lies beyond it but the mist (no square plate).
  const city = data.city;
  const deckData = data.slab.deck;
  setWindowTable(m.wall, city?.windows ?? null);
  const wallGeo = city ? wallGeometry(city.walls, city.windows) : null;
  const roofGeo = city ? roofGeometry(city.roofs) : null;
  // Baked_Lighting: writes vertex colours on the street and deck geometries near lamps and footprints.
  // City walls and roofs keep their facade colours. Materials read the colours via vertexColors.
  const baked = bakeEnvironment(data, {
    ground: deckGeometry(deckData),
    sidewalk: ribbonToGeometry(data.streets.sidewalk),
    asphalt: ribbonToGeometry(data.streets.asphalt),
    ...(wallGeo && roofGeo ? { walls: wallGeo, roofs: roofGeo } : {}),
  });
  restoreDeckColours(baked.ground, deckData);
  const detailGeo = ribbonToGeometry(data.streets.detail);
  bakeDetail(detailGeo, data.streets.detail.classes, createBakeField(data));
  const deck = named(new Mesh(baked.ground, m.deck), "deck");
  const mist = named(new Mesh(mistGeometry(data.slab.mist), m.mist), "mist");
  mist.layers.mask = MAIN; // after the deck; transparent, so it draws last and writes no depth
  const sidewalk = named(new Mesh(baked.sidewalk, m.sidewalk), "sidewalk");
  const asphalt = named(new Mesh(baked.asphalt, m.asphalt), "asphalt");
  const streetDetail = named(new Mesh(detailGeo, m.streetDetail), "streetDetail");
  // Layers (design.md, "Draw calls and layers"): the full-detail walls and roofs are MAIN only; the AO and
  // bloom passes draw the 2-triangle `wallsLow` and cap-only `roofsLow` instead.
  for (const o of [deck, sidewalk, asphalt]) o.layers.mask = MAIN | AO;
  streetDetail.layers.mask = MAIN; // kept out of AO and the Bloom_Set
  // Spec C task 2.2: the ground surfaces receive shadows and never cast them.
  for (const o of [deck, sidewalk, asphalt, streetDetail]) o.receiveShadow = true;
  group.add(deck, mist, sidewalk, asphalt, streetDetail);
  let walls: Mesh | null = null;
  let roofs: Mesh | null = null;
  let roofShadow: Mesh | null = null;
  let roofsLow: Mesh | null = null;
  if (city && wallGeo && roofGeo) {
    walls = named(new Mesh(wallGeo, m.wall), "walls");
    roofs = named(new Mesh(roofGeo, m.roof), "roofs");
    // Forest 2026-11-24 15:00: coarse roofs and roof detail are one MAIN draw. The coarse roofs keep their shadow
    // through a shadow-only twin (same geometry, SHADOW_ONLY layer), so the shadow pass is unchanged.
    // Surroundings (task 5.1) join the same mesh; their fade index is one the fade table never writes.
    const around = buildSurroundings(slabBoxOf(data), seed, "high", city.footprintRings.length);
    roofs.geometry = mergeRoofGeometry(roofGeo, roofGeometry(city.roofDetail), around);
    roofShadow = named(new Mesh(roofGeo, m.roof), "roofShadow");
    const wallsLow = named(new Mesh(wallGeometry(city.wallsLow, city.windows), m.wall), "wallsLow");
    roofsLow = named(new Mesh(roofGeometry(city.roofsLow), m.roof), "roofsLow");
    for (const w of [walls, wallsLow]) w.frustumCulled = false; // uRise changes the height in the shader
    walls.castShadow = true;
    walls.receiveShadow = true;
    walls.layers.mask = MAIN;
    wallsLow.layers.mask = AO | OCCLUDER;
    // Spec C task 5.3: only the coarse roofs cast shadows (via roofShadow); the merged mesh receives them.
    roofs.castShadow = false;
    roofs.receiveShadow = true;
    roofShadow.castShadow = true;
    roofShadow.receiveShadow = false;
    roofs.layers.mask = MAIN;
    roofShadow.layers.mask = SHADOW_ONLY;
    roofsLow.layers.mask = OCCLUDER;
    group.add(walls, wallsLow, roofs, roofShadow, roofsLow);
  }
  const trees = createTreeMesh(data.trees, "high"); // hidden on the Low tier by setCityTier
  if (trees) {
    trees.castShadow = true;
    trees.receiveShadow = true;
    group.add(trees);
  }

  const sky = new Group();
  sky.name = "sky";
  sky.position.set(cx, 0, cz);
  sky.add(named(new Mesh(skyGeometry(), m.sky), "skyDome"));
  sky.add(buildStarField(seed, m.stars)); // task 5.5: one instanced draw in the old Points slot
  // Task 5.3: lit sphere + halo in the old moon's two draw slots. The bloom proxy is built but not added: it would be
  // one more call in the bloom pass (High 80), the same trade as the castle proxy in task 2.8.
  const moonParts = buildMoonSphere(seed, m);
  sky.add(moonParts.sphere, moonParts.halo);
  loadMoonArt(moonParts.sphere, m.moon); // task 5.9: painterly-neon surface once the image loads; else the code-built map
  scene.add(sky);

  const lights = createLights();
  scene.add(lights.moonlight, lights.hemisphere);
  return { group, sky, deck, walls, roofs, roofShadow, roofsLow, trees, moonlight: lights.moonlight };
}

/**
 * Linear fog tuned for a camera `distance` metres from the maze centre: clear near the camera and
 * `FOG_AT_FAR_CORNER` at the farthest corner (`radius` metres from the centre).
 */
export function setFogForCamera(scene: Scene, distance: number, radius: number): void {
  const fog = scene.fog as Fog | null;
  if (!fog) return;
  const near = Math.max(1, distance * 0.6);
  const far = Math.max(distance + radius, near + 1);
  fog.near = near;
  fog.far = near + (far - near) / FOG_AT_FAR_CORNER;
}
