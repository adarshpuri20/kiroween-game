# Frame checks (visual-city-shape, task 16.2)

The checks run inside the page on the dev server. There is no production path: the hook is loaded by `game/main.ts` through a dynamic `import()` behind `import.meta.env.DEV`, and a production build contains no hook code.

## Procedure for Claude

1. Use the dev server already running on port 5173. The agent does not start or stop it.
2. Set the browser viewport to 1536×864, then 1920×1080.
3. Load `/?quality=high`, then `/?quality=medium`, then `/?quality=low`. Pick Gaslamp and start a round, so the 3D renderer is active (the hook is installed on page load; the renderer registers when the 3D scene exists).
4. In the console call `window.__frameCheck.run()`. It returns the JSON report (`fc1` to `fc5`, `f4`, `pixelCounts`, overall `pass`, `url`). `window.__frameCheck.classNames` lists the pixel classes.
5. Save the JSON into the usage log and a screenshot beside it. Repeat for each viewport and tier.

`run()` hides the HUD and overlay elements, puts the camera at the final play pose with the intro finished (full building height), measures, then restores all of it. Nothing visible changes.

## How a frame is measured

`run()` does everything in one JavaScript task:

1. **Colour frame.** Renders one normal frame (tier pipeline plus vignette) and reads the drawing buffer. Luminance is the WCAG relative luminance of each 8-bit sRGB pixel.
2. **ID frame.** Renders the same camera into an RGBA8 target (no MSAA, no fog, no tone mapping, no post). Every drawn mesh is swapped for a flat material whose red channel is its class id. Classes come from mesh names and the scene handle, not from tags in the render code. The deck and the street detail use per-vertex class ids. The wall uses a copy of the wall shader that writes `window` or `wall`, sharing the real wall uniforms.
3. **Emitter frame.** Calls `renderEmitters` (layers BLOOM and OCCLUDER, occluders black) into an RGBA8 target: the Bloom_Set before the blur.
4. Calls the pure `measureFrame` (`game/render3d/frame-check/metrics.ts`).

A pixel counts for a class only if its 3×3 neighbourhood in the ID frame is a single purity family. A class with fewer than 200 pixels makes its check inconclusive, which fails it.

**Purity families (rule change, task 10.1).** `wall` and `window` form one building-side family, so a facade of dense windows no longer removes almost every wall pixel (a direct ID frame had wall 26,658 and window 9,410, but the old strict rule reported wall 307 and window 0). Each pixel is still attributed to its own class: wall pixels feed FC1, window pixels are counted as `window`. Every other class is its own family, so the rule stays strict for roof, asphalt, kerb, markings, actors and the rest. The ID frame draws buildings fully opaque: the ID wall material drops the `USE_FADE` and `WALL_SHADOW_RECEIVE` defines, and roofs use a flat basic material, so the see-through fade never discards ID pixels.

### Which pixels are which

