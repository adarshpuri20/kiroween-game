# Clarity checklist (characters-feel-world, P3, Requirement 26)

Forest's rule: prioritise clarity over complexity. Players should always know what they are looking at and where to go next.

Claude applies this list in every group's browser gate. Kiro applies it in its self-review. Each line has a "measured value or n/a" field. A value marked "pending" is not measured yet and is not a pass.

**Rule (Requirement 26.4): a new visual effect adds a line for itself to this file**, with its own measured value or "n/a", in the same task that adds the effect.

Last updated: task 8.15. Groups checked so far: C, M, S, P, and R4 (portal markers in the renderer). The portal wrap effect (8.16) is not built yet.

| # | Item | Measured value or n/a | Backed by |
|---|------|-----------------------|-----------|
| 1 | No overlapping HUD elements at 1536x864 and 1920x1080 (element boxes pairwise disjoint) | Disjoint at both sizes in five scenes: playing, countdown, death beat (text and band), and the settings/menu/result panel. Boxes: HUD rows and agents badge from `hudRects`/`badgeRect`; announcer banner from CSS (top 72 px, below the HUD rows, which end at y = 72); respawn text and countdown number centred on the canvas overlay; panel at its max 60% x 70%. Banner and respawn text are 72 px and about 300 px apart vertically. Eye check at the browser gate: pending. | `tests/game/render/hud-layout.test.ts` |
| 2 | Edible items are bone white `#fff3d6` (at least 2.5:1 over lane paint, at least 3:1 over the street core) and pumpkin orange `#ff9a3c`; no other pickup-sized element uses those colours | Bone over marking `#9a9680`: 2.70 (limit 2.5). Bone over street core: at least 3:1 (pinned by `SPRITE_COLOURS`). No other palette, actor, disc, spotlight, city or UI colour equals either edible colour (about 100 colours checked). Wolfy fur `#e54f00` is 8.2 degrees of hue from pumpkin (limit 8). Woody's disc `#fff1d6` differs from bone by 2 in the green channel; it is a ground disc under Woody, not a pickup, and it is not bone. Portal pad violet `#7f6ec0` (task 6.1) (`PORTAL_PAD`, baked, not bloomed) and portal glow cyan `#52d9ff` (`PORTAL_GLOW_COLOUR`): neither equals bone or pumpkin (hue 252 and 190 degrees, against bone 40 and pumpkin 29); the pad is street paint, the glow a ground disc. | `tests/game/render/palette.test.ts`, `tests/game/render/hud-layout.test.ts`, `tests/game/render3d/characters/wolfy.test.ts` |
| 3 | No lane paint within 3.0 m of a bone (P1); one bone row per street (P2) | Nearest paint to a bone: 3.84 m for lane dashes, 3.02 m for crosswalks, 3.01 m for the portal pad (limit 3.0; the pad slides inward past bones like a crosswalk, none dropped on Gaslamp). One bone row per street on Gaslamp, with the shadowed corridor skipped by `placeTreats`. | P1 and P2 tests in `tests/game/sim/treat-walk.prop.test.ts` and the maze shadow property |
| 4 | No effect hides a bone, a street or an actor; portal glows are ground discs at `DISC_RENDER_ORDER` 10 with peak alpha at most 0.35 | Announcer banner: top 72 px, clear of both HUD rows; the centre is left to the respawn text and the result panel (respawn text centred, banner never over it). Tension tint: lime edge vignette, alpha at most 0.85 at the screen edge, centre clear (`TENSION_ALPHA_MAX`). FC4 bloom share: 0.0120 at 1536x864, 0.0129 at 1920x1080 (limit 0.02; browser FC4 pending; the portal pad and glow are not on the bloom layer). Portal glow (task 8.15): steady alpha 0.18 measured from the live scene (`PORTAL_GLOW_ALPHA`, limit 0.35), radius 5 m (`PORTAL_GLOW_RADIUS_M`, task 6.1), an instance of the `groundDiscs` mesh at `DISC_RENDER_ORDER` 10 with depth test off, drawn after the lamp pools and before the actor discs, spotlights and pickups. | `tests/game/render3d/f4-cpu-checks.test.ts`, `tests/game/render/hud-layout.test.ts`, `tests/game/render3d/portal-markers.test.ts` |
| 5 | Under Reduce_Motion nothing flashes, pulses or scales; every cue is still readable as a static marker | Tension: `heartbeatAlpha` returns 0 under Reduce_Motion and only the static tint stays. Panel and button transitions are off. Portal markers (task 8.15): the pad is static paint and the glow has a steady alpha, so nothing moves or flashes and Reduce_Motion changes nothing. | `tests/game/render3d/proximity-tension.test.ts` (Property 7) |
| 6 | The frame stays stylised and hand-crafted: no new texture, no new post-process pass | No new texture or post-process pass recorded in groups C, M, S, P. The tension vignette and bloom use the existing passes. Browser gate confirmation: pending. | Review of the task notes |

## How to add a line

1. Name the effect and the task that adds it.
2. Say what it could hide or compete with (a bone, a street, an actor, a HUD box).
3. Record the number that shows it does not (an alpha, a distance, a box gap), or write "n/a" and why.
4. Name the test or the browser-gate check that backs it.
