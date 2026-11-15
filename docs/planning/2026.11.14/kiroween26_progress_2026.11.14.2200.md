# Kiroween 2026: progress note, 2026-11-14 22:00 PT (supersedes 2026.11.14.1525)

**Project folder:** `C:\Kiroween game` (device shell: `$HOME/mnt/Kiroween game`).
**Repo:** `adarshpuri20/kiroween-game`, PRIVATE.
**Branch:** `main` at `713b484`, pushed.

This note is the single source of truth after a context compaction.

## Committed today

| Commit | What |
|---|---|
| `f13fd70` | Spec A visual-pipeline-characters: toon characters, outlines, selective bloom, 4x MSAA, quality tiers |
| `74321d8` | Gaslamp OSM buildings data (174 buildings, 3 green areas), fetched once |
| `713b484` | Spec B visual-city-shape: real buildings, concave slab, streets with kerbs, Band B colours (no lavender) |

## In progress: Spec C `visual-gothic-tracking`

- Quick Spec started at 21:59 in a new Kiro session tab (Approve for me).
- Input: `docs/spec-inputs/visual-gothic-tracking_input_2026.11.14.2100.md`.
- Scope:
  - castle-like rooflines (no flat tops);
  - taller buildings with see-through occluder fade, approved by Forest;
  - tracking spotlights in signature colours, approved by Forest: Woody warm white, Wolfy red-amber, Drac violet, Mummie gold, Franky blue, frightened cyan;
  - D1, Drac readability;
  - P1, a low-poly treat with less bloom.
- **Exit criteria:** frame checks FC1–FC5 and F4 pass at high, medium and low (`window.__frameCheck.run()`, see `docs/frame-checks.md`). Open since Spec B:
  - FC1 wall/asphalt: 0.91 at High, 1.84 at Low.
  - FC2 kerb: 1.02 at High.
  - FC5: Woody at High, and Drac's 141 px.
  - F4: lane markings and crosswalks at 0 px.
  - Causes: treat and lamp bloom haze, and walls hidden by low heights.
- **Bundle:** 255,987 / 256,000 bytes. Claude's decision: remove the GTAO pass to make room (baked AO stays). Never raise a cap.
- Triangles at High: 245,689 / 250,000. P1 (about 137k treat triangles reduced to about 25k) frees the room.

## Post-run protocol (every run)

1. Linux on the device VM:
   - tar into `$HOME/check`, then `npm ci`;
   - `npx vitest run --shard=N/6`, one or two shards per call (shard 4 needs about 170 s);
   - `npx tsc --noEmit`;
   - build, then `npm run check:bundle`;
   - grep the bundle for `modelcontextprotocol|McpServer` and for frame-check code (must be absent).
2. Docker `npm ci`, only if dependencies changed.
3. Chrome, after `computer_release_lock`:
   - frame checks at each tier;
   - rAF median/p95 (only valid while the window is in front);
   - crop actors with PIL.
4. Commit on the device with **no** attribution lines. Push from Kiro's PowerShell (the first "powershell" entry in the terminal list); the VM git has no credentials.
5. Update `docs/kiro-usage-log.md`, the plan Log and a new timestamped progress note (Project doc plus the dated folder).

## Rules in force (Forest)

- Three.js, not Unreal. Modern 2026 look; nothing that reads as classic Pac-Man. Reference games: Wild Rift, LoL, Dota 2.
- Rigorous gates. Every visual rule is checked in a rendered browser frame.
- **No credit floor:** track and report credits only. At 21:59: 3,361.20 / 4,000 used.
- Check-ins at most 20 min apart. Each one takes a computer-use screenshot so the Kiro grant never lapses. **Never open a new Kiro window.** If the desktop shell is in front, click Kiro's taskbar icon (File Explorer click grant). Click into Kiro before writing the clipboard.
- Read-only command approvals (build, test, check, tsc) may be allowed once.
- Repo PRIVATE. Original IP only. No deletes (use `_to_delete/`). Never type passwords. Platform independent.
- Chrome runs on the Intel UHD 630. Forest can switch it to the NVIDIA GPU himself (Windows Graphics settings), but the game must hold its budgets on integrated graphics.
- Docs in Markdown with timestamps, in dated folders. Short check-ins that end with Forest's decisions.

## Open decisions for Forest

None blocking. A bundle overage after removing GTAO would be his call.
