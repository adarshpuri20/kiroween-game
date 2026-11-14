// Material swap for the bloom render (design.md, "Selective_Bloom").
// Occluders (walls, roofs) are drawn with one shared black MeshBasicMaterial while the
// bloom target is rendered. The wall ShaderMaterial is not swapped by this class' callers:
// they leave it out of `occluders` and read `uBloomOnly` instead.
// The arrays are built once; apply() and restore() loop and allocate nothing.

import { MeshBasicMaterial } from "three";
import type { Material, Mesh } from "three";

export type BloomUniforms = { uBloomOnly: { value: number } };

export class MaterialSwap {
  readonly occluders: readonly Mesh[];
  readonly saved: (Material | Material[] | null)[];
  readonly blackMaterial: MeshBasicMaterial;
  private readonly uniforms: BloomUniforms;
  private applied = false;

  constructor(occluders: readonly Mesh[], uniforms: BloomUniforms) {
    this.occluders = occluders;
    this.uniforms = uniforms;
    this.saved = new Array<Material | Material[] | null>(occluders.length).fill(null);
    this.blackMaterial = new MeshBasicMaterial({ color: 0x000000, fog: false });
  }

  /** Swap every occluder to the black material and switch the wall shader to bloom-only. */
  apply(): void {
    if (this.applied) return;
    this.applied = true;
    const meshes = this.occluders;
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i]!;
      this.saved[i] = mesh.material;
      mesh.material = this.blackMaterial;
    }
    this.uniforms.uBloomOnly.value = 1;
  }

  /** Put every original material back and clear `uBloomOnly`. Safe to call when not applied. */
  restore(): void {
    const meshes = this.occluders;
    if (this.applied) {
      for (let i = 0; i < meshes.length; i++) {
        const original = this.saved[i];
        if (original != null) meshes[i]!.material = original;
        this.saved[i] = null;
      }
      this.applied = false;
    }
    this.uniforms.uBloomOnly.value = 0;
  }

  dispose(): void {
    this.blackMaterial.dispose();
  }
}
