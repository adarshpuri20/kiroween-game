/**
 * Chosen Triangle_Lever settings (visual-city-shape tasks 14.3 and 17.2, Requirements 14.1 to 14.4).
 *
 * Measured on the real `maze/presets/gaslamp.buildings.json` (173 clipped footprints, 1,409 wall segments,
 * 158 trees). The first rung of the fixed ladder, facade F0 with all trees and all footprints, fits every cap
 * on the built scene at all three tiers (High 245,689 triangles and 74 calls, Medium 218,157 and 59, Low
 * 193,097 and 35). See design.md, Measured results.
 */
import type { Detail } from "./budget-model";

export const DETAIL: Detail = Object.freeze({ facade: 0, treeScale: 1, footprintKeep: 1 });
