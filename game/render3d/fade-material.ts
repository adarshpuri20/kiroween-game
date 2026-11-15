/**
 * See-through fade in the existing merged draws (visual-gothic-tracking task 6.2, Requirements 5.8, 5.9, 5.11).
 * GLSL chunks shared by the wall shader and the roof material, plus the R8 fade table (one byte per building,
 * 256 wide). Everything is behind `USE_FADE`, so without a table the shaders compile to the old code.
 * The shadow depth materials are three's defaults and carry none of this, so a faded building keeps its shadow.
 */
import { DataTexture, NearestFilter, RedFormat, UnsignedByteType } from "three";
import type { MeshLambertMaterial } from "three";
import { FADE_EDGE_GAIN, FADE_EDGE_KEEP, FADE_MAX_REMOVED } from "./city/fade-state";

export const FADE_TABLE_WIDTH = 256;

/** Vertex declarations: building index, fade table, flat fade varying. */
export const FADE_VERTEX_DECL = /* glsl */ `
#ifdef USE_FADE
attribute float aBid;
uniform sampler2D uFadeTable;
flat varying float vFade;
#endif
`;

/** Vertex body: reads the building's fade byte (0..1). */
export const FADE_VERTEX_READ = /* glsl */ `
#ifdef USE_FADE
int fadeId = int(aBid + 0.5);
vFade = texelFetch(uFadeTable, ivec2(fadeId & ${FADE_TABLE_WIDTH - 1}, fadeId >> 8), 0).r;
#endif
`;

/** Fragment declarations, including the 4x4 Bayer threshold (same numbers as `BAYER4` in fade-state.ts). */
export const FADE_FRAGMENT_DECL = /* glsl */ `
#ifdef USE_FADE
flat varying float vFade;
float bayer4(vec2 p) {
  const float B[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
  ivec2 q = ivec2(mod(floor(p), 4.0));
  return (B[q.y * 4 + q.x] + 0.5) / 16.0;
}
#endif
`;

/** Discards faded pixels except outline pixels; `edgeExpr` is a float expression, 1 near an edge. */
export function fadeDiscardCode(edgeExpr: string): string {
  return /* glsl */ `
#ifdef USE_FADE
if (vFade > 0.0 && (${edgeExpr}) < ${FADE_EDGE_KEEP.toFixed(2)} && bayer4(gl_FragCoord.xy) < vFade * ${FADE_MAX_REMOVED.toFixed(2)}) discard;
#endif
`;
}

/** Brightens kept outline pixels of a faded building. `target` is a vec3 lvalue. */
export function fadeEdgeBrightCode(edgeExpr: string, target: string): string {
  return /* glsl */ `
#ifdef USE_FADE
if (vFade > 0.0 && (${edgeExpr}) >= ${FADE_EDGE_KEEP.toFixed(2)}) ${target} *= ${FADE_EDGE_GAIN.toFixed(2)};
#endif
`;
}

export type FadeTable = {
  texture: DataTexture;
  /** One byte per texel; write here, then set `texture.needsUpdate`. */
  bytes: Uint8Array;
  width: number;
  height: number;
};

/** R8 table for `count` buildings (at least 1 row). */
export function createFadeTable(count: number): FadeTable {
  const width = FADE_TABLE_WIDTH;
  const height = Math.max(1, Math.ceil(Math.max(0, count) / width));
  const bytes = new Uint8Array(width * height);
  const texture = new DataTexture(bytes, width, height, RedFormat, UnsignedByteType);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, bytes, width, height };
}

/** Shared uniform object of the roof material; `value` is set when a table exists. */
export type FadeUniform = { value: DataTexture | null };

/**
 * Patches a Lambert roof material with the fade code (vertex read, fragment dither). The code compiles only
 * while `material.defines.USE_FADE` is set. Uses the roof geometry's `aBid` and `aEdge` attributes.
 */
export function patchRoofFade(material: MeshLambertMaterial, uniform: FadeUniform): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFadeTable = uniform;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FADE_VERTEX_DECL}\n#ifdef USE_FADE\nattribute float aEdge;\nvarying float vEdge;\n#endif`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${FADE_VERTEX_READ}\n#ifdef USE_FADE\nvEdge = aEdge;\n#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FADE_FRAGMENT_DECL}\n#ifdef USE_FADE\nvarying float vEdge;\n#endif`)
      .replace("void main() {", `void main() {\n${fadeDiscardCode("vEdge")}`)
      .replace("#include <opaque_fragment>", `#include <opaque_fragment>\n${fadeEdgeBrightCode("vEdge", "gl_FragColor.rgb")}`);
  };
  material.customProgramCacheKey = () => "roof-fade";
}

/** Switches the compile-time fade define of a material on or off. */
export function setFadeDefine(material: { defines?: Record<string, unknown> | undefined; needsUpdate: boolean }, on: boolean): void {
  const d = { ...(material.defines ?? {}) };
  if (on) d.USE_FADE = "";
  else delete d.USE_FADE;
  material.defines = d;
  material.needsUpdate = true;
}
