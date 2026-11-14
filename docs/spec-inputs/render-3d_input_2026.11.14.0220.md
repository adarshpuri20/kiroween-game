# Input note: `render-3d` spec — tilted 3D diorama (replaces polish cycle 2's 2D atmosphere)

**Prepared:** 2026-11-14 02:20 PT by Claude. **Forest's decision (02:12):** option A — a tilted 3D diorama, not a chase camera; the whole maze stays visible.
**Read with:** `.kiro/steering/*.md` (look-and-feel.md now has a 3D section), `docs/spec-inputs/polish-c02_input_2026.11.14.0213.md` (its atmosphere goals carry over into 3D), game-loop requirements 14–16, the current `game/render` code.

## Goal
Replace the 2D canvas drawing with a 3D scene of the real Gaslamp Quarter at night, seen from a tilted camera, while the simulation, controls, HUD and all game rules stay exactly as they are. The current 2D renderer stays as the fallback when WebGL is unavailable.

## Decisions
1. **Engine:** Three.js, exact version pin, imported only from `game/render3d/`. No other 3D dependency. Bundle budget: the built JS stays ≤ 250 KB gzip.
2. **Camera:** perspective, tilted about 50° from vertical, framing the whole maze with a margin; refits on resize; devicePixelRatio capped at 2. No camera rotation during play. A gentle idle drift on the start screen only.
3. **World mapping:** the sim's Local_Plane metres map 1:1 to scene metres (x east, z south, y up). Characters and pickups are placed from the same interpolated positions the 2D renderer uses.
4. **Streets:** dark asphalt ribbons along each corridor polyline (street width ≈ 9 m), a lighter sidewalk edge, and the existing purple edge glow as an emissive strip.
5. **Buildings (the city):** fill the space between streets with 3D blocks. Footprints come from the maze itself, with no new data download: rasterise the bbox into a grid (≈ 4 m cells), mark cells within half a street width plus a sidewalk of any corridor as street, and group the remaining cells into footprints. Extrude each to a deterministic height (seeded by footprint id, 8–30 m). Windows are an emissive texture or shader pattern with a deterministic share lit warm yellow. Use merged geometry for performance.
6. **Atmosphere (from the cycle 2 note, now in 3D):** deep indigo sky, a moon with a soft directional moonlight, scene fog (THREE.Fog) in purple, a screen-space vignette, amber gaslamp posts at junctions with emissive glow sprites and a deterministic flicker (no per-lamp real lights; at most 4 real lights in the scene), and a faint star dome.
7. **Pickups:** treats as small bone meshes and power-ups as glowing low-poly pumpkins, both InstancedMesh; eaten items hide instantly.
8. **Characters:** simple original low-poly models built from primitives in code (no external model files). Woody is a small puppy: body, head, floppy ears, tail. Wolfy is a hunched werewolf: dark body, pointed ears, glowing lime eyes. The frightened state is pale and translucent with a wobble (a shape cue as well as colour). Characters face their movement direction. They must read clearly at the default zoom (at least ~16 px tall on a 1080-px-wide window).
9. **Intro shot (the demo moment):** on round start, during the 3-2-1 countdown, the camera eases from top-down to the tilt while the buildings rise from flat over about 1.5 s. Skipped when Reduce motion is on.
10. **HUD and panels:** they stay HTML/CSS over the canvas (cycle 1's panel model), restyled with the Halloween palette (orange-glow title, pumpkin-orange buttons, bone-white text, contrast ≥ 4.5:1).
11. **Reduce motion:** a start-panel checkbox, saved in localStorage, defaulting to `prefers-reduced-motion`. It turns off the intro rise, flicker and drift.
12. **Fallback:** if WebGL is unavailable or context creation fails, use the existing 2D renderer with no error shown to the player. A `?renderer=2d` URL switch forces it (useful for tests and comparison).
13. **Performance:** 60 fps on a mid-range laptop (integrated GPU), measured with a frame-time check recorded in the design. No allocations per frame in the hot path.

## Tests
- Pure builders (no WebGL needed): the street-ribbon geometry follows corridor polylines; building footprints never overlap street cells and lie inside the bbox; heights and lit windows are deterministic for the same seed (property tests).
- World mapping: Local_Plane ↔ scene coordinates round-trip.
- Renderer selection: WebGL available → 3D; unavailable or `?renderer=2d` → 2D (happy-dom with a stubbed `getContext`).
- Reduce motion: the intro and flicker are off when set; the setting persists.
- The browser-graph test stays green; Three.js is imported only under `game/render3d/`; the bundle-size check runs in a test or a script.
- Every existing test stays green (the sim is untouched).

## Done when
`npm test`, `npm run typecheck`, `npm run build` pass (no warnings, bundle within budget). Claude plays 2 rounds in Chrome: the 3D Gaslamp at night with buildings and lamps, Woody and Wolfy clearly readable, the maze fully visible, the intro rise on round start, no console errors, smooth motion; `?renderer=2d` still works.

## Out of scope
A chase camera (a possible later toggle), sound, the other three monsters (the monster-agents spec next), gameplay or balance changes.
