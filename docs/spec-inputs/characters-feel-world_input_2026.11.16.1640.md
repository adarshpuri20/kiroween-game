# Spec input: characters, feel and world (2026-11-16 16:40 PT)

Spec name: `characters-feel-world`. Written by Claude from Forest's playtest notes (2026-11-16 16:26) and Claude's measured baseline on NVIDIA. Steering `look-and-feel.md` and `product.md` were updated the same day with the 13+ direction.

## Forest's notes (verbatim)

> once ready i would suggest drac build and character building.
> movements are not smooth when turning, need more ghost prompt light and sounds effects required, when chase becomes close effects required accordingly,
> each agent ghost need to be redesigned do not look like ghost, the death is not smooth and right away, it looks like when the woody dies it takes time to game over. wolfie looks similar to woody, Make the character look more evil, this is not toddler game, more like 13+ aged. more refined. moon needs refinement, fill surroundings such as this look like a hovering piece of land in space with, should look 3d map itself, stars need to be refined right now look dots

## Forest's decisions (2026-11-16 16:30)

- **Monster look: monster first, ghost-like accents (Forest, 16:34: "they should be monster, with ghost like features, more leaning to monster").** The body reads as a solid monster; ghostly features are accents only (spectral trail, eye and edge glow, slight translucency at the trailing edges). Solid, menacing full-body monsters (hunched werewolf, gaunt vampire in a high-collar cape, bandaged mummy, stitched brute) with a spectral trail and glow. No bell-shaped arcade-ghost bodies.
- **Kiro builds the whole list as one spec.** Order of work below.
- **Audience 13+.** More evil and more refined, not cute. No gore. Original designs only (ip-rules).

## Forest's decisions (2026-11-16 16:35)

- **Audio is generated in code** (WebAudio synthesis), so there are no audio files and no licences to track. This closes the open question.
- **Death and respawn use the MOBA style of League of Legends and Dota 2** (the feel, not their assets):
  - On catch: a short hit-stop (about 0.2–0.3 s), then Woody's death animation, while the screen desaturates to greyscale with a dark vignette (the "you are dead" grey screen both games use).
  - A large respawn countdown on screen ("Respawning in 3 … 2 … 1"), then colour snaps back and control returns. The total time from catch to control should feel no longer than today (Kiro proposes the exact split).
  - **An announcer calls it with a grainy voice.** The lines are original, never Riot's or Valve's wording or recordings (ip-rules). Examples to refine: on catch "Woody has fallen."; with one life left "Last life."; on game over "The hunt is over."; also on stage clear and on eating a monster (an original kill-streak-style call). Kiro proposes the line set.
  - The grain comes from code. Claude suggests the browser's speechSynthesis (low pitch, slower rate) with a WebAudio crackle-and-rumble layer played under it, and an on-screen banner with the same text as a fallback, since speechSynthesis voices vary by OS and cannot be routed through WebAudio. If Kiro finds a better code-only way (for example a formant or vocoder synth), it proposes it in the design. Settings: announcer on/off, plus master volume and mute. No audio before the first user gesture.
  - Game over (last life): the same beat, then a "defeat"-style banner in original wording, with no dead wait.
- These replace requirement M3's wording and the two open questions.

## Forest's decision (2026-11-16 16:38): the monsters' castle

> give the ghost a home where they come out one at a time and introduce with floating prompts with tag lines or something, the start home for monster or ghost should be a castle not part of map sort attached to it

