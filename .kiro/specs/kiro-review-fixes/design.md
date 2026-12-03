# Design: kiro-review-fixes

## Assumptions (stated so they can be checked)

- Corridors shorter than 150 m show the next junction's hints from the moment Woody enters them. That is acceptable: the hint is about the junction ahead, and there is only one.
- Giving any arrow the only street at a Dead_End cannot break a buffered turn meant for a later junction. At a Dead_End there is no other street, so the press is used to turn round, as it already is in Woody's view.
- A Dead_End's turn hint: Woody arrives by the only street, so the model hints nothing there. No change is needed.

## 1. Hint lead

`game/config.ts`: `turnHintDistance: 150`.

Test in `tests/game/config.test.ts`: `DEFAULT_CONFIG.turnHintDistance / DEFAULT_CONFIG.woodySpeed >= 2.5`.

Amend the play-feel requirements glossary line for Hint_Distance.

## 2. Dead_End in `chooseOutgoing` (`game/sim/turn.ts`)

At the top of `chooseOutgoing`:

```ts
if (incidences.length === 1 && pressed !== null) {
  const only = incidences[0]!;
  if (arrivedBy === null || isArrival(only, arrivedBy)) return { incidence: only, usedPressed: true };
}
```

Then remove the same block from `chooseInWoodyFrame` (`game/sim/woody-frame.ts`). It calls `chooseOutgoing` either with the framed list or, at the round start, directly, so the rule still applies.

Tests in `tests/game/sim/woody-dead-end.test.ts`:
- Change "screen mode is unchanged" to expect all four arrows to move Woody.
- Add the round start in screen mode.
- Add the real Soho start in screen mode.

Re-run `compass-maps.test.ts`. Its pinned counts skip one-street junctions, so they should not move; if they do, record why.

## 3. Nudge (`game/render3d/gl-renderer.ts` `nudgeCamera`)

`const r = rotateY({ x: 1, y: 0, z: 0 }, yaw)`, then add `r.x * m` and `r.z * m` to the camera's and the look-at's x and z. At yaw 0, r is (1, 0, 0), so the nudge is unchanged.

## 4. Castle check

Run the live build in Chrome, pick Eixample and then Manhattan, play past the intro, and screenshot at 1920×1080 and 400×860. No code.

## 5. Tests

- **Portal hints:** in `tests/game/sim/turn-hints.test.ts`, for portal hints, step `advanceWoody` with the arrow and assert that Woody's junction or corridor is past the wrap (the partner side).
- **2D fallback:** new `tests/game/render/renderer-yaw.test.ts`, using `mazeExtent(maze, yaw)`, `fitTransform` and `toScreen`.

## 6. Report

Edit the statuses only. Do not rewrite the findings.

## Constraints

Every rule from the earlier specs applies:
- PowerShell, with no `&&`.
- Edit files with the editor tools.
- Never touch the dev server.
- Never edit the usage log.
- No git that changes the tree.
- The 330-line limit. `gl-renderer.ts` is 308 lines, so the nudge change fits.
