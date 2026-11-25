// Castle mesh (characters-feel-world task 2.3, Requirement 18). Pure geometry: no scene, no GL, no Math.random.
// One merged BufferGeometry (keep, two flanking lathe towers with conical caps, battlement strip) plus a small bloom
// proxy sphere for the castle peak. Origin: the centre of the keep; the keep spans y -25..25. Painterly-neon palette
// (task 2.10): per-vertex night blue/violet gradients, faint circuit lines, magenta/cyan rim (see castle-palette.ts).
import {
  AddEquation, BoxGeometry, BufferAttribute, BufferGeometry, Color, CustomBlending, LatheGeometry, MeshStandardMaterial,
  OneMinusSrcAlphaFactor, SphereGeometry, SrcAlphaFactor, Vector2,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "../prng";
import {
  CAP_HIGH, CAP_LOW, circuitLines, paintGradient, RIM_CYAN, RIM_MAGENTA, RIM_STRENGTH, STONE_HIGH, STONE_LOW,
} from "./castle-palette";

/** Keep size in metres (x, y, z). */
export const KEEP_SIZE = { x: 30, y: 50, z: 30 } as const;
/** Tower radius and shaft height in metres; each tower carries a conical cap. */
export const TOWER = { radius: 12, height: 40, capHeight: 20, sides: 8, offsetX: 24 } as const;
/** Castle dark base colour (task text). */
export const CASTLE_BASE_COLOUR = "#1a0d26";
/** Hard cap on the merged castle geometry. */
export const CASTLE_MAX_TRIANGLES = 4000;
/** Where the bloom proxy sits, relative to the castle origin. */
export const BLOOM_PROXY_Y = 32;

export type CastleGeometry = { geometry: BufferGeometry; bloomGeometry: BufferGeometry };
export type MergeFn = (list: BufferGeometry[]) => BufferGeometry | null;

const KEEP_TOP = KEEP_SIZE.y / 2;
const TOWER_BASE = -KEEP_SIZE.y / 2;

/** Triangles in a geometry (indexed or not). */
export function castleTriangles(g: BufferGeometry): number {
  const index = g.getIndex();
  return Math.floor((index ? index.count : g.getAttribute("position").count) / 3);
}

function paintedBox(g: BufferGeometry): BufferGeometry {
  return paintGradient(g, CAP_LOW, CAP_HIGH);
}

function keepBox(): BufferGeometry {
  return paintGradient(new BoxGeometry(KEEP_SIZE.x, KEEP_SIZE.y, KEEP_SIZE.z), STONE_LOW, STONE_HIGH);
}

function tower(sign: number): BufferGeometry {
  const r = TOWER.radius;
  const top = TOWER_BASE + TOWER.height;
  // Shaft, a small corbel flare under the cap, then the cone to its apex.
  const profile = [
    new Vector2(r, TOWER_BASE), new Vector2(r, top), new Vector2(r + 2, top), new Vector2(r + 2, top + 2),
    new Vector2(0, top + TOWER.capHeight),
  ];
  const g = new LatheGeometry(profile, TOWER.sides);
  g.translate(sign * TOWER.offsetX, 0, 0);
  return paintGradient(g, STONE_LOW, STONE_HIGH);
}

/** Flat merlon boxes along the four edges of the keep top; heights vary a little with the seed. */
function battlements(seed: number): BufferGeometry[] {
  const rand = mulberry32(seed ^ 0xca57);
  const out: BufferGeometry[] = [];
  const perSide = 5;
  const half = KEEP_SIZE.x / 2 - 1.5;
  for (let i = 0; i < perSide; i++) {
    const along = -half + (2 * half * i) / (perSide - 1);
    for (const [x, z] of [[along, -half], [along, half], [-half, along], [half, along]] as const) {
      const h = 3 + rand();
      const g = new BoxGeometry(3, h, 3);
      g.translate(x, KEEP_TOP + h / 2, z);
      out.push(paintedBox(g));
    }
  }
  return out;
}

/** The 1-triangle stand-in used when the merge fails. */
function fallbackGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array([-10, -10, 0, 10, -10, 0, 0, 10, 0]), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  return g;
}

/**
 * The castle geometry for `seed`. `geometry` is one merged mesh of at most CASTLE_MAX_TRIANGLES triangles;
 * `bloomGeometry` is the peak-glow proxy (BLOOM pass only). Falls back to a single triangle when the merge returns
 * null or throws. `merge` is injectable so the fallback can be tested.
 */
export function buildCastle(seed: number, merge: MergeFn = (l) => mergeGeometries(l, false)): CastleGeometry {
  const parts = [keepBox(), tower(-1), tower(1), ...battlements(seed), ...circuitLines(KEEP_SIZE, TOWER)];
  let geometry: BufferGeometry | null = null;
  try {
    geometry = merge(parts);
  } catch {
    geometry = null;
  }
  for (const p of parts) p.dispose();
  if (!geometry || castleTriangles(geometry) > CASTLE_MAX_TRIANGLES) {
    geometry?.dispose();
    geometry = fallbackGeometry();
  }
  const bloomGeometry = new SphereGeometry(2, 6, 6);
  bloomGeometry.translate(0, BLOOM_PROXY_Y, 0);
  return { geometry, bloomGeometry };
}

/** Glow colour; `emissiveIntensity` (0 at idle) scales it, so the idle castle adds nothing. */
export const CASTLE_GLOW_COLOUR = "#6a3a96";

/**
 * Dark lit material. `fog: true` so the castle fades into the night. `castleUniforms` writes `opacity` and
 * `emissiveIntensity` each frame (task 2.4).
 *
 * Transparency follows the task 15.9 lesson: `transparent` stays false (three draws every transparent mesh after the
 * whole opaque list whatever the renderOrder) and the alpha blend is a custom blend, which three keeps on a
 * non-transparent material. The mesh stays in the opaque list at `CASTLE_RENDER_ORDER`, after the actors, so it
 * blends over what is already drawn and is depth-tested like any solid. At opacity 1 the blend equals opaque.
 */
export function createCastleMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({
    color: CASTLE_BASE_COLOUR, roughness: 0.92, metalness: 0, flatShading: true, fog: true, vertexColors: true,
    emissive: CASTLE_GLOW_COLOUR, emissiveIntensity: 0,
    transparent: false, opacity: 1, depthWrite: true,
    blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendEquation: AddEquation,
  });
  m.onBeforeCompile = (shader) => {
    // Faint magenta/cyan rim light: a fresnel term added to the emissive radiance, independent of `emissiveIntensity`.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      {
        float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.5);
        vec3 rimC = mix(vec3(${vec3(RIM_CYAN)}), vec3(${vec3(RIM_MAGENTA)}), step(0.0, normal.x));
        totalEmissiveRadiance += rimC * rimF * ${RIM_STRENGTH.toFixed(2)};
      }`,
    );
  };
  return m;
}

function vec3(hex: string): string {
  const c = new Color(hex);
  return `${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}`;
}