- **H1 Castle home.** The monsters' Den becomes a gothic castle that sits outside the street grid, attached to the map edge (for example joined by a short bridge or gate road to one maze node), instead of a spot inside the maze. It is the most detailed building in the scene and a focal point; it stays within the caps.
- **H2 One at a time.** At round start the monsters leave the castle gate one at a time, in a fixed order with a gap Kiro proposes.
- **H3 Introductions.** As each monster emerges for the first time in a round, a floating prompt above it shows its name and an original tagline (for example "Wolfy — the hunger never sleeps"; Kiro proposes the set, original wording only), and the announcer can speak it. Introductions are shorter or skipped on later lives and stages. Respect Reduce_Motion.
- **H4 Returning.** An eaten monster returns to the castle and re-emerges from the gate.
- **Sim impact (Kiro to design and report):** the Den location and the route from the castle to the maze entry node change sim data (`monster-state`, `release`, and the maze den node). Keep the maze graph rules and the tests valid. Keep the monster agents' (MCP) view correct. If moving the Den into a castle off the grid changes gameplay balance (release timing, return path length), say so in the design.
- **Why it is outside (Forest, 16:45): to be map-agnostic and to load cleanly.** The castle is one prefab that is the same for every neighbourhood (Gaslamp now, any address later). It attaches automatically to a boundary node of whatever maze is loaded, so no maze needs a den carved into its streets and the maze builder no longer reserves den space. Requirements: (a) the castle prefab and its attachment work for any valid maze, tested with Gaslamp plus at least two generated or test mazes; (b) the attachment node and the gate road are chosen deterministically from the maze alone; (c) removing the in-maze den keeps every maze-core rule and test valid, or the design states which rule changes and why; (d) the castle loads with the scene with no extra network fetch, and the scene build time stays within its 1,500 ms ceiling.
- **The castle hovers (Forest, 16:48): "monster home is sort of a hover, as it is used not all time, and this fades in background, monster jump out".** This replaces the bridge or gate road idea:
  - the castle floats in the sky beside the map (off the slab, in the background), not on the ground;
  - most of the time it is faded and dim in the background, blending into the night; it brightens and comes forward (glow, light) only when it is in use, when a monster is released or returns;
  - monsters **jump out** of the castle and land at the Den_Entry junction (an arc leap with a landing beat), so no gate road is needed;
  - an eaten monster flies or drifts back up into the castle and later jumps out again;
  - this stays map-agnostic: the castle position is derived from the map bounds and the Den_Entry junction (which should be a boundary junction), and the leap arc must not pass through tall buildings badly (fade or the occlusion rules apply);
  - it must not hurt the FC checks or the caps, and it fades with the background fog.
- **Order:** do H after C and before M.

## Order of work (Forest: "drac build and character building" first)

1. **Characters (C)**, then **Castle home (H)**: Drac first (this absorbs Spec C task 15: D1 readability, footprint table, silhouette IoU), then Wolfy, Mummie, Franky and Woody.
2. **Motion and death (M):** smooth turning and a death beat.
3. **Chase tension, light and sound (S).**
4. **World (W):** surroundings, moon and stars.

## Baseline measured by Claude (2026-11-16 16:30, Chrome on NVIDIA RTX 2060, 60 fps, 1080x1785 viewport, round in progress)

- Frame checks with the monsters out of the den: FC1 2.45, FC2 1.95, FC4 0.10%. FC5: Woody 6.71, Wolfy 3.50, **Drac 3.04 F**, Mummie 3.20, Franky 5.25. Wolfy and Mummie pass with little margin.
- Working tree on `wip/spec-c-2026-11-15` (47497a6): tsc clean; vitest 2,146 pass, **2 fail** from the half-done Drac task: `footprint-table.test.ts` (Drac 10.5 m against the frozen 9 m) and `readability/silhouette.test.ts` (front/back IoU).
- Screenshots: actors are small, rounded and cute at gameplay zoom; Wolfy (red-amber) and Woody (warm white/tan) read as similar blobs. The moon is a flat disc with a blue halo ring. Stars are single pixels. The city sits on a slab floating in a purple void.

## Diagnosis from the code (for Kiro to confirm)

- **Turning snaps.** `game/render3d/actors.ts` `nextFacing()` returns `atan2(heading)` directly, and `scene.ts` lines 233 and 260 apply it every frame, so every 90° turn is instant. Position likely also turns a hard corner at junctions.
- **Death has no beat.** `game/sim/screens.ts` `loseLife()` resets positions at once and starts the 3-step countdown (`config.ts` `countdownSteps: 3`). On screen, Woody vanishes instantly and then the game waits about 3 s. That is the "not smooth, right away, then takes time" Forest saw. At 0 lives it goes straight to `gameOver`.
- **No audio.** There is no audio module (no AudioContext anywhere in `game/`).

