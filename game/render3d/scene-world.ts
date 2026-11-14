// Static world: ground, streets, merged buildings, sky, stars, moon, lights and fog.
// Built once from SceneData. No GL context is needed.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  PlaneGeometry,
  Points,
  SphereGeometry,
  type Scene,
} from "three";
import type { Materials } from "./materials";
import { FOG_COLOUR, NIGHT_GROUND_COLOUR } from "./materials";
import { ribbonToGeometry } from "./mesh-parts";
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
  scene.background = new Color(NIGHT_GROUND_COLOUR);
  scene.fog = new Fog(FOG_COLOUR, 100, 1000);
  const e = data.extent;
  const cx = (e.minX + e.maxX) / 2;
  const cz = -(e.minY + e.maxY) / 2;

  const group = new Group();
  group.name = "world";
  scene.add(group);

  const ground = named(new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m.ground), "ground");
  ground.position.set(cx, -0.06, cz);
  const groundMargin = 2 * SKY_RADIUS; // each side, so the plane reaches past the sky dome rim
  ground.scale.set(e.maxX - e.minX + 2 * groundMargin, 1, e.maxY - e.minY + 2 * groundMargin);
  group.add(ground);

  group.add(named(new Mesh(ribbonToGeometry(data.streets.sidewalk), m.sidewalk), "sidewalk"));
  group.add(named(new Mesh(ribbonToGeometry(data.streets.asphalt), m.asphalt), "asphalt"));
  group.add(named(new Mesh(ribbonToGeometry(data.streets.glow), m.glow), "edgeGlow"));

  const walls = named(new Mesh(wallGeometry(data.buildings.walls), m.wall), "walls");
  const roofs = named(new Mesh(roofGeometry(data.buildings.roofs), m.roof), "roofs");
  walls.frustumCulled = false; // uRise changes the height in the shader
  group.add(walls, roofs);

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

  const moonLight = new DirectionalLight("#9fb4ff", 0.9);
  moonLight.name = "moonlight";
  moonLight.position.set(moonAt.x, moonAt.y, moonAt.z);
  const hemi = new HemisphereLight("#3a2a66", "#120826", 0.5);
  hemi.name = "hemisphere";
  scene.add(moonLight, hemi);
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
