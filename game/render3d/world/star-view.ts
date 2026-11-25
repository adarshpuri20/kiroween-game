// Re-lays the stars out after each camera fit (task 17.5): keeps them clear of the HUD boxes and of the projected map,
// surroundings and castle. Same pattern as `placeMoonForView`; called from `applyView` (resize and fit only, not per frame).
import type { InstancedMesh, Scene } from "three";
import type { CanvasSize } from "../../render/layout";
import type { CameraPose } from "../camera";
import type { Vec3 } from "../world";
import { driftHull, hudBoxes, surroundingsBox } from "./moon-placement";
import { placeStars } from "./star-field";

export function placeStarsForView(
  scene: Scene, pose: CameraPose, canvas: CanvasSize, slabPoints: readonly Vec3[], castlePoints: readonly Vec3[],
): void {
  const stars = scene.getObjectByName("stars") as InstancedMesh | undefined;
  if (!stars) return;
  const hulls = [
    driftHull(pose, canvas, slabPoints), driftHull(pose, canvas, castlePoints), driftHull(pose, canvas, surroundingsBox(slabPoints)),
  ];
  placeStars(stars, canvas, hudBoxes(canvas), hulls);
}
