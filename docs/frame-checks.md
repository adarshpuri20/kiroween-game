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

A pixel counts for a class only if its 3×3 neighbourhood in the ID frame is a single class. A class with fewer than 200 pixels makes its check inconclusive, which fails it.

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
