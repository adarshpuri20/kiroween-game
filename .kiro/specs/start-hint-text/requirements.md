# Requirements: start-hint-text

## Introduction

The start panel's "Your own neighbourhood" hint names a commercial map service ("Paste coordinates from Google Maps (right-click a street, click the numbers)"). The hint shows in the demo video, where the team's rule is to name no trademarked product, so Claude blurred it there (two shots, about 10 s). Forest (2026-12-03, 15:49 PT) asked for the spec so the game itself says it in neutral words.

This spec was written before any code (spec-first, Forest 2026-12-03 01:03 PT).

Out of scope:
- `parseLatLon` still reads a map link with `@lat,lon` in it. It is parsing only and shows no name.
- Internal docs (`.kiro/steering/product.md`, planning notes) keep their history as written.

## Glossary

- **Start_Hint**: the status line under the "Your own neighbourhood" box before any fetch (`#custom-map-status` in `game/index.html`).
- **How_To**: the message shown when the box holds no coordinate (`HOW_TO` in `game/custom-map.ts`).

## Requirement 1: Neutral wording in the game

1. THE Start_Hint SHALL read: "Paste a latitude, longitude, like 51.5136, -0.1340 (any map app shows them)."
2. THE How_To message SHALL read: "Paste coordinates like 51.5136, -0.1340. Most map apps show them when you press and hold, or right-click, a spot."
3. No text the player can see in `game/` SHALL name a commercial map service.

## Requirement 2: The README matches

1. THE README's "Your own neighbourhood" paragraph SHALL describe the coordinate the same neutral way.

## Requirement 3: A test keeps it that way

1. A test SHALL fail if `game/index.html` or `HOW_TO` names Google Maps, Apple Maps or Bing Maps.
2. THE existing test that expects `HOW_TO` to mention Google Maps SHALL be changed to expect the example coordinate instead.
3. THE existing parsing test SHALL keep reading a map link with `@lat,lon` in it.

## Requirement 4: The Kiro index

1. `docs/KIRO.md` SHALL count 23 spec folders and link this one.
2. `docs/kiro-usage-log.md` SHALL get a row for this work.
