// Hand-over slot for the development-only `?look=old|new` flag (task 15.10). Holds two empty function slots and no
// look values. Callers use it only inside `import.meta.env.DEV` branches, so a production build drops the calls and
// this module. The old look itself lives in game/render3d/dev-look.ts, which only dev code imports.
import type { QualityTier } from "../quality/tier-selector";
import type { ActorTierTarget } from "./tier-boost";

export type DevLookSlot = {
  /** Called at the end of `setActorTier`. */
  tier?: (h: ActorTierTarget, tier: QualityTier) => void;
  /** Called at the end of `setFaceAtlas` with the per-cell gains. */
  atlas?: (gains: Float32Array) => void;
};

export const devLookSlot: DevLookSlot = {};
