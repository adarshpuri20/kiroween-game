// Window constants of the city wall shader. The shader strings live in wall-shader.ts (split out in
// visual-gothic-tracking task 2.2) and are re-exported here so existing imports keep working.
import { BAY_WIDTH as CITY_BAY_WIDTH } from "./city/windows";

export { CITY_WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER } from "./wall-shader";

/** Warm yellow of a lit window. */
export const WINDOW_LIT_RGB: readonly [number, number, number] = [1, 0.81, 0.36];
/** Metres per bay along the wall. */
export const BAY_WIDTH = CITY_BAY_WIDTH;
