# Input: visual overhaul (replaces polish cycle 3)

Prepared 2026-11-14 at 12:45 PT by Claude, from Forest's review at 12:25. This replaces `polish-c03_input_2026.11.14.1227.md`, which was cancelled before any spec was written.

## Forest's feedback (12:25)
- "The buildings aren't actually visible."
- "The monsters and characters aren't clean; I can't see their clean shape and outline."
- "No need to render the map as a flat square. Keep it flexible; real shapes give more real-life effect."
- "The overall game aesthetic is not close to what modern games render."
- The screen fill is fine "as long as it renders 3D clean on a 15-inch 1080p laptop screen."

## Engine decision: stay on Three.js (confirmed by Forest 2026-11-14 12:29)
Forest offered Unreal Engine "if necessary". It is not necessary, and it would hurt the entry:
- Kiroween needs a working **live URL**. Unreal has no supported web export (HTML5 was removed in UE 4.24), and Pixel Streaming needs a GPU server per player.
- Switching engines would throw away the TypeScript simulation, the 1,285 tests, the MCP integration and the Kiro specs that the judges score.
- The "modern" look comes from techniques that Three.js 0.187 already ships (all in `three/examples/jsm`):
  - ACES filmic tone mapping
  - Ambient occlusion (`GTAOPass`)
  - Bloom (`UnrealBloomPass`, the same technique Unreal uses)
  - Anti-aliasing (`SMAAPass`)
  - Toon shading (`MeshToonMaterial`)
  - Outlines (inverted hull, or `OutlinePass`)
  - Smooth geometry (`RoundedBoxGeometry`, `LatheGeometry`, capsules)
- The target style is a modern **stylized** diorama, in the spirit of current indie city builders: soft light, clean outlines, rounded shapes and a real-world map shape. It is not photoreal.

## Target look (Forest, 12:28; this is the bar for both specs)
Forest: "this is what I expected from the start... it looks like regular Pac-Man. We want similar game rules but modern-day 2026 graphics: crisp, smooth, sharp shapes, clean."

This is the original intent, not a change of direction. The game rules stay. **Nothing on screen should read as the classic arcade maze.** Concretely:
- **Crisp:**
  - SMAA plus a pixel ratio of at least the device ratio (cap 2).
  - Clean 2–3 px outlines.
  - No blurry or aliased edges.
  - Text in the HTML HUD stays sharp.
- **Smooth shapes:**
  - Rounded and bevelled geometry with enough segments that no curve shows facets at 1920×1080.
  - Smooth normals.
  - Soft ambient occlusion where objects meet the ground.
- **Treats are not arcade dots.** They become small 3D objects (dog-bone treats or wrapped candy, chosen by Kiro under the IP rules) that hover slightly and catch the bloom. Power-ups are glowing jack-o'-lanterns. Both are static under Reduce motion. They are instanced, so the draw-call budget still holds.
- **Streets are not glowing lanes.** They are real asphalt with:
  - kerbs and sidewalks
  - dashed lane markings
  - crosswalks at junctions
  - the gaslamps
  
  The maze edges come from the street geometry itself, not from neon outline strips. (Spec B. Spec A only removes the neon lane look if it conflicts.)
- The overall feel is that of a 2026 stylized indie game: soft night lighting, warm lamp pools, rich but limited colours, depth from AO and fog, and clean silhouettes.

## Reference games: League of Legends, Wild Rift, Dota 2 (Forest, 12:42)
These are the top-down 3D games Forest named as rendering cleanly. What they publish, and how it maps to this game:

1. **Visibility hierarchy (Riot).** The background has the lowest contrast and acts as the canvas. Champions stand out from it, effects sit above champions, and the UI sits on top. Riot ranks the map last in visual priority.
   - **Rule for us:** UI > pickups and effects > Woody and the monsters > streets > buildings and ground.
   - The environment is kept to a narrow value band and lower saturation. Characters get the full value range, higher saturation and a rim light.
2. **The greyscale test (Dota 2).** A desaturated screenshot must still be readable. Dota 2 keeps the ground's light-to-dark range small so it doesn't pull attention.
   - **Test:** render Gaslamp at 1536×864, convert to luminance, and check that each actor's mean luminance differs from the ground around it by a ratio of at least 3:1 (Woody and the monsters lighter than the environment).
3. **Silhouettes (Riot, Valve).** A character's silhouette must be identifiable at first glance and must show which way it faces.
   - **Rule:** seen from the play camera, the five silhouettes are clearly distinct (ears and tail; pointed ears; hood and cape; banded mummy; blocky patchwork). Facing is visible (snout or face forward).
   - **Test:** the top-down mask overlap (IoU) between any two characters' silhouettes at the same scale is at most 0.8.
4. **Value gradient and areas of rest (Valve).** Detail and contrast go on the head and upper body; the lower body and feet stay quieter. Too much intense detail at the feet makes a character hard to read.
   - **Rule:** materials and vertex colours are brighter and higher-contrast toward the head, and darker and calmer toward the feet.
5. **Painted look, no hard polygon edges (Riot).** Avoid hard polygon edges and overly realistic textures; painted gradients hide low polygon counts.
   - **Rule:** use soft vertex-colour or gradient-texture shading (top light to bottom shade) on characters and buildings, smooth normals and bevelled edges. Do not use photoreal textures.
6. **Bake the static lighting (Wild Rift on Unity, standard mobile practice).** Baking lighting into lightmaps or vertex data is the biggest performance win, and captures soft shadows and bounce light cheaply.
   - **Rule:** bake AO and the lamp-pool light into the vertex colours of the static environment (ground, streets, buildings) at scene-build time, deterministically. Reserve real-time lighting for the actors.
   - GTAO becomes optional (High tier only), so the 15-inch laptop gets the clean look at Medium as well.
