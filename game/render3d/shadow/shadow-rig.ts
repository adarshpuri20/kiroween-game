/**
 * Applies a ShadowConfig to the renderer and the moon light (visual-gothic-tracking task 2.1,
 * Requirements 2.1, 2.2, 2.7, 2.10). Flags and light settings only: it never touches geometry.
 *
 * Spike S1 (three 0.187): with `shadowMap.autoUpdate = false`, WebGLShadowMap.render returns early unless
 * `shadowMap.needsUpdate` is true, and it clears that flag at the end of the pass. So one
 * `markShadowDirty` per frame draws the map once, in the first renderer.render call; the GTAO and bloom
 * renders that follow do not redraw it.
 */
import { PCFShadowMap, type DirectionalLight } from "three";
import { SHADOW_CAMERA_MASK } from "../actor-silhouettes";
import type { ShadowConfig } from "./shadow-config";

/** The part of WebGLRenderer this module touches (a stub in tests). */
export type ShadowRenderer = {
  shadowMap: { enabled: boolean; autoUpdate: boolean; needsUpdate: boolean; type: number };
};

export function applyShadowTier(gl: ShadowRenderer, light: DirectionalLight, config: ShadowConfig): void {
  gl.shadowMap.enabled = config.enabled;
  gl.shadowMap.type = PCFShadowMap; // soft in three 0.187; PCFSoftShadowMap was removed
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.needsUpdate = false;
  light.castShadow = config.enabled;
  const shadow = light.shadow;
  if (!config.enabled) {
    // Free the map when shadows go off; it is recreated by three on the next enabled render.
    if (shadow.map) {
      shadow.map.dispose();
      shadow.map = null;
    }
    return;
  }
  if (shadow.mapSize.x !== config.mapSize || shadow.mapSize.y !== config.mapSize) {
    if (shadow.map) {
      shadow.map.dispose();
      shadow.map = null;
    }
    shadow.mapSize.set(config.mapSize, config.mapSize);
  }
  const cam = shadow.camera;
  cam.layers.mask = SHADOW_CAMERA_MASK; // MAIN casters plus the shadow-only Actor silhouettes (Spike S2)
  const f = config.frustum;
  cam.left = f.left;
  cam.right = f.right;
  cam.top = f.top;
  cam.bottom = f.bottom;
  cam.near = f.near;
  cam.far = f.far;
  cam.updateProjectionMatrix();
  light.position.set(config.lightPosition.x, config.lightPosition.y, config.lightPosition.z);
  light.target.position.set(config.target.x, config.target.y, config.target.z);
  light.target.updateMatrixWorld();
  shadow.bias = config.bias;
  shadow.normalBias = config.normalBias;
  shadow.radius = config.radius;
}

/** Requests one shadow-map draw in the next renderer.render call. Call once per frame at High and Medium. */
export function markShadowDirty(gl: ShadowRenderer): void {
  gl.shadowMap.needsUpdate = true;
}
