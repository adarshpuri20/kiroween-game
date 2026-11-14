// Static world: ground, streets, merged buildings, sky, stars, moon, lights and fog.
// Built once from SceneData. No GL context is needed.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Fog,
  Group,
  Mesh,
  Points,
  SphereGeometry,
  type Scene,
} from "three";
import { bakeEnvironment } from "./baked/bake-apply";
import type { Materials } from "./materials";
import { createLights } from "./lighting";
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

function wallGeometry(d: SceneData["buildings"]["walls"]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(d.positions, 3));
  g.setAttribute("normal", new BufferAttribute(d.normals, 3));
  g.setAttribute("uv", new BufferAttribute(d.uvs, 2));
  g.setAttribute("aLit", new BufferAttribute(d.lit, 1));
  g.setIndex(new BufferAttribute(d.indices, 1));
  return g;
}

function roofGeometry(d: SceneData["buildings"]["roofs"]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(d.positions, 3));
  g.setIndex(new BufferAttribute(d.indices, 1));
  g.computeVertexNormals();
  return g;
}

/** Two-triangle ground rectangle in world coordinates (y = 0), centred at (cx, cz). */
function worldQuad(cx: number, cz: number, w: number, d: number): BufferGeometry {
  const g = new BufferGeometry();
  const x0 = cx - w / 2;
  const x1 = cx + w / 2;
  const z0 = cz - d / 2;
  const z1 = cz + d / 2;
  g.setAttribute("position", new BufferAttribute(Float32Array.from([x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1]), 3));
  g.setIndex(new BufferAttribute(Uint32Array.from([0, 2, 1, 0, 3, 2]), 1));
  return g;
}

/** Maps the baked world-space ground back to the unit plane that the ground mesh scales and moves. */
function toLocalGround(g: BufferGeometry, cx: number, cz: number, w: number, d: number): BufferGeometry {
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, (pos.getX(i) - cx) / w, 0, (pos.getZ(i) - cz) / d);
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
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

export type World = { group: Group; sky: Group; ground: Mesh };

/** Adds the static meshes and lights to `scene` and sets background and fog. */
export function buildWorld(scene: Scene, data: SceneData, m: Materials): World {
  scene.background = new Color(NIGHT_BACKGROUND_COLOUR);
  scene.fog = new Fog(FOG_COLOUR, 100, 1000);
  const e = data.extent;
  const cx = (e.minX + e.maxX) / 2;
  const cz = -(e.minY + e.maxY) / 2;

  const group = new Group();
  group.name = "world";
  scene.add(group);

  const groundMargin = 2 * SKY_RADIUS; // each side, so the plane reaches past the sky dome rim
  const gw = e.maxX - e.minX + 2 * groundMargin;
  const gd = e.maxY - e.minY + 2 * groundMargin;
  // Baked_Lighting (task 2.5): writes vertex colours on the geometries and refines the ground and
  // streets near lamps and footprints. No mesh is added. Materials read the colours via vertexColors.
  const wallGeo = wallGeometry(data.buildings.walls);
  const roofGeo = roofGeometry(data.buildings.roofs);
  const baked = bakeEnvironment(data, {
    ground: worldQuad(cx, cz, gw, gd),
    sidewalk: ribbonToGeometry(data.streets.sidewalk),
    asphalt: ribbonToGeometry(data.streets.asphalt),
    walls: wallGeo,
    roofs: roofGeo,
  });
  const ground = named(new Mesh(toLocalGround(baked.ground, cx, cz, gw, gd), m.ground), "ground");
  ground.position.set(cx, -0.06, cz);
  ground.scale.set(gw, 1, gd);
  const sidewalk = named(new Mesh(baked.sidewalk, m.sidewalk), "sidewalk");
  const asphalt = named(new Mesh(baked.asphalt, m.asphalt), "asphalt");
  const edgeGlow = named(new Mesh(ribbonToGeometry(data.streets.glow), m.glow), "edgeGlow");
  const walls = named(new Mesh(wallGeo, m.wall), "walls");
  const roofs = named(new Mesh(roofGeo, m.roof), "roofs");
  walls.frustumCulled = false; // uRise changes the height in the shader
  // Layers (design.md, "Layers"): roofs are left off AO, edgeGlow is drawn on MAIN only.
  for (const o of [ground, sidewalk, asphalt]) o.layers.mask = MAIN | AO;
  edgeGlow.layers.mask = MAIN;
  walls.layers.mask = MAIN | AO | OCCLUDER;
  roofs.layers.mask = MAIN | OCCLUDER;
  group.add(ground, sidewalk, asphalt, edgeGlow, walls, roofs);

  const sky = new Group();
  sky.name = "sky";
  sky.position.set(cx, 0, cz);
  sky.add(named(new Mesh(skyGeometry(), m.sky), "skyDome"));
  const starGeo = new BufferGeometry();
  starGeo.setAttribute("position", new BufferAttribute(Float32Array.from(data.stars), 3));
  const stars = named(new Points(starGeo, m.stars), "stars");
  stars.frustumCulled = false;
  sky.add(stars);
  const moonAt = { x: -190, y: 190, z: -285 };
  const moon = named(new Mesh(new SphereGeometry(16, 12, 8), m.moon), "moon");
  moon.position.set(moonAt.x, moonAt.y, moonAt.z);
  const halo = named(new Mesh(new SphereGeometry(30, 12, 8), m.moonHalo), "moonHalo");
  halo.position.copy(moon.position);
  sky.add(moon, halo);
  scene.add(sky);

  const lights = createLights();
  scene.add(lights.moonlight, lights.hemisphere);
  return { group, sky, ground };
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
