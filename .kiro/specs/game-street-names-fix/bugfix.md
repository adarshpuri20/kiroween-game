# Bugfix Requirements Document

## Introduction

`monster-agents` Requirement 6.8 says the Street_Name_Lookup is shared by the Game and the MCP_Server. Today only the MCP_Server uses it: `mcp-server/presets.ts` reads `maze/presets/gaslamp.names.json` and calls `buildJunctionLabels`. Nothing under `game/` does. The Game's Coordinator accepts an optional `labels` argument, but `game/app.ts` and `game/main.ts` never supply one. Every local Intent therefore falls back to "the next junction" (seen in Chrome on Gaslamp: "tracking scent to the next junction", "cutting you off at the next junction").

The same gap affects server plans. `monsterPlansEqual` in `planner/plan-equal.ts` compares `intent` as well as the route, so a server plan (with street names) never equals the local plan (without them) for the same snapshot. `beat-plans.ts` then discards the server plan as a mismatch, and the Agents_Badge can never show "Agents: MCP" on a named preset.

Bug condition, with X = (preset Maze, Junction_Label used in an Intent):

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type { neighbourhood: Neighbourhood, planner: "local" | "server" }
  OUTPUT: boolean

  RETURN X.planner = "local"
     AND namesFileExists(X.neighbourhood)          // e.g. maze/presets/gaslamp.names.json
     AND junctionHasKnownStreetName(X.neighbourhood)  // in the server's lookup
END FUNCTION
```

```pascal
// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  local  ← planMonster'(…, labelsFromNamesFile(X))     // Game
  server ← planMonster(…, labelsFromNamesFile(X))      // MCP_Server
  ASSERT monsterPlansEqual(local, server)
     AND local.intent contains the real street name(s) of the destination Junction
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

Counterexample: Gaslamp, Wolfy's first Beat. The server returns "tracking scent to 5th Avenue & Market Street" and the Game plans "tracking scent to the next junction". The plans are unequal, so the server plan is dropped.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the Game plans a Monster locally on a preset whose names file exists (Gaslamp) THEN the system builds no Junction_Labels, so every Intent names "the next junction" instead of a street.

1.2 WHEN the Game shows an Intent_Bubble on Gaslamp THEN the system shows text such as "tracking scent to the next junction" or "cutting you off at the next junction", even for Junctions that have known street names.

1.3 WHEN the MCP_Server returns a plan for a Gaslamp snapshot and the Game computes the Local_Plan for the same snapshot THEN the system finds the two plans unequal, because the server Intent contains street names and the local Intent does not.

1.4 WHEN every server plan is found unequal to its Local_Plan THEN the system applies the Local_Plan, records the Plan_Source as `local` and never shows "Agents: MCP" in the Agents_Badge, even with the server running and answering in time.

### Expected Behavior (Correct)

2.1 WHEN the Game plans a Monster locally on a preset whose names file exists THEN the system SHALL build the Junction_Labels from the same names file and the same `buildJunctionLabels` function that the MCP_Server uses, and SHALL pass them to every local `planMonster` call.

2.2 WHEN the Game shows an Intent_Bubble on Gaslamp for a Junction with known street names THEN the system SHALL show the real street name or names, for example "cutting you off at 5th Avenue & Market Street".

2.3 WHEN the MCP_Server and the Game plan the same Monster for the same Gaslamp snapshot THEN the system SHALL produce equal Monster_Plans, including equal Intent text, and the test suite SHALL contain a test that asserts this equality and that the Intent contains a real street name from the names file.

2.4 WHEN a server plan arrives in time and equals the Local_Plan THEN the system SHALL apply it with Plan_Source `server`, and the Agents_Badge SHALL be able to show "Agents: MCP" when every plan applied at the last Beat came from the server.

2.5 WHEN the Game loads the names file THEN the system SHALL load it browser-safely, as a Vite JSON import or a static asset, with no `node:` import in browser code, with the browser-graph test staying green, with the JS bundle at or below 250 KB gzip (new size reported), and with no non-deterministic input (same names file and Maze give the same labels).

### Unchanged Behavior (Regression Prevention)

3.1 WHEN no street name is known for a Junction named in an Intent THEN the system SHALL CONTINUE TO use the text "the next junction" for that Junction_Label (Requirement 6.6).

3.2 WHEN two or more street names are known for a Junction THEN the system SHALL CONTINUE TO give the label "A & B" from the first two names in alphabetical order, and for exactly one name the system SHALL CONTINUE TO give that name (Requirement 6.7).

3.3 WHEN a preset has no names file, or the Game plans on a Maze without labels THEN the system SHALL CONTINUE TO plan with the "the next junction" fallback and SHALL NOT throw.

3.4 WHEN the same Maze, seed and Input_Events are given with the server on, off and slower than the Plan_Deadline THEN the system SHALL CONTINUE TO produce equal Game_States after every Tick (Requirement 11.7); labels change only Intent text, never routes or Game_State movement.

3.5 WHEN the Planner returns an Intent THEN the system SHALL CONTINUE TO keep it at 40 characters or fewer and deterministic for equal arguments (Requirements 6.4 and 6.5).

3.6 WHEN the MCP_Server loads presets THEN the system SHALL CONTINUE TO read them through `maze/node.ts` and answer `plan_move` and `describe_maze` as before.

3.7 WHEN a round is played with the server unset or down THEN the system SHALL CONTINUE TO show "Agents: local", log no application errors to the console, and keep `npm test` and the Docker check (`docker build -t woody-ref .`, `docker run --rm woody-ref npm test`) green.
