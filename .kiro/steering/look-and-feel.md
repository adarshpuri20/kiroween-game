---
inclusion: always
---
# Look and feel (Forest's direction, 2026-11-14)

**Vibe:** spooky Halloween night in a real city, menacing and refined, aimed at players 13 and up (Forest, 2026-11-16): not a toddler game, but still no gore. It should feel like a polished modern arcade game, not a prototype.

## 3D direction (Forest, 2026-11-14 02:12)
- The game is shown as a **tilted 3D diorama** of the real neighbourhood at night (Three.js), camera about 50° from vertical, the **whole maze always visible**. No chase camera.
- City blocks between streets rise as buildings with lit windows; streets are asphalt ribbons with glowing edges; amber gaslamps at junctions; moon, fog, stars.
- Characters and pickups are original low-poly models built in code. The 2D canvas renderer stays as the fallback when WebGL is unavailable.
- HUD and menus stay HTML/CSS over the 3D canvas.

## Visual language
- **Palette:** deep night purple/indigo background, pumpkin orange for rewards, sickly lime-green for monster eyes and danger, bone white for treats, warm gaslight amber for streets. Keep text contrast ≥ 4.5:1.
- **Atmosphere:** soft vignette and drifting fog, a moon, subtle flickering gaslamp glow at junctions (the Gaslamp Quarter is named for its lamps), occasional bats or leaves drifting. Atmosphere never hides the maze or the characters.
- **Characters:** original vector designs only. Woody: a small, friendly puppy with floppy ears and a wagging tail. Wolfy: a hunched werewolf silhouette with glowing eyes. Frightened state: pale, wobbly, with a different shape cue (not colour alone).
- **Type:** a bold display style for titles and big numbers, drawn with system fonts or a font bundled in the repo under the SIL Open Font License (record its licence). No web-font network requests.

## Game feel (techniques modern action and arcade games use; all assets original)
- Juicy feedback on every action: small particles when a treat is eaten, a ring burst on a power-up, floating score pop-ups (+10, +50, +200).
- Impact moments: brief screen shake and a short hit-pause (a few frames) on a catch; never longer than 150 ms.
- Combo: eating treats in quick succession builds a visible combo multiplier that decays after a short pause.
- Tension cues: a heartbeat-style edge glow when Wolfy is close; a frightened-timer ring that flashes before it ends.
- Responsive controls: input buffering (already in the sim), clear turn feedback, no input lag.
- Smoothness: 60 fps; easing on UI transitions; nothing jumps.
- **Accessibility:** a "reduce motion" toggle turns off shake, flashing and particles; everything is still readable without them. Fully playable by keyboard.

## Rules
- Visual effects live in the renderer only. The simulation stays pure and deterministic; effects read sim events, they never change gameplay.
- Sound (if added) is original or generated with Web Audio, off by default, with a visible toggle.
- Every visual change keeps the existing tests green and adds tests for any new logic (combo maths, effect timing, reduce-motion switch).


## Direction update (Forest, 2026-11-16 16:26)
- **Audience 13+.** Characters look more evil and more refined, not cute. No gore.
- **Monsters: monster first, with ghost-like accents** (Forest 16:34, "more leaning to monster"). Solid, menacing full-body monsters (hunched werewolf, gaunt vampire in a high-collar cape, bandaged mummy, stitched brute) with ghostly accents only (spectral trail, eye and edge glow, slight translucency at the trailing edges). No bell-shaped arcade-ghost bodies. Original designs only (see ip-rules).
- **Wolfy must not look like Woody.** Clearly different silhouette, colour and posture at gameplay zoom.
- **Woody** stays the hero puppy, refined to match the older tone.
- **Feel:** smooth turning, a readable death beat, chase tension effects and sound as monsters close in.
- **World:** a full 3D night map, not a slab hovering in space; a refined moon; real stars, not dots.

## Art direction and clarity (Forest, 2026-11-17 14:37)
- **Clarity over complexity.** No noisy mechanics, no overlapping UI, no visual noise. The player always knows what they are looking at, where they can go and what they can eat.
- **Style:** stylized and hand-crafted, in the Lo-Fi calm 3D (cozy) and 2D + 3D hybrid vein, made menacing for 13+. No generic hyper-realism that strains performance.
- **Pickups read cleaner than the street:** no road paint overlaps or competes with bones.
- **Motion is smooth:** no snapping turns; walk cycles follow distance travelled.

## Shape language (Forest, 2026-11-17 19:20)
Readability comes from lean, clearly different silhouettes, not from size or width (League of Legends style). Each character has its own height and build (Forest, 2026-11-17 21:54). Every character must be recognisable as a solid black outline at gameplay zoom: Woody round, Wolfy a hunched triangle wedge with ears and claws, Drac a tall thin spike flaring at the cape hem, Mummie a stiff lean column with trailing wraps, Franky a square blocky brute. Each keeps one signature feature that survives at small size. Never widen a character just to make it bigger on screen.

## Painterly-neon theme (Forest, 2026-11-18 01:44)
The game's look is soft hand-painted anime illustration crossed with cyberpunk neon, emo dark: watercolour-soft shading and warm painterly textures, magenta and cyan rim light and faint glowing circuit lines, deep night blues and violets, clean dark outlines and bold shapes. Apply it to the faces, the map palette, the start screen, the moon and stars, the castle and the surroundings. Describe the qualities in prompts and docs; never name a studio or a film, and keep every design original. Readability rules (FC1-FC5, F4) still win over decoration.
