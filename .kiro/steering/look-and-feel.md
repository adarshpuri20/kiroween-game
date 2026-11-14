---
inclusion: always
---
# Look and feel (Forest's direction, 2026-11-14)

**Vibe:** spooky Halloween night in a real city, playful not gory, suitable for all ages. It should feel like a polished modern arcade game, not a prototype.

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
