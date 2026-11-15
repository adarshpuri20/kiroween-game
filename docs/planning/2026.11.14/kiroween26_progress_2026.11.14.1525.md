# Kiroween 2026: progress note, 2026-11-14 15:25 PT (supersedes 2026.11.14.1440)

**Project folder:** `C:\Kiroween game` (seen from the device shell as `$HOME/mnt/Kiroween game`).
**Repo:** `adarshpuri20/kiroween-game`, PRIVATE.
**Branch:** `main` at `f13fd70`, pushed.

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
| `f13fd70` | Spec A visual-pipeline-characters: toon characters, outlines, selective bloom, 4x MSAA, quality tiers, baked environment light, 3D treats and pumpkins. 1,779 tests, tsc clean, 229.7 KB gzip |

## Spec A: done and committed (`f13fd70`)

Gates:
- Bloom: PASS after C2.
- MSAA edges: PASS after C3. Forest: "anti aliasing if it improves the graphics".
- Woody: PASS.

Open findings to carry forward:
- **D1, Drac readability:** the 9.0 m bell renders pale lilac with almost no outline, so from the 55° camera Drac still reads as a violet head on a pale glow. Fix idea: deepen the bell's violet, check how ACTOR_LIFT 1.5 and the rim wash it out, and make sure the outline hull covers the bell.
- **D2, Mummie and Franky:** their active forms have still not been seen in the browser (they were only ever in the den or frightened).
- **P1, performance on Forest's laptop (Intel UHD 630):**
  - Medians: High 83 ms, Medium 33 ms, Low 33 ms. p95: 167 / 50 / 50 ms.
  - Not fill-bound (half width did not help). Not JS (1 ms per frame).
  - Before Spec A: p95 16.9 ms, 23 calls.
  - The target is p95 ≤16.7 ms at the auto tier. Profile vertex cost (outline hull, rigged shader, ~180k triangles) and GPU contention.
  - **Measure only after `computer_release_lock`:** computer-use screenshots hide Chrome, which throttles it to 1 Hz.
- Kiro's open questions:
  - The environment value band gives lavender base colours: move this to Spec B.
  - ACTOR_LIFT 1.5 makes the actors nearly self-lit.
  - The bake grid is coarse (14 m).

Credits: **2,822.91 / 4,000 used, so 1,177 left** (floor 800).

### Post-run protocol (for every run, in this order)

1. Linux check on the device VM:
   - Copy the repo with tar into `$HOME/check`.
   - `npm ci`.
   - `npx vitest run --shard=N/6`, one or two shards per call.
   - **`npx tsc --noEmit`** (Kiro's task rule does not run it).
   - Build, then `npm run check:bundle`.
   - grep the bundle for `modelcontextprotocol`/`McpServer` (must be absent).
2. Docker, only if dependencies changed.
3. Chrome round, after `computer_release_lock`:
   - Each `?quality` tier.
   - rAF median/p95 measured in-page.
   - Crop actors from the saved screenshot jpg with PIL.
   - Greyscale check.
   - Console.
4. Commit on the device with **no** Co-Authored-By or Claude-Session lines. Delete permission is granted for git's lock files this session.
5. **Push from Kiro's PowerShell terminal.** The VM git has no credentials.
6. Update `docs/kiro-usage-log.md` and the plan doc Log. Write a new timestamped progress note.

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

- **Gate 2's bloom miss broke rule 1** (effects drowned the characters) and **goes against rule 6** (lamp light should be baked into the ground, not bloomed as large emissive decals). C2 fixed it: discs and pools left the Bloom_Set, and only small emitters glow.
- **Rule 3 is still open for Drac (D1).** Widening the bell was not enough: it reads pale and has no outline.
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
- Credit floor: stop and tell Forest below 800. At 15:23: 2,822.91/4,000 used. Check the "Kiro Free" status item in Kiro (Escape closes the panel).
- Repo PRIVATE. Original IP only. No deletes: move to `_to_delete/`. Never type passwords. Platform independent (containers and env vars).
- Never open a new Kiro window: one is always open, so reach it by screenshot. **Check-ins run at most 20 min apart and each one takes a computer-use screenshot, so the Kiro grant (30 min idle expiry) never lapses** (Forest, 15:22).
- Forest uses the laptop too: keep screen takeovers short. Prefer device_bash and the Chrome extension.
- Docs in Markdown with timestamps, in dated folders (`docs/planning/2026.11.14/`). Short check-ins that end with Forest's decisions.

## Open decisions for Forest

1. Priority for the remaining ~377 credits above the floor: Spec B (buildings, real map shape, streets) first, or P1 performance and D1 Drac first.
2. Does the laptop have a dedicated GPU besides the Intel UHD 630? If it does, Chrome can be set to use it in Windows Graphics settings, but judges' machines may not have one.