| Class | Pixels |
| --- | --- |
| asphalt | the `asphalt` mesh; lamp pools, markings, crosswalks, discs and actors that draw on top take their own class |
| wall | wall pixels outside window cells (the window cell is the wall shader's `inWindow` area, lit or dark) |
| window | window cells of the wall |
| kerb | kerb top and kerb face vertices of the `streetDetail` mesh |
| laneMarking, crosswalk | the dashed marking and crosswalk stripe vertices of `streetDetail` |
| slabTop, slabSide, green, plaza | deck vertices: top surface, bevel and side, park patches, plaza patches |
| Bloom_Set | emitter-frame pixels where any 8-bit channel is above 8 |
| sky | clear colour; the sky dome, stars, moon, halo and bats are not drawn in the ID frame |

Known limits: actors are drawn in the ID frame without their pose deformation (swing, tail, ear), so their silhouette can differ from the colour frame by a pixel or two; tree sway is also not applied. The 3×3 rule absorbs most of this.

## Report fields added in task 10.2

- `pixelCounts`: clean pixels per class (3×3 purity family rule). `rawPixelCounts`: every pixel per class with no purity rule. A large gap between the two for one class means that class is mostly edges. Compare `rawPixelCounts.roof` with a direct ID render to check the roof count.
- `fc1.wallPixels` and `fc1.roofPixels`: clean wall and roof pixels.
- `fc5.actors[i].visiblePixels`: every visible pixel of the Actor, silhouette pixels included, no purity rule. `pixels` stays the clean count used for the mean.

## Ablations (F4 cause search)

`window.__frameCheck.run({ ablate: ["pools", "pickups"] })` accepts any of `"pools"`, `"pickups"`, `"discs"`, `"lift"`. It re-renders only the ID frame once per name, then once with all names together when more than one is given, and adds `f4.ablations: { name, laneMarkingPixels, crosswalkPixels }[]` (combined entry named like `pools+pickups`). The main report and the colour frame are unchanged.

| Name | ID frame change |
| --- | --- |
| `pools` | zeroes the lamp-pool instances (the first `discs.lamps` instances of `groundDiscs`) so the alpha test drops them; there is no separate `lampPools` mesh since characters-feel-world task 3.9 |
| `pickups` | hides `treats`, `powerUps`, `powerUpFace` |
| `discs` | hides `groundDiscs` (which also hides the lamp pools and the spotlight pools) |
| `lift` | raises `streetDetail` by 0.1 m |

The cause is the ablation whose counts rise above `f4.minDetailPixels`. Everything is restored afterwards.

Since task 10.3, the F4 lane-marking and crosswalk counts come from a separate ID frame rendered without the lamp pools (the `pools` ablation, `metrics.ts`, `detailIds`), because a pool disc covers every marking within 14 m of a lamp. The kerb and asphalt classes and the other checks still use the main ID frame. Lane dashes are 2.0 m wide (`DASH_WIDTH_M` in `street-paint.ts`, was 0.6 m, under 1 px at play zoom).

## Portal class (characters-feel-world task 8.15)

`CLASS_NAMES` gains `portal` (after `crosswalk`; later ids shift by one, `other` stays last). Two things map to it in the ID frame:

- The portal pad: `DetailClass.PORTAL` vertices of `streetDetail` (three outward chevrons, 6 quads per portal end).
- The portal glow: instances `discs.lamps` to `discs.base - 1` of `groundDiscs`. Instance order is lamp pools (`lampPool`), portal glows (`portal`), actor discs (`actorDisc`), spotlight pools (`spotlight*`). `discs.base` is `lamps + portals`; code that indexes actors or spotlights uses `base`, code that touches only lamp pools (`updateLampPools`, the `pools` ablation) uses `discs.lamps`.

The F4 lane-marking and crosswalk counts read only `laneMarking` and `crosswalk`, so the pad and glow do not change them. CPU check (`f4-cpu-checks.test.ts`, H2), measured after the change and unchanged by it:

| Viewport | Need (minDetail) | Lane clean px | Rule: lane at least 2x need | Crosswalk clean px | Rule: crosswalk at least need |
| --- | --- | --- | --- | --- | --- |
| 1536x864 | 128 | 458 | 256, passes | 167 | 128, passes |
| 1920x1080 | 200 | 1582 | 400, passes | 878 | 200, passes |

FC4 CPU bloom share: 0.0120 at 1536x864, 0.0129 at 1920x1080 (limit 0.02). The browser run is pending.

## Checks

| Check | Rule |
| --- | --- |
| FC1 wall over ground | mean wall luminance / mean asphalt luminance ≥ 2.0 |
| FC2 kerb over ground | mean kerb luminance / mean asphalt luminance ≥ 1.3 |
| FC3 outer ring | every pixel within 2% of the frame border is sky or mist |
| FC4 bloom set | emitter pixels / all pixels ≤ 0.02 |
| FC5 actor ratio | per actor: (actor mean + 0.05) / (12 px ring mean + 0.05) ≥ 3.0 and actor mean above the ring's 95th percentile |
| F4 street detail | kerb ≥ 1.3× asphalt, and lane-marking and crosswalk clean pixels each ≥ 200 at 1920×1080 (scaled by area at other sizes) |

## Browser gate 1 misses F1 to F4

Source: `docs/planning/2026.11.14/kiroween26_spec-b-browser-gate_2026.11.14.1905.md` (Chrome, `/?quality=high`, 1920×945, Gaslamp, round in progress). Claude checks each on the dev server.

- **F1, stray strip into the sky.** A long grey strip leaves the east end of the middle east-west street (screen y ≈ 375 of 772, from the slab's right edge to the frame edge), over the mist and sky. Pass: no street, kerb, sidewalk or lane-marking geometry outside the slab top. Measured by FC3 (outer ring all sky or mist) plus a visual look at that street end.
- **F2, den off the slab.** The monster den disc at the west end of the bottom east-west street hung over the void. Pass: the slab holds every Actor_Disc, den and pickup plus the margin. Look at the den; the `actorDisc` pixels should sit on `slabTop`.
- **F3, stray green quad.** A dark green quad floated in the void below and left of the den. Pass: no `green`, `plaza` or `tree` pixels outside the slab. Check that `pixelCounts.green` pixels sit inside the slab and that FC3 passes.
- **F4, streets read only as dark asphalt.** Kerbs faint, no lane markings or crosswalks. Pass: the `f4` block of the report: `kerbRatio` ≥ 1.3, `laneMarkingPixels` and `crosswalkPixels` each ≥ `minDetailPixels`, and `f4.pass` true, then confirm by eye at 1920×1080.

## Junction scan: `npm run scan:fc5` (characters-feel-world task 13.3)

A dev-only gate, not part of `npm test`. Run it alone; a full scan takes about 15 minutes with software rendering.

- **What it does.** Starts a project-local Vite dev server on a free port (never 5173; the hook exists only in the dev build, so `dist/` is not used) and headless Chrome at 1080x1729, DPR 1. For High, Medium and Low it loads the Gaslamp round, places each of Wolfy, Drac, Mummie and Franky on every junction except the den through `__frameCheck.run({ actorsOut: true, junctions })`, and keeps that monster's FC5. Woody and the other monsters stand on the farthest junctions.
- **Output.** A console table of the minimum FC5 per tier and monster with the junction id, `actorMean`, `ringMean` and `ringP95` at the minimum, and `scan-output/fc5-scan.json` (gitignored) with every sample.
- **Gate.** Exit 1 when a minimum is below 3.0 (Wolfy 3.1), else 0.
- **Chrome.** `CHROME_PATH`, else the usual Windows, macOS and Linux install paths. If none exists it prints "skipped: Chrome not found" and exits 0. The profile is a temporary folder that the script removes.
- **Options.** `--tier=medium`, `--monster=wolfy,drac`, `--stride=N`, `--limit=N`, `--out=DIR`, `--gpu` (use the machine GPU instead of SwiftShader), `--blob-scale-medium=1.3` (runtime override of the contact-blob actor scale; the shipped value is unchanged).
- **Authority.** The browser frame check by the orchestrator stays the authority; software-rendered numbers have been more optimistic than GPU Chrome.
