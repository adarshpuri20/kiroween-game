# Kiroween 2026: progress note, 2026-11-14 14:40 PT (supersedes 2026.11.14.1430)

**Project folder:** `C:\Kiroween game` (seen from the device shell as `$HOME/mnt/Kiroween game`).
**Repo:** `adarshpuri20/kiroween-game`, PRIVATE.
**Branch:** `main` at `6f9e3ea`.

This note is the single source of truth after a context compaction. It lists the state, the rules in force, open corrections, the reference-game rules and the next steps.

## Committed so far (`main`)

| Commit | What |
|---|---|
| `8b531a2` | Polish cycle 2: render-3d tilted diorama (Three.js), 2D fallback |
| `f937f18` | Polish cycle 2b: render-3d-readability, plus a fix for the occlusion-test timeout |
| `8b091b6` | monster-agents: Wolfy, Drac, Mummie and Franky plan through an MCP server (stdio + Streamable HTTP) |
| `375e0ff` | monster-agents fix: street names in the browser |
| `2b04ef4` | docs: monster-agents verification and Chrome rounds |
| `6f9e3ea` | docs: Forest's decisions and the visual overhaul brief. This is the first commit with no attribution lines. |

## In progress: Spec A `visual-pipeline-characters` (uncommitted)

- Kiro run "Run all required tasks", started 13:02 with Approve for me. At 14:30: **32/36 done, 7.2 in progress** (determinism, allocation, randomness and console tests; imports and bundle check). Task 8, the final checkpoint, comes after.
- Gate 1 (characters), 14:05: **pass with correction C1.** Smooth shapes, outlines on Woody and Mummie/Franky, correct colours, no console errors.
- Gate 2 (pipeline wired), 14:25: **miss on bloom → correction C2.** Low tier is clean. Performance is not measured yet: Chrome throttles the occluded automation window.

### Corrections to queue as ONE Kiro Bug Fix after the run finishes

- **C1:** set Drac's active footprint to 9.0 m in `game/render3d/footprint-table.ts`, up from the frozen 4.78 m. Keep the height at 24 m. Update the tests that read the table and re-check silhouette IoU ≤0.8.
- **C2:**
  - Take Actor_Discs (`scene.ts:98`) and Lamp_Pools (`lamp-pools.ts:71`) out of the Bloom_Set (MAIN layer only).
  - Keep bloom on lamp heads, lit windows, monster eyes, Franky's spark and pumpkin faces.
  - Keep treats in the set at half intensity.
  - Set BLOOM_STRENGTH to 0.45, down from 0.8.
  - Update Requirement 4 and the glossary.
  - Add a regression test that the Bloom_Set has no disc or pool mesh.