7. **Rim light (Dota 2 shader masks include rim-light intensity).** Add a Fresnel rim on characters so they separate from dark streets at night.
8. **Paths are read through painted cues, not outlines (Riot "flow").** Streets read as streets through asphalt value, kerb highlights and lamp pools. There are no neon edge strips (Spec B).
9. **Camera.** These games use a fixed top-down perspective at a moderate pitch with modest zoom. Our 35° from vertical (55° from horizontal) is in that range. Keep it.

Sources: Riot, "Dev Blog: Defining the Rift's Visual Style" and "/dev: Clarity in League"; Valve, "Dota 2 Workshop – Character Art Guide"; Game Developer, "How to reduce visual confusion in your game"; Android Developers / Unity, "Lighting for mobile games with Unity".

## Split into two specs, built in this order
### Spec A: `visual-pipeline-characters`
1. **Render pipeline:**
   - `EffectComposer` → RenderPass → GTAO (ambient occlusion) → selective bloom (lamps, lit windows, eyes, power-ups, ground discs) → SMAA → OutputPass.
   - ACES filmic tone mapping, sRGB output.
   - The canvas pixel ratio is capped at 2.
2. **Quality tiers:**
   - High: all passes. Medium: no AO, and bloom at half resolution. Low: tone mapping only, no post passes.
   - The tier is chosen automatically from the measured frame time in the first 2 s of a round, and can be overridden with `?quality=high|medium|low`.
   - Target: p95 frame time ≤ 16.7 ms on Forest's 15-inch 1080p laptop at an automatically chosen tier.
3. **Characters rebuilt with smooth, clean shapes:**
   - Geometry: capsules, spheres and lathe and rounded-box primitives with 16 to 24 segments.
   - Shading: `MeshToonMaterial` with a 3- or 4-band gradient.
   - **A dark outline 2 to 3 px wide** on every actor (inverted hull, merged per actor).
   - Each actor at most about 4,000 triangles.
   - Signature silhouettes:
     - Woody: tan `#f2c27b`, floppy ears, wagging tail, collar.
     - Wolfy: grey-brown, pointed ears, red scarf accent.
     - Drac: violet `#a35cff`, hooded cape, pale face.
     - Mummie: sand `#e8c547`, bandage bands.
     - Franky: electric blue `#3f7bff`, patchwork with stitch seams.
   - The IP rules (answers file, item 2) still hold: no green skin, neck bolts, flat-top head, widow's peak or stand-up collar.
   - Glowing eyes go through bloom.
   - A simple run cycle and idle bob. Both are static when Reduce motion is on.
4. **Lighting:**
   - A moon key light, a raised hemisphere fill, and warm lamp pools on the asphalt at junctions (emissive decals into bloom; no shadow maps).
   - Actors keep a contrast ratio of at least 3:1 against the asphalt.

### Spec B: `visual-city-shape`
5. **Real buildings from OpenStreetMap:**
   - One Overpass request per stage for `way["building"]` in the preset bbox, with `height` and `building:levels`. It is cached as `maze/presets/<id>.buildings.json` with ODbL attribution, like the street preset. This is one network call, gated the same way as the first fetch.
   - Footprints are extruded with stylized facades: a Gaslamp palette of warm brick, cream stucco and dark wood trim; a window grid texture with lit windows; a lighter roof cap and edge.
   - **Walls are clearly visible**: wall luminance is at least 2× the night-ground luminance, and walls facing the camera are lit by the key light.
   - Heights follow OSM, scaled down where needed so the occlusion rule from `render-3d-readability` still holds (no building hides a street). Keep the relative variation.
   - Merged geometry: building draw calls do not grow with the number of buildings.
6. **The map is not a square:**
   - The ground plate follows the neighbourhood's real shape: a concave hull of streets plus building footprints, with a 15 to 25 m margin.
   - It is a raised diorama slab with a bevelled edge and a visible side (soil and stone, about 4 m thick).
   - Add parks, plazas and trees: OSM `leisure=park` / `landuse=grass` if the same fetch returns them, plus instanced rounded low-poly trees along wide streets, all deterministic from the seed.
   - Outside the slab: fog that fades into the night sky. There is no visible square edge anywhere.
7. **The camera** frames the slab's real outline, with the existing margins and the HUD band.

## Shared constraints (A and B)
- **Budgets:** the original `render-3d` caps of at most 80 draw calls (all passes included) and at most 250,000 triangles on Gaslamp with four monsters; JS at most 250 KB gzip. Raising any cap is Forest's decision: stop and ask.
- **Test viewports** add 1536×864 (a 15-inch 1080p laptop at 125% Windows scaling) and 1920×1080, alongside the existing three.
- **Determinism:** no `Math.random`. Reduce motion is respected.
- **No changes to** the simulation, planner, MCP server, controls, or the 2D fallback (which stays as it is).
- **Tests are required:** pipeline tiers, outline presence, material contrast, the building footprint and occlusion properties, slab outline (no square), and the budget test with four monsters.
- **Out of scope:** another engine, score pop-ups, sound, screens.

## Forest's decisions recorded
Recorded 12:25:
- Earlier provisional answers accepted ("fine with your decisions so far"). This covers Franky and Drac's IP looks, the pitch line (server plan applied when on time, with the local planner as the verified fallback), and the frightened and den forms below 28 px staying as they are.
- The lit-window rule may skip the smallest buildings.
- The screen fill is accepted, provided 3D renders clean on a 15-inch 1080p laptop.
- Design accepted.
