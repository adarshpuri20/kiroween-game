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

## Forest's playtest notes (2026-11-17 14:37 to 14:38) and new order

> a map rule, once you go to farther end where road end in map it doesn't automatically spawns on the opposite side of map, woody should just appear on other side.
> Prioritize Clarity over Complexity … Players should always know what they are looking at and where to go next without guessing. Embrace current art trends: Lo-Fi Calm 3D (cozy designs), 2D + 3D hybrid design, or stylized and hand-crafted worlds rather than generic hyper-realism that strains performance.
> the two way street bones are not eatable on one way, make sure bones looks cleaner than street; right now street dashes visually overlap and sort of pollute the bones, difficult to tell which is which. still not smooth movement, the character walking and woody legs movements is not smooth at all.
> It's more so choppy turning.

### New order of work
C (finish the redesigns in progress; get green) → **M first after C, with turning top priority** → **P (pickups and street clarity, new)** → **R (edge wrap, new)** → H → S → W.

### M additions (choppy turning is Forest's top complaint)
- M1 and M2 stay: smooth facing (angular damping) and arc cornering at junctions in the render. Today `nextFacing()` snaps the yaw instantly. The sim already runs at 60 Hz with `interpolatedXY`, so the jerk is the instant 90° yaw snap plus the hard corner in position.
- M4 Walk cycle: Woody's legs and the monsters' gait animate smoothly. The phase advances with distance travelled (not with ticks or frames), with eased transitions between idle and run and through turns. No popping.
- M5 Measured smoothness: a test samples the rendered yaw and position across a junction turn at 60 fps and asserts there is no per-frame yaw step above a bound (Kiro proposes, about 15°) and no position kink. Claude will also check by playing in the browser.

### P: Pickups and street clarity (new)
- P1 Bones read cleaner than the street: no lane dash, crosswalk or kerb paint under or across a bone. Today `street-paint.ts` paints 2 m wide, 8 m centreline dashes, and bones sit on the same centreline. Fix it, for example by dropping centreline dashes on stretches that hold pickups, moving the paint off the pickup line, or giving bones a raised, outlined, gently glowing stylized look and dimming the dashes. The test: in the frame-check ID frame, no bone pixel is adjacent to a lane-marking pixel, plus a contrast rule between bone and dash.
- P2 "Two-way street bones are not eatable on one way": investigate and report. Every visible bone must lie on Woody's actual path and be collectable whichever way he travels the street. If bones are drawn where Woody does not pass (for example a lane offset, or both sides of a two-way street), fix it so that one clean row of bones sits exactly on the path.
- P3 Clarity rule (Forest): no overlapping UI or noise; the player always knows where they can go and what they can eat.