- Cause of C2: the spec input (Claude's) put large surfaces in the Bloom_Set. The 6.x tests check only layer masks, never a rendered frame.

### Post-run protocol (in this order)

1. Wait for the run to finish (task 8 [x]). Then run the C1+C2 Bug Fix.
2. Linux check on the device VM:
   - Copy the repo with tar into `$HOME/check`.
   - `npm ci`.
   - `npx vitest run --shard=N/6`, one shard per call.
   - `tsc`, build, gzip size.
   - grep the bundle for `modelcontextprotocol`/`McpServer` (must be absent).
3. Docker build and run, only if dependencies changed.
4. Chrome round with the window in front:
   - Each `?quality` tier.
   - `?fps=1` p95 at ~1536×864 and 1920×1080 (thresholds 14/22 ms).
   - Greyscale check (`filter: grayscale(1)`).
   - Crop actors from the saved screenshot jpg with PIL.
   - Console.
5. Commit with **no** Co-Authored-By or Claude-Session lines, push, and confirm the repo is PRIVATE. Update `docs/kiro-usage-log.md` (credits) and the plan doc Log.
6. Report to Forest with one screenshot.

## Reference games: Wild Rift, League of Legends, Dota 2 (Forest, 12:42)

Forest named these as top-down 3D games that render cleanly. The full text and sources (Riot dev blogs, the Valve Dota 2 character art guide, Unity mobile lighting) are in `docs/spec-inputs/visual-overhaul_input_2026.11.14.1245.md`, "## Reference games". The nine rules, as applied here:

1. **Visibility hierarchy (Riot):** UI > pickups and effects > Woody and the monsters > streets > buildings and ground. Keep the environment to a narrow value band at low saturation. Characters get the full value range plus a rim light.
2. **Greyscale test (Dota 2):** a desaturated frame stays readable. Each actor's luminance against the ground around it is at least 3:1 at 1536×864.
3. **Silhouettes (Riot, Valve):** recognisable at a glance, with facing visible. Top-down mask IoU between any two actors is at most 0.8.
4. **Value gradient (Valve):** bright, detailed head; calm, darker feet.
5. **Painted look (Riot):** soft gradient or vertex-colour shading, smooth normals, bevels, no photoreal textures.
6. **Bake static lighting (Wild Rift / Unity mobile):** AO and lamp light go into the environment's vertex colours. Real-time light is for actors only. GTAO is optional, High tier only.
7. **Rim light (Dota 2 shader masks):** a Fresnel rim on characters to lift them off dark streets.
8. **Paths read through painted cues (Riot "flow"):** asphalt value, kerb highlights and lamp pools. No neon edge strips (Spec B).
9. **Camera:** fixed top-down at 35° from vertical (55° pitch), modest zoom. Keep it.

### How the gates hold the work to these rules

- **Gate 2's bloom miss breaks rule 1** (effects drowned the characters) and **goes against rule 6** (lamp light should be baked into the ground, not bloomed as large emissive decals). Correction C2 restores both: discs and pools leave the Bloom_Set, and only small emitters glow.
- **The C1 Drac width supports rule 3.** A 4.78 m pin has no readable hood or cape from the 55° camera.
- **Rules 2 and 3 are automated** (Spec A tasks 6.5 and 6.6, run on a CPU rasteriser). They do not see post-processing, so the Chrome round (greyscale filter, cropped actors) stays mandatory after every visual change.
- **Rules 5, 6 and 8 are checked again in Spec B:** baked building and street lighting, kerbs and lamp pools in place of neon strips.

## Next spec: Spec B `visual-city-shape` (not started)

- Real OSM buildings from ONE Overpass request (tell Forest when it starts), cached as `maze/presets/<id>.buildings.json`.
- Concave-hull diorama slab with bevelled sides; no flat square.
- Parks and trees, fog.
- Street restyle: asphalt, kerbs, lane markings, crosswalks, no neon strips.
- Brief: `docs/spec-inputs/visual-overhaul_input_2026.11.14.1245.md` (Spec B scope, reference-game rules).

## Rules in force (Forest)

- Stay on Three.js, not Unreal. Target: same game rules, modern 2026 look (crisp, smooth, clean outlines, visible buildings, real-life map shape). Nothing should read as classic Pac-Man. Technical cues come from Wild Rift, LoL and Dota 2 (see the Reference games section).
- Rigorous verification gates, so Kiro credits aren't wasted:
  - Gate 1 after characters.
  - Gate 2 after the pipeline is wired.
  - Loop watch: the same task failing repeatedly, or more than ~40 credits on one task.
- Credit floor: stop and tell Forest below 800. Estimate ~2,900/4,000 used. Check the "Kiro Free" status item in Kiro.
- Repo PRIVATE. Original IP only. No deletes: move to `_to_delete/`. Never type passwords. Platform independent (containers and env vars).
- Never open a new Kiro window: reach Kiro by screenshot. Computer-use access expires after 30 min idle; re-approve with `computer_resolve_access` then `computer_request_access`.
- Forest uses the laptop too: keep screen takeovers short. Prefer device_bash and the Chrome extension.
- Docs in Markdown with timestamps, in dated folders (`docs/planning/2026.11.14/`). Short check-ins that end with Forest's decisions.

## Open decisions for Forest

None blocking. Performance-budget raises, if the re-measure needs them, are his call.
