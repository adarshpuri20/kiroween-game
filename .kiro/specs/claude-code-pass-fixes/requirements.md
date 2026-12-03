# Requirements: claude-code-pass-fixes

> **Written after the code.** Claude made these fixes in commit `3d6deb0` (2026-12-03, about 00:50 PT) straight from the Claude Code pass, without writing a spec first. Forest then asked (01:03 PT) for spec-first work every time: requirements, then design, then tasks, before any code. This spec records the fixes after the fact so the trail is complete. From now on, every change starts with a spec like this one.

## Introduction

The read-only Claude Code pass (`docs/reviews/claude-code-pass_2026.12.03.md`) found problems in the `play-feel` work. Forest chose "quick fixes and note the limit".

## Requirement 1: Sound survives a later suspend

1. WHEN the browser suspends a running AudioContext (a hidden tab, an iOS interruption), THE next gesture SHALL resume it.
2. WHILE the context is suspended, `play` SHALL start no sound, so nothing plays late in a burst on resume.

## Requirement 2: Portal hints sit beside their junction

1. A turn hint on a portal street SHALL be drawn a few metres from its junction along the street's heading, never at the map origin.

## Requirement 3: The documents say what the code does

1. THE `play-feel` design SHALL list where the code differs from the plan ("As built").
2. THE README SHALL say which maps do not turn (Shibuya), and that four keys cannot reach every street at a junction with five or more streets.
