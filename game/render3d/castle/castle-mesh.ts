// Castle mesh (characters-feel-world tasks 2.3 and 17.2, Requirement 18). Pure geometry: no scene, no GL, no
// Math.random. One merged BufferGeometry built to match the key art (assets-src/theme/castle_1902.png): a rocky crag, a
// tall central keep with a needle spire, a long hall and five thin spired towers with magenta lit windows, plus a small
// bloom proxy sphere for the castle peak. Origin: inside the keep (y 0 is 8 m above the keep base); the box is
// CASTLE_BOX. Parts live in castle-parts.ts and castle-detail.ts; colours in castle-palette.ts.
import {
  AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, MeshStandardMaterial, OneMinusSrcAlphaFactor,
  SphereGeometry, SrcAlphaFactor,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { circuitParts, merlonParts, windowParts } from "./castle-detail";
import { cragParts, hallParts, keepParts, towerParts } from "./castle-parts";
import { leanGeometry, leanPoint } from "./castle-lean";
import { BODY_LIFT, CASTLE_FOG_SHARE, WINDOW_GLOW } from "./castle-look";
import { CASTLE_GLOW_COLOUR, RIM_CYAN, RIM_MAGENTA, RIM_MAGENTA_SHARE, RIM_STRENGTH } from "./castle-palette";

/** Castle dark base colour (task text). */
export const CASTLE_BASE_COLOUR = "#1a0d26";
/** Hard cap on the merged castle geometry. */
export const CASTLE_MAX_TRIANGLES = 4000;
/** Where the bloom proxy sits before the lean, relative to the castle origin (just under the keep spire's needle). */
export const BLOOM_PROXY_Y = 39; // 6 m under the needle tip (y 45); was 54 under y 60 before 17.2c
export type CastleGeometry = { geometry: BufferGeometry; bloomGeometry: BufferGeometry };
export type MergeFn = (list: BufferGeometry[]) => BufferGeometry | null;

/** Triangles in a geometry (indexed or not). */
export function castleTriangles(g: BufferGeometry): number {
  const index = g.getIndex();
  return Math.floor((index ? index.count : g.getAttribute("position").count) / 3);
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
  const parts = [
    ...cragParts(seed), ...keepParts(), ...hallParts(), ...towerParts(),
    ...merlonParts(seed), ...windowParts(), ...circuitParts(),
  ];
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
  leanGeometry(geometry); // task 17.2 (B): baked lean toward the camera (castle-lean.ts)
  const bloomGeometry = new SphereGeometry(2, 6, 6);
  const tip = leanPoint(0, BLOOM_PROXY_Y, 0);
  bloomGeometry.translate(tip.x, tip.y, tip.z);
  return { geometry, bloomGeometry };
}

export { CASTLE_GLOW_COLOUR, WINDOW_GLOW };

/**
 * Dark lit material. `fog: true` so the castle fades into the night. `castleUniforms` writes `opacity` and
 * `emissiveIntensity` each frame (task 2.4). The shader adds a mostly cyan fresnel rim and lights the windows: a vertex
 * colour that is bright magenta (red above 0.8, green below 0.2, blue above 0.4) is added to the emissive light.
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
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      {
        float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.5);
        vec3 rimC = mix(vec3(${vec3(RIM_CYAN)}), vec3(${vec3(RIM_MAGENTA)}), step(0.0, normal.x) * ${RIM_MAGENTA_SHARE.toFixed(2)});
        totalEmissiveRadiance += rimC * rimF * ${RIM_STRENGTH.toFixed(2)};
        float lit = step(0.8, vColor.r) * step(vColor.g, 0.2) * step(0.4, vColor.b);
        totalEmissiveRadiance += vColor.rgb * lit * ${WINDOW_GLOW.toFixed(2)};
        totalEmissiveRadiance += vColor.rgb * ${BODY_LIFT.toFixed(2)};
      }`,
    );
    // The castle is far away: take only a small share of the violet scene fog so the body stays navy (castle-look.ts).
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <fog_fragment>",
      `#ifdef USE_FOG
        #ifdef FOG_EXP2
          float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        #else
          float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor * ${CASTLE_FOG_SHARE.toFixed(2)});
      #endif`,
    );
  };
  return m;
}

function vec3(hex: string): string {
  const c = new Color(hex);
  return `${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}`;
}
