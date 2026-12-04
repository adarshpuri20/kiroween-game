# Design: start-hint-text

## Overview

A text-only change in two strings, the README line and the tests. No behaviour changes: the box, the parser and the fetch work as before.

## Changes

| File | Change |
|---|---|
| `game/index.html` | The `#custom-map-status` text (Requirement 1.1). |
| `game/custom-map.ts` | `HOW_TO` (Requirement 1.2). The doc comment on `parseLatLon` says "a map link" instead of naming the service. |
| `README.md` | Line 25: "(most map apps show a spot's latitude and longitude when you press and hold, or right-click, it)". |
| `tests/game/custom-map.test.ts` | `expect(HOW_TO).toMatch(/51\.5136, -0\.1340/)`; the parsing test is renamed "reads a copied pair, a space-separated pair and a map link" and keeps its three cases. |
| `tests/docs/no-map-brand.test.ts` (new) | Reads `game/index.html` and imports `HOW_TO`; fails on `/Google Maps|Apple Maps|Bing Maps/i`. |
| `docs/KIRO.md` | 22 → 23 folders; a row for this spec. |
| `docs/kiro-usage-log.md` | A row. |

## Why the new test reads the HTML file

The start panel's text lives in `index.html`, not in TypeScript, so a test on `HOW_TO` alone would miss it. `tests/docs/links.test.ts` already reads repo files the same way.

## Line limits

Every file in `/game` stays at or under 330 lines; these edits change no line counts there.

## Testing

- `npx vitest run tests/game/custom-map.test.ts tests/docs`
- `npx tsc --noEmit`, `npm run build`, `npm run check:bundle`
- After the push: the live start panel shows the new hint (Chrome).
