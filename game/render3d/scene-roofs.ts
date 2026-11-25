// Tier change for the two roof meshes (visual-gothic-tracking task 5.3, Requirement 4.9).
import { DETAIL } from "./city/detail-config";
import { buildRoofSet } from "./city/roof";
import type { Ring } from "./city/ring";
import { roofInputs } from "./city/scene-city";
import { buildSurroundings } from "./city/surroundings";
import type { QualityTier } from "./quality/tier-selector";
import type { SceneHandle } from "./scene";
import { refreshFadeRises } from "./scene-fade";
import { mergeRoofGeometry, roofGeometry } from "./scene-geometry";

/**
 * Rebuilds only the two roof buffers when the tier's roof allowance differs from the built one.
 * Shadows on or off never come here (they touch renderer and light flags only).
 */
export function rebuildRoofsForTier(h: SceneHandle, tier: QualityTier): void {
  const city = h.data.city;
  if (!city || !h.roofs || !h.roofShadow || h.roofTier === tier) return;
  const set = buildRoofSet(roofInputs(city.footprints), h.seed, DETAIL, tier, h.data.slab.outline as Ring);
  city.roofs = set.coarse;
  city.roofDetail = set.detail;
  city.roofStats = set.stats;
  city.roofRises = set.rises;
  refreshFadeRises(h.fade, city);
  h.roofs.geometry.dispose();
  h.roofShadow.geometry.dispose();
  const coarse = roofGeometry(set.coarse);
  const around = buildSurroundings(h.slabBox, h.seed, tier, city.footprintRings.length); // null at Low
  h.roofs.geometry = mergeRoofGeometry(coarse, roofGeometry(set.detail), around);
  h.roofShadow.geometry = coarse; // shadow-only twin keeps the coarse roofs as the only shadow caster
  h.roofTier = tier;
}
