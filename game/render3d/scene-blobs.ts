// Contact blob placement for the scene (moved out of scene.ts to keep it under the line cap).
import type { GameState } from "../sim/state";
import { BLOB_COUNT, hideBlob, writeBlob } from "./contact-blobs";
import { monsterFootprint } from "./monster-rigs";
import { WOODY_FOOTPRINT_M } from "./characters/woody";
import type { SceneHandle } from "./scene"; // type only: no import cycle at run time

import { isAirborne } from "./castle/leap-arc";

const BLOB_PUMPKIN_DIAMETER_M = 3;
const PUMPKIN_BLOB_SLOT = 5;

/** Moves the nine contact blobs: five actors, then up to four pumpkins that are still on the map. */
export function updateBlobs(h: SceneHandle, state: GameState): void {
  const w = h.woody.root.position;
  const scale = h.blobs.actorScale; // per tier (contact-blobs.ts BLOB_ACTOR_SCALE_BY_TIER)
  writeBlob(h.blobs, 0, w.x, w.z, WOODY_FOOTPRINT_M * h.woody.inner.scale.x * scale);
  for (let i = 0; i < h.monsters.length; i++) {
    const rig = h.monsters[i]!;
    // A monster in the air (leap or return flight) is over empty space, so its blob is hidden until it lands.
    if (!rig.root.visible || isAirborne(h.castle.leaps.slots[i]?.phase)) { hideBlob(h.blobs, i + 1); continue; }
    const p = rig.root.position;
    writeBlob(h.blobs, i + 1, p.x, p.z, monsterFootprint(i, "active") * rig.inner.scale.z * scale);
  }
  const base = h.props.powerUps.base;
  for (let k = 0; k < BLOB_COUNT - PUMPKIN_BLOB_SLOT; k++) {
    const b = base[k];
    if (!b || state.powerUpsTaken[k]) hideBlob(h.blobs, PUMPKIN_BLOB_SLOT + k);
    else writeBlob(h.blobs, PUMPKIN_BLOB_SLOT + k, b.x, b.z, BLOB_PUMPKIN_DIAMETER_M * h.pickupScales.powerUp);
  }
}
