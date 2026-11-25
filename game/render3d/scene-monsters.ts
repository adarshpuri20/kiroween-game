// Per-frame placement of the four monsters (moved out of scene.ts, which is at its line cap, for task 2.5).
// A released monster is placed on the street as before. A monster that waits for its release is inside the castle
// (nothing drawn) or flying along a leap or return arc (characters-feel-world H.4, Requirements 19, 21).
import { positionToXY } from "../../planner/maze-index";
import { interpolatedXY } from "../render/interpolate";
import { headingDelta } from "../render/wrap-model";
import type { GameState } from "../sim/state";
import { applyWolfyForm } from "./actor-meshes";
import { flashOn, nextFacing, wobble, wolfyMaterial } from "./actors";
import { applyWalk } from "./characters/gait/walk-apply";
import type { ActorKind } from "./characters/pose";
import { landingScale } from "./castle/leap-arc";
import { trackIntroReleases } from "./castle/intro-release";
import { markTeleport } from "./castle/leap-render";
import { stepLeapSlot } from "./castle/leap-slot";
import { monsterFootprint, monsterForm } from "./monster-rigs";
import {
  ACTOR_REFERENCE_HEIGHT_M, actorScaleFactor, discColour, MONSTER_DISC_COLOURS,
} from "./readability";
import { smoothedActor } from "./scene-motion";
import type { SceneHandle } from "./scene"; // type only: no import cycle at run time
import { setSilhouetteColour, silhouetteColour } from "./actor-silhouettes";
import { normaliseAngle } from "./smooth-motion";
import { hideSpotlight, writeActorDisc } from "./spotlights";
import { writeDisc } from "./ground-discs";
import { toScene, type Vec3 } from "./world";

export const MONSTER_KINDS: readonly ActorKind[] = ["wolfy", "drac", "mummie", "franky"];

/** Actor scale from the stored view (1 before the first fit). */
export function actorFactor(h: SceneHandle, x: number, z: number, height: number, footprintM: number): number {
  const v = h.view;
  return v ? actorScaleFactor(v.pose, v.canvas, x, z, height, footprintM) : 1;
}

/** Nothing of monster `i` is drawn: no body, face, outline, blob, disc or pool (it is not in the round or is in the castle). */
function hideMonster(h: SceneHandle, i: number): void {
  h.monsters[i]!.root.visible = false;
  writeDisc(h.discs, i + 1, 0, 0, 0, MONSTER_DISC_COLOURS[i]!);
  hideSpotlight(h.discs, MONSTER_KINDS[i]!);
}

/**
 * Places the four monsters for this frame and records in `h.castle.leaps.anyActive` whether any is in the air.
 * Reads the states, never writes them.
 */
export function updateMonsters(
  h: SceneHandle, prev: GameState, state: GameState, alpha: number, reduceMotion: boolean, tick: number, hold: boolean,
): void {
  const rate = h.config.tickRate;
  const ct = state.tick + alpha;
  const tSec = ct / rate;
  const leaps = h.castle.leaps;
  let anyAir = false;
  for (let i = 0; i < h.monsters.length; i++) {
    const rig = h.monsters[i]!;
    const mon = state.monsters[i];
    if (!mon) { hideMonster(h, i); continue; }
    const slot = leaps.slots[i]!;
    stepLeapSlot(slot, state, i, h.config, h.castle.placement, ct, reduceMotion, h.actors[i + 1]!);
    if (slot.phase === "inside") {
      hideMonster(h, i);
      markTeleport(h, i + 1);
      continue;
    }
    const air = slot.phase === "leap" || slot.phase === "return";
    anyAir ||= air;
    rig.root.visible = true;
    let fp: Vec3;
    let face: number;
    let moving: boolean;
    if (air) {
      fp = { x: slot.pos.x, y: slot.pos.y, z: slot.pos.z };
      face = nextFacing(h.facing.monsters[i]!, { x: slot.dx, y: -slot.dz });
      moving = false;
      const m = h.motion[i + 1]!;
      m.yaw = normaliseAngle(face); // the follower snaps when the arc ends (`ready` is false)
      m.x = fp.x;
      m.z = fp.z;
    } else {
      const f = interpolatedXY(h.index, prev, state, i, alpha);
      const before = positionToXY(h.index, (prev.monsters[i] ?? mon).pos);
      const after = positionToXY(h.index, mon.pos);
      face = nextFacing(h.facing.monsters[i]!, headingDelta(before, after)); // zero across a wrap: no spin
      fp = smoothedActor(h, i + 1, toScene(f.x, f.y, 0), face, tSec, state.resetEpoch, reduceMotion, hold);
      moving = before.x !== after.x || before.y !== after.y;
    }
    h.facing.monsters[i] = face;
    if (i === 0) h.facing.wolfy = face;
    rig.root.position.set(fp.x, fp.y, fp.z);
    rig.root.rotation.y = h.motion[i + 1]!.yaw;
    const form = monsterForm(state, i, h.config, reduceMotion);
    const lit = flashOn(state.timers.frightened, rate, tick, reduceMotion);
    applyWolfyForm(rig, form, wolfyMaterial(form, lit, reduceMotion));
    const foot = monsterFootprint(i, form);
    const factor = actorFactor(h, fp.x, fp.z, ACTOR_REFERENCE_HEIGHT_M, foot);
    if (air) markTeleport(h, i + 1); // arc start and every arc frame: a standing pose, no gait on the way
    applyWalk(h.walks[i + 1]!, rig, h.travel, i + 1, { x: fp.x, z: fp.z, yaw: h.motion[i + 1]!.yaw, turnYaw: face,
      factor, form, held: hold, moving, reduceMotion, tick, tSec });
    if (air) markTeleport(h, i + 1); // arc end: the next frame snaps the follower and re-plants the feet
    const wob = form === "frightened" || form === "frightenedFlash" ? wobble(tick, reduceMotion) : 0;
    rig.inner.scale.set(factor * (1 + wob), factor, factor * (1 - wob));
    const colour = i === 0 ? discColour("wolfy", form) : discColour("monster", form, MONSTER_DISC_COLOURS[i]);
    const land = landingScale(ct, slot.landedRt, slot.landedDur, reduceMotion);
    const at = air && land > 1 ? h.castle.placement.denEntryScene : fp; // the landing beat pulses the Den_Entry disc
    if (air && land <= 1) {
      // Airborne over empty space: no disc or pool (Gate H finding 4). Only the Den_Entry landing pulse is drawn, and
      // that is on the street.
      writeDisc(h.discs, i + 1, 0, 0, 0, MONSTER_DISC_COLOURS[i]!);
      hideSpotlight(h.discs, MONSTER_KINDS[i]!);
    } else {
      writeActorDisc(h, MONSTER_KINDS[i]!, form, at, foot, factor, colour, tick, reduceMotion, land);
    }
    setSilhouetteColour(h.silhouettes, i + 1, silhouetteColour(MONSTER_KINDS[i]!, form, MONSTER_DISC_COLOURS[i]!));
    h.actors[i + 1] = fp;
  }
  leaps.anyActive = anyAir;
  trackIntroReleases(h.castle.intro, state, h.config, 1, ct); // 2.7: prompt when a monster lands (released flips true)
}