## Requirements to draft (EARS, numbered; Kiro words them)

### C: Characters
- C1 Each monster is a recognisable, menacing full-body silhouette at gameplay zoom: Wolfy a hunched werewolf with a muzzle, ears, claws and a crouched stance; Drac a gaunt vampire with a high-collar cape; Mummie a bandaged figure with trailing wraps; Franky a stitched brute with heavy shoulders and bolts. Each has glowing eyes and a spectral trail or glow in its own colour (Woody warm white/tan, Wolfy red-amber, Drac violet, Mummie sand gold, Franky electric blue, frightened cyan).
- C2 No bell-shaped bodies.
- C3 Wolfy vs Woody: a measurable silhouette difference (mask IoU at gameplay zoom at most a threshold Kiro proposes) plus a hue difference.
- C4 Woody stays a hero puppy, refined (cleaner form, less toy-like), and must not read as a monster.
- C5 FC5 ≥ 3:1 for every actor at every tier with the monsters out of the den, with a margin Kiro proposes (Drac is 3.04 today).
- C6 Animation: idle, run cycle, and a chase lean for monsters. Respect Reduce_Motion.
- C7 Fix the two red tests: update the frozen footprint table on purpose, with the change reported, and meet the silhouette IoU rule.

### M: Motion and death
- M1 Facing turns smoothly (angular damping, about 80–150 ms per 90°). The sim stays on the grid; only the render smooths. Instant under Reduce_Motion.
- M2 Cornering: the render position follows a short arc through junction turns, without changing sim positions or collisions.
- M3 Death beat: on catch, a short readable beat (about 0.8–1.2 s; Kiro proposes): freeze, Woody's caught animation, camera nudge or flash. Then reset with a shorter countdown, so the total from catch to control is no longer than today. On the last life, the same beat leads straight into game over with no dead wait.

### S: Chase tension, light and sound
- S1 Monster lights: brighter tracking spotlight and eye glow per monster ("more ghost light"), within FC4 ≤ 2%.
- S2 Proximity tension driven by the nearest active monster's path distance to Woody: vignette tint and pulse, a light heartbeat, and a stronger effect as distance shrinks. Respect Reduce_Motion and the accessibility settings.
- S3 Sound effects through WebAudio: footsteps or pickups, power pickup, monster near (a rising sting tied to S2), catch/death, frightened, eat monster, stage clear and game over. Original or CC0 assets only, each with its licence recorded in the README. A mute toggle and volume in settings. No audio before the first user gesture.

### W: World
- W1 The slab no longer reads as a floating piece of land in space: the map continues past the playable maze as darker low-detail city blocks, roads or terrain fading into fog, toward the horizon. Low cost; inside the caps.
- W2 Moon: a refined 3D moon (sphere with a surface texture, a soft halo and a light glow) instead of a flat disc.
- W3 Stars: varied size and brightness, a soft twinkle (off under Reduce_Motion), and a few brighter stars instead of single-pixel dots.

## Constraints

- Caps: 80 draw calls and 250,000 triangles at every tier (High was at about 79 calls in Spec C, so reuse or merge meshes). No bundle cap; report the bundle size.
- FC1 ≥ 2.0, FC2 ≥ 1.3, FC4 ≤ 2%, FC5 ≥ 3:1 at every tier stay green (`docs/frame-checks.md`).
- Every visual task ends with a live-path check (a real `buildScene` test that the new data is in the scene graph), because Spec C twice passed its tests while nothing changed on screen.
- Claude runs a browser gate (a pixel-diff against the previous gate) after each group, C, M, S and W.
- Definition of done per task: `npx tsc --noEmit` clean, full `npm test` green, and triangle and draw-call totals per tier.
- Spec C tasks 13 (final budget) and 14 (final checkpoint) are folded into this spec's final checkpoint.

## Open questions for Forest (do not decide them)

- None from Claude. The audio source and the death and countdown style were decided on 2026-11-16 at 16:35 (above). Kiro may add its own.