### R: Edge wrap (new map rule)
- R1 Where a street reaches the edge of the playable map and ends there, the end is a wrap portal: Woody (and the monsters, so the chase stays fair and the agents' graph stays correct) leaves through it and appears at the matching portal on the opposite side of the map.
- R2 Map-agnostic: portals are found and paired deterministically from the maze alone (boundary dead-end streets on opposite sides, paired by position along the edge). If a map has no suitable pair, there is no wrap. Test on Gaslamp plus 2 other mazes.
- R3 Sim change: add the portal links to the maze graph so the sim, the planner and the MCP agents all see them. Keep maze-core rules valid. Note that the maze builder currently removes dead ends shorter than 40 m (`maze/dead-ends.ts`), so boundary stubs may need keeping.
- R4 The visual: a short fade or portal glow at both ends, with the camera unchanged. Smooth and clear (Reduce_Motion: instant).

### Art direction (Forest, 14:37)
Clarity over complexity. Stylized, hand-crafted, cozy-but-menacing Halloween 3D (a Lo-Fi calm 3D, 2D + 3D hybrid feel), not hyper-realism. This applies to every group: the characters, the castle and the world.

## Forest's decision (2026-11-17 16:50): bigger characters
At gameplay zoom the redesigned actors are only about 25–40 px tall (gate D-C), so the menacing detail does not read. Forest chose **bigger characters**: scale Woody and all monsters up by about 1.4–1.6x, limited by street width so they stay on their street and do not visually merge into buildings. The whole maze stays visible (camera unchanged). Add this as the first item of group M (before the turning work), or as a C follow-up task; re-check FC5, the frozen footprint table (update it on purpose and report), the IoU rules and the caps.

## Forest's clarification (2026-11-17 19:20): lean, distinct shapes, not big and wide
Verbatim: "It's not about being big and wide, more so on lean and shapes are very distinguishable like league of legends."
What this means for the work:
- The goal of the M0 size change is readability, not bulk. Keep the 1.4x height from 3.11 and the slimmer forms; do not widen anyone again to win screen area.
- Each character needs its own shape language, readable as a solid black silhouette at gameplay zoom (a "squint test"), the way League of Legends champions are told apart by outline alone:
  - Woody (hero): rounded, soft forms (circles), compact and friendly.
  - Wolfy: hunched forward wedge (triangles): pointed ears, long snout, long arms ending in claws, digitigrade legs.
  - Drac: tall, thin vertical spike that flares at the cape hem (narrow top, sharp shoulders, wide hem).
  - Mummie: lean, stiff upright column with an asymmetric tilt and trailing wrap ends that break the outline.
  - Franky: square, blocky brute (rectangles): broad flat shoulders, small head, heavy arms; still lean through the legs.
- One signature feature per character must survive at small size (Wolfy's ears and claws, Drac's cape flare, Mummie's trailing wraps, Franky's square shoulders and bolts, Woody's round head and ears).
- Measure it: silhouette Mask_IoU between every pair of characters (not only Wolfy and Woody), in the side and front views, stays under the existing limits (side <= 0.35, north/south <= 0.8), plus the FC5 contrast >= 3.0.
- Order: this goes in as a shape-language pass after the M group (turning stays first, as Forest's top complaint), before group P.

## Forest's decision (2026-11-17 20:31): sounds and effects move up
Forest: "Sounds and other effects pending as well." Asked where group S should go, Forest chose **right after motion**. New group order: M (motion and death, including the shape-language pass and gate D-M) → S (brighter monster lights, chase-proximity tension, WebAudio synth sound effects, grainy announcer) → P (pickups and street clarity) → R (edge wrap portals) → H (castle and leap arcs) → W (world) → final checkpoint. The S group's design and definition of done are unchanged; only its start moves from "after gate H" to "after gate M", and P now starts after gate S. The death beat from M3 gets its announcer voice in S.4.

## Forest's confirmation (2026-11-17 21:54): different height and build
Verbatim: "I think it is fine to have each character have different height and build."
Context: the 3.23 first pass left monster-vs-monster side IoU at 0.46-0.65 because all four monsters shared similar frozen heights. Consequences:
- Monster heights are unfrozen (each character gets its own height).
- Build (body type) may differ too: footprints may change per character, including a modest widening where the build calls for it (Franky's brute shoulders), as long as every form stays under ACTOR_FOOTPRINT_CAP_M (28 m), the 1.4x factor and camera stay, and the draw-call and triangle caps hold. The "do not widen" note from 19:20 is about not making everyone big and wide for screen area; it does not forbid a broad build for one character.
- Targets for the 3.23 second pass: monster-vs-monster side IoU <= 0.50, Woody pairs <= 0.35, north/south <= 0.8, FC5 >= 3.0.

## Forest's direction (2026-11-18 01:23): big, clean monster faces from image art
Verbatim: "The face of these mosnter is the striking feature, make sure faces as bigger than then body itself and clean drawn likely drawn using Ai tools similar to a world modal tool not just code, captured the faces and loaded directly, what do you think?"
Follow-up answers (01:30): art source: "can we ask kiro to connect through MCP to HuggingFace, which one can use for free ? otherwise you can generate those using mcp hugging face and weload them for kiro to wire". Timing: right after the edge-wrap group R, before H (castle) and W (world).

What this means (group F, "Faces", inserted between R and H):
- Big-head proportions: each monster's head (and Woody's) is larger than its body, and the face is the main read at gameplay zoom. Bodies stay lean and keep the shape-language heights and builds.
- Face art is a set of 2D images generated with an open-licence model through the Hugging Face MCP server (preferred: FLUX.1-schnell, Apache-2.0, outputs usable in the project), front-facing, one consistent style, clean bold shapes and high contrast so they read at 40-80 px, transparent background. Original designs only: no existing characters, studios or franchises. Prompts, model id and licence are recorded in docs/ (asset provenance) and credited in the README.
- Wiring: one face atlas texture on camera-facing head quads (about +1 draw call; High must stay <= 80 calls and 250,000 triangles). Faces turn grey in the death beat like everything else. A plain vector fallback face exists if the atlas fails to load.
- Readability: FC5 >= 3.0 at every tier, all-pairs silhouette test updated on purpose.
- Credentials: the Hugging Face token is entered by Forest himself; Claude and Kiro never type or store it.

## Forest's art-direction decision (2026-11-18 01:41 and 01:44): painterly anime x cyberpunk, emo dark
Verbatim 01:41: "could you also generate some ghibli mixed with cuber punk art style"
Verbatim 01:44: "yes this later art work accepted ghibli crossed with cyber punk style emo dark, you can also use this theme to generate the map style and the start, moons and castle and other aesthetic for cleaner looks, once limit gets back get the rest of it and then continue this work"

What this means:
- The accepted style for faces and key art is "painterly + neon": soft hand-painted anime-film illustration (gentle watercolour shading, warm painterly texture) crossed with cyberpunk neon (magenta and cyan rim light, faint glowing circuit lines), on an emo-dark night palette, with clean dark outlines and bold readable shapes. Prompts and docs describe these qualities and never name a studio or a film; every design is original.
- Accepted faces (FLUX.1-schnell, seeds 1801-1803): Wolfy, Drac, Mummie in assets-src/faces/*_neo.png. Still to generate when the free Hugging Face GPU quota resets: Franky and Woody (prompts in docs/assets/face-prompts_2026.11.18.0140.md, seeds 1804-1805). The flat-vector set stays in assets-src/faces/flat-alternates/ as a fallback only.
- The same theme drives the rest of the look: the map (asphalt, buildings, street light colours), the start screen, the moon and stars, the castle, and the surroundings. Image art from the same model may be used for 2D layers (start-screen key art, moon disc, castle card or backdrop, sky); 3D geometry keeps its budgets and takes its palette from this theme. Clarity over complexity still rules: bones, actors and lanes must stay readable (FC1-FC5, F4).
- Order: R (in progress) -> F (faces, now with this style) -> H (castle, themed) -> W (world, themed) -> final.

## Forest's decision (2026-11-18 13:58): face close-up pop

At gate F2 the face quads were 1.8x the torso or more in 3D, but at the play camera each face is only about 30-40 px tall on screen, so the painted faces do not read. Forest chose a **face close-up pop** over moving the camera:

- When a monster comes within a few cells of Woody, a large painted face card of that monster slides in at the screen edge, then slides out when it moves away. The card uses the same face atlas art (painterly-neon theme), shown big and clean, not the 3D quad.
- The card also shows on a catch and when a monster turns frightened (frightened art).
- The play camera and the maze view do not change.
- Only one or two cards at a time; the nearest monster wins. The card must not cover Woody, the score or the lives.
- It must respect reduced-motion (fade instead of slide) and add no draw calls to the 3D budget beyond what the HUD layer already uses.

## Forest's direction (2026-11-18 20:48): characters really walk, not slide

Verbatim: "one key note the character hould literally walk not slide or just move the physics of walking is missing"

What this means:
- Every character visibly walks or runs: legs alternate with the feet planted on the ground while in contact (no foot sliding), knees bend, the step rate follows the ground speed, and the body carries weight (a bob on each step, a small side-to-side shift, hips and shoulders counter-swinging). Starting and stopping ease in and out; a turn shows in the body.
- Each character keeps its own build and gait (Woody's puppy trot, Wolfy's long loping run, Drac, Mummie and Franky each with a recognisable walk), in line with the shape-language and height/build directions.
- Reduce motion must not make characters slide: it keeps a calmer walk (smaller swing and bob, no camera or screen motion) instead of none.
- Found at 20:50: `woody.reduceMotion` had been saved as on in Chrome (not an OS preference), which switched the current walk cycle off entirely. Under the current code, Reduce motion sets all pose fields to 0.
- Order: after F5 and its follow-up F6, group G (walking) comes before H (castle), because it is how the characters feel in every second of play.
